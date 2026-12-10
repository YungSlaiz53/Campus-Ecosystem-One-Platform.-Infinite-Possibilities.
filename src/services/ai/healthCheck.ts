import type { AiConfig, AiHealthReport } from '../../types';
import { getAuthToken } from '../apiClient';

export async function probeServerAiHealth(config: AiConfig): Promise<AiHealthReport> {
  const token = getAuthToken();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;

  const query = new URLSearchParams({
    url: config.ollamaUrl || 'http://localhost:11434',
    localUrl: config.localGemmaUrl || 'http://localhost:8000',
    consent: config.externalAiConsent ? 'true' : 'false',
    localOnly: config.localOnly ? 'true' : 'false',
  });

  const res = await fetch(`/api/ai/health?${query.toString()}`, { headers });
  if (!res.ok) {
    throw new Error(`Health check failed with HTTP ${res.status}`);
  }
  return (await res.json()) as AiHealthReport;
}
