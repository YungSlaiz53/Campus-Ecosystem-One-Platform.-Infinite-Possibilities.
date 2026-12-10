import type {
  AiConfig,
  AiEngineState,
  AiGenerationResponse,
  AiHealthReport,
  CitationReference,
  Flashcard,
  KnowledgeDocument,
  RetrievalMethod,
} from '../types';
import { getActiveUniversityId, getAuthToken } from './apiClient';
import { probeServerAiHealth } from './ai/healthCheck';
import { dispatchAiRequest } from './ai/providerRegistry';

let currentAiConfig: AiConfig = {
  provider: 'ollama',
  ollamaUrl: 'http://localhost:11434',
  localGemmaUrl: 'http://localhost:8000',
  modelName: 'gemma4',
  selectedModel: 'gemma4',
  embeddingModel: 'nomic-embed-text',
  isConnected: false,
  activeProviderName: 'Offline mode',
  status: 'Offline mode',
  externalAiConsent: false,
  localOnly: false,
  modelLoaded: false,
};

export function getAiConfig(): AiConfig {
  try {
    const saved = localStorage.getItem('campus_ai_config');
    if (saved) {
      const parsed = JSON.parse(saved);
      currentAiConfig = {
        ...currentAiConfig,
        ...parsed,
      };
    }
  } catch {
    // default
  }
  return currentAiConfig;
}

export function saveAiConfig(config: AiConfig) {
  currentAiConfig = config;
  try {
    localStorage.setItem('campus_ai_config', JSON.stringify(config));
  } catch {
    // ignore
  }
}

export type AiHealthClientResult = AiHealthReport;

export async function checkAiHealth(): Promise<AiHealthReport> {
  const config = getAiConfig();
  try {
    const data = await probeServerAiHealth(config);
    const updated: AiConfig = {
      ...config,
      isConnected: data.localOnline || (data.externalAvailable && config.externalAiConsent && !data.localOnlyEnforced),
      activeProviderName: data.provider,
      status: data.status as AiEngineState,
      modelLoaded: data.localOnline,
      localOnly: config.localOnly || data.localOnlyEnforced,
      lastCheckedAt: data.checkedAt || new Date().toISOString(),
      lastError: undefined,
    };
    saveAiConfig(updated);
    return data;
  } catch (err: any) {
    const updated: AiConfig = {
      ...config,
      isConnected: false,
      activeProviderName: 'Offline mode (Server Unreachable)',
      status: 'Offline mode',
      modelLoaded: false,
      lastCheckedAt: new Date().toISOString(),
      lastError: err?.message || 'Backend unreachable',
    };
    saveAiConfig(updated);
    return {
      online: false,
      localOnline: false,
      externalAvailable: false,
      localOnlyEnforced: Boolean(config.localOnly),
      status: 'Offline mode',
      provider: 'Offline mode (Browser Cache Only)',
      activeModel: null,
      models: [],
      localPython: { reachable: false, modelLoaded: false, modelName: null, error: 'Backend unreachable' },
      ollama: { reachable: false, url: config.ollamaUrl, models: [], error: 'Backend unreachable' },
      gemini: { configured: false, blockedByLocalOnly: Boolean(config.localOnly), model: 'gemini-4-hydrogen' },
      checkedAt: new Date().toISOString(),
    };
  }
}

export async function askAi(
  prompt: string,
  systemInstruction?: string,
  jsonMode = false,
  overrideConsent?: boolean
): Promise<AiGenerationResponse> {
  const config = getAiConfig();
  return dispatchAiRequest({
    prompt,
    systemInstruction,
    jsonMode,
    config,
    externalAiConsent: config.localOnly ? false : Boolean(overrideConsent ?? config.externalAiConsent),
    universityId: getActiveUniversityId(),
    token: getAuthToken(),
  });
}

