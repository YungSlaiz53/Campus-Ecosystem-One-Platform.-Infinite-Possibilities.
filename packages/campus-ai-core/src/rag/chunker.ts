import type { DocumentChunk, DocumentPageInput } from '../types.ts';

export function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * Deterministic fast synchronous content fingerprint (dual 32-bit FNV-1a + normalized length)
 * usable in both Node.js and browser environments without external dependencies.
 */
export function computeContentFingerprint(content: string): string {
  const normalized = cleanExtractedText(content).toLowerCase();
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < normalized.length; i++) {
    const c = normalized.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (c + (i & 0xff)) & 0xff;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `fp-${h1.toString(16).padStart(8, '0')}-${h2.toString(16).padStart(8, '0')}-${normalized.length.toString(16)}`;
}

function detectSectionHeading(text: string): string | undefined {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  for (const line of lines.slice(0, 4)) {
    if (line.length >= 4 && line.length <= 90) {
      if (
        /^#{1,4}\s+/.test(line) ||
        /^(chapter|section|unit|part|module|article)\s+\d+/i.test(line) ||
        /^\d+(\.\d+)*\s+[A-Z]/.test(line) ||
        (/^[A-Z0-9\s:&,\-]{5,70}$/.test(line) && /[A-Z]/.test(line))
      ) {
        return line.replace(/^#{1,4}\s+/, '').trim();
      }
    }
  }
  return undefined;
}

export interface ChunkingOptions {
  documentId: string;
  universityId: string;
  title: string;
  source: string;
  institution?: string;
  academicSession?: string;
  reviewStatus?: 'Verified' | 'Needs Review' | 'Outdated';
  updatedAt: string;
  chunkSizeChars?: number;
  chunkOverlapChars?: number;
  pages?: DocumentPageInput[];
}

export function chunkDocumentText(rawContent: string, options: ChunkingOptions): DocumentChunk[] {
  const chunkSize = Math.max(250, options.chunkSizeChars ?? 900);
  const overlap = Math.min(Math.floor(chunkSize * 0.4), Math.max(40, options.chunkOverlapChars ?? 160));
  const step = Math.max(120, chunkSize - overlap);

  const pageInputs: DocumentPageInput[] =
    options.pages && options.pages.length > 0
      ? options.pages
      : [{ pageNumber: 1, text: rawContent }];

  const chunks: DocumentChunk[] = [];
  const seenFingerprints = new Set<string>();
  let chunkIndex = 0;
  let lastKnownSection: string | undefined;

  for (const page of pageInputs) {
    const cleanedPage = cleanExtractedText(page.text);
    if (!cleanedPage) continue;

    if (cleanedPage.length <= chunkSize) {
      const fp = computeContentFingerprint(cleanedPage);
      if (!seenFingerprints.has(fp)) {
        seenFingerprints.add(fp);
        lastKnownSection = detectSectionHeading(cleanedPage) || lastKnownSection;
        chunks.push({
          id: `${options.documentId}::c${chunkIndex}`,
          documentId: options.documentId,
          universityId: options.universityId,
          title: options.title,
          source: options.source,
          institution: options.institution,
          academicSession: options.academicSession,
          reviewStatus: options.reviewStatus,
          updatedAt: options.updatedAt,
          chunkIndex,
          pageNumber: page.pageNumber,
          section: lastKnownSection,
          content: cleanedPage,
          tokenCount: cleanedPage.split(/\s+/).filter(Boolean).length,
          fingerprint: fp,
        });
        chunkIndex += 1;
      }
      continue;
    }

    let cursor = 0;
    while (cursor < cleanedPage.length) {
      let end = Math.min(cleanedPage.length, cursor + chunkSize);
      if (end < cleanedPage.length) {
        const boundary = cleanedPage.lastIndexOf('\n', end);
        const periodBoundary = cleanedPage.lastIndexOf('. ', end);
        const bestBreak = Math.max(boundary, periodBoundary);
        if (bestBreak > cursor + Math.floor(chunkSize * 0.55)) {
          end = bestBreak + 1;
        }
      }

      const slice = cleanedPage.slice(cursor, end).trim();
      if (slice.length >= 25) {
        const fp = computeContentFingerprint(slice);
        if (!seenFingerprints.has(fp)) {
          seenFingerprints.add(fp);
          lastKnownSection = detectSectionHeading(slice) || lastKnownSection;
          chunks.push({
            id: `${options.documentId}::c${chunkIndex}`,
            documentId: options.documentId,
            universityId: options.universityId,
            title: options.title,
            source: options.source,
            institution: options.institution,
            academicSession: options.academicSession,
            reviewStatus: options.reviewStatus,
            updatedAt: options.updatedAt,
            chunkIndex,
            pageNumber: page.pageNumber,
            section: lastKnownSection,
            content: slice,
            tokenCount: slice.split(/\s+/).filter(Boolean).length,
            fingerprint: fp,
          });
          chunkIndex += 1;
        }
      }

      if (end >= cleanedPage.length) break;
      cursor = Math.max(cursor + 80, end - overlap);
      if (cursor >= cleanedPage.length - 10) break;
    }
  }

  return chunks;
}
