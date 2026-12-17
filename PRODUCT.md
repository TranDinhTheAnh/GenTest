# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React 19, Vite 8, TypeScript 7, Tailwind CSS, Framer Motion, Lucide, Recharts, Monaco Editor, KaTeX, and Three.js (`@react-three/fiber`, `@react-three/drei`), paired with a Node.js 22+ / TypeScript Fastify backend under `test-generator/backend/` backed by Neon PostgreSQL (pooled `DATABASE_URL` at runtime, direct `DATABASE_URL_UNPOOLED` for migrations) and configurable AI/TTS endpoints.

## Users

Computer-science teachers, competitive-programming coaches, contest problem setters, and talented students practicing independently. They are experienced programmers, often familiar with tools such as Codeforces Polygon, and primarily work at a desktop.

## Product Purpose

Help users prepare reliable test suites for programming-contest problems by turning a problem statement, reference solution, and subtask criteria into a generator, validator, and tests. Also support solving problems with detailed explanations, finding errors in code, and exploring algorithm visualizations.

## Positioning

A focused workspace connects problem authoring inputs to generated tests, validation, solution explanations, and code debugging, so users can inspect the evidence around each problem in one place.

## Operating Context

Users manage problem projects, enter statements and reference code, define subtask criteria, generate and verify test artifacts, inspect solution or debugging evidence, and explore visualizations. The primary interface language is Vietnamese (`vi-VN`), used mainly on a desktop during long, focused work sessions.

## Capabilities and Constraints

- Implemented workspace areas include overview, problem projects, solver (with chat, HTML explainer preview, PDF preview, attachment upload, and video studio with TTS), code review/debugger, test generation, 3D visualizer, settings, and sign-in.
- Primary UI copy and formatting use Vietnamese (`vi-VN`).
- Code editing uses Monaco Editor, and code/tabular data are frequent; keep information density practical and use a legible monospace typeface for code.
- Frontend API calls live behind `src/lib/api.ts` and `src/services/`, proxied via Vite `/api` to the Fastify backend (`test-generator/backend/`) on `http://127.0.0.1:3000`, with illustrative fallback/mock data when the backend is unavailable.
- Backend provides Neon PostgreSQL project CRUD (`/api/v1/projects`), live AI routes (`/api/v1/ai/solver/solve`, `/api/v1/ai/solver/solve-with-attachment`, `/api/v1/ai/solver/explainer`, `/api/v1/ai/solver/video-scenes`, `/api/v1/ai/chat`, `/api/v1/ai/chat-html/:id`, `/api/v1/ai/debugger/analyze`, `/api/v1/ai/problem/analyze`, `/api/v1/ai/tests/generate`), and VieNeuTTS audio synthesis (`/api/v1/tts/synthesize`).
- Solver attachments accept up to one 8 MB file (images for vision-capable models, text-layer PDFs, and DOC/DOCX; scanned PDFs without a text layer are not OCR'd).
- AI-generated solutions, code, and tests are not yet executed in a compiler/sandbox and require review before use; ZIP export is not yet implemented.
- Backend API currently has no user authentication and binds to `127.0.0.1` by default; do not deploy publicly without adding authentication and authorization.
- Do not imply that illustrative sample data represents real users or real student records.

## Brand Commitments

- Temporary product name: Test Generator.
- Voice: precise, trustworthy, modern, and understated; write for technically experienced users rather than treating the product as a toy.
- Adapt the supplied Raveno dashboard reference with a charcoal workspace, warm ivory focal surfaces, and restrained sage and amber status colors; do not copy its branding, content, or assets.
- Keep technical work areas calm and readable. Prefer solid, tonal surfaces over glass, and avoid purple-blue gradients, decorative blur, and nested cards.
- Use brief, reduced-motion-aware transitions when changing workspace sections; keep the interface still during focused editing.

## Evidence on Hand

The user-provided product brief is the source for intended users, workflows, voice, and visual constraints. Repository evidence includes a sample problem PDF (`solver-pdf-sample.pdf`), an HTML explainer example (`test-generator/backend/prompts/explainer-example.html`), backend/architecture docs (`test-generator/README.md`), and live local Fastify + Neon PostgreSQL + AI/TTS endpoints when configured via `.env.local` or `test-generator/backend/.env`. No brand assets, real user/student records, customer evidence, or sandbox-verified compiler runs are available; do not fabricate them.

## Product Principles

- Make test generation and verification states easy to inspect.
- Keep each problem's statement, reference code, subtask criteria, and generated artifacts connected.
- Present solution and debugging evidence so users can verify the reasoning.
- Preserve focus during long technical work and make mock content clearly illustrative.

## Accessibility & Inclusion

Meet WCAG AA text-contrast requirements on the actual dark, light, and focal surfaces. Provide keyboard-accessible navigation and controls, visible focus states, labels for icon-only controls, responsive layouts, and reduced-motion support.
