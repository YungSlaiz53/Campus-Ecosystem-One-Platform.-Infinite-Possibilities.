#!/usr/bin/env python3
"""
Local Offline Gemma Model Server
================================
Connects a locally downloaded open-weight .gguf model (placed in ./models/)
to Campus Ecosystem for private offline inference.
Hardened for local loopback binding, strict request validation, CORS allowlisting,
explicit lifecycle states, and safe error reporting.
"""

import os
import glob
import json
import signal
import sys
import threading
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

HOST = os.environ.get("LOCAL_GEMMA_HOST", "127.0.0.1")
PORT = int(os.environ.get("LOCAL_GEMMA_PORT", "8000"))
MODELS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models")

MAX_REQUEST_BYTES = int(os.environ.get("LOCAL_GEMMA_MAX_REQUEST_BYTES", str(1024 * 1024)))
N_CTX = max(512, int(os.environ.get("LOCAL_GEMMA_CTX", "4096")))
N_THREADS = max(1, int(os.environ.get("LOCAL_GEMMA_THREADS", str(os.cpu_count() or 4))))
DEFAULT_MAX_TOKENS = max(64, int(os.environ.get("LOCAL_GEMMA_MAX_TOKENS", "1024")))

_raw_origins = os.environ.get(
    "LOCAL_GEMMA_ALLOWED_ORIGINS",
    "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173",
)
ALLOWED_ORIGINS = {o.strip().rstrip("/") for o in _raw_origins.split(",") if o.strip()}

_state_lock = threading.Lock()
llm_instance = None
loaded_model_name = None
load_error = None
lifecycle_state = "loading"  # "loading" | "loaded" | "no_model_loaded" | "load_failed"


def load_local_model():
    global llm_instance, loaded_model_name, load_error, lifecycle_state

    with _state_lock:
        lifecycle_state = "loading"
        load_error = None

    if not os.path.exists(MODELS_DIR):
        os.makedirs(MODELS_DIR, exist_ok=True)

    gguf_files = sorted(
        set(
            glob.glob(os.path.join(MODELS_DIR, "*.gguf"))
            + glob.glob(os.path.join(MODELS_DIR, "**", "*.gguf"), recursive=True)
        )
    )

    if not gguf_files:
        with _state_lock:
            llm_instance = None
            loaded_model_name = None
            lifecycle_state = "no_model_loaded"
            load_error = "No .gguf model file found in ./models/."
        print("[NOTICE] No .gguf model file found in ./models/")
        return

    selected_model = gguf_files[0]
    candidate_name = os.path.basename(selected_model)
    print(f"[+] Found local GGUF model: {candidate_name}")

    try:
        from llama_cpp import Llama

        instance = Llama(
            model_path=selected_model,
            n_ctx=N_CTX,
            n_threads=N_THREADS,
            verbose=False,
        )
        with _state_lock:
            llm_instance = instance
            loaded_model_name = candidate_name
            load_error = None
            lifecycle_state = "loaded"
        print(f"[SUCCESS] Loaded '{candidate_name}' (n_ctx={N_CTX}, threads={N_THREADS}).")
    except ImportError:
        with _state_lock:
            llm_instance = None
            loaded_model_name = None
            lifecycle_state = "load_failed"
            load_error = "llama-cpp-python is not installed. Run: pip install llama-cpp-python"
        print(f"[!] {load_error}")
    except Exception as exc:
        with _state_lock:
            llm_instance = None
            loaded_model_name = None
            lifecycle_state = "load_failed"
            # Sanitize exception message so filesystem paths are never exposed over HTTP
            load_error = f"Failed to initialize GGUF runtime ({type(exc).__name__})."
        print(f"[!] Failed to load GGUF model '{candidate_name}': {type(exc).__name__}")


def get_status_snapshot():
    with _state_lock:
        is_loaded = llm_instance is not None and loaded_model_name is not None and lifecycle_state == "loaded"
        is_loading = lifecycle_state == "loading"
        return {
            "online": is_loaded,
            "server_running": True,
            "model_loaded": is_loaded,
            "model_loading": is_loading,
            "model_name": loaded_model_name,
            "inference_mode": lifecycle_state,
            "provider": "Python Local GGUF Server",
            "context_window": N_CTX,
            "threads": N_THREADS,
            "error": load_error,
            "models": [{"name": loaded_model_name}] if is_loaded else [],
        }


