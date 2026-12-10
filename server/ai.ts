import { GoogleGenAI } from '@google/genai';
import {
  chunkDocumentText,
  parseAllowedHostsEnv,
  retrieveGroundedChunks,
  validateInferenceEndpoint,
  type AiEngineState,
  type AiGenerationResponse,
  type AiHealthReport,
  type DocumentChunk,
  type RetrievalResult,
} from '../packages/campus-ai-core/src/index.ts';
import type { KnowledgeDocument } from '../src/types';

export type { AiHealthReport };

let geminiClient: GoogleGenAI | null = null;
let lastGeminiKey: string | undefined;

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  if (!geminiClient || lastGeminiKey !== key) {
    lastGeminiKey = key;
    geminiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return geminiClient;
}

export function isLocalOnlyEnforced(override?: boolean): boolean {
  if (process.env.LOCAL_ONLY === 'true') return true;
  return Boolean(override);
}

export function resolveSafeInferenceUrl(
  rawUrl: string | undefined,
  fallbackUrl: string
): { ok: boolean; url: string; error?: string } {
  const candidate = (rawUrl || fallbackUrl).trim();
  const allowedHosts = parseAllowedHostsEnv(process.env.ALLOWED_INFERENCE_HOSTS);
  const check = validateInferenceEndpoint(candidate, { allowedHosts });
  if (!check.valid || !check.normalizedUrl) {
    return {
      ok: false,
      url: fallbackUrl,
      error: check.reason || 'Disallowed inference endpoint.',
    };
  }
  return { ok: true, url: check.normalizedUrl };
}

export async function generateLocalEmbeddings(params: {
  text: string;
  ollamaUrl?: string;
  embeddingModel?: string;
}): Promise<number[] | null> {
  const defaultOllama = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
  const safeOllama = resolveSafeInferenceUrl(params.ollamaUrl, defaultOllama);
  if (!safeOllama.ok) return null;

  const embedModel = params.embeddingModel || process.env.OLLAMA_EMBED_MODEL || 'nomic-embed-text';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${safeOllama.url}/api/embeddings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: embedModel, prompt: params.text.slice(0, 4000) }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data?.embedding) && data.embedding.length > 0) {
      return data.embedding.map(Number);
    }
    return null;
  } catch {
    return null;
  }
}

export async function runGroundedKnowledgeQuery(params: {
  query: string;
  documents: KnowledgeDocument[];
  ollamaUrl?: string;
  embeddingModel?: string;
  topK?: number;
}): Promise<RetrievalResult> {
  const chunks: DocumentChunk[] = [];
  for (const doc of params.documents) {
    const docChunks = chunkDocumentText(doc.content, {
      documentId: doc.id,
      universityId: doc.universityId,
      title: doc.title,
      source: doc.source,
      institution: doc.institution,
      academicSession: doc.academicSession,
      reviewStatus: doc.reviewStatus,
      updatedAt: doc.updatedAt,
    });
    chunks.push(...docChunks);
  }

  let queryEmbedding: number[] | null = null;
  if (params.ollamaUrl || process.env.OLLAMA_EMBED_MODEL) {
    queryEmbedding = await generateLocalEmbeddings({
      text: params.query,
      ollamaUrl: params.ollamaUrl,
      embeddingModel: params.embeddingModel,
    });
  }

  return retrieveGroundedChunks(params.query, chunks, {
    topK: params.topK ?? 4,
    queryEmbedding,
  });
}

