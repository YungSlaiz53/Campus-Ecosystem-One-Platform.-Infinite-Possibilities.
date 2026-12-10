import { z } from 'zod';
import { cleanExtractedText } from '../../../packages/campus-ai-core/src/index.ts';
import { generateAiCompletion } from '../../../server/ai';

export const generateQuizInputSchema = z.object({
  title: z.string().min(2).max(160).describe('Lecture or topic title'),
  content: z.string().min(40).max(8000).describe('Extracted lecture text to derive grounded quiz questions from'),
  questionCount: z.number().int().min(1).max(6).optional().default(3),
  localOnly: z.boolean().optional().default(true),
});

export type GenerateQuizInput = z.infer<typeof generateQuizInputSchema>;

function buildDeterministicStudyQuiz(title: string, content: string, count: number) {
  const cleaned = cleanExtractedText(content);
  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 30);

  const selected = sentences.slice(0, count);
  if (selected.length === 0) {
    selected.push(cleaned.slice(0, 140));
  }

  return selected.map((fact, idx) => ({
    id: `mcp-q-${idx + 1}`,
    question: `Based on "${title}", which statement is supported by the study material?`,
    options: [
      fact.slice(0, 140),
      'The source material states this concept has no practical application.',
      'This topic requires skipping foundational definitions completely.',
      'None of the provided material addresses this principle.',
    ],
    correctAnswerIndex: 0,
    explanation: `Directly supported by uploaded text: "${fact.slice(0, 160)}"`,
  }));
}

export async function runGenerateQuizTool(input: GenerateQuizInput) {
  const wordCount = input.content.split(/\s+/).filter(Boolean).length;
  const difficulty: 'Easy' | 'Medium' | 'Hard' =
    wordCount > 600 || /algorithm|fourier|quantum|differential|matrix|theorem|proof/i.test(input.content)
      ? 'Hard'
      : wordCount > 250
      ? 'Medium'
      : 'Easy';

  const prompt = `Generate ${input.questionCount} multiple-choice study questions strictly from the lecture notes titled "${input.title}".
Notes:
${input.content.slice(0, 4500)}

Return JSON: { "difficulty": "${difficulty}", "questions": [{ "id": "q1", "question": "...", "options": ["A","B","C","D"], "correctAnswerIndex": 0, "explanation": "..." }] }`;

  const aiRes = await generateAiCompletion({
    prompt,
    systemInstruction: 'You are an offline university study quiz generator. Never invent unsupported facts.',
    jsonMode: true,
    localOnly: input.localOnly ?? true,
    externalAiConsent: false,
  });

  if (!aiRes.isSimulatedFallback && aiRes.sourceType === 'local-llm') {
    try {
      const cleaned = aiRes.text.replace(/```json/gi, '').replace(/```/g, '').trim();
      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed?.questions) && parsed.questions.length > 0) {
        return {
          title: input.title,
          difficulty: parsed.difficulty || difficulty,
          source: aiRes.source,
          isSimulatedFallback: false,
          questions: parsed.questions.slice(0, input.questionCount),
        };
      }
    } catch {
      // Fall back to deterministic sentence extraction cleanly
    }
  }

  return {
    title: input.title,
    difficulty,
    source: 'Deterministic Offline Study Extractor (No Live Local LLM)',
    isSimulatedFallback: true,
    questions: buildDeterministicStudyQuiz(input.title, input.content, input.questionCount ?? 3),
  };
}
