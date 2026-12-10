# Deployment & Multi-Institution Setup Guide

Campus Ecosystem supports single-server campus LAN deployments, low-connectivity workstation setups, and multi-university cloud/on-premise hosting.

---

## 1. Production Build & Startup

```bash
npm ci
cp .env.example .env
npm run build
npm start
```

- `npm run build` produces:
  - Static PWA frontend in `dist/` (including `dist/sw.js` and `dist/manifest.webmanifest`).
  - Compiled Express backend in `dist/server.cjs`.
- `npm start` serves both the API and static frontend on `PORT` (`3000` by default).

---

## 2. Campus LAN / Air-Gapped Deployment

1. Set `LOCAL_ONLY=true` in `.env` to disable external cloud providers.
2. Run Ollama or `python3 local_gemma_server.py` on the host machine (or set `ALLOWED_INFERENCE_HOSTS` to an internal campus GPU host).
3. Put the Express server behind a reverse proxy (Caddy/Nginx) with TLS (`https://`) so browser PWA service workers and optional geolocation APIs work reliably across student mobile devices.
4. Keep `.data/campus-store.json` on a backed-up persistent volume.

---

## 3. Deploying for Any New University

1. Start the application and open **Admin Portal** -> **Claim Initial Administrator**.
2. Open **Universities & Onboarding** to run the 9-step **University Onboarding Wizard**:
   - Configure institution name, abbreviation, country/city, map center coordinates, faculties, departments, courses, initial campus buildings, and verified handbooks.
3. Import institutional PDFs, `.docx`, `.md`, or `.txt` handbooks in **Knowledge Importer** — each document is extracted locally, deduplicated by content hash, and chunked with provenance metadata.
4. Review seeded sample notices/tickets (marked `Pilot Sample`) and replace or delete them once live university content is published.
