import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsSearchUrl,
  calculateHaversineMeters,
  applyLocationPrecision,
} from '../src/utils/maps';
import { probeAiHealth, generateAiCompletion } from '../server/ai';

describe('Google Maps URL Helpers & 8-State Truthful AI Engine', () => {
  const originalGeminiKey = process.env.GEMINI_API_KEY;
  const originalLocalOnly = process.env.LOCAL_ONLY;

  after(() => {
    if (originalGeminiKey !== undefined) {
      process.env.GEMINI_API_KEY = originalGeminiKey;
    } else {
      delete process.env.GEMINI_API_KEY;
    }
    if (originalLocalOnly !== undefined) {
      process.env.LOCAL_ONLY = originalLocalOnly;
    } else {
      delete process.env.LOCAL_ONLY;
    }
  });

  it('constructs valid Google Maps directions and place search URLs', () => {
    const dirUrl = buildGoogleMapsDirectionsUrl({
      origin: { latitude: 11.1512, longitude: 7.6548 },
      destination: 'Kashim Ibrahim Library, ABU Zaria',
      travelMode: 'walking',
    });

    const parsedDir = new URL(dirUrl);
    assert.equal(parsedDir.origin, 'https://www.google.com');
    assert.equal(parsedDir.pathname, '/maps/dir/');
    assert.equal(parsedDir.searchParams.get('api'), '1');
    assert.equal(parsedDir.searchParams.get('origin'), '11.1512,7.6548');
    assert.equal(parsedDir.searchParams.get('destination'), 'Kashim Ibrahim Library, ABU Zaria');
    assert.equal(parsedDir.searchParams.get('travelmode'), 'walking');

    const searchUrl = buildGoogleMapsSearchUrl({ latitude: 11.1505, longitude: 7.6522 });
    const parsedSearch = new URL(searchUrl);
    assert.equal(parsedSearch.pathname, '/maps/search/');
    assert.equal(parsedSearch.searchParams.get('query'), '11.1505,7.6522');
  });

  it('computes accurate Haversine distances and coordinate precision rounding', () => {
    const meters = calculateHaversineMeters(
      { latitude: 11.1512, longitude: 7.6548 },
      { latitude: 11.1512, longitude: 7.6548 }
    );
    assert.equal(meters, 0);

    const walkDist = calculateHaversineMeters(
      { latitude: 11.1512, longitude: 7.6548 },
      { latitude: 11.1560, longitude: 7.6590 }
    );
    assert.ok(walkDist > 500 && walkDist < 900);

    const approx = applyLocationPrecision({ latitude: 11.151876, longitude: 7.654912 }, 'approximate');
    assert.equal(approx.latitude, 11.152);
    assert.equal(approx.longitude, 7.655);

    const precise = applyLocationPrecision({ latitude: 11.151876, longitude: 7.654912 }, 'precise');
    assert.equal(precise.latitude, 11.151876);
    assert.equal(precise.longitude, 7.654912);
  });

  it('reports Offline mode and grounded citations honestly when no local LLM or external key is active', async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.LOCAL_ONLY;
    const health = await probeAiHealth({
      ollamaUrl: 'http://127.0.0.1:59998',
      localGemmaUrl: 'http://127.0.0.1:59999',
      externalAiConsent: false,
    });

    assert.equal(health.localOnline, false);
    assert.equal(health.externalAvailable, false);
    assert.equal(health.status, 'Offline mode');
    assert.equal(health.activeModel, null);

    const completion = await generateAiCompletion({
      prompt: 'Where is the Senate Building?',
      ollamaUrl: 'http://127.0.0.1:59998',
      localGemmaUrl: 'http://127.0.0.1:59999',
      externalAiConsent: false,
      knowledgeContext: [
        {
          id: 'kb-test-1',
          universityId: 'univ-abu-zaria',
          institution: 'Ahmadu Bello University, Zaria',
          title: 'Senate Building Directory',
          category: 'Campus Maps',
          fileType: 'TEXT',
          content: 'Senate Building is located at Samaru Main Campus near the Main Gate Rotunda.',
          summary: 'Central administration hub at Samaru Main Campus.',
          keyTerms: ['senate'],
          source: 'ABU Registry',
          publishedAt: '2026-01-01',
          lastVerifiedAt: '2026-01-01',
          academicSession: '2025/2026',
          reviewStatus: 'Verified',
          version: '1.0',
          fileSize: '1 KB',
          uploadedAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
          indexingStatus: 'Indexed',
        },
      ],
    });

    assert.equal(completion.sourceType, 'offline-knowledge');
    assert.equal(completion.status, 'Offline mode');
    assert.ok(completion.text.includes('Senate Building Directory'));
    assert.ok(Array.isArray(completion.citations) && completion.citations.length > 0);
  });

  it('distinguishes Connected but no model installed from Connected and model loaded', async () => {
    const mockServer = http.createServer((req, res) => {
      res.setHeader('Content-Type', 'application/json');
      if (req.url === '/api/health') {
        res.end(
          JSON.stringify({
            model_loaded: false,
            model_loading: false,
            inference_mode: 'no_model_loaded',
            model_name: null,
            error: 'No .gguf model file found in ./models/',
          })
        );
        return;
      }
      if (req.url === '/api/tags') {
        res.end(JSON.stringify({ models: [] }));
        return;
      }
      res.statusCode = 404;
      res.end('{}');
    });

    await new Promise<void>((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
    const port = (mockServer.address() as AddressInfo).port;

    try {
      const health = await probeAiHealth({
        ollamaUrl: `http://127.0.0.1:${port}`,
        localGemmaUrl: `http://127.0.0.1:${port}`,
        externalAiConsent: false,
      });

      assert.equal(health.localPython.reachable, true);
      assert.equal(health.localPython.modelLoaded, false);
      assert.equal(health.ollama.reachable, true);
      assert.equal(health.ollama.models.length, 0);
      assert.equal(health.localOnline, false);
      assert.equal(health.status, 'Connected but no model installed');
    } finally {
      await new Promise<void>((resolve) => mockServer.close(() => resolve()));
    }
  });

  it('blocks external Gemini calls when externalAiConsent is false or LOCAL_ONLY=true', async () => {
    process.env.GEMINI_API_KEY = 'test-fake-key-for-consent-gate';
    delete process.env.LOCAL_ONLY;

    const healthNoConsent = await probeAiHealth({
      ollamaUrl: 'http://127.0.0.1:59998',
      localGemmaUrl: 'http://127.0.0.1:59999',
      externalAiConsent: false,
    });
    assert.equal(healthNoConsent.externalAvailable, true);
    assert.equal(healthNoConsent.online, false);
    assert.equal(healthNoConsent.activeModel, null);

    const blockedRes = await generateAiCompletion({
      prompt: 'Explain quantum computing',
      preferredProvider: 'gemini',
      ollamaUrl: 'http://127.0.0.1:59998',
      localGemmaUrl: 'http://127.0.0.1:59999',
      externalAiConsent: false,
    });
    assert.equal(blockedRes.sourceType, 'unavailable');
    assert.ok(blockedRes.error?.toLowerCase().includes('consent'));

    // Hard LOCAL_ONLY enforcement overrides even explicit consent
    const localOnlyBlocked = await generateAiCompletion({
      prompt: 'Explain quantum computing',
      preferredProvider: 'gemini',
      ollamaUrl: 'http://127.0.0.1:59998',
      localGemmaUrl: 'http://127.0.0.1:59999',
      externalAiConsent: true,
      localOnly: true,
    });
    assert.equal(localOnlyBlocked.sourceType, 'unavailable');
    assert.ok(localOnlyBlocked.error?.includes('LOCAL_ONLY'));
  });

  it('blocks disallowed non-loopback SSRF inference URLs', async () => {
    const ssrfRes = await generateAiCompletion({
      prompt: 'Hello',
      ollamaUrl: 'http://169.254.169.254/latest/meta-data',
      externalAiConsent: false,
    });
    assert.equal(ssrfRes.sourceType, 'unavailable');
    assert.equal(ssrfRes.status, 'Model unavailable');
    assert.ok(ssrfRes.text.includes('Blocked unsafe'));
  });
});
