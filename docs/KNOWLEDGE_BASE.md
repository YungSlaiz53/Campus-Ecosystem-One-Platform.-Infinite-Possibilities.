# Knowledge Base & Grounded RAG Pipeline

Campus Ecosystem uses a deterministic, local-first Retrieval-Augmented Generation (RAG) pipeline defined in `packages/campus-ai-core/` and persisted in browser IndexedDB (`CampusEcosystemDB` v6) and server tenant storage.

---

## 1. Offline Document Extraction (`src/utils/documentExtractor.ts`)

Documents uploaded in **Admin Knowledge Importer** or **Learn to Earn** are parsed strictly on the client without cloud uploads:

- **PDF (`.pdf`)**: Extracted page-by-page using `pdfjs-dist` (`legacy/build/pdf.mjs`), preserving `pageNumber` metadata and `pageCount`. Encrypted/password-protected PDFs and image-only scanned PDFs (0 extractable text pages) are explicitly rejected with actionable error messages rather than placeholder text.
- **Word OOXML (`.docx`)**: Extracted cleanly using `mammoth`. Legacy binary `.doc` files are explicitly rejected with guidance to export as `.docx` or `.pdf`.
- **Plain Text & Structured Formats (`.txt`, `.md`, `.csv`, `.json`)**: Decoded as UTF-8 and validated (malformed JSON raises an explicit syntax error).

---

## 2. Chunking & Duplicate Detection (`packages/campus-ai-core/src/rag/chunker.ts`)

1. **Sanitization**: Strips NUL bytes and collapses broken line spacing via `cleanExtractedText()`.
2. **Content Fingerprinting**: Computes a deterministic hash (`computeContentFingerprint()`) to detect duplicate uploads both in IndexedDB (`saveKnowledgeDoc`) and on `POST /api/knowledge` (`HTTP 409 Conflict`).
3. **Page & Section-Aware Chunking**: Splits long documents into overlapping chunks (~900 chars, ~160 chars overlap) aligned on paragraph/sentence boundaries, tagging each chunk with `pageNumber` and detected `section` headings.

---

## 3. Hybrid Retrieval & Honest Citations (`packages/campus-ai-core/src/rag/retriever.ts`)

- **Lexical BM25 (Always Available Offline)**: Scores chunks with small-corpus-safe IDF weighting, prefix stem matching, and title boosts.
- **Optional Local Embeddings**: When Ollama is running with an embedding model (e.g., `nomic-embed-text`), `POST /api/ai/embed` computes cosine similarity blended with BM25 and marks `retrievalMethod` honestly (`ollama-embeddings` vs `lexical-bm25`).
- **Provenance & Outdated Guards**: Every citation returns `documentId`, `title`, `source`, `pageNumber`, `section`, `reviewStatus` (`Verified`, `Needs Review`, `Outdated`), and `excerpt`. Queries with no matching chunks return `hasCoverage: false` and explicit non-coverage notices.
