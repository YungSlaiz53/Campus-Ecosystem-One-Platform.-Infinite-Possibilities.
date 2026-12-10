import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateInferenceEndpoint,
  parseAllowedHostsEnv,
  cleanExtractedText,
  computeContentFingerprint,
  chunkDocumentText,
  retrieveGroundedChunks,
  createInstitutionConfig,
  GENERIC_INSTITUTION_TEMPLATE,
} from '../packages/campus-ai-core/src/index.ts';

describe('@campus-ecosystem/ai-core Reusable Package', () => {
  it('validates loopback URLs and blocks SSRF targets by default', () => {
    assert.equal(validateInferenceEndpoint('http://localhost:11434').valid, true);
    assert.equal(validateInferenceEndpoint('http://127.0.0.1:8000').valid, true);

    assert.equal(validateInferenceEndpoint('http://169.254.169.254/latest/meta-data').valid, false);
    assert.equal(validateInferenceEndpoint('http://10.0.0.4:11434').valid, false);
    assert.equal(validateInferenceEndpoint('http://192.168.1.50:8000').valid, false);
    assert.equal(validateInferenceEndpoint('file:///etc/passwd').valid, false);
    assert.equal(validateInferenceEndpoint('http://user:pass@localhost:8000').valid, false);

    // Explicit allowlist allows configured campus LAN hosts while keeping metadata IPs blocked
    const allowed = parseAllowedHostsEnv('ai-cluster.campus.internal,169.254.169.254');
    assert.equal(validateInferenceEndpoint('https://ai-cluster.campus.internal:8443', { allowedHosts: allowed }).valid, true);
    assert.equal(validateInferenceEndpoint('http://169.254.169.254', { allowedHosts: allowed }).valid, false);
  });

  it('chunks multi-page institutional documents with deterministic fingerprints and section headers', () => {
    const dirty = '  SECTION 1: REGISTRATION RULES\r\n\r\n\u0000Students must register within 3 weeks.   ';
    assert.equal(
      cleanExtractedText(dirty),
      'SECTION 1: REGISTRATION RULES\n\nStudents must register within 3 weeks.'
    );

    const fp1 = computeContentFingerprint('Attendance policy requires 75% lecture presence.');
    const fp2 = computeContentFingerprint('  attendance policy requires 75% lecture presence.  ');
    const fp3 = computeContentFingerprint('Different document text.');
    assert.equal(fp1, fp2);
    assert.notEqual(fp1, fp3);

    const chunks = chunkDocumentText('', {
      documentId: 'doc-handbook',
      universityId: 'univ-test',
      title: 'Academic Handbook',
      source: 'Registry',
      reviewStatus: 'Verified',
      updatedAt: '2026-01-15T00:00:00Z',
      chunkSizeChars: 280,
      chunkOverlapChars: 60,
      pages: [
        {
          pageNumber: 1,
          text: '# Registration Rules\nAll undergraduate students must register between 15 and 24 credit units per semester before week 3 closes.',
        },
        {
          pageNumber: 2,
          text: '# Examination Eligibility\nEvery candidate must achieve 75% attendance across lectures and laboratory practicals to sit examinations.',
        },
      ],
    });

    assert.equal(chunks.length, 2);
    assert.equal(chunks[0].pageNumber, 1);
    assert.equal(chunks[0].section, 'Registration Rules');
    assert.equal(chunks[1].pageNumber, 2);
    assert.equal(chunks[1].section, 'Examination Eligibility');
  });

  it('retrieves grounded BM25 citations, reports non-coverage honestly, and flags Outdated sources', () => {
    const chunks = chunkDocumentText('', {
      documentId: 'doc-exam',
      universityId: 'univ-test',
      title: 'Examination Regulations',
      source: 'Senate Registry',
      reviewStatus: 'Outdated',
      updatedAt: '2024-01-01T00:00:00Z',
      pages: [
        {
          pageNumber: 4,
          text: 'Students require 75 percent lecture attendance and a signed examination card.',
        },
      ],
    });

    const hit = retrieveGroundedChunks('What attendance percentage is required for exams?', chunks, { topK: 3 });
    assert.equal(hit.hasCoverage, true);
    assert.equal(hit.retrievalMethod, 'lexical-bm25');
    assert.equal(hit.citations[0].pageNumber, 4);
    assert.deepEqual(hit.outdatedDocuments, ['Examination Regulations']);

    const miss = retrieveGroundedChunks('Quantum chromodynamics lattice spacing', chunks, { topK: 3 });
    assert.equal(miss.hasCoverage, false);
    assert.equal(miss.citations.length, 0);
    assert.ok(miss.nonCoverageMessage?.includes('does not contain verified records'));
  });

  it('builds generic multi-institution configuration templates cleanly', () => {
    assert.equal(GENERIC_INSTITUTION_TEMPLATE.gradingScale.maxCgpa, 5.0);
    const cfg = createInstitutionConfig({
      id: 'univ-open',
      name: 'Open State University',
      abbreviation: 'OSU',
      country: 'Ghana',
      city: 'Accra',
    });
    assert.equal(cfg.id, 'univ-open');
    assert.equal(cfg.abbreviation, 'OSU');
    assert.equal(cfg.country, 'Ghana');
    assert.ok(cfg.faculties.length >= 3);
  });
});