export async function probeAiHealth(options?: {
  ollamaUrl?: string;
  localGemmaUrl?: string;
  externalAiConsent?: boolean;
  localOnly?: boolean;
}): Promise<AiHealthReport> {
  const defaultOllama = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
  const defaultGemma = process.env.LOCAL_GEMMA_URL || 'http://localhost:8000';

  const safeOllama = resolveSafeInferenceUrl(options?.ollamaUrl, defaultOllama);
  const safeGemma = resolveSafeInferenceUrl(options?.localGemmaUrl, defaultGemma);
  const localOnlyEnforced = isLocalOnlyEnforced(options?.localOnly);
  const checkedAt = new Date().toISOString();

  const localPython: AiHealthReport['localPython'] = {
    reachable: false,
    modelLoaded: false,
    modelLoading: false,
    modelName: null,
  };

  if (!safeGemma.ok) {
    localPython.error = safeGemma.error;
  } else {
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 1500);
      const pyRes = await fetch(`${safeGemma.url}/api/health`, { signal: controller.signal });
      clearTimeout(t);
      if (pyRes.ok) {
        const pyData = await pyRes.json();
        localPython.reachable = true;
        localPython.modelLoaded = Boolean(pyData.model_loaded);
        localPython.modelLoading = Boolean(pyData.model_loading || pyData.inference_mode === 'loading');
        localPython.modelName = pyData.model_name || null;
        localPython.inferenceMode = pyData.inference_mode;
        localPython.error = pyData.error || undefined;
      } else {
        localPython.error = `HTTP ${pyRes.status}`;
      }
    } catch (err: any) {
      localPython.error = err?.name === 'AbortError' ? 'Timed out checking local Python server' : 'Not running';
    }
  }

  const ollama: AiHealthReport['ollama'] = {
    reachable: false,
    url: safeOllama.url,
    models: [],
  };

  const models: AiHealthReport['models'] = [];

  if (!safeOllama.ok) {
    ollama.error = safeOllama.error;
  } else {
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 1500);
      const olRes = await fetch(`${safeOllama.url}/api/tags`, { signal: controller.signal });
      clearTimeout(t);
      if (olRes.ok) {
        const olData = await olRes.json();
        ollama.reachable = true;
        const rawModels = Array.isArray(olData.models) ? olData.models : [];
        ollama.models = rawModels.map((m: any) => String(m.name));
        for (const m of rawModels) {
          models.push({
            name: String(m.name),
            engine: 'ollama',
            sizeBytes: typeof m.size === 'number' ? m.size : undefined,
            modifiedAt: typeof m.modified_at === 'string' ? m.modified_at : undefined,
          });
        }
      } else {
        ollama.error = `HTTP ${olRes.status}`;
      }
    } catch (err: any) {
      ollama.error = err?.name === 'AbortError' ? 'Timed out checking Ollama' : 'Not reachable';
    }
  }

  if (localPython.modelLoaded && localPython.modelName) {
    models.unshift({ name: localPython.modelName, engine: 'local_python' });
  }

  const geminiConfigured = Boolean(getGeminiClient());
  if (geminiConfigured && !localOnlyEnforced) {
    models.push({ name: 'gemini-4-hydrogen', engine: 'gemini' });
  }

  const localOnline = localPython.modelLoaded || (ollama.reachable && ollama.models.length > 0);
  const cloudReady = geminiConfigured && !localOnlyEnforced && Boolean(options?.externalAiConsent);

  let status: AiEngineState = 'Offline mode';
  let provider = 'Offline Knowledge Base (No Local LLM Running)';
  let activeModel: string | null = null;

  if (localPython.modelLoading) {
    status = 'Model downloading or loading';
    provider = 'Python Local GGUF Server (Initializing Model)';
    activeModel = localPython.modelName;
  } else if (localPython.modelLoaded && localPython.modelName) {
    status = 'Connected and model loaded';
    provider = 'Python Local GGUF Server';
    activeModel = localPython.modelName;
  } else if (ollama.reachable && ollama.models.length > 0) {
    status = 'Connected and model loaded';
    provider = 'Ollama Local Engine';
    activeModel = ollama.models[0];
  } else if (localPython.reachable || ollama.reachable) {
    status = 'Connected but no model installed';
    provider = ollama.reachable
      ? 'Ollama Connected (No Models Installed — run ollama pull gemma4)'
      : 'Python Server Connected (No .gguf Model in ./models/)';
    activeModel = null;
  } else if (cloudReady) {
    status = 'Cloud provider connected';
    provider = 'Gemini Cloud API (Explicit Consent Active)';
    activeModel = 'gemini-4-hydrogen';
  } else if (
    localPython.error?.includes('Timed out') ||
    ollama.error?.includes('Timed out')
  ) {
    status = 'Model unavailable';
    provider = 'Local AI Endpoint Timed Out — Offline Knowledge Active';
    activeModel = null;
  } else {
    status = 'Offline mode';
    provider = localOnlyEnforced
      ? 'LOCAL_ONLY Privacy Mode • Offline Knowledge Base'
      : 'Offline Knowledge Base (No Local LLM Running)';
    activeModel = null;
  }

  return {
    online: localOnline || cloudReady,
    localOnline,
    externalAvailable: geminiConfigured && !localOnlyEnforced,
    localOnlyEnforced,
    status,
    provider,
    activeModel,
    models,
    localPython,
    ollama,
    gemini: {
      configured: geminiConfigured,
      blockedByLocalOnly: localOnlyEnforced,
      model: 'gemini-4-hydrogen',
    },
    checkedAt,
  };
}

