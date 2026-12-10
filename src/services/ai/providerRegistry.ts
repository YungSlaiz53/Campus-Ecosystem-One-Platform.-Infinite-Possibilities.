import type { AiGenerationResponse } from '../../types';
import { ollamaProvider } from './ollamaProvider';
import { pythonLocalProvider } from './pythonLocalProvider';
import { cloudProvider } from './cloudProvider';
import { fallbackProvider } from './fallbackProvider';
import type { AiProviderAdapter, AiProviderRequest } from './types';

const ORDERED_ADAPTERS: AiProviderAdapter[] = [
  pythonLocalProvider,
  ollamaProvider,
  cloudProvider,
  fallbackProvider,
];

export async function dispatchAiRequest(request: AiProviderRequest): Promise<AiGenerationResponse> {
  if (request.config.provider === 'offline') {
    try {
      // Allow server-side grounded knowledge search even in offline provider mode if server is reachable
      return await ollamaProvider.generate({
        ...request,
        config: { ...request.config, provider: 'offline' },
      });
    } catch {
      return fallbackProvider.generate(request);
    }
  }

  const preferred = ORDERED_ADAPTERS.find((a) => a.id === request.config.provider);
  if (preferred && preferred.id !== 'offline') {
    try {
      return await preferred.generate(request);
    } catch {
      // Fall through cleanly
    }
  }

  // Primary path routes through server /api/ai/generate, which performs full health + SSRF + LOCAL_ONLY arbitration
  try {
    return await ollamaProvider.generate(request);
  } catch {
    return fallbackProvider.generate(request);
  }
}