class LocalGemmaHandler(BaseHTTPRequestHandler):
    server_version = "CampusLocalGemma/1.1"

    def log_message(self, format, *args):
        # Keep stdout clean without logging prompt contents
        sys.stderr.write(f"[LocalGemma] {self.address_string()} - {format % args}\n")

    def _send_cors_headers(self):
        origin = (self.headers.get("Origin") or "").strip().rstrip("/")
        if origin and origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _send_json(self, status_code: int, payload: dict):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self._send_cors_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self._send_cors_headers()
        self.end_headers()

    def do_GET(self):
        if self.path in ("/api/health", "/health", "/api/tags"):
            self._send_json(200, get_status_snapshot())
        else:
            self._send_json(404, {"error": "Endpoint not found."})

    def do_POST(self):
        if self.path not in ("/api/generate", "/v1/chat/completions"):
            self._send_json(404, {"error": "Endpoint not found."})
            return

        content_type = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        if content_type != "application/json":
            self._send_json(415, {"error": "Content-Type must be application/json."})
            return

        raw_len = self.headers.get("Content-Length")
        if raw_len is None:
            self._send_json(411, {"error": "Content-Length header is required."})
            return

        try:
            content_length = int(raw_len)
        except ValueError:
            self._send_json(400, {"error": "Invalid Content-Length header."})
            return

        if content_length < 0:
            self._send_json(400, {"error": "Content-Length cannot be negative."})
            return

        if content_length > MAX_REQUEST_BYTES:
            self._send_json(
                413,
                {"error": f"Request payload exceeds maximum limit of {MAX_REQUEST_BYTES} bytes."},
            )
            return

        body_bytes = self.rfile.read(content_length)
        try:
            payload = json.loads(body_bytes.decode("utf-8"))
        except Exception:
            self._send_json(400, {"error": "Malformed JSON payload."})
            return

        if not isinstance(payload, dict):
            self._send_json(400, {"error": "JSON payload must be an object."})
            return

        snapshot = get_status_snapshot()
        if snapshot["model_loading"]:
            self._send_json(503, {"error": "Model is still loading. Retry shortly.", "model_loaded": False, "inference_mode": "loading"})
            return

        if not snapshot["model_loaded"] or llm_instance is None:
            self._send_json(
                503,
                {
                    "error": snapshot["error"] or "No local GGUF model loaded in ./models/.",
                    "model_loaded": False,
                    "inference_mode": snapshot["inference_mode"],
                },
            )
            return

        prompt = payload.get("prompt", "")
        system_instruction = payload.get("systemInstruction", "")
        if not isinstance(prompt, str):
            prompt = ""
        if not isinstance(system_instruction, str):
            system_instruction = ""

        if not prompt.strip() and isinstance(payload.get("messages"), list):
            messages = payload.get("messages", [])
            parts = []
            for m in messages:
                if isinstance(m, dict):
                    parts.append(f"{m.get('role', 'user')}: {m.get('content', '')}")
            prompt = "\n".join(parts)

        if not prompt.strip():
            self._send_json(400, {"error": "A non-empty prompt or messages array is required."})
            return

        requested_tokens = payload.get("max_tokens", DEFAULT_MAX_TOKENS)
        try:
            max_tokens = max(32, min(DEFAULT_MAX_TOKENS, int(requested_tokens)))
        except (TypeError, ValueError):
            max_tokens = DEFAULT_MAX_TOKENS

        sys_prompt = system_instruction.strip() or "You are an offline campus AI assistant."
        full_prompt = (
            f"<|im_start|>system\n{sys_prompt}<|im_end|>\n"
            f"<|im_start|>user\n{prompt}<|im_end|>\n<|im_start|>assistant\n"
        )

        try:
            output = llm_instance(
                full_prompt,
                max_tokens=max_tokens,
                stop=["<|im_end|>", "User:", "\n\nUser:"],
                echo=False,
            )
            res_text = output["choices"][0]["text"].strip()
            self._send_json(
                200,
                {
                    "response": res_text,
                    "text": res_text,
                    "source": f"Python Local GGUF ({loaded_model_name})",
                    "model_name": loaded_model_name,
                    "model_loaded": True,
                },
            )
        except Exception as exc:
            self._send_json(500, {"error": f"Local inference failed ({type(exc).__name__})."})


def main():
    httpd = ThreadingHTTPServer((HOST, PORT), LocalGemmaHandler)

    def _handle_signal(signum, _frame):
        print(f"\n[-] Received signal {signum}. Shutting down local model server...")
        threading.Thread(target=httpd.shutdown, daemon=True).start()

    signal.signal(signal.SIGINT, _handle_signal)
    signal.signal(signal.SIGTERM, _handle_signal)

    # Load model in background or before accepting inference so /api/health truthfully reflects "loading"
    loader = threading.Thread(target=load_local_model, daemon=True)
    loader.start()

    print(f"[+] Python Local Model Server listening on http://{HOST}:{PORT}")
    try:
        httpd.serve_forever()
    finally:
        httpd.server_close()
        print("[-] Local model server stopped cleanly.")


if __name__ == "__main__":
    main()
