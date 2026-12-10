# Contributing to Campus Ecosystem

Thank you for contributing to an open-source, privacy-first, offline-capable AI platform for universities and institutions worldwide.

## Development Workflow

1. Fork and clone the repository.
2. Install dependencies:
   ```bash
   npm install
   cp .env.example .env
   ```
3. Start the full-stack server on port `3000`:
   ```bash
   npm run dev
   ```

## Engineering & Truthfulness Standards

Every contribution must preserve these invariants:

1. **Honest AI Status**: Never claim simulated rule-based fallbacks or external cloud calls came from local Gemma/Ollama models. Use the 8-state `AiEngineState` model in `packages/campus-ai-core`.
2. **Real Document Extraction**: Never synthesize fake content when a PDF, DOCX, or binary fails to parse. Throw clear, actionable user-facing errors.
3. **No Fabricated Benchmarks or Telemetry**: Only report measured values in documentation and benchmarks; mark unmeasured hardware metrics `PENDING`.
4. **Strict Security Boundaries**:
   - Keep auth Bearer tokens strictly in JS memory (`src/services/apiClient.ts`).
   - Validate custom inference endpoints with `validateInferenceEndpoint`.
   - Keep private user/student records out of MCP agent tools (`src/agent/`).
   - Maintain multi-tenant scoping (`universityId`) across all API routes.
5. **Preserve Existing UI Identity**: Keep the dark Obsidian (`#0B0D11` / `#141821`) and Cyber Gold (`#F5C518`) visual theme and avoid blocking native dialogs (`window.alert` / `window.confirm` / `window.open`).

## Pre-PR Verification Checklist

```bash
npm run lint
npm test
npm run benchmark
npm run build
python3 -m py_compile local_gemma_server.py
```

All checks run automatically in `.github/workflows/ci.yml`.
