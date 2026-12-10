import type { AiGenerationResponse } from '../../types';
import type { AiProviderAdapter, AiProviderRequest } from './types';

export const fallbackProvider: AiProviderAdapter = {
  id: 'offline',
  label: 'Simulated demonstration mode / Offline Knowledge Fallback',
  canHandle(): boolean {
    return true;
  },
  async generate(request: AiProviderRequest): Promise<AiGenerationResponse> {
    return {
      text: request.jsonMode
        ? JSON.stringify({
            summary:
              'Simulated demonstration mode: processed locally in your browser because neither a local AI server nor network backend was reachable.',
            keyConcepts: ['Offline Indexed Study', 'Local Deterministic Outline'],
            quizzes: [
              {
                id: 'offline-browser-q1',
                question: 'Where is your study progress stored while offline?',
                options: [
                  'Locally in IndexedDB on your device and synced when online',
                  'Discarded immediately',
                  'Only on third-party social platforms',
                  'In plaintext URL parameters',
                ],
                correctAnswerIndex: 0,
                explanation:
                  'Campus Ecosystem saves study records locally in IndexedDB and syncs updates when online.',
              },
            ],
          })
        : 'Offline mode: Your device is currently disconnected from the backend and no local LLM is running. Saved university documents and study notes remain accessible locally.',
      source: 'Simulated demonstration mode (Browser Offline Cache)',
      sourceType: 'offline-knowledge',
      status: 'Offline mode',
      isSimulatedFallback: true,
      modelUsed: null,
      citations: [],
      retrievalMethod: 'none',
      error: 'Backend or local AI endpoint unreachable',
    };
  },
};
