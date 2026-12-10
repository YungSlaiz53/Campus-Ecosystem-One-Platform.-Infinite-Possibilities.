# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in Campus Ecosystem (including authentication bypasses, tenant isolation flaws, SSRF bypasses, token leakage, or privacy boundary issues), please report it privately to the maintainers before disclosing publicly:

- Open a private security advisory on GitHub (or email the project security contact configured in your institutional fork).
- Include reproduction steps, affected files/endpoints, and impact assessment.

Do **not** post live exploits or credentials in public issue trackers.

---

## Security Architecture & Guarantees

1. **Authentication & Session Hygiene**:
   - Public administrator self-registration (`/api/auth/claim-admin`) is disabled (`403`); administrator access is provisioned server-side via `ADMIN_ID` and `ADMIN_PASSWORD`.
   - Passwords are hashed with `crypto.scryptSync` and per-user 16-byte random salts, verified via `crypto.timingSafeEqual`.
   - HMAC-SHA256 Bearer tokens are held strictly in JavaScript memory (`src/services/apiClient.ts`) and are never written to `localStorage`, `sessionStorage`, or IndexedDB.
2. **SSRF & Endpoint Allowlisting (`packages/campus-ai-core/src/security/urlValidator.ts`)**:
   - Custom inference URLs (`ollamaUrl`, `localGemmaUrl`) only accept `http://` or `https://` without embedded credentials.
   - Private networks (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), link-local / cloud metadata IPs (`169.254.169.254`), and `file://` schemes are rejected unless an explicit campus host is added to `ALLOWED_INFERENCE_HOSTS` (cloud metadata remains permanently blocked).
3. **`LOCAL_ONLY` Air-Gapped Mode**:
   - Setting `LOCAL_ONLY=true` in `.env` or enabling **Local-Only Strict Mode** in the client blocks all outbound cloud API calls (`GEMINI_API_KEY` cannot be invoked).
4. **Local Python Server Hardening (`local_gemma_server.py`)**:
   - Binds to `127.0.0.1` by default, enforces explicit CORS origin allowlists (`LOCAL_GEMMA_ALLOWED_ORIGINS`), validates `Content-Type: application/json`, caps request bodies (`1 MB`), and redacts filesystem details from error responses.
5. **Read-Only MCP Tool Boundary (`src/agent/server.ts`)**:
   - External AI agents only receive read-only, non-PII campus knowledge, course catalog, facility, quiz, and summary tools. Student accounts, password hashes, private tickets, and friend locations are inaccessible.
6. **Multi-University Tenant Isolation**:
   - Non-admin users are locked to their registered `universityId` on the backend regardless of query parameters or headers.
