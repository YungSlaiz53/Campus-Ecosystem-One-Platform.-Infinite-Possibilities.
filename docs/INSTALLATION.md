# Installation & Local AI Setup

## Requirements

- **Node.js**: v20+ recommended
- **Python**: v3.10+ (optional, only if running `local_gemma_server.py` for local `.gguf` weights)
- **Ollama**: optional, for running open-weight local models such as `gemma4`

---

## 1. Install & Run the Web + API Server

```bash
npm install
cp .env.example .env
npm run dev
```

Visit `http://localhost:3000`.

For production:

```bash
npm run build
npm start
```

`npm run build` outputs the Vite PWA bundle (including `dist/sw.js` and `dist/manifest.webmanifest`) alongside the compiled Node backend `dist/server.cjs`.

---

## 2. Environment Variables (`.env`)

| Variable | Description | Default |
|---|---|---|
| `GEMINI_API_KEY` | Optional Gemini API key (only invoked when user grants `externalAiConsent`) | Empty |
| `LOCAL_GEMMA_URL` | Local Python GGUF inference server URL | `http://localhost:8000` |
| `OLLAMA_BASE_URL` | Local Ollama endpoint | `http://localhost:11434` |
| `AUTH_TOKEN_SECRET` | HMAC secret for signing session tokens (ephemeral key generated in memory if unset) | Empty |
| `ADMIN_ID` | Unique administrator login ID provisioned on startup | Configured in server |
| `ADMIN_PASSWORD` | Administrator password hashed with `scrypt` on startup | Configured in server |

---

## 3. Running Offline Local AI Models

### Option A: Local Python GGUF Server (`local_gemma_server.py`)

1. Download a `.gguf` Gemma 4 (or compatible) model and place it inside the `./models/` folder.
2. Install dependencies and start the server:
   ```bash
   pip install fastapi uvicorn llama-cpp-python pydantic
   python local_gemma_server.py
   ```
3. The server exposes `/api/health` and `/api/generate` on port `8000`. Campus Ecosystem automatically detects `model_loaded: true` and updates status to **Local AI Online**.

### Option B: Ollama

```bash
ollama serve
ollama pull gemma4
```

### Fallback: Offline Knowledge Mode

If neither Python GGUF nor Ollama is running and external AI consent is disabled, the platform transparently operates in **Offline Knowledge Mode** using deterministic indexing and verified university Knowledge Base records.

---

## 4. Administrator Access

1. Open the app and click **Proceed → Login**.
2. Sign in with the provisioned administrator ID (`ADMIN_ID`) and password (`ADMIN_PASSWORD`); the system automatically routes administrator sessions to the **Admin Portal**.
3. Use the **Admin Portal** to onboard additional universities, import verified Knowledge Base documents, manage campus places, approve maintenance staff, or create additional administrators.

---

## 5. PWA & HTTPS Notes

- Service workers (`dist/sw.js`) register cleanly on `https://` origins and `http://localhost` during development.
- Browser Geolocation (`navigator.geolocation`) requires a secure context (`https://` or `localhost`); when unavailable or denied, **Describe My Location** and campus place search still work seamlessly without GPS.
