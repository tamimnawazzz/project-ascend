# Project Ascend

> Plan your ambitions. Execute with focus. Measure your progress. Level up.

A mobile-first productivity and progression PWA: goals → projects → tasks → focus sessions → analytics → XP.

**Current status:** Phase 0 (project foundation) done. The app shell runs, with navigation, themes and tooling. Features arrive from Phase 1 onward.

## Documents

| Doc                                              | Purpose                                     |
| ------------------------------------------------ | ------------------------------------------- |
| [MASTER_PROMPT.md](MASTER_PROMPT.md)             | Original product brief (source of truth)    |
| [PRD.md](PRD.md)                                 | Requirements and decisions log              |
| [ARCHITECTURE.md](ARCHITECTURE.md)               | System design, timer design, security model |
| [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md)         | Tables, constraints, functions              |
| [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) | Phase checklist                             |
| [TESTING.md](TESTING.md)                         | Test strategy and real results log          |
| [CHANGELOG.md](CHANGELOG.md)                     | Change history                              |

## Stack

React · TypeScript · Vite · Tailwind CSS · shadcn/ui · React Router · TanStack Query · Recharts · Zod · React Hook Form · Supabase (Postgres, Auth, RLS, Edge Functions) · Cloudflare Pages & Workers · PWA / Web Push.

## Prerequisites

- Node.js 20.19+ (developed with Node 26) and npm
- Git, with `user.name` and `user.email` configured
- Docker Desktop — needed from Phase 1 for the local Supabase stack (ARCHITECTURE §6)
- A free Supabase account (Phase 1); a free Cloudflare account (Phases 5–6)

## Setup

```powershell
npm install
npx playwright install chromium webkit   # once, for end-to-end tests
npm run dev                              # http://localhost:5173
```

Until Supabase is configured the app runs as a shell: navigation and theme work, and the console and the Settings page say Supabase is not configured. To configure it (Phase 1), copy `.env.example` to `.env.local` and fill in the project URL and **publishable** key. Never put the secret/service-role key in any `VITE_` variable — the app refuses `sb_secret_` keys.

## Scripts

| Command              | What it does                                         |
| -------------------- | ---------------------------------------------------- |
| `npm run dev`        | Start the dev server                                 |
| `npm run build`      | Type-check and build for production into `dist/`     |
| `npm run preview`    | Serve the production build on port 4173              |
| `npm run check`      | Type-check, lint, format check and unit tests        |
| `npm test`           | Unit and component tests (Vitest)                    |
| `npm run test:e2e`   | End-to-end tests (Playwright; desktop, Android, iOS) |
| `npm run format`     | Auto-format all files                                |
| `npx supabase <cmd>` | Supabase CLI (local stack needs Docker)              |

## Project layout

```
src/app/         router, providers, layout shell, navigation config
src/components/  shared components; ui/ holds shadcn components
src/lib/         env validation, Supabase client, theme, query client, utils
src/pages/       route pages (feature folders arrive with each phase)
src/styles/      design tokens (index.css)
e2e/             Playwright specs
supabase/        Supabase CLI config (migrations from Phase 1)
```
