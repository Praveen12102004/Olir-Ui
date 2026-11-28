# PDFOLIR — Frontend UI (`pdf-ui`)

React 19 + TypeScript strict + Vite SPA for PDFOLIR tools, Word-Mode PDF Editor (`pdf-lib` + `PDF.js`), Public Tool Workflows, `/sponsor` Booking Portal, and Admin Command Center.

## Quickstart

```powershell
Copy-Item .env.example .env
npm ci
npm run dev -- --host localhost --port 5173
```

## Standalone Configuration & Separated API Hosting

- Set `VITE_API_BASE_URL` to your separated API origin (e.g. `http://localhost:8000` locally or `https://api.yourdomain.com` in production; leave empty `""` only when served behind a same-origin `/api/` reverse proxy).
- `apiClient.ts` always sends `credentials: 'include'` and captures `X-CSRF-Token` response headers and `/auth/me` CSRF tokens strictly in memory (`memoryCsrfToken`, never `localStorage` or `sessionStorage`), supporting both same-origin cookies and separated cross-origin UI/API deployments.
- [nginx.conf](nginx.conf) serves the compiled SPA (`dist/`) standalone without requiring a co-located `backend` upstream container. For unified Docker Compose single-host proxying, [nginx.compose.conf](nginx.compose.conf) proxies `/api/` and `/health/` to `backend:8000`.

## Quality Checks

```powershell
npm run lint
npm run format:check
npm run typecheck
npm run test
npm run build
npm run test:e2e
```
