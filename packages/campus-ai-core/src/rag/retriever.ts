import type { CitationReference, DocumentChunk, RetrievalMethod, RetrievalResult } from '../types.ts';

const STOP_WORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'and', 'a', 'an', 'in', 'to', 'of', 'for', 'with',
  'from', 'by', 'as', 'that', 'this', 'it', 'are', 'was', 'were', 'be', 'been', 'or',
  'what', 'when', 'where', 'who', 'how', 'can', 'does', 'do', 'about', 'into', 'your',
]);

export function tokenizeForSearch(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function buildExcerpt(content: string, terms: string[], maxLen = 260): string {
  const normalized = content.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLen) return normalized;
  const lower = normalized.toLowerCase();
  let firstMatch = -1;
  for (const term of terms) {
    const idx = lower.indexOf(term);
    if (idx !== -1 && (firstMatch === -1 || idx < firstMatch)) {
      firstMatch = idx;
    }
  }
  if (firstMatch === -1) return normalized.slice(0, maxLen) + '...';
  const start = Math.max(0, firstMatch - 70);
  const snippet = normalized.slice(start, start + maxLen);
  return `${start > 0 ? '...' : ''}${snippet}${start + maxLen < normalized.length ? '...' : ''}`;
}

export interface RetrievalOptions {
  topK?: number;
  minScore?: number;
  queryEmbedding?: number[] | null;
}

/**
 * Deterministic BM25-inspired lexical retrieval with optional local Ollama embedding blending.
 * Always reports the real `retrievalMethod` used and never invents citations.
 */
export function retrieveGroundedChunks(
  query: string,
  chunks: DocumentChunk[],
  options: RetrievalOptions = {}
): RetrievalResult {
  const topK = Math.max(1, options.topK ?? 5);
  const terms = tokenizeForSearch(query);

  if (!query.trim() || chunks.length === 0 || (terms.length === 0 && !options.queryEmbedding?.length)) {
    return {
      query,
      chunks: [],
      citations: [],
      hasCoverage: false,
      outdatedDocuments: [],
      retrievalMethod: 'none',
      nonCoverageMessage:
        'No matching chunks were found in the local institutional knowledge base for this query.',
    };
  }

  // Compute document frequency across chunks for IDF weighting
  const df = new Map<string, number>();
  const chunkTokens = chunks.map((chunk) => {
    const tokens = tokenizeForSearch(`${chunk.title} ${chunk.section || ''} ${chunk.content}`);
    const unique = new Set(tokens);
    for (const u of unique) {
      df.set(u, (df.get(u) || 0) + 1);
    }
    return tokens;
  });

  const N = chunks.length;
  const avgLen =
    chunkTokens.reduce((sum, toks) => sum + toks.length, 0) / Math.max(1, N);
  const k1 = 1.4;
  const b = 0.75;

  const canUseEmbeddings =
    Boolean(options.queryEmbedding?.length) &&
    chunks.some((c) => Array.isArray(c.embedding) && c.embedding.length === options.queryEmbedding!.length);

  const retrievalMethod: RetrievalMethod = canUseEmbeddings ? 'ollama-embeddings' : 'lexical-bm25';
  const normalizedQuery = query.toLowerCase().trim();

  const scored: Array<{ chunk: DocumentChunk; score: number }> = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const tokens = chunkTokens[i];
    const docLen = Math.max(1, tokens.length);

    const tfMap = new Map<string, number>();
    for (const tok of tokens) {
      tfMap.set(tok, (tfMap.get(tok) || 0) + 1);
    }

    let bm25Score = 0;
    for (const term of terms) {
      let freq = tfMap.get(term) || 0;
      let matchedDocFreq = df.get(term) || 0;
      let weightMultiplier = 1;

      if (freq === 0 && term.length >= 4) {
        const stem = term.slice(0, Math.min(term.length, 5));
        for (const [tok, count] of tfMap.entries()) {
          if (tok.startsWith(stem) || term.startsWith(tok.slice(0, Math.min(tok.length, 5)))) {
            freq += count;
            matchedDocFreq = Math.max(matchedDocFreq, df.get(tok) || 1);
            weightMultiplier = 0.65;
          }
        }
      }

      if (freq === 0) continue;
      const rawIdf = Math.log(1 + (N - matchedDocFreq + 0.5) / (matchedDocFreq + 0.5));
      const idf = Math.max(0.55, rawIdf);
      const num = freq * (k1 + 1);
      const den = freq + k1 * (1 - b + (b * docLen) / Math.max(1, avgLen));
      bm25Score += idf * (num / den) * weightMultiplier;
    }

    // Boost exact phrase or title match
    const titleLower = chunk.title.toLowerCase();
    const contentLower = chunk.content.toLowerCase();
    if (contentLower.includes(normalizedQuery)) bm25Score += 2.2;
    if (titleLower.includes(normalizedQuery)) bm25Score += 2.5;
    for (const term of terms) {
      if (titleLower.includes(term)) bm25Score += 0.6;
    }

    let finalScore = bm25Score;
    if (canUseEmbeddings && chunk.embedding && options.queryEmbedding) {
      const sim = Math.max(0, cosineSimilarity(options.queryEmbedding, chunk.embedding));
      finalScore = sim * 10 + bm25Score * 0.45;
    }

    const threshold = options.minScore ?? (canUseEmbeddings ? 0.35 : 0.4);
    if (finalScore >= threshold) {
      scored.push({ chunk, score: Number(finalScore.toFixed(3)) });
    }
  }

  scored.sort((a, bScore) => bScore.score - a.score);

  // Deduplicate overlapping chunks from the exact same fingerprint or excessive same-doc flooding
  const selected: Array<{ chunk: DocumentChunk; score: number }> = [];
  const seenFingerprints = new Set<string>();
  const perDocCount = new Map<string, number>();

  for (const item of scored) {
    if (seenFingerprints.has(item.chunk.fingerprint)) continue;
    const docCount = perDocCount.get(item.chunk.documentId) || 0;
    if (docCount >= 2 && selected.length >= 2) continue;

    seenFingerprints.add(item.chunk.fingerprint);
    perDocCount.set(item.chunk.documentId, docCount + 1);
    selected.push(item);
    if (selected.length >= topK) break;
  }

  if (selected.length === 0) {
    return {
      query,
      chunks: [],
      citations: [],
      hasCoverage: false,
      outdatedDocuments: [],
      retrievalMethod,
      nonCoverageMessage: `The local institutional knowledge base does not contain verified records matching "${query}".`,
    };
  }

  const citations: CitationReference[] = selected.map(({ chunk, score }) => ({
    documentId: chunk.documentId,
    chunkId: chunk.id,
    title: chunk.title,
    source: chunk.source,
    institution: chunk.institution,
    academicSession: chunk.academicSession,
    reviewStatus: chunk.reviewStatus,
    pageNumber: chunk.pageNumber,
    section: chunk.section,
    excerpt: buildExcerpt(chunk.content, terms),
    updatedAt: chunk.updatedAt,
    score,
  }));

  const outdatedDocuments = Array.from(
    new Set(
      selected
        .filter((s) => s.chunk.reviewStatus === 'Outdated')
        .map((s) => s.chunk.title)
    )
  );

  return {
    query,
    chunks: selected.map((s) => s.chunk),
    citations,
    hasCoverage: true,
    outdatedDocuments,
    retrievalMethod,
  };
}