export async function generateAiCompletion(params: {
  prompt: string;
  systemInstruction?: string;
  preferredProvider?: 'local_python' | 'ollama' | 'gemini' | 'offline';
  ollamaUrl?: string;
  localGemmaUrl?: string;
  model?: string;
  jsonMode?: boolean;
  externalAiConsent?: boolean;
  localOnly?: boolean;
  knowledgeContext?: KnowledgeDocument[];
}): Promise<AiGenerationResponse> {
  const startedAt = Date.now();
  const {
    prompt,
    systemInstruction,
    preferredProvider = 'ollama',
    model = 'gemma4',
    jsonMode = false,
    externalAiConsent = false,
    localOnly = false,
    knowledgeContext = [],
  } = params;

  const localOnlyEnforced = isLocalOnlyEnforced(localOnly);
  const defaultOllama = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
  const defaultGemma = process.env.LOCAL_GEMMA_URL || 'http://localhost:8000';

  const safeOllama = resolveSafeInferenceUrl(params.ollamaUrl, defaultOllama);
  const safeGemma = resolveSafeInferenceUrl(params.localGemmaUrl, defaultGemma);

  // Reject unsafe SSRF URLs explicitly if user supplied a custom invalid endpoint
  if (params.ollamaUrl && !safeOllama.ok) {
    return {
      text: `Blocked unsafe Ollama endpoint: ${safeOllama.error}`,
      source: 'Endpoint Security Guard',
      sourceType: 'unavailable',
      status: 'Model unavailable',
      isSimulatedFallback: false,
      latencyMs: Date.now() - startedAt,
      error: safeOllama.error,
    };
  }
  if (params.localGemmaUrl && !safeGemma.ok) {
    return {
      text: `Blocked unsafe Local GGUF endpoint: ${safeGemma.error}`,
      source: 'Endpoint Security Guard',
      sourceType: 'unavailable',
      status: 'Model unavailable',
      isSimulatedFallback: false,
      latencyMs: Date.now() - startedAt,
      error: safeGemma.error,
    };
  }

  const retrieval = await runGroundedKnowledgeQuery({
    query: prompt,
    documents: knowledgeContext,
    ollamaUrl: safeOllama.ok ? safeOllama.url : undefined,
    topK: 3,
  });

  if (preferredProvider === 'offline') {
    return buildKnowledgeModeResponse(
      prompt,
      jsonMode,
      knowledgeContext,
      retrieval,
      'Offline mode selected by user.',
      Date.now() - startedAt
    );
  }

  const health = await probeAiHealth({
    ollamaUrl: safeOllama.url,
    localGemmaUrl: safeGemma.url,
    externalAiConsent,
    localOnly: localOnlyEnforced,
  });

  let lastInferenceError: string | undefined;

  // 1. Try Python GGUF server ONLY if health verified a real model is loaded
  if (
    (preferredProvider === 'local_python' || preferredProvider === 'ollama') &&
    health.localPython.modelLoaded &&
    safeGemma.ok
  ) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      const pyRes = await fetch(`${safeGemma.url}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, systemInstruction, jsonMode, model }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (pyRes.ok) {
        const data = await pyRes.json();
        const text = typeof data?.text === 'string' ? data.text : typeof data?.response === 'string' ? data.response : '';
        if (text.trim()) {
          return {
            text,
            source: data.source || `Python Local GGUF (${health.localPython.modelName})`,
            sourceType: 'local-llm',
            status: 'Connected and model loaded',
            isSimulatedFallback: false,
            modelUsed: health.localPython.modelName,
            latencyMs: Date.now() - startedAt,
            citations: retrieval.citations,
            retrievalMethod: retrieval.retrievalMethod,
          };
        }
        lastInferenceError = 'Local Python GGUF server returned an empty response.';
      } else {
        lastInferenceError = `Local Python GGUF HTTP ${pyRes.status}`;
      }
    } catch (err: any) {
      lastInferenceError = err?.name === 'AbortError' ? 'Local Python GGUF timed out.' : 'Local Python GGUF inference failed.';
    }
  }

  // 2. Try Ollama ONLY if Ollama is reachable with at least one pulled model
  if (
    (preferredProvider === 'ollama' || preferredProvider === 'local_python') &&
    health.ollama.reachable &&
    health.ollama.models.length > 0 &&
    safeOllama.ok
  ) {
    const exactMatch = health.ollama.models.find((m) => m.toLowerCase() === model.toLowerCase());
    const partialMatch = health.ollama.models.find((m) => m.toLowerCase().includes(model.toLowerCase()));
    const selectedOllamaModel = exactMatch || partialMatch || health.ollama.models[0];

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      const olRes = await fetch(`${safeOllama.url}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: selectedOllamaModel,
          prompt: systemInstruction ? `[System: ${systemInstruction}]\n\n${prompt}` : prompt,
          stream: false,
          format: jsonMode ? 'json' : undefined,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (olRes.ok) {
        const data = await olRes.json();
        if (typeof data?.response === 'string' && data.response.trim()) {
          return {
            text: data.response,
            source: `Ollama (${selectedOllamaModel})`,
            sourceType: 'local-llm',
            status: 'Connected and model loaded',
            isSimulatedFallback: false,
            modelUsed: selectedOllamaModel,
            latencyMs: Date.now() - startedAt,
            citations: retrieval.citations,
            retrievalMethod: retrieval.retrievalMethod,
          };
        }
        lastInferenceError = `Ollama (${selectedOllamaModel}) returned malformed or empty output.`;
      } else {
        lastInferenceError = `Ollama HTTP ${olRes.status}`;
      }
    } catch (err: any) {
      lastInferenceError = err?.name === 'AbortError' ? 'Ollama inference timed out.' : 'Ollama inference request failed.';
    }
  }

  // 3. External Gemini API ONLY when NOT LOCAL_ONLY and user explicitly consented
  const gemini = getGeminiClient();
  if (gemini && (preferredProvider === 'gemini' || externalAiConsent)) {
    if (localOnlyEnforced) {
      return {
        text: 'External cloud AI is strictly blocked because LOCAL_ONLY mode is enforced. Start Ollama or your Python GGUF server for local inference.',
        source: 'LOCAL_ONLY Privacy Guard',
        sourceType: 'unavailable',
        status: 'Offline mode',
        isSimulatedFallback: false,
        latencyMs: Date.now() - startedAt,
        citations: retrieval.citations,
        retrievalMethod: retrieval.retrievalMethod,
        error: 'Cloud inference blocked by LOCAL_ONLY=true policy.',
      };
    }

    if (!externalAiConsent) {
      return {
        text: 'External cloud AI was blocked because External AI Consent is turned off in your Privacy Settings. Enable consent to use Gemini, or start your local Ollama/Python model.',
        source: 'Privacy Guard (Consent Required)',
        sourceType: 'unavailable',
        status: 'Model unavailable',
        isSimulatedFallback: false,
        latencyMs: Date.now() - startedAt,
        citations: retrieval.citations,
        retrievalMethod: retrieval.retrievalMethod,
        error: 'External AI consent is disabled.',
      };
    }

    try {
      const response = await gemini.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            systemInstruction ||
            'You are Campus Ecosystem AI Assistant. Answer accurately from verified university context when provided, flag outdated documents, and state clearly if information cannot be verified.',
          responseMimeType: jsonMode ? 'application/json' : 'text/plain',
        },
      });
      return {
        text: response.text || '',
        source: 'External Gemini API (gemini-4-hydrogen)',
        sourceType: 'external-llm',
        status: 'Cloud provider connected',
        isSimulatedFallback: false,
        modelUsed: 'gemini-4-hydrogen',
        latencyMs: Date.now() - startedAt,
        citations: retrieval.citations,
        retrievalMethod: retrieval.retrievalMethod,
      };
    } catch (err: any) {
      return {
        text: `Cloud inference failed (${err?.message || 'Service unavailable'}). Using offline knowledge records instead.`,
        source: 'Inference failed',
        sourceType: 'unavailable',
        status: 'Inference failed',
        isSimulatedFallback: false,
        latencyMs: Date.now() - startedAt,
        citations: retrieval.citations,
        retrievalMethod: retrieval.retrievalMethod,
        error: err?.message || 'Gemini API call failed',
      };
    }
  }

  // If a local engine was reachable/attempted and errored, report Inference failed honestly
  if (lastInferenceError) {
    return buildKnowledgeModeResponse(
      prompt,
      jsonMode,
      knowledgeContext,
      retrieval,
      lastInferenceError,
      Date.now() - startedAt,
      'Inference failed'
    );
  }

  const fallbackReason =
    health.status === 'Connected but no model installed'
      ? 'Local runtime is running, but no model is installed yet (pull a model in Ollama or place a .gguf file in ./models/).'
      : 'No live local LLM (Ollama / Python GGUF) is currently running and external AI consent is disabled.';

  return buildKnowledgeModeResponse(
    prompt,
    jsonMode,
    knowledgeContext,
    retrieval,
    fallbackReason,
    Date.now() - startedAt,
    health.status === 'Connected but no model installed' ? 'Connected but no model installed' : 'Simulated demonstration mode'
  );
}

