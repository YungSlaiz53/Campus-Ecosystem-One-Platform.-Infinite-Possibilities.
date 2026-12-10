import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CampusStore } from '../server/store';
import { AGENT_TOOL_DESCRIPTORS, executeAgentTool, createCampusMcpServer } from '../src/agent/server';

describe('Standards-Based Read-Only Campus MCP Agent Server', () => {
  let storePath: string;
  let store: CampusStore;

  before(() => {
    storePath = path.join(os.tmpdir(), `campus-mcp-test-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
    store = new CampusStore(storePath);
  });

  after(() => {
    if (fs.existsSync(storePath)) fs.unlinkSync(storePath);
  });

  it('registers all 5 read-only public campus knowledge MCP tools', () => {
    assert.equal(AGENT_TOOL_DESCRIPTORS.length, 5);
    assert.ok(AGENT_TOOL_DESCRIPTORS.every((t) => t.readOnly === true && t.privacyScope === 'public-campus-knowledge-only'));

    const mcpServer = createCampusMcpServer(store);
    assert.ok(mcpServer);
  });

  it('executes search_campus_knowledge, get_academic_information, and find_campus_facility with zero PII', async () => {
    const kbRes = await executeAgentTool(store, 'search_campus_knowledge', {
      query: 'Kashim Ibrahim Library',
      universityId: 'univ-abu-zaria',
      topK: 3,
    });
    assert.equal(kbRes.ok, true);
    const kbData = kbRes.data as any;
    assert.equal(kbData.hasCoverage, true);
    assert.ok(Array.isArray(kbData.citations) && kbData.citations.length > 0);
    assert.equal(JSON.stringify(kbData).includes('passwordHash'), false);

    const acadRes = await executeAgentTool(store, 'get_academic_information', {
      universityId: 'univ-abu-zaria',
      topic: 'faculties',
    });
    assert.equal(acadRes.ok, true);
    assert.equal((acadRes.data as any).found, true);
    assert.ok(Array.isArray((acadRes.data as any).faculties));

    const facRes = await executeAgentTool(store, 'find_campus_facility', {
      query: 'Suleiman',
      universityId: 'univ-abu-zaria',
      category: 'Hostel',
    });
    assert.equal(facRes.ok, true);
    assert.ok((facRes.data as any).count >= 1);
    assert.ok((facRes.data as any).facilities[0].name.includes('Suleiman Hall'));
  });

  it('executes generate_practice_quiz and summarize_lecture_material locally without external AI leaks', async () => {
    const lectureText =
      'Binary search divides a sorted array in half at each step, giving logarithmic O(log n) worst-case lookup complexity. Merge sort guarantees O(n log n) time complexity across all input permutations by recursively splitting and merging subarrays.';

    const quizRes = await executeAgentTool(store, 'generate_practice_quiz', {
      title: 'Algorithms Complexity',
      content: lectureText,
      questionCount: 2,
      localOnly: true,
    });
    assert.equal(quizRes.ok, true);
    assert.ok(Array.isArray((quizRes.data as any).questions));
    assert.equal((quizRes.data as any).questions.length, 2);

    const sumRes = await executeAgentTool(store, 'summarize_lecture_material', {
      title: 'Algorithms Complexity',
      content: lectureText,
      localOnly: true,
    });
    assert.equal(sumRes.ok, true);
    assert.ok((sumRes.data as any).summary.includes('Binary search'));
  });

  it('rejects invalid inputs with 400 and blocks unknown/mutating tools with 404', async () => {
    const badArgs = await executeAgentTool(store, 'search_campus_knowledge', { query: 'x' });
    assert.equal(badArgs.ok, false);
    assert.equal(badArgs.status, 400);

    const blockedTool = await executeAgentTool(store, 'reset_student_cgpa', { userId: 'u1' });
    assert.equal(blockedTool.ok, false);
    assert.equal(blockedTool.status, 404);
    assert.ok(blockedTool.error?.includes('read-only'));
  });
});
