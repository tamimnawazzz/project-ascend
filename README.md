# Project Ascend

> Plan your ambitions. Execute with focus. Measure your progress. Level up.

A mobile-first productivity and progression PWA: goals → projects → tasks → focus sessions → analytics → XP.

**Current status:** Phases 0–6 done. **Live** at https://project-ascend.tamimnawaz-co.workers.dev (Cloudflare + Supabase, free plans), tested on a real phone. New developers: start with [DEVELOPER_GUIDE.md](DEVELOPER_GUIDE.md).

## Documents

| Doc                                              | Purpose                                     |
| ------------------------------------------------ | ------------------------------------------- |
| [DEVELOPER_GUIDE.md](DEVELOPER_GUIDE.md)         | **Start here** — how everything works       |
| [TROUBLESHOOTING.md](TROUBLESHOOTING.md)         | Symptom → cause → fix                       |
| [MASTER_PROMPT.md](MASTER_PROMPT.md)             | Original product brief (source of truth)    |
| [PRD.md](PRD.md)                                 | Requirements and decisions log              |
| [ARCHITECTURE.md](ARCHITECTURE.md)               | System design, timer design, security model |
| [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md)         | Tables, constraints, functions              |
| [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) | Phase checklist                             |
| [TESTING.md](TESTING.md)                         | Test strategy and real results log          |
| [CHANGELOG.md](CHANGELOG.md)                     | Change history                              |
| [DEPLOYMENT.md](DEPLOYMENT.md)                   | Deployment runbook (not yet carried out)    |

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
npx supabase start                       # local database (Docker Desktop must be running)
```

Create `.env.local` (gitignored) from `.env.example`, using the `API_URL` and `PUBLISHABLE_KEY` that `npx supabase status` prints for the local stack. Then:

```powershell
npm run dev                              # http://localhost:5173
```

- Sign-up emails go to the local test inbox (Mailpit) at http://127.0.0.1:54324 (database admin UI: http://127.0.0.1:54323). Nothing is sent to real addresses.
- Never put the secret/service-role key in any `VITE_` variable — the app refuses `sb_secret_` keys.
- No hosted Supabase project is connected yet; that needs the product owner's approval.

## Testing on your phone

1. Create `.env.lan.local` (see `.env.example`) with `http://<this PC's LAN IP>:54321` as the URL.
2. Allow inbound TCP 5174 and 54321 from your local network in Windows Firewall (admin PowerShell):
   `New-NetFirewallRule -DisplayName "Ascend dev - phone testing" -Direction Inbound -Protocol TCP -LocalPort 5174,54321 -RemoteAddress LocalSubnet -Action Allow`
3. Run `npm run dev:lan` and open `http://<LAN IP>:5174` on the phone (same network).
4. Sign in with an account created on the PC (see `e2e/TEST_ACCOUNTS.md`); sign-up confirmation links point at the PC and won't open on the phone.

## Reminders and push (local)

- In-app reminders work with the database alone (the app syncs on load and focus).
- Push needs VAPID keys: `npm run vapid:generate` (public → `.env.local`, private → `workers/reminders/.dev.vars`, both gitignored). Restart `npm run dev` afterwards. Push works on HTTPS or `localhost` only.
- Run the Worker in the real Workers runtime: `cd workers/reminders`, `npx wrangler dev --test-scheduled`, then open `http://127.0.0.1:8787/__scheduled` to run one tick. `.dev.vars` needs the local `SUPABASE_SERVICE_ROLE_KEY` (from `npx supabase status`).
- Deploying the Worker to Cloudflare needs an account and the product owner's approval.

## Installable app, CI and deployment

- The production build is an installable PWA: manifest, icons, a service worker that caches the app shell (never your data), an "Update available" prompt and an offline banner. Try it with `npm run build && npm run preview`, then open http://localhost:4173.
- `npm run icons` regenerates the icons from `public/favicon.svg`.
- `.github/workflows/ci.yml` runs every check (types, lint, unit, pgTAP, Worker integration, E2E on three browsers) against a throwaway local database. It runs once the code is pushed to GitHub.
- Live at **https://project-ascend.tamimnawaz-co.workers.dev**. Release with `npm run deploy:web` (and `npm run deploy:worker` for the reminder sender); see [DEPLOYMENT.md](DEPLOYMENT.md).

## Scripts

| Command                    | What it does                                                     |
| -------------------------- | ---------------------------------------------------------------- |
| `npm run dev:lan`          | Dev server reachable from your phone (port 5174)                 |
| `npm run dev`              | Start the dev server                                             |
| `npm run build`            | Type-check and build for production into `dist/`                 |
| `npm run deploy:web`       | Build for the hosted database and publish the site               |
| `npm run deploy:worker`    | Publish the reminder sender                                      |
| `npm run preview`          | Serve the production build on port 4173                          |
| `npm run check`            | Type-check, lint, format check and unit tests                    |
| `npm test`                 | Unit and component tests (Vitest)                                |
| `npm run test:e2e`         | End-to-end tests (Playwright; desktop, Android, iOS)             |
| `npm run format`           | Auto-format all files                                            |
| `npm run test:integration` | Worker ↔ local database integration test (needs the local stack) |
| `npm run vapid:generate`   | Create Web Push keys (gitignored files)                          |
| `npm run db:test`          | Database tests (pgTAP) against the local stack                   |
| `npm run db:types`         | Regenerate `src/lib/database.types.ts`                           |
| `npm run db:reset`         | Rebuild the local database from migrations (wipes local data)    |
| `npx supabase <cmd>`       | Supabase CLI (local stack needs Docker)                          |

## Project layout

```
src/app/         router, providers, layout shell, navigation config
src/components/  shared components; ui/ holds shadcn components
src/lib/         env validation, Supabase client, theme, query client, utils
src/pages/       route pages (feature folders arrive with each phase)
src/styles/      design tokens (index.css)
e2e/             Playwright specs
supabase/        config.jsonc, migrations/, tests/ (pgTAP)
src/features/    auth, goals, projects, tasks, profile, focus
```
