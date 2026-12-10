import type { AiGenerationResponse, AiHealthReport } from '../../types';
import type { AiProviderAdapter, AiProviderRequest } from './types';

async function postBackendGenerate(
  request: AiProviderRequest,
  preferredProvider: 'ollama' | 'local_python' | 'gemini' | 'offline'
): Promise<AiGenerationResponse> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (request.token) headers.Authorization = `Bearer ${request.token}`;

  const res = await fetch('/api/ai/generate', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      prompt: request.prompt,
      systemInstruction: request.systemInstruction,
      preferredProvider,
      ollamaUrl: request.config.ollamaUrl,
      localGemmaUrl: request.config.localGemmaUrl || 'http://localhost:8000',
      model: request.config.selectedModel || request.config.modelName || 'gemma4',
      jsonMode: Boolean(request.jsonMode),
      externalAiConsent: request.externalAiConsent,
      localOnly: Boolean(request.config.localOnly),
      universityId: request.universityId,
    }),
  });

  if (!res.ok) {
    throw new Error(`AI backend returned HTTP ${res.status}`);
  }
  return (await res.json()) as AiGenerationResponse;
}

export const ollamaProvider: AiProviderAdapter = {
  id: 'ollama',
  label: 'Ollama Local Engine',
  canHandle(request: AiProviderRequest, health?: AiHealthReport): boolean {
    if (request.config.provider === 'offline') return false;
    if (health) {
      return health.ollama.reachable && health.ollama.models.length > 0;
    }
    return request.config.provider === 'ollama';
  },
  async generate(request: AiProviderRequest): Promise<AiGenerationResponse> {
    return postBackendGenerate(request, 'ollama');
  },
};

export { postBackendGenerate };
