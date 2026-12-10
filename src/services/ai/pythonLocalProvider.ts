import type { AiGenerationResponse, AiHealthReport } from '../../types';
import type { AiProviderAdapter, AiProviderRequest } from './types';
import { postBackendGenerate } from './ollamaProvider';

export const pythonLocalProvider: AiProviderAdapter = {
  id: 'local_python',
  label: 'Python Local GGUF Server',
  canHandle(request: AiProviderRequest, health?: AiHealthReport): boolean {
    if (request.config.provider === 'offline') return false;
    if (health) {
      return health.localPython.reachable && health.localPython.modelLoaded;
    }
    return request.config.provider === 'local_python';
  },
  async generate(request: AiProviderRequest): Promise<AiGenerationResponse> {
    return postBackendGenerate(request, 'local_python');
  },
};
