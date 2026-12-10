# System Architecture

Campus Ecosystem combines a reusable local AI core (`@campus-ecosystem/ai-core`), an Express REST backend, a React 19 Progressive Web App client with IndexedDB v6 persistence, a hardened Python GGUF server, and a read-only Model Context Protocol (MCP) agent server.

---

## 1. Repository & Package Layout

- `packages/campus-ai-core/` — Framework-agnostic TypeScript core library:
  - `src/types.ts`: 8-state `AiEngineState`, `CitationReference`, `DocumentChunk`, `RetrievalResult`, `InstitutionConfig`.
  - `src/security/urlValidator.ts`: SSRF endpoint validator (`validateInferenceEndpoint`).
  - `src/rag/chunker.ts`: Text sanitization, deterministic content fingerprinting, and page/section-aware overlapping chunker.
  - `src/rag/retriever.ts`: BM25 + optional local Ollama cosine embedding hybrid retriever.
  - `src/institution/config.ts`: Multi-institution configuration template helpers.
- `server/` — Express REST API (`app.ts`), `scrypt`/HMAC auth (`auth.ts`), atomic JSON tenant persistence (`store.ts`), and truthful AI + RAG dispatcher (`ai.ts`).
- `src/agent/` — Read-only MCP Server (`server.ts`, `index.ts`, and 5 modular tools in `tools/`).
- `src/services/ai/` — Modular frontend AI provider registry (`healthCheck.ts`, `ollamaProvider.ts`, `pythonLocalProvider.ts`, `cloudProvider.ts`, `fallbackProvider.ts`, `providerRegistry.ts`).
- `src/utils/documentExtractor.ts` — Client-side PDF (`pdfjs-dist`), DOCX (`mammoth`), TXT/MD/CSV/JSON extraction.
- `src/services/db.ts` — IndexedDB v6 (`CampusEcosystemDB`) including `knowledgeChunks` and offline `syncQueue`.
- `local_gemma_server.py` — Hardened local Python GGUF inference server (`ThreadingHTTPServer`).

---

## 2. AI Routing & 8-State Honesty Model

1. **Strict `LOCAL_ONLY` Gate**: If `LOCAL_ONLY=true` or client `localOnlyMode` is enabled, external cloud providers (`Gemini`) are completely blocked before any network call.
2. **Health Probe (`probeAiHealth`)**: Queries Python GGUF (`GET /api/health`) and Ollama (`GET /api/tags`) over SSRF-validated loopback or allowlisted URLs and resolves one of:
   - `Connected and model loaded`
   - `Connected but no model installed`
   - `Model downloading or loading`
   - `Model unavailable`
   - `Inference failed`
   - `Offline mode`
   - `Cloud provider connected` (only when `externalAiConsent === true` and `LOCAL_ONLY` is off)
   - `Simulated demonstration mode`
3. **Deterministic Fallback**: When no live model is active, institutional Q&A runs BM25 retrieval against verified tenant records and labels outputs explicitly as offline/deterministic rather than model-generated.

---

## 3. Multi-University Tenant Isolation

Every institutional record (`CampusLocation`, `KnowledgeDocument`, `Announcement`, `ComplaintTicket`, `CampusEvent`, `MarketplaceListing`, `HelpDeskRequest`) carries `universityId`. Server routes derive tenant scope from the authenticated user's `universityId` for non-admins, preventing cross-university data access.
