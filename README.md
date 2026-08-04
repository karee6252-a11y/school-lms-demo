# Bristol Language School Platform

Full-stack school LMS: static HTML/JS frontend, Node.js/Express API, PostgreSQL.  
**Target hosting:** single VPS (Nginx + PM2).

## Quick start (development)

```powershell
cd backend
npm install
copy .env.example .env
npm run db:migrate
npm run db:seed
npm run dev
```

Open **http://127.0.0.1:4000** — demo password is `SEED_DEFAULT_PASSWORD` in `.env` (default **`Bristol@123`**).

## Production deploy (VPS)

1. Copy `backend/.env.production.example` → `backend/.env` and fill all values.
2. Run `npm run preflight:prod` in `backend/`.
3. `npm run db:migrate` (do **not** seed demo data on production).
4. `npm run pm2:start` (later updates: `npm run pm2:reload`) — API on `127.0.0.1:4000`.
5. Deploy frontend static files per `deploy/FRONTEND.md`.
6. Install Nginx config from `deploy/nginx/bristol.conf` + Certbot TLS.
7. Enable admin 2FA and configure SMTP for password reset.
8. Arabic deploy checklist: **`docs/VPS_READY_AR.md`**.

See **`docs/PRODUCTION_OPS.md`** and **`docs/GO_NO_GO.md`** for backup, monitoring, and checklist.

## Tests

```powershell
cd backend
npm run dev          # terminal 1
npm run test:integration
npm run test:e2e
```

## Project layout

| Path | Purpose |
|------|---------|
| `*.html` | Frontend pages (Nginx document root) |
| `assets/` | CSS / JS / images |
| `sw.js`, `manifest.json` | PWA |
| `backend/src/` | Express API |
| `deploy/` | Nginx + backup scripts |
| `docs/` | Ops / security / QA notes |
| `docs/Bristol_LMS_Project_Manual.pdf` | Full Arabic project manual (features, points, deploy) |