function buildKnowledgeModeResponse(
  prompt: string,
  jsonMode: boolean,
  knowledgeContext: KnowledgeDocument[],
  retrieval: RetrievalResult,
  reason: string,
  latencyMs: number,
  explicitStatus?: AiEngineState
): AiGenerationResponse {
  const lower = prompt.toLowerCase();

  if (jsonMode) {
    if (lower.includes('quiz') || lower.includes('lecture')) {
      return {
        text: JSON.stringify(
          {
            summary:
              'Simulated demonstration mode generated a structured study outline from your uploaded text because no live local LLM is currently active.',
            difficulty: lower.length > 1200 ? 'Hard' : lower.length > 500 ? 'Medium' : 'Easy',
            keyConcepts: [
              'Core Definitions Extracted Locally',
              'Primary Principles & Methodologies',
              'Review Checkpoints (Connect Ollama or local GGUF for full LLM quizzes)',
            ],
            quizzes: [
              {
                id: 'offline-q1',
                question: 'Which statement accurately describes the AI processing mode used for this summary?',
                options: [
                  'Generated deterministically in Simulated demonstration mode because no local LLM was connected',
                  'Generated by a remote third-party model without consent',
                  'Requires continuous cloud streaming',
                  'Deletes local IndexedDB notes',
                ],
                correctAnswerIndex: 0,
                explanation:
                  'Simulated demonstration mode runs deterministically on your device without sending notes to external servers.',
              },
            ],
          },
          null,
          2
        ),
        source: 'Simulated demonstration mode (Deterministic Fallback)',
        sourceType: 'offline-knowledge',
        status: explicitStatus || 'Simulated demonstration mode',
        isSimulatedFallback: true,
        modelUsed: null,
        latencyMs,
        citations: retrieval.citations,
        retrievalMethod: retrieval.retrievalMethod,
        error: reason,
      };
    }

    if (lower.includes('complaint') || lower.includes('urgency') || lower.includes('category')) {
      let category = 'Facilities';
      let urgency = 'Medium';
      if (lower.includes('leak') || lower.includes('water') || lower.includes('wire') || lower.includes('fire') || lower.includes('hazard')) {
        urgency = 'High';
      }
      if (lower.includes('wifi') || lower.includes('internet') || lower.includes('projector') || lower.includes('computer')) {
        category = 'IT & Tech';
      } else if (lower.includes('hostel') || lower.includes('room') || lower.includes('bed')) {
        category = 'Hostel Admin';
      } else if (lower.includes('trash') || lower.includes('sanitation') || lower.includes('waste')) {
        category = 'Sanitation';
      } else if (lower.includes('security') || lower.includes('theft') || lower.includes('gate')) {
        category = 'Security';
      }

      return {
        text: JSON.stringify(
          {
            category,
            urgency,
            suggestedDepartment: category === 'IT & Tech' ? 'Campus IT Support' : 'Estates & Facility Management',
            estimatedTurnaround: urgency === 'High' ? '2-6 hours' : '24-48 hours',
            actionPlan: `1. Logged under ${category} (${urgency} urgency via Offline Rule Classifier).\n2. Notify campus maintenance dispatch.\n3. Verify resolution on-site.`,
          },
          null,
          2
        ),
        source: 'Offline Rule Classifier (Deterministic)',
        sourceType: 'offline-knowledge',
        status: explicitStatus || 'Offline mode',
        isSimulatedFallback: true,
        modelUsed: null,
        latencyMs,
        error: reason,
      };
    }

    if (lower.includes('analyze the imported university document')) {
      return {
        text: JSON.stringify({
          summary: 'Document indexed locally using Offline Keyword Extractor. Connect Ollama or Python GGUF for full LLM summarization.',
          category: 'Academic PDFs',
          keyTerms: ['university document', 'offline indexed', 'campus record'],
        }),
        source: 'Offline Keyword Extractor (Deterministic)',
        sourceType: 'offline-knowledge',
        status: explicitStatus || 'Offline mode',
        isSimulatedFallback: true,
        modelUsed: null,
        latencyMs,
        error: reason,
      };
    }
  }

  // Grounded knowledge search answer with explicit citations
  if (retrieval.hasCoverage && retrieval.citations.length > 0) {
    const snippets = retrieval.citations.map((c) => {
      const outdatedWarn =
        c.reviewStatus === 'Outdated'
          ? ' [WARNING: Marked OUTDATED — verify with your university registry]'
          : c.reviewStatus === 'Needs Review'
          ? ' [Notice: Marked Needs Review]'
          : '';
      const pageLabel = c.pageNumber ? ` • Page ${c.pageNumber}` : '';
      const sectionLabel = c.section ? ` • Section: ${c.section}` : '';
      return `• ${c.title} (${c.source}${pageLabel}${sectionLabel})${outdatedWarn}\n  Excerpt: ${c.excerpt}`;
    });

    return {
      text: `[Offline mode — ${retrieval.retrievalMethod} grounded search]\nVerified matches from your university knowledge base:\n\n${snippets.join('\n\n')}`,
      source: `Offline mode (${retrieval.retrievalMethod})`,
      sourceType: 'offline-knowledge',
      status: 'Offline mode',
      isSimulatedFallback: false,
      modelUsed: null,
      latencyMs,
      citations: retrieval.citations,
      retrievalMethod: retrieval.retrievalMethod,
      error: reason,
    };
  }

  if (knowledgeContext.length > 0) {
    const snippets = knowledgeContext.slice(0, 3).map((d) => {
      const outdatedWarn =
        d.reviewStatus === 'Outdated'
          ? ' [WARNING: Marked OUTDATED — verify with your university registry]'
          : d.reviewStatus === 'Needs Review'
          ? ' [Notice: Marked Needs Review]'
          : '';
      return `• ${d.title} (${d.institution}, Session ${d.academicSession}, v${d.version})${outdatedWarn}\n  Summary: ${d.summary}`;
    });

    return {
      text: `[Offline mode — Local LLM offline]\nVerified matches from your university knowledge base:\n\n${snippets.join('\n\n')}`,
      source: 'Offline mode (Verified University Records)',
      sourceType: 'offline-knowledge',
      status: 'Offline mode',
      isSimulatedFallback: false,
      modelUsed: null,
      latencyMs,
      citations: retrieval.citations,
      retrievalMethod: retrieval.retrievalMethod,
      error: reason,
    };
  }

  return {
    text: `[Offline mode — No AI Model Active]\n${reason} No unverified facts were generated. Start Ollama or local_gemma_server.py, or enable External AI Consent if LOCAL_ONLY is disabled.`,
    source: 'Offline mode (No Model Loaded)',
    sourceType: 'unavailable',
    status: explicitStatus || 'Model unavailable',
    isSimulatedFallback: true,
    modelUsed: null,
    latencyMs,
    citations: [],
    retrievalMethod: 'none',
    error: reason,
  };
}
