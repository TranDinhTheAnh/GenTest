# CodeBase

Web workspace for competitive programming and problem authoring: managing exercises, solving problems with AI explanations (chat, HTML explainer preview, PDF preview, and attachment upload), debugging code, and exploring 3D algorithm visualizations. Primary UI language is Vietnamese (`vi-VN`), built on the **Nordic Slate & Cobalt Workbench** design system (`light` theme default, `dark` theme supported).

## Repository Layout

- `src/` — React 19 + Vite 8 + TypeScript frontend (`codebase-web`), Monaco Editor, KaTeX, Recharts, and Three.js (`@react-three/fiber`, `@react-three/drei`).
- `test-generator/backend/` — Node.js 22+ / Fastify 5 API backed by PostgreSQL (Neon) and configurable AI endpoints.
- `test-generator/shared/` — Shared TypeScript types used by backend and frontend.
- `PRODUCT.md` — Product purpose, scope, and constraints.
- `DESIGN.md` — Nordic Slate & Cobalt design tokens and UI rules.

## Local Development

### Frontend (repository root)

```bash
npm install
npm run dev      # Start Vite dev server
npm run lint     # Run Oxlint across the repository
npm run build    # Type-check (tsc -b) and build production bundle
```

During local development, Vite proxies `/api` requests to `http://127.0.0.1:3001` by default (override with `VITE_API_PROXY_TARGET`).

### Backend (`test-generator/backend/`)

```bash
cd test-generator/backend
npm install
# Create and configure .env (database URL, AI provider settings, etc.)
npm run db:migrate
npm run dev      # Watch mode via tsx
npm test         # Run backend test suite sequentially (--test-concurrency=1)
```

For production builds of the backend:

```bash
npm run build
npm start
```

## Deployment (Vercel)

`vercel.json` configures the frontend as a single-page application (SPA) with API proxying:

- `/api/:path*` and `/health` are rewritten to `https://gentest-backend.vercel.app` (with `x-vercel-enable-rewrite-caching: 0` on `/api/:path*`).
- All other routes fall back to `/index.html`.

When deploying the frontend against a different backend origin, set `VITE_API_BASE_URL` at build time.

## Authentication & Security Notes

- `test-generator/backend/src/routes/auth.ts` implements cookie-based sessions with register, login, logout, current session (`/api/auth/me`), profile updates, password changes, teacher impersonation (`/api/auth/impersonate`, `/api/auth/impersonate/stop`), role-based access control (`requireAuth` / `requireTeacher`), user/role management, and learning profiles.
- Protected exercise routes in `test-generator/backend/src/routes/exercises.ts` enforce `requireAuth` and `requireTeacher`.
- `/api/v1/projects` and `/api/v1/ai/*` are intentionally left without `requireAuth` at this time per owner decision. Review access controls before exposing those endpoints publicly.
