# REST API Reference

All authenticated routes accept `Authorization: Bearer <token>` and optional `x-university-id: <universityId>` (non-admin accounts are automatically locked to their registered `universityId`).

---

## 1. Authentication & Account Lifecycle

| Method & Path | Auth | Description |
|---|---|---|
| `GET /api/auth/bootstrap-status` | Public | Returns `{ adminClaimed, needsInitialAdmin, requiresPasscode, totalUsers, universitiesCount }` |
| `POST /api/auth/claim-admin` | Disabled | Returns `403`; public administrator self-registration is disabled |
| `POST /api/auth/register` | Public | Registers a `student` or `lecturer` scoped to `universityId` with zeroed CGPA/stats |
| `POST /api/auth/register-staff` | Public | Registers maintenance staff with `status: 'pending_approval'` |
| `POST /api/auth/login` | Public | Authenticates via `scrypt` and returns Bearer token + sanitized profile |
| `GET /api/auth/me` | Auth | Returns current authenticated user profile |
| `PATCH /api/users/me` | Auth | Updates profile, privacy settings, notification preferences, and earned progress |
| `GET /api/users/me/export` | Auth | Downloads a JSON export of the user's profile, tickets, connections, and notifications |
| `DELETE /api/users/me` | Auth | Permanently deletes user account and purges personal location & connection records |

---

## 2. AI Engine, Grounded RAG & Read-Only MCP Bridge

| Method & Path | Auth | Description |
|---|---|---|
| `GET /api/ai/health` | Public/Auth | Probes local Python GGUF, Ollama, and Gemini across the 8-state health model (SSRF-validated) |
| `GET /api/ollama/health` | Public/Auth | Alias for `/api/ai/health` |
| `POST /api/ai/generate` | Public/Auth | Generates AI response via local LLM, consent-gated Gemini (blocked if `LOCAL_ONLY`), or grounded fallback |
| `POST /api/ai/embed` | Public/Auth | Computes local Ollama embeddings (`OLLAMA_EMBED_MODEL`) if available |
| `POST /api/rag/query` | Public/Auth | Runs tenant-scoped BM25 / local-embedding retrieval returning verified citations and non-coverage flags |
| `GET /api/mcp/tools` | Public | Lists the 5 registered read-only non-PII MCP agent tools |
| `POST /api/mcp/call` | Public | Executes a registered read-only MCP tool (`name`/`arguments`); unknown or mutating tools return `404` |

---

## 3. Multi-University Onboarding & Governance

| Method & Path | Auth | Description |
|---|---|---|
| `GET /api/universities` | Public | Lists active onboarded universities |
| `POST /api/universities/onboard` | Admin | Creates a university tenant with optional places, knowledge docs, and university admin |
| `PATCH /api/universities/:id` | Admin | Updates university faculties, departments, courses, calendar summary, or map config |
| `GET /api/admin/users` | Admin | Lists users within scoped `universityId` |
| `POST /api/admin/users/create-admin` | Admin | Creates another administrator |
| `PATCH /api/admin/users/:id/status` | Admin | Approves pending staff or toggles active/suspended status |
| `POST /api/admin/users/:id/reset-cgpa` | Admin | Resets student CGPA and academic history to `0.00` without deleting account |
| `POST /api/admin/users/:id/points` | Admin | Awards or deducts reward points with audit log entry |
| `DELETE /api/admin/users/:id` | Admin | Removes a user within university scope |
| `GET /api/admin/logs` | Admin | Retrieves audit logs scoped to `universityId` |

---

## 4. Campus Locations & Two-Way Locate a Friend

