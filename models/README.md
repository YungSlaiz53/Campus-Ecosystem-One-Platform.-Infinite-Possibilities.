# Offline Model Weights Directory (`./models/`)

Place locally downloaded open-weight `.gguf` models inside this directory to run **Campus Ecosystem** 100% offline via `local_gemma_server.py`.

*(Model weights are `.gitignore`d by default so multi-gigabyte binaries are never committed to Git.)*

---

## Option 1: Local Python GGUF Server (`local_gemma_server.py`)

### 1. Recommended Open-Weight Quantization Tiers

| Hardware Profile | Recommended Quantization | Approximate RAM Needed | Notes |
|---|---|---|---|
| Low-RAM Campus Laptop (8 GB RAM) | `gemma-2-2b-it-Q4_K_M.gguf` or `gemma-4` 2B/E2B `Q4_K_M` | ~2.5 – 3.5 GB | Fastest CPU fallback |
| Standard Workstation (16 GB RAM) | `Q4_K_M` / `Q5_K_M` 4B–9B GGUF | ~5.5 – 8.0 GB | Best balance of speed and citation fidelity |
| Departmental Server (32+ GB RAM / GPU) | `Q6_K` / `Q8_0` | 10+ GB | Highest reasoning & JSON reliability |

Download verified GGUF weights from Hugging Face (`https://huggingface.co/models?search=gemma+gguf`) and verify the **SHA-256 checksum** provided by the publisher before moving the file into `./models/`.

### 2. Place the `.gguf` File Here

```
./models/
  └── gemma-4-it-Q4_K_M.gguf
```

### 3. Start the Local Python Inference Server

```bash
pip install llama-cpp-python
python3 local_gemma_server.py
```

By default, `local_gemma_server.py`:
- Binds strictly to `127.0.0.1:8000` (`LOCAL_GEMMA_HOST` / `LOCAL_GEMMA_PORT`).
- Uses `ThreadingHTTPServer`, 4096 context tokens (`LOCAL_GEMMA_CTX`), and explicit CORS origin allowlisting (`LOCAL_GEMMA_ALLOWED_ORIGINS`).
- Reports explicit lifecycle states (`loading`, `loaded`, `no_model_loaded`, `load_failed`) on `GET /api/health`.

---

## Option 2: Ollama (Recommended Multi-Model Engine)

```bash
ollama serve
ollama pull gemma4
# Optional local embedding model for hybrid semantic RAG:
ollama pull nomic-embed-text
```

Once running on `http://localhost:11434`, open **AI Engine Status** in Campus Ecosystem to switch among installed Ollama model tags or enforce strict `LOCAL_ONLY` mode.
