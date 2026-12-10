import { z } from 'zod';
import {
  chunkDocumentText,
  retrieveGroundedChunks,
  type DocumentChunk,
} from '../../../packages/campus-ai-core/src/index.ts';
import type { CampusStore } from '../../../server/store';

export const searchKnowledgeInputSchema = z.object({
  query: z.string().min(2).max(400).describe('Question or keywords to look up in the institutional knowledge base'),
  universityId: z.string().max(80).optional().describe('Optional tenant/university identifier'),
  topK: z.number().int().min(1).max(10).optional().default(4),
});

export type SearchKnowledgeInput = z.infer<typeof searchKnowledgeInputSchema>;

export function runSearchKnowledgeTool(store: CampusStore, input: SearchKnowledgeInput) {
  const data = store.getData();
  const uniId = input.universityId?.trim() || data.universities[0]?.id || 'univ-abu-zaria';
  const docs = data.knowledgeBase.filter((d) => d.universityId === uniId);

  const chunks: DocumentChunk[] = [];
  for (const doc of docs) {
    chunks.push(
      ...chunkDocumentText(doc.content, {
        documentId: doc.id,
        universityId: doc.universityId,
        title: doc.title,
        source: doc.source,
        institution: doc.institution,
        academicSession: doc.academicSession,
        reviewStatus: doc.reviewStatus,
        updatedAt: doc.updatedAt,
      })
    );
  }

  const retrieval = retrieveGroundedChunks(input.query, chunks, { topK: input.topK ?? 4 });
  return {
    universityId: uniId,
    query: input.query,
    hasCoverage: retrieval.hasCoverage,
    retrievalMethod: retrieval.retrievalMethod,
    outdatedDocuments: retrieval.outdatedDocuments,
    nonCoverageMessage: retrieval.nonCoverageMessage,
    citations: retrieval.citations,
  };
}
