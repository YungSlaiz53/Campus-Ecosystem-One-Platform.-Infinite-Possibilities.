# 12-Month Open-Source Roadmap (Spiral Grant Plan)

This roadmap outlines engineering milestones for scaling **Campus Ecosystem** from a verified pilot platform into a widely reusable, multi-institution open-source offline AI toolkit.

---

## Phase 1 (Months 1–3): Local Inference & Corpus Quality Hardening
- **Hardware Benchmarks on Target Campus Devices (`PENDING`)**: Profile `gemma4` and `Q4_K_M` GGUF throughput (`tokens/sec`, RAM footprint, thermal throttling) across 8 GB / 16 GB student laptops and departmental lab desktops.
- **Pre-Computed Persistent Embeddings**: Persist Ollama embedding vectors (`DocumentChunk.embedding`) inside server storage and IndexedDB during document import rather than computing query-only embeddings at search time.
- **Expanded Document Parsers & Optional Local OCR**: Evaluate lightweight offline OCR integration (e.g., local Tesseract CLI wrapper) for scanned university registry circulars.

## Phase 2 (Months 4–6): Reusable Core Extraction & Institution Packs
- **Standalone npm Package Publishing**: Publish `@campus-ecosystem/ai-core` independently with semantic versioning and strict zero-telemetry guarantees.
- **Community Institution Pack Schema**: Define a validated JSON/Markdown pack specification and CLI validator so universities can version-control verified handbooks, academic calendars, and surveyed GPS coordinates cleanly.
- **Coordinate Verification Workflow**: Add admin field-survey import tools to upgrade `campus-centroid` markers to `verified-coordinates`.

## Phase 3 (Months 7–9): Agent Interoperability & Offline Sync Resilience
- **MCP Client Compatibility Matrix**: Test `npm run mcp` against multiple open-source MCP clients and local agent runners, publishing verified configuration templates.
- **Conflict-Resilient Sync & Storage Adapters**: Add optional SQLite/PostgreSQL storage adapter alongside atomic JSON (`CampusStore`) for larger institutions (>5,000 concurrent students).
- **Multilingual Institutional Support**: Benchmark local Gemma retrieval and quiz/summary generation across regional languages used in campus communities.

## Phase 4 (Months 10–12): Pilot Evaluations & Sustainability
- **Multi-University Pilot Deployment**: Onboard additional partner institutions beyond the initial ABU Zaria pilot configuration, documenting onboarding time and student offline usage telemetry (strictly aggregate & opt-in).
- **Accessibility & Bandwidth Audit**: Conduct WCAG 2.1 AA audit and low-bandwidth bundle budget enforcement (<250 KB initial JS target).
- **Maintainer Playbook & Release v1.0**: Finalize automated release artifacts, security advisories, and contributor governance.