// Generate Quiz & Summary from Lecture Notes
export async function generateQuizFromNotes(
  noteTitle: string,
  noteContent: string
): Promise<{
  summary: string;
  keyConcepts: string[];
  difficulty: 'Easy' | 'Medium' | 'Hard';
  flashcards: Flashcard[];
  quizzes: Array<{
    id: string;
    question: string;
    options: string[];
    correctAnswerIndex: number;
    explanation: string;
  }>;
  aiSource?: string;
  isSimulatedFallback?: boolean;
}> {
  const prompt = `Analyze the university lecture notes titled "${noteTitle}" and generate a structured JSON object.
Evaluate the document difficulty level as "Easy" (introductory/basic), "Medium" (intermediate/applied), or "Hard" (advanced/mathematical/dense).
Lecture Content:
${noteContent.slice(0, 4500)}

Return ONLY valid JSON matching this structure:
{
  "summary": "2-3 sentence overview grounded in the notes",
  "difficulty": "Easy",
  "keyConcepts": ["Concept 1", "Concept 2", "Concept 3", "Concept 4"],
  "flashcards": [
    { "id": "fc1", "front": "Key question or term from text", "back": "Concise grounded answer" },
    { "id": "fc2", "front": "Second key concept", "back": "Grounded explanation" },
    { "id": "fc3", "front": "Third key concept", "back": "Grounded explanation" }
  ],
  "quizzes": [
    {
      "id": "q1",
      "question": "Clear multiple choice question grounded in the lecture content",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswerIndex": 0,
      "explanation": "Clear reason grounded in the lecture notes"
    },
    {
      "id": "q2",
      "question": "Second multiple choice question",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswerIndex": 1,
      "explanation": "Explanation for answer"
    },
    {
      "id": "q3",
      "question": "Third multiple choice question",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswerIndex": 2,
      "explanation": "Explanation for answer"
    }
  ]
}`;

  const res = await askAi(prompt, 'You are an expert university academic tutor assistant.', true);
  const wordCount = noteContent.split(/\s+/).filter(Boolean).length;
  const fallbackDiff: 'Easy' | 'Medium' | 'Hard' =
    wordCount > 600 || /algorithm|consensus|fourier|quantum|differential|matrix|theorem|proof/i.test(noteContent)
      ? 'Hard'
      : wordCount > 250
      ? 'Medium'
      : 'Easy';

  try {
    const cleaned = res.text.replace(/```json/gi, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleaned);
    const difficulty: 'Easy' | 'Medium' | 'Hard' = ['Easy', 'Medium', 'Hard'].includes(parsed.difficulty)
      ? parsed.difficulty
      : fallbackDiff;

    const flashcards: Flashcard[] = Array.isArray(parsed.flashcards)
      ? parsed.flashcards
      : extractLocalFlashcards(noteTitle, noteContent);

    return {
      summary: parsed.summary || extractLocalSummary(noteTitle, noteContent),
      keyConcepts: Array.isArray(parsed.keyConcepts) ? parsed.keyConcepts : extractKeyConcepts(noteContent),
      difficulty,
      flashcards,
      quizzes:
        Array.isArray(parsed.quizzes) && parsed.quizzes.length > 0
          ? parsed.quizzes
          : buildDeterministicQuizzes(noteTitle, noteContent),
      aiSource: res.source,
      isSimulatedFallback: res.isSimulatedFallback,
    };
  } catch {
    return {
      summary: extractLocalSummary(noteTitle, noteContent),
      keyConcepts: extractKeyConcepts(noteContent),
      difficulty: fallbackDiff,
      flashcards: extractLocalFlashcards(noteTitle, noteContent),
      quizzes: buildDeterministicQuizzes(noteTitle, noteContent),
      aiSource: res.source,
      isSimulatedFallback: true,
    };
  }
}

function extractLocalSummary(title: string, content: string): string {
  const sentences = content
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .filter((s) => s.length > 20)
    .slice(0, 3);
  if (sentences.length > 0) return sentences.join(' ');
  return `Study summary extracted locally from "${title}". Review key concepts and flashcards before attempting the quiz.`;
}

function extractKeyConcepts(content: string): string[] {
  const words = content
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 5);
  const counts = new Map<string, number>();
  for (const w of words) {
    const lower = w.toLowerCase();
    counts.set(lower, (counts.get(lower) || 0) + 1);
  }
  const top = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([w]) => w.charAt(0).toUpperCase() + w.slice(1));
  return top.length > 0 ? top : ['Core Principles', 'Key Definitions', 'Applied Concepts'];
}

function extractLocalFlashcards(title: string, content: string): Flashcard[] {
  const sentences = content
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .filter((s) => s.length > 25)
    .slice(0, 4);
  if (sentences.length === 0) {
    return [{ id: 'fc-local-1', front: `Main topic of ${title}`, back: content.slice(0, 180) || title }];
  }
  return sentences.map((s, idx) => ({
    id: `fc-local-${idx + 1}`,
    front: `${title} — Checkpoint ${idx + 1}`,
    back: s,
  }));
}

function buildDeterministicQuizzes(title: string, content: string) {
  const sentences = content
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .filter((s) => s.length > 30);
  const firstFact = sentences[0] || `Review the uploaded document "${title}".`;
  const secondFact = sentences[1] || 'Consistent spaced repetition improves retention across semesters.';
  return [
    {
      id: 'q1',
      question: `Which statement is directly supported by "${title}"?`,
      options: [
        firstFact.slice(0, 120),
        'The document states that no prerequisite concepts exist in this subject.',
        'All measurements in this topic are discarded before evaluation.',
        'None of the uploaded lecture principles apply to coursework.',
      ],
      correctAnswerIndex: 0,
      explanation: `Extracted directly from the uploaded material: "${firstFact.slice(0, 140)}"`,
    },
    {
      id: 'q2',
      question: 'According to the study guide excerpt, which statement holds true?',
      options: [
        'Skip foundational definitions during revision',
        secondFact.slice(0, 120),
        'Avoid verifying calculations or core terms',
        'Rely solely on unverified guesses',
      ],
      correctAnswerIndex: 1,
      explanation: `Grounded in your uploaded notes: "${secondFact.slice(0, 140)}"`,
    },
  ];
}

// Grounded AI Tutor for Learn to Earn
export async function askAiTutor(params: {
  question: string;
  noteTitle?: string;
  noteContent?: string;
  knowledgeDocs?: KnowledgeDocument[];
}): Promise<AiGenerationResponse> {
  const contextParts: string[] = [];
  if (params.noteTitle && params.noteContent) {
    contextParts.push(`Selected Study Note (${params.noteTitle}):\n${params.noteContent.slice(0, 4000)}`);
  }
  if (params.knowledgeDocs && params.knowledgeDocs.length > 0) {
    contextParts.push(
      `University Knowledge Base Snippets:\n` +
        params.knowledgeDocs
          .slice(0, 3)
          .map((d) => `- ${d.title} [${d.reviewStatus}, ${d.academicSession}]: ${d.summary}`)
          .join('\n')
    );
  }

  const prompt = `Student Question: "${params.question}"

Context Provided:
${contextParts.join('\n\n') || 'No specific lecture text selected.'}

Instructions:
1. Answer clearly and step-by-step using ONLY the provided context.
2. If the provided notes/documents do NOT contain enough information to answer the question reliably, explicitly state: "This detail is not present in your uploaded notes or verified university records" and clearly distinguish any general academic explanation from course-specific facts.`;

  return askAi(
    prompt,
    'You are a grounded University AI Tutor. Never fabricate university policies or pretend an answer came from a note when it did not.',
    false
  );
}

// AI Complaint Categorization & Urgency Detection
export async function analyzeComplaint(
  title: string,
  description: string,
  location: string
): Promise<{
  category: 'Facilities' | 'IT & Tech' | 'Hostel Admin' | 'Sanitation' | 'Security';
  urgency: 'Low' | 'Medium' | 'High' | 'Critical';
  suggestedDepartment: string;
  estimatedTurnaround: string;
  actionPlan: string;
}> {
  const prompt = `Analyze this university campus maintenance complaint:
Title: ${title}
Location: ${location}
Description: ${description}

Classify into category (Facilities, IT & Tech, Hostel Admin, Sanitation, Security) and urgency level (Low, Medium, High, Critical).

Return ONLY valid JSON:
{
  "category": "Facilities",
  "urgency": "High",
  "suggestedDepartment": "Estates & Plumbing Maintenance",
  "estimatedTurnaround": "2 hours",
  "actionPlan": "1. Step one\\n2. Step two"
}`;

  const res = await askAi(prompt, 'You are an automated campus facility dispatcher.', true);
  try {
    const cleaned = res.text.replace(/```json/gi, '').replace(/```/g, '').trim();
    return JSON.parse(cleaned);
  } catch {
    let category: 'Facilities' | 'IT & Tech' | 'Hostel Admin' | 'Sanitation' | 'Security' = 'Facilities';
    let urgency: 'Low' | 'Medium' | 'High' | 'Critical' = 'Medium';
    const descLower = description.toLowerCase();

    if (descLower.includes('wifi') || descLower.includes('internet') || descLower.includes('computer') || descLower.includes('projector')) {
      category = 'IT & Tech';
    } else if (descLower.includes('room') || descLower.includes('hostel') || descLower.includes('bed') || descLower.includes('door')) {
      category = 'Hostel Admin';
    } else if (descLower.includes('trash') || descLower.includes('clean') || descLower.includes('smell') || descLower.includes('waste')) {
      category = 'Sanitation';
    } else if (descLower.includes('gate') || descLower.includes('security') || descLower.includes('theft')) {
      category = 'Security';
    }

    if (descLower.includes('leak') || descLower.includes('fire') || descLower.includes('spark') || descLower.includes('hazard') || descLower.includes('flood')) {
      urgency = 'High';
    }

    return {
      category,
      urgency,
      suggestedDepartment: category === 'IT & Tech' ? 'Campus IT Support Desk' : 'Estates & Facility Maintenance',
      estimatedTurnaround: urgency === 'High' ? '2-4 hours' : '24 hours',
      actionPlan: '1. Log ticket in campus registry.\n2. Dispatch technician to location.\n3. Verify resolution with reporter.',
    };
  }
}

export async function summarizeAnnouncement(title: string, content: string): Promise<{ summary: string; source: string }> {
  const prompt = `Summarize this university campus announcement in 2 concise bullet points (action items + deadlines if any):
Title: ${title}
Body: ${content.slice(0, 2500)}`;
  const res = await askAi(prompt, 'You summarize campus announcements concisely and truthfully.', false);
  return { summary: res.text, source: res.source };
}

// AI Cover Letter Generator
export async function generateCoverLetter(
  company: string,
  jobTitle: string,
  jobDesc: string,
  studentSkills: string
): Promise<string> {
  const prompt = `Write a compelling, professional cover letter for a university student applying for:
Job Title: ${jobTitle}
Company: ${company}
Key Requirements: ${jobDesc}
Student Skills & Background: ${studentSkills}

Write a polished 3-paragraph letter demonstrating enthusiasm, relevant coursework, technical capability, and campus leadership.`;

  const res = await askAi(prompt, 'You are a professional university career advisor.', false);
  return res.text;
}

// AI Therapy Talks Response
export async function generateTherapyResponse(userMsg: string): Promise<string> {
  const prompt = `A university student says: "${userMsg}"
Provide a warm, empathetic, supportive, and practical mental health / study wellness response. Offer grounding techniques or time management advice without giving clinical diagnosis.`;

  const res = await askAi(
    prompt,
    'You are Therapy Talks AI, an empathetic non-clinical campus wellness listener. Never offer medical diagnosis; encourage campus counseling or emergency services for severe distress.',
    false
  );
  return res.text;
}

// AI Knowledge Base Importer Processing
export async function processDocumentWithAi(
  title: string,
  content: string,
  fileType: string
): Promise<{
  summary: string;
  category: any;
  keyTerms: string[];
}> {
  const prompt = `Analyze the imported university document below:
Document Title: ${title}
FileType: ${fileType}
Raw Text Content:
${content.slice(0, 3000)}

Perform automatic analysis:
1. Generate a 2-3 sentence concise summary.
2. Select the BEST category from this exact list:
   ['Academic PDFs', 'Student Handbook', 'Academic Calendar', 'Campus Maps', 'Buildings', 'Faculties', 'Departments', 'Courses', 'Regulations', 'Notices', 'FAQs', 'Hostel Information', 'Career Resources', 'Emergency Contacts', 'Campus Services', 'Staff Directory']
3. Extract 6-10 key search terms (lowercase).

Return ONLY valid JSON matching this format:
{
  "summary": "Concise overview",
  "category": "Selected Category",
  "keyTerms": ["term1", "term2", "term3", "term4", "term5"]
}`;

  const res = await askAi(prompt, 'You are an automated university document indexing assistant.', true);
  try {
    const cleaned = res.text.replace(/```json/gi, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleaned);
    return {
      summary: parsed.summary || `Extracted document summary for ${title}`,
      category: parsed.category || 'Academic PDFs',
      keyTerms: Array.isArray(parsed.keyTerms) ? parsed.keyTerms : ['university', 'document'],
    };
  } catch {
    const titleLower = title.toLowerCase();
    const contentLower = content.toLowerCase();
    let category = 'Academic PDFs';

    if (titleLower.includes('handbook') || contentLower.includes('handbook')) category = 'Student Handbook';
    else if (titleLower.includes('calendar') || contentLower.includes('semester')) category = 'Academic Calendar';
    else if (titleLower.includes('hostel') || contentLower.includes('hall')) category = 'Hostel Information';
    else if (titleLower.includes('map') || contentLower.includes('building')) category = 'Campus Maps';
    else if (titleLower.includes('course') || contentLower.includes('bsc')) category = 'Courses';
    else if (titleLower.includes('faculty')) category = 'Faculties';
    else if (titleLower.includes('emergency') || contentLower.includes('contact')) category = 'Emergency Contacts';

    return {
      summary: extractLocalSummary(title, content),
      category,
      keyTerms: extractKeyConcepts(content).map((k) => k.toLowerCase()),
    };
  }
}