| Method & Path | Auth | Description |
|---|---|---|
| `GET /api/campus-locations` | Public/Auth | Lists campus places for scoped university |
| `POST /api/campus-locations` | Admin | Creates a campus place with coordinate validation |
| `POST /api/campus-locations/bulk` | Admin | Bulk imports up to 100 campus places |
| `PATCH /api/campus-locations/:id` | Admin | Edits or marks a campus place verified |
| `DELETE /api/campus-locations/:id` | Admin | Deletes a campus place |
| `GET /api/friends/search` | Auth | Searches same-university peers with `allowLocationRequests !== false` (never leaks email/GPS) |
| `GET /api/friends` | Auth | Lists user's friend connections |
| `POST /api/friends/requests` | Auth | Sends a mutual connection request |
| `PATCH /api/friends/requests/:id` | Auth | `accept`, `reject`, `remove`, or `block` connection (terminates active sessions if ended/blocked) |
| `GET /api/location-sessions` | Auth | Lists user's sharing sessions & active `sharedLocations` (auto-purges expired sessions) |
| `POST /api/location-sessions` | Auth | Starts a timed (`15m`, `30m`, `1h`, `until_stopped`) session with an accepted friend |
| `POST /api/location-sessions/:id/share` | Auth | Publishes structured spot description + optional precision-adjusted coordinates |
| `POST /api/location-sessions/:id/ping` | Auth | Notifies peer requesting a location refresh |
| `POST /api/location-sessions/:id/stop` | Auth | Immediately stops sharing and purges shared coordinates (`DELETE /api/location-sessions/:id` alias) |
| `GET /api/location-descriptions` | Auth | Lists user's active structured "Describe My Location" pins |
| `POST /api/location-descriptions` | Auth | Creates a timed structured location pin |
| `DELETE /api/location-descriptions/:id` | Auth | Deletes a location description |

---

## 5. Knowledge Base, Campus Pulse, Events, Marketplace, Help Desk & Notifications

| Method & Path | Auth | Description |
|---|---|---|
| `GET /api/knowledge` | Public/Auth | Lists tenant-scoped Knowledge Base documents |
| `POST /api/knowledge` | Admin / Lecturer | Imports a document with provenance (`academicSession`, `version`, `reviewStatus`) |
| `PATCH /api/knowledge/:id` | Admin / Lecturer | Updates metadata or `reviewStatus` (`Verified`, `Needs Review`, `Outdated`) |
| `DELETE /api/knowledge/:id` | Admin | Removes a Knowledge Base document |
| `GET /api/announcements` | Public/Auth | Lists tenant announcements |
| `POST /api/announcements` | Auth | Creates announcement (`Official`/`Exam`/`Verified Alert` restricted to `admin` — `403` otherwise) |
| `DELETE /api/announcements/:id` | Admin | Deletes an announcement |
| `GET /api/complaints` | Public/Auth | Lists maintenance tickets for scoped university |
| `POST /api/complaints` | Auth | Submits a ticket |
| `PATCH /api/complaints/:id/status` | Admin / Maint | Updates ticket workflow status and staff notes |
| `POST /api/complaints/:id/upvote` | Auth | Upvotes/un-upvotes a complaint |
| `GET /api/events` | Public/Auth | Lists campus events |
| `POST /api/events` | Auth | Creates an event (`isOfficial` enforced for admins only) |
| `DELETE /api/events/:id` | Admin | Deletes an event |
| `GET /api/marketplace` | Public/Auth | Lists active/flagged peer marketplace listings (`removed` hidden from non-admins) |
| `POST /api/marketplace` | Auth | Creates a peer listing (informational exchange, no in-app payments) |
| `POST /api/marketplace/:id/report` | Auth | Reports a listing (auto-flags at 2+ reports) |
| `PATCH /api/marketplace/:id/moderate` | Admin | Sets listing status (`active`, `flagged`, `removed`) |
| `DELETE /api/marketplace/:id` | Auth (Owner/Admin) | Removes listing |
| `GET /api/helpdesk` | Auth | Returns user's private requests (or all tenant requests for admin/staff) |
| `POST /api/helpdesk` | Auth | Submits a private help desk request |
| `POST /api/helpdesk/:id/respond` | Auth (Owner/Admin/Maint) | Posts a threaded response |
| `GET /api/notifications` | Auth | Lists user's in-app notifications |
| `PATCH /api/notifications/:id/read` | Auth | Marks notification as read |
| `POST /api/notifications/read-all` | Auth | Marks all notifications as read |
| `POST /api/sync` | Auth | Acknowledges offline sync queue batches |
