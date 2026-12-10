import type { AiGenerationResponse, AiHealthReport } from '../../types';
import type { AiProviderAdapter, AiProviderRequest } from './types';
import { postBackendGenerate } from './ollamaProvider';

export const cloudProvider: AiProviderAdapter = {
  id: 'gemini',
  label: 'External Gemini Cloud API (Opt-In)',
  canHandle(request: AiProviderRequest, health?: AiHealthReport): boolean {
    if (request.config.localOnly || health?.localOnlyEnforced) return false;
    if (!request.externalAiConsent) return false;
    if (health && !health.externalAvailable) return false;
    return true;
  },
  async generate(request: AiProviderRequest): Promise<AiGenerationResponse> {
    if (request.config.localOnly) {
      return {
        text: 'Cloud provider blocked because LOCAL_ONLY privacy mode is enabled.',
        source: 'LOCAL_ONLY Privacy Guard',
        sourceType: 'unavailable',
        status: 'Offline mode',
        isSimulatedFallback: false,
        error: 'Cloud inference disabled by LOCAL_ONLY setting.',
      };
    }
    return postBackendGenerate(request, 'gemini');
  },
};
