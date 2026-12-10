import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import {
  chunkDocumentText,
  retrieveGroundedChunks,
  type DocumentChunk,
} from '../packages/campus-ai-core/src/index.ts';
import { probeAiHealth, generateAiCompletion } from '../server/ai.ts';

interface BenchmarkDocInput {
  id: string;
  universityId: string;
  title: string;
  source: string;
  institution: string;
  academicSession: string;
  reviewStatus: 'Verified' | 'Needs Review' | 'Outdated';
  updatedAt: string;
  pages: Array<{ pageNumber: number; text: string }>;
}

interface BenchmarkQueryInput {
  id: string;
  query: string;
  expectedDocumentIds: string[];
  expectedPage?: number;
  type: 'covered' | 'out-of-scope';
}

interface BenchmarkDataset {
  version: string;
  description: string;
  documents: BenchmarkDocInput[];
  queries: BenchmarkQueryInput[];
}

async function runBenchmarks() {
  const datasetPath = path.resolve(process.cwd(), 'benchmarks/dataset.json');
  const dataset = JSON.parse(fs.readFileSync(datasetPath, 'utf-8')) as BenchmarkDataset;

  const memBefore = process.memoryUsage();
  const chunkStart = performance.now();

  const allChunks: DocumentChunk[] = [];
  for (const doc of dataset.documents) {
    const combinedText = doc.pages.map((p) => p.text).join('\n\n');
    const chunks = chunkDocumentText(combinedText, {
      documentId: doc.id,
      universityId: doc.universityId,
      title: doc.title,
      source: doc.source,
      institution: doc.institution,
      academicSession: doc.academicSession,
      reviewStatus: doc.reviewStatus,
      updatedAt: doc.updatedAt,
      pages: doc.pages,
    });
    allChunks.push(...chunks);
  }
  const chunkDurationMs = Number((performance.now() - chunkStart).toFixed(3));

  const coveredQueries = dataset.queries.filter((q) => q.type === 'covered');
  const outOfScopeQueries = dataset.queries.filter((q) => q.type === 'out-of-scope');

  let coveredHitTop3 = 0;
  let coveredPageMatch = 0;
  let totalCitationsCount = 0;
  let mrrSum = 0;
  let outOfScopeRejected = 0;
  const retrievalLatencies: number[] = [];

  for (const q of dataset.queries) {
    const qStart = performance.now();
    const res = retrieveGroundedChunks(q.query, allChunks, { topK: 3 });
    retrievalLatencies.push(performance.now() - qStart);

    if (q.type === 'covered') {
      const rankIdx = res.citations.findIndex((c) => q.expectedDocumentIds.includes(c.documentId));
      if (rankIdx !== -1) {
        coveredHitTop3 += 1;
        mrrSum += 1 / (rankIdx + 1);
      }
      if (
        q.expectedPage &&
        res.citations.some(
          (c) => q.expectedDocumentIds.includes(c.documentId) && c.pageNumber === q.expectedPage
        )
      ) {
        coveredPageMatch += 1;
      }
      totalCitationsCount += res.citations.length;
    } else {
      if (!res.hasCoverage && res.citations.length === 0) {
        outOfScopeRejected += 1;
      }
    }
  }

  const avgRetrievalMs = Number(
    (retrievalLatencies.reduce((s, v) => s + v, 0) / Math.max(1, retrievalLatencies.length)).toFixed(3)
  );
  const memAfter = process.memoryUsage();

  // Probe real local AI engines (never fabricate hardware latency or tokens/sec)
  const health = await probeAiHealth({ localOnly: true });
  let liveGenerationStatus = 'PENDING (No local GGUF or Ollama model runtime active in current environment)';
  let liveGenerationLatencyMs: number | 'PENDING' = 'PENDING';
  let liveModelUsed: string | null = null;

  if (health.localOnline) {
    const genRes = await generateAiCompletion({
      prompt: 'Summarize the 75 percent examination attendance rule in one sentence.',
      localOnly: true,
    });
    if (genRes.sourceType === 'local-llm') {
      liveGenerationStatus = `Measured (${genRes.source})`;
      liveGenerationLatencyMs = genRes.latencyMs ?? 'PENDING';
      liveModelUsed = genRes.modelUsed || health.activeModel;
    }
  }

  const report = {
    measuredAt: new Date().toISOString(),
    datasetVersion: dataset.version,
    corpus: {
      documentsCount: dataset.documents.length,
      chunksIndexed: allChunks.length,
      chunkingTimeMs: chunkDurationMs,
    },
    retrieval: {
      method: 'lexical-bm25',
      coveredQueriesCount: coveredQueries.length,
      top3RecallPercent: Number(((coveredHitTop3 / Math.max(1, coveredQueries.length)) * 100).toFixed(1)),
      pageCitationAccuracyPercent: Number(
        ((coveredPageMatch / Math.max(1, coveredQueries.length)) * 100).toFixed(1)
      ),
      meanReciprocalRank: Number((mrrSum / Math.max(1, coveredQueries.length)).toFixed(3)),
      outOfScopeQueriesCount: outOfScopeQueries.length,
      outOfScopeHonestRejectionPercent: Number(
        ((outOfScopeRejected / Math.max(1, outOfScopeQueries.length)) * 100).toFixed(1)
      ),
      averageCitationsPerCoveredQuery: Number(
        (totalCitationsCount / Math.max(1, coveredQueries.length)).toFixed(2)
      ),
      averageRetrievalLatencyMs: avgRetrievalMs,
    },
    localAiRuntime: {
      engineStatus: health.status,
      localOnline: health.localOnline,
      activeModel: liveModelUsed ?? health.activeModel,
      generationLatencyMs: liveGenerationLatencyMs,
      tokensPerSecond: 'PENDING (Measured on target campus workstation with local GGUF/Ollama)',
      notes: liveGenerationStatus,
    },
    processMemory: {
      heapUsedDeltaMB: Number(((memAfter.heapUsed - memBefore.heapUsed) / (1024 * 1024)).toFixed(2)),
      rssMB: Number((memAfter.rss / (1024 * 1024)).toFixed(2)),
    },
  };

  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log('=== Campus Ecosystem Reproducible Benchmark Report ===');
    console.log(`Measured At:                     ${report.measuredAt}`);
    console.log(`Corpus Documents / Chunks:       ${report.corpus.documentsCount} docs -> ${report.corpus.chunksIndexed} chunks (${report.corpus.chunkingTimeMs} ms)`);
    console.log(`Retrieval Method:                ${report.retrieval.method}`);
    console.log(`Covered Top-3 Recall:            ${report.retrieval.top3RecallPercent}% (${coveredHitTop3}/${coveredQueries.length})`);
    console.log(`Exact Page Citation Accuracy:    ${report.retrieval.pageCitationAccuracyPercent}% (${coveredPageMatch}/${coveredQueries.length})`);
    console.log(`Mean Reciprocal Rank (MRR):      ${report.retrieval.meanReciprocalRank}`);
    console.log(`Out-of-Scope Rejection Rate:     ${report.retrieval.outOfScopeHonestRejectionPercent}% (${outOfScopeRejected}/${outOfScopeQueries.length})`);
    console.log(`Avg Retrieval Latency:           ${report.retrieval.averageRetrievalLatencyMs} ms`);
    console.log(`Process RSS / Heap Delta:        ${report.processMemory.rssMB} MB RSS (+${report.processMemory.heapUsedDeltaMB} MB heap)`);
    console.log(`Local AI Engine Status:          ${report.localAiRuntime.engineStatus}`);
    console.log(`Local LLM Latency / Tokens/s:    ${report.localAiRuntime.generationLatencyMs} / ${report.localAiRuntime.tokensPerSecond}`);
  }
}

runBenchmarks().catch((err) => {
  console.error('Benchmark execution failed:', err);
  process.exit(1);
});