// Universal AI Knowledge Search Synthesizer
export async function synthesizeAiSearchAnswer(
  query: string,
  matchingDocs: Array<{
    documentId?: string;
    title: string;
    category: string;
    source?: string;
    summary: string;
    matchingExcerpt: string;
    institution?: string;
    academicSession?: string;
    reviewStatus?: string;
    lastVerifiedAt?: string;
    pageNumber?: number;
    citations?: CitationReference[];
    retrievalMethod?: RetrievalMethod;
  }>
): Promise<{
  text: string;
  source: string;
  hasOutdatedWarning: boolean;
  citations: CitationReference[];
  retrievalMethod: RetrievalMethod;
}> {
  if (matchingDocs.length === 0) {
    return {
      text: `No matching records were found for "${query}" in your university's knowledge base. We cannot verify this policy or location without an official source — please check with your university registry or Help Desk.`,
      source: 'Offline mode (Unverified Query Guard)',
      hasOutdatedWarning: false,
      citations: [],
      retrievalMethod: 'none',
    };
  }

  const hasOutdatedWarning = matchingDocs.some(
    (d) => d.reviewStatus === 'Outdated' || d.reviewStatus === 'Needs Review'
  );

  const citations: CitationReference[] = matchingDocs.flatMap((d) =>
    d.citations && d.citations.length > 0
      ? d.citations
      : [
          {
            documentId: d.documentId || d.title,
            title: d.title,
            source: d.source || d.institution || 'University Knowledge Base',
            institution: d.institution,
            academicSession: d.academicSession,
            reviewStatus: (d.reviewStatus as CitationReference['reviewStatus']) || 'Verified',
            pageNumber: d.pageNumber,
            excerpt: d.matchingExcerpt,
            updatedAt: d.lastVerifiedAt || new Date().toISOString(),
            score: 1,
          },
        ]
  );

  const retrievalMethod: RetrievalMethod =
    matchingDocs.find((d) => d.retrievalMethod && d.retrievalMethod !== 'none')?.retrievalMethod || 'lexical-bm25';

  const contextText = matchingDocs
    .slice(0, 3)
    .map(
      (d, i) =>
        `Source ${i + 1} (${d.title} | ${d.institution || 'University'} | Session: ${
          d.academicSession || 'Current'
        } | Status: ${d.reviewStatus || 'Verified'}${d.pageNumber ? ` | Page ${d.pageNumber}` : ''} | Verified: ${
          d.lastVerifiedAt || 'N/A'
        }):\n${d.matchingExcerpt}\nSummary: ${d.summary}`
    )
    .join('\n\n');

  const prompt = `A university user asks: "${query}"

Answer STRICTLY from the verified/indexed university knowledge base snippets below. Cite the exact document titles and page numbers when applicable. If any snippet has Status "Outdated" or "Needs Review", explicitly warn the student to confirm current details with their university administration. Do not invent facts outside the snippets.

Knowledge Base Sources:
${contextText}`;

  const res = await askAi(prompt, 'You are a grounded University Campus Assistant.', false);
  return {
    text: res.text,
    source: res.source,
    hasOutdatedWarning,
    citations,
    retrievalMethod,
  };
}
