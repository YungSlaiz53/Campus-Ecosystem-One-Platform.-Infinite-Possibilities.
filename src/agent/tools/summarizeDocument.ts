import { z } from 'zod';
import { cleanExtractedText } from '../../../packages/campus-ai-core/src/index.ts';
import { generateAiCompletion } from '../../../server/ai';

export const summarizeMaterialInputSchema = z.object({
  title: z.string().min(2).max(160).describe('Document or lecture title'),
  content: z.string().min(30).max(12000).describe('Cleaned document or lecture text to summarize'),
  localOnly: z.boolean().optional().default(true),
});

export type SummarizeMaterialInput = z.infer<typeof summarizeMaterialInputSchema>;

function extractDeterministicSummary(title: string, content: string) {
  const cleaned = cleanExtractedText(content);
  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25);

  const summary =
    sentences.slice(0, 3).join(' ') || cleaned.slice(0, 280);

  const freq = new Map<string, number>();
  for (const w of cleaned.replace(/[^a-zA-Z0-9\s]/g, ' ').split(/\s+/)) {
    if (w.length > 5) {
      const k = w.toLowerCase();
      freq.set(k, (freq.get(k) || 0) + 1);
    }
  }
  const keyConcepts = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([word]) => word.charAt(0).toUpperCase() + word.slice(1));

  return {
    title,
    summary,
    keyConcepts: keyConcepts.length > 0 ? keyConcepts : ['Core Concepts'],
    wordCount: cleaned.split(/\s+/).filter(Boolean).length,
  };
}

export async function runSummarizeMaterialTool(input: SummarizeMaterialInput) {
  const prompt = `Summarize the university study document "${input.title}" in 3 grounded bullet points and list up to 5 key concepts.
Content:
${input.content.slice(0, 5000)}`;

  const aiRes = await generateAiCompletion({
    prompt,
    systemInstruction: 'Summarize concisely from the provided document only.',
    localOnly: input.localOnly ?? true,
    externalAiConsent: false,
  });

  const deterministic = extractDeterministicSummary(input.title, input.content);

  if (!aiRes.isSimulatedFallback && aiRes.sourceType === 'local-llm') {
    return {
      title: input.title,
      summary: aiRes.text,
      keyConcepts: deterministic.keyConcepts,
      wordCount: deterministic.wordCount,
      source: aiRes.source,
      isSimulatedFallback: false,
    };
  }

  return {
    ...deterministic,
    source: 'Deterministic Offline Summarizer (No Live Local LLM)',
    isSimulatedFallback: true,
  };
}
