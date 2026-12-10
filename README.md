# Campus Ecosystem — Offline-First Open-Source AI Platform for Higher Education

**Campus Ecosystem** is an open-source, privacy-first, offline-capable AI platform enabling universities and colleges to deploy local language models, search verified institutional handbooks with page-level citations, extract educational documents locally, and expose read-only campus tools over the Model Context Protocol (MCP) — without relying on continuous internet access or cloud AI providers.

Ahmadu Bello University, Zaria (`univ-abu-zaria`) is included as a configured pilot institution alongside generic multi-institution templates and an interactive onboarding wizard in the Admin Portal.

---

## Core Engineering Contributions

1. **Truthful 8-State Local AI Engine**:
   - Explicitly separates **Connected and model loaded**, **Connected but no model installed**, **Model downloading or loading**, **Model unavailable**, **Inference failed**, **Offline mode**, **Cloud provider connected**, and **Simulated demonstration mode**.
   - Never presents deterministic rule-based outputs or cloud completions as local Gemma inference.
   - Supports **Ollama** (model discovery, selection, local embeddings) and a hardened **Python GGUF Inference Server** (`local_gemma_server.py`), plus a strict `LOCAL_ONLY` network-egress lock.
2. **Offline Document Extraction & Grounded RAG (`@campus-ecosystem/ai-core`)**:
   - Client-side PDF (`pdfjs-dist`), DOCX (`mammoth`), UTF-8 text, CSV, and JSON parsing without uploading files to external clouds, rejecting scanned/encrypted/unsupported binaries honestly.
   - Page-aware and section-aware overlapping chunking with deterministic content fingerprints and duplicate-import detection.
   - Hybrid BM25 + optional local Ollama embedding retrieval producing document titles, provenance status (`Verified`, `Needs Review`, `Outdated`), sources, and page citations — plus explicit non-coverage reporting when no record matches.
3. **Standards-Based Read-Only MCP Agent Server (`src/agent/`)**:
   - Exposes 5 read-only, Zod-validated public campus knowledge tools (`search_campus_knowledge`, `get_academic_information`, `generate_practice_quiz`, `summarize_lecture_material`, `find_campus_facility`) over MCP `stdio` and HTTP JSON (`/api/mcp/tools`, `/api/mcp/call`).
   - Strictly excludes private student profiles, credentials, location sessions, and administrative mutation endpoints.
4. **Security & Privacy Hardening**:
   - In-memory Bearer session tokens only (zero `sessionStorage` / `localStorage` token persistence).
   - SSRF endpoint validation restricting inference URLs to loopback interfaces unless explicitly allowlisted via `ALLOWED_INFERENCE_HOSTS`.
   - `scrypt` salted password hashing, tenant isolation (`universityId`), explicit `externalAiConsent`, consent-gated two-way friend location sharing with automatic expiry, self-service JSON export, and permanent account deletion.
5. **Reproducible Benchmarks & Automated Verification**:
   - Versioned dataset and script (`benchmarks/run_benchmarks.ts`) separating verified software retrieval metrics from hardware-dependent LLM inference metrics marked `PENDING`.

---

## Architecture Summary

```
React 19 + Tailwind PWA Client (src/)
   ├── IndexedDB v6 (knowledgeBase, knowledgeChunks, lectureNotes, syncQueue)
   ├── Offline Parsers (pdfjs-dist + mammoth)
   └── Memory-Only Auth Client -> Express Backend (server/)
                                    ├── SSRF Guard + LOCAL_ONLY Policy (server/ai.ts)
                                    ├── Shared AI Core (@campus-ecosystem/ai-core)
                                    ├── Read-Only MCP Agent (src/agent/)
                                    └── Local Inference (Ollama :11434 / Python GGUF :8000)
```

---

## Quick Start

### 1. Install & Run Development Server

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:3000`. On first run, open the Admin Portal and complete **Claim Initial Administrator** to create the root admin account (no default admin password exists).

### 2. Run Offline Local AI (Optional but Recommended)

- **Ollama**:
  ```bash
  ollama serve
  ollama pull gemma4
  ```
- **Python GGUF Server**:
  Place a `.gguf` file in `./models/` (see [models/README.md](models/README.md)), then run:
  ```bash
  pip install llama-cpp-python
  python3 local_gemma_server.py
  ```

### 3. Verify, Benchmark, Build, or Run MCP Server

```bash
npm run lint        # TypeScript static verification
npm test            # Automated test suite (27 tests across 6 suites)
npm run benchmark   # Reproducible RAG & runtime benchmark report
npm run build       # Production Vite PWA + bundled Express server (dist/)
npm run mcp         # Start stdio Model Context Protocol agent server
```

---

## Documentation Index

- [System Architecture](docs/ARCHITECTURE.md)
- [Local AI Setup (Ollama & Python GGUF)](docs/LOCAL_AI_SETUP.md)
- [Privacy, Consent & Threat Model](docs/PRIVACY.md)
- [MCP Agent Integration](docs/AGENT_INTEGRATION.md)
- [Knowledge Base & Grounded RAG](docs/KNOWLEDGE_BASE.md)
- [Reproducible Benchmarks](docs/BENCHMARKS.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [REST API Reference](docs/API.md)
- [Data Model](docs/DATA_MODEL.md)
- [12-Month Grant Roadmap](docs/ROADMAP.md)
- [Security Policy](SECURITY.md)
- [Contributing Guidelines](CONTRIBUTING.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)

## License

MIT — see [LICENSE](LICENSE).
