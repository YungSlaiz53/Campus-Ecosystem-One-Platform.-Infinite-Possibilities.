import type { AiConfig, AiGenerationResponse, AiHealthReport } from '../../types';

export interface AiProviderRequest {
  prompt: string;
  systemInstruction?: string;
  jsonMode?: boolean;
  config: AiConfig;
  externalAiConsent: boolean;
  universityId: string;
  token?: string | null;
}

export interface AiProviderAdapter {
  id: 'local_python' | 'ollama' | 'gemini' | 'offline';
  label: string;
  canHandle(request: AiProviderRequest, health?: AiHealthReport): boolean;
  generate(request: AiProviderRequest): Promise<AiGenerationResponse>;
}
