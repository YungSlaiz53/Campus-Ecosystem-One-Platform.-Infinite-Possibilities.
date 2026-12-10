# Local AI Setup Guide (Ollama & Python GGUF)

Campus Ecosystem runs offline-first on campus laptops, lab desktops, and local university servers using either **Ollama** or the bundled **Python GGUF Server** (`local_gemma_server.py`).

---

## 1. Environment Variables (`.env`)

Copy `.env.example` to `.env`:

```bash
LOCAL_ONLY=true
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_EMBED_MODEL=nomic-embed-text
LOCAL_GEMMA_URL=http://localhost:8000
LOCAL_GEMMA_HOST=127.0.0.1
LOCAL_GEMMA_PORT=8000
LOCAL_GEMMA_CTX=4096
LOCAL_GEMMA_MAX_TOKENS=1024
LOCAL_GEMMA_ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
ALLOWED_INFERENCE_HOSTS=
GEMINI_API_KEY=
```

- Set `LOCAL_ONLY=true` to guarantee zero outbound cloud LLM traffic regardless of client toggles.
- Leave `ALLOWED_INFERENCE_HOSTS` empty unless connecting to an approved campus LAN GPU node (e.g., `gpu-node.campus.local`).

---

## 2. Option A — Ollama (Multi-Model Local Runtime)

1. Install Ollama (`https://ollama.com`).
2. Pull a local open-weight model and optional embedding model:
   ```bash
   ollama serve
   ollama pull gemma4
   ollama pull nomic-embed-text
   ```
3. In Campus Ecosystem, open **AI Engine Status** (`Header` -> AI badge or Admin Portal):
   - Verify status shows **Connected and model loaded**.
   - Select your preferred installed model tag from the live dropdown.

If Ollama is running with zero pulled models, the UI honestly reports **Connected but no model installed**.

---

## 3. Option B — Local Python GGUF Server (`local_gemma_server.py`)

1. Place a verified `.gguf` file inside `./models/` (see `models/README.md`).
2. Install `llama-cpp-python`:
   ```bash
   pip install llama-cpp-python
   ```
3. Launch the server:
   ```bash
   python3 local_gemma_server.py
   ```
4. Check `http://127.0.0.1:8000/api/health`:
   - `model_loaded: true`, `inference_mode: "loaded"` -> **Connected and model loaded**.
   - `model_loaded: false`, `inference_mode: "no_model_loaded"` -> **Connected but no model installed**.

---

## 4. Offline Fallback Behaviour

If neither engine is active, Campus Ecosystem operates in **Offline mode**, delivering deterministic BM25 knowledge search with verified citations and rule-based triage without inventing LLM responses.
