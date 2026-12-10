# Privacy, Consent & Security Architecture

Campus Ecosystem is built around data minimization, local-first execution, explicit consent, and verifiable user control.

---

## 1. Authentication & In-Memory Token Hygiene
- **Protected Administrator Access**: Public administrator self-registration is disabled (`/api/auth/claim-admin` returns `403`). Administrator accounts are provisioned server-side via `ADMIN_ID` and `ADMIN_PASSWORD` (stored as salted `scrypt` hashes) and sign in through the unified login form.
- **Password Hashing**: Passwords are hashed using Node's `crypto.scryptSync` with per-user 16-byte random salts and verified with `crypto.timingSafeEqual`.
- **Memory-Only Session Tokens**: Signed HMAC-SHA256 Bearer tokens are held strictly in JavaScript memory (`src/services/apiClient.ts`) — never stored in `localStorage`, `sessionStorage`, or IndexedDB. `passwordHash` is stripped from all API responses.
- **Rate Limiting**: In-memory request throttling protects `/api` and `/api/auth` endpoints.

## 2. `LOCAL_ONLY` Lock & Explicit Consent for Cloud AI
- Local engines (`local_gemma_server.py` and Ollama) keep all prompts and student notes on localhost.
- External Gemini calls (`gemini-4-hydrogen`) are **disabled by default** (`externalAiConsent: false`).
- Setting `LOCAL_ONLY=true` on the backend or **Local-Only Strict Mode** in **Profile -> Privacy** hard-blocks cloud calls even if a key is present.
- SSRF endpoint validation (`validateInferenceEndpoint`) restricts inference URLs to loopback interfaces unless explicitly listed in `ALLOWED_INFERENCE_HOSTS`.

## 3. Privacy-First Two-Way Locate a Friend
- **Mutual Consent Only**: Requires same-university membership (`universityId`), peer opt-in (`allowLocationRequests: true`), accepted two-way friend connection, and active timed session (`15m`, `30m`, `1h`, or `until_stopped`).
- **No Coordinate Leaks**: `/api/friends/search` returns only basic academic identity (`name`, `regNumber`, `department`). Choosing `approximate` rounds coordinates to ~150 m grid (`toFixed(3)`).
- **Non-GPS Support**: Students can coordinate meetups using structured **Describe My Location** pins (building, floor, landmark, directions) without browser GPS.
- **Instant Stop & Expiry Purge**: Stopping a session deletes shared coordinates immediately; expired sessions are purged by `CampusStore.expireStaleLocationSessions()`.

## 4. Data Export, Local Wipe & Account Deletion
- **Export (`GET /api/users/me/export`)**: Downloads a JSON bundle of profile, tickets, marketplace items, connections, location pins, and notifications.
- **Clear Local Client Data**: Removes browser IndexedDB personal stores (`lectureNotes`, `quizResults`, `cvData`, `therapyMessages`, `activityLogs`, etc.) from **Profile -> Privacy**.
- **Permanent Account Deletion (`DELETE /api/users/me`)**: Deletes the user record and purges personal connections and location data.
