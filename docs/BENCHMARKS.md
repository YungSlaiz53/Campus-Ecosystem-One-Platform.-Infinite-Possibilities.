# Reproducible Benchmarks

Campus Ecosystem separates **verified deterministic software metrics** (measured directly by `benchmarks/run_benchmarks.ts`) from **hardware-dependent neural inference metrics** (marked `PENDING` unless a live local GGUF/Ollama runtime is active during execution).

---

## 1. Running the Benchmark Suite

```bash
npm run benchmark
# Optional machine-readable JSON output:
npx tsx benchmarks/run_benchmarks.ts --json
```

Dataset: `benchmarks/dataset.json` (`v1.0.0`, 5 multi-page institutional documents + 6 covered queries + 2 out-of-scope rejection queries).

---

## 2. Measured Results (Current Codebase Verification)

*Run via `npx tsx benchmarks/run_benchmarks.ts` on 2026-12-10 in Node.js v22:*

| Metric | Measured Value | Notes |
|---|---|---|
| Corpus Documents Indexed | `5 documents -> 8 chunks` | Page-aware overlapping chunks |
| Document Chunking Time | `1.41 ms` | Deterministic synchronous chunker |
| Retrieval Method | `lexical-bm25` | Zero-dependency offline retrieval |
| Covered Queries Top-3 Recall | `100% (6 / 6)` | Exact target handbook/policy document retrieved |
| Exact Page Citation Accuracy | `100% (6 / 6)` | Correct `pageNumber` attached to top citations |
| Mean Reciprocal Rank (MRR) | `1.000` | Target document ranked #1 across covered queries |
| Out-of-Scope Rejection Rate | `100% (2 / 2)` | Unrelated queries cleanly flagged `hasCoverage: false` |
| Average Retrieval Latency | `1.102 ms` | Over indexed institutional corpus |
| Process RSS / Heap Delta | `194.19 MB RSS` (`+4.1 MB heap`) | Measured around corpus indexing & query pass |

---

## 3. Local LLM Hardware Runtime Metrics (`PENDING`)

No live Ollama daemon or `.gguf` model binary is bundled in this repository container, so live neural inference metrics are explicitly left unmeasured (`PENDING`):

| Metric | Status | Target Measurement Environment |
|---|---|---|
| Local Model Inference Latency (`ms`) | `PENDING` | Target campus laptop/workstation running `gemma4` or `.gguf` |
| Generation Throughput (`tokens/sec`) | `PENDING` | Target campus hardware with Ollama / `llama-cpp-python` |
| Ollama Embedding Query Blending (`ollama-embeddings`) | `PENDING` | Target host with `ollama pull nomic-embed-text` active |

Contributors testing on target university hardware can run `npm run benchmark -- --json` with Ollama or `local_gemma_server.py` running and submit observed hardware tables alongside machine specs (CPU, RAM, quantization tier).
