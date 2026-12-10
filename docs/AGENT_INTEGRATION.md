# Agent Integration (Model Context Protocol — MCP)

Campus Ecosystem includes a standards-based **Model Context Protocol (MCP)** server built on `@modelcontextprotocol/sdk` (`src/agent/server.ts`, `src/agent/index.ts`), plus a read-only HTTP bridge (`/api/mcp/tools`, `/api/mcp/call`).

---

## 1. Design Principles & Security Boundaries

- **Strict Read-Only Surface**: All 5 registered tools carry MCP read-only annotations (`readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: false`).
- **Zero Private Student PII**: The MCP server has **no** tools to read user accounts, `passwordHash`, Bearer tokens, private Help Desk threads, friend lists, or GPS location sessions.
- **Zod Input Validation**: Every tool validates inputs with `zod` before executing. Unknown or mutating tool calls return HTTP `404` / MCP rejection.

---

## 2. Available MCP Tools

| Tool Name | Purpose | Privacy Scope |
|---|---|---|
| `search_campus_knowledge` | Grounded BM25 retrieval over institutional documents with page & source citations | Public institutional knowledge only |
| `get_academic_information` | Lists university faculties, departments, courses, calendar summary, and public events | Public university catalog only |
| `generate_practice_quiz` | Generates difficulty-graded MCQs from supplied lecture text (local inference or deterministic extractor) | Stateless text transform |
| `summarize_lecture_material` | Produces concise study summaries and key concepts from supplied lecture text | Stateless text transform |
| `find_campus_facility` | Searches campus buildings, hostels, lecture halls, libraries, and clinics with coordinate accuracy tags | Public campus directory only |

---

## 3. Running the MCP Server

### Stdio Transport (Desktop / Local Agent Clients)

```bash
npm run mcp
```

Point any MCP-compatible stdio client to command `npm` with args `["run", "--silent", "mcp"]` (or `npx tsx src/agent/index.ts`) inside the repository root.

### HTTP Bridge (Express Server)

- List registered tools:
  ```bash
  curl http://localhost:3000/api/mcp/tools
  ```
- Invoke a read-only tool:
  ```bash
  curl -X POST http://localhost:3000/api/mcp/call \
    -H "Content-Type: application/json" \
    -d '{"name":"find_campus_facility","arguments":{"query":"Library","universityId":"univ-abu-zaria"}}'
  ```
