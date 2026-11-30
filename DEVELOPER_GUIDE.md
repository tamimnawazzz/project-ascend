# Developer guide

Everything a new developer needs to work on Project Ascend safely. Read this first, then
[ARCHITECTURE.md](ARCHITECTURE.md) for the design reasoning and
[TROUBLESHOOTING.md](TROUBLESHOOTING.md) when something breaks.

| Document                                 | Use it for                                                   |
| ---------------------------------------- | ------------------------------------------------------------ |
| [PRD.md](PRD.md)                         | What the product must do; the decisions log (D-1 … D-10)     |
| [ARCHITECTURE.md](ARCHITECTURE.md)       | Why the system is shaped this way; timer and security design |
| [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) | Tables, constraints, functions, per-phase notes              |
| [TESTING.md](TESTING.md)                 | Test strategy and the log of every real test run             |
| [DEPLOYMENT.md](DEPLOYMENT.md)           | What runs where, secrets, releasing, rolling back            |
| [TROUBLESHOOTING.md](TROUBLESHOOTING.md) | Symptom → cause → fix                                        |
| [CHANGELOG.md](CHANGELOG.md)             | What changed and when                                        |

## 1. The product in one minute

A mobile-first, installable web app (PWA). A user sets **goals**, breaks them into **projects**
and **tasks**, works on them in **focus sessions** (the flagship timer), sees **analytics**, and
earns **XP, levels and ranks**. There are also **habits**, a **calendar** and **reminders**
(in-app and Web Push). Every user sees only their own data.

## 2. How the pieces fit

```
Phone / browser ──► Cloudflare (static site: index.html, JS, service worker, _headers)
      │
      └─ HTTPS (publishable key + user's session) ──► Supabase
                                                       ├─ Auth (email + password)
                                                       ├─ PostgREST API → tables (RLS) + RPC functions
                                                       └─ Postgres: all business rules live here
Cloudflare Worker "ascend-reminders" (cron, every minute)
      └─ service-role key ──► worker_tick / worker_report RPCs ──► Web Push to devices
```

Principles that explain most of the code:

1. **The database is the source of truth and enforces the rules.** XP, timer state, ownership
   and reminders are decided in Postgres functions, not in the browser. The browser can be
   offline, closed or wrong about the time; the data stays correct.
2. **Row Level Security on every table.** The browser uses a public key; RLS limits every row to
   its owner. Tables that must only change through business logic are read-only to users and
   change only inside `SECURITY DEFINER` functions (RPCs).
3. **Time comes from the server.** Timer elapsed time is computed from stored server timestamps;
   the client only corrects its display by a measured clock offset.
4. **Everything is idempotent.** Timer actions carry a `request_id`; XP has a unique
   `event_key`; reminders have an `idempotency_key`. Retrying is always safe.
5. **No hidden failures.** Errors become readable messages (`src/lib/errors.ts`) and are shown as
   toasts by the query client (`src/lib/query-client.ts`), and logged.

## 3. Repository map

```
src/
  app/              router (lazy routes), providers, layout shell, navigation, PWA status
  components/       shared UI; ui/ = shadcn components; Segmented = accessible radio group
  features/<name>/  one folder per feature (see §5.1)
  lib/              env check, Supabase client, errors, dates/timezones, forms, uuid, theme
  pages/            Home dashboard, settings page, 404
  styles/index.css  design tokens (light/dark) — Tailwind v4
  sw.ts             service worker (precache app shell, push, notification clicks)
  test/             test setup and stubs
supabase/
  migrations/       ordered SQL migrations — the only way the schema changes
  tests/            pgTAP database tests (311+)
  dev/              local-only sample data (never pushed to hosted)
  config.jsonc      local stack configuration
workers/reminders/  Cloudflare Worker that sends Web Push (src/tick.ts = logic)
e2e/                Playwright end-to-end + accessibility + PWA tests
scripts/            generate-vapid.mjs (push keys for local use)
security-headers.ts CSP and security headers → dist/_headers and `vite preview`
wrangler.jsonc      Cloudflare config for the web app (static assets)
.env.hosted         PUBLIC settings for the live build (mode "hosted")
.github/workflows/  CI
```

## 4. Local setup (Windows 11 is what this was built on; macOS/Linux work the same)

Requirements: Node 22+ (≥ 20.19), Docker Desktop (running), Git. No global installs: the
Supabase CLI and wrangler run through `npx`.

```
npm install
npx supabase start                # first run downloads images (several GB); needs Docker running
npx supabase status               # shows the local API URL and the publishable key
copy .env.example .env.local      # then paste VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY
npm run dev                       # http://localhost:5173
```

Short on space on the system drive? Docker's disk (≈10 GB with the Supabase images) can live
elsewhere: Docker Desktop → Settings → Resources → Advanced → Disk image location. Playwright's
browsers (≈1 GB) move with the user environment variable `PLAYWRIGHT_BROWSERS_PATH` (on the
original machine both are on `D:`; the npm cache is at `D:\npm-cache`).

Local services: API `http://127.0.0.1:54321`, Studio (database UI) `http://127.0.0.1:54323`,
**Mailpit** (all sign-up/reset emails land here) `http://127.0.0.1:54324`.

Optional:

- Sample data for reviewing charts: create the local account `visual-check@e2e.test`, then
  `docker exec -i supabase_db_project-ascend psql -U postgres -d postgres < supabase/dev/seed_visual_check.sql`
  (see `e2e/TEST_ACCOUNTS.md`; local only, safe to re-run).
- Push on localhost: `npm run vapid:generate`, restart `npm run dev`, then run the Worker with
  `npx wrangler dev --config workers/reminders/wrangler.toml --test-scheduled`.
- Phone on your Wi-Fi: README → "Testing on your phone" (`npm run dev:lan`).

## 5. Frontend

Stack: React 19, Vite 8, TypeScript 6.0.3 (pinned, see §10), Tailwind v4, shadcn/ui, React
Router 8 (lazy routes), TanStack Query, React Hook Form + Zod 4, Recharts, Sonner.

### 5.1 Feature folder pattern

```
features/tasks/
  api.ts          TanStack Query hooks + Supabase calls; exports query keys (tasksKeys…)
  domain.ts       pure logic (no React, no network) — unit tested in domain.test.ts
  *Page.tsx       route components
  *Dialog.tsx     forms (React Hook Form + Zod schema)
```

- **Reads**: `useQuery` with a key from the feature's `…Keys` object. **Writes**: `useMutation`
  that calls a table or an RPC, then invalidates the related keys.
- **Errors**: wrap results with `unwrap()` / `toAppError()` (`src/lib/errors.ts`). Don't catch
  and hide; the global handlers toast and log.
- **Dates**: never use `new Date().toISOString().slice(0,10)` for "today". Use
  `todayInTimezone()` and `DateKey` helpers in `src/lib/dates.ts`; the user's timezone comes
  from `useCalendarContext()`. DST is handled there (and unit tested).
- **IDs generated in the browser**: `uuidv4()` from `src/lib/uuid.ts` (works on insecure LAN
  pages where `crypto.randomUUID` is missing).
- **Forms**: Zod schema + React Hook Form; read live values with `useWatch`, not `watch`.

### 5.2 Routing

`src/app/router.tsx`. Every page is a lazy route (code loaded on demand) and gets a loading
screen automatically (`withLoadingScreen`). Protected pages sit under `RequireAuth`; sign-in
pages under `GuestOnly`. Add a page = add a lazy route + a nav entry in `navigation.ts`.

### 5.3 Settings and environment

`src/lib/env.ts` validates the three `VITE_` values at start-up and **refuses a secret key**.
Anything prefixed `VITE_` is public (shipped to browsers). A production build without the
database settings **fails on purpose** (`vite.config.ts`).

| Build                         | Settings from                 | Talks to        |
| ----------------------------- | ----------------------------- | --------------- |
| `npm run dev` / `build` / E2E | `.env.local`                  | local Supabase  |
| `npm run build:hosted`        | `.env.hosted` (mode `hosted`) | hosted Supabase |
| CI build check                | placeholder env vars          | nothing         |

Never create `.env.production(.local)`: it would silently point every build — including the
E2E tests — at the real database.

### 5.4 UI conventions

- Colours and spacing come from tokens in `src/styles/index.css` (`text-(--focus)` syntax in
  Tailwind v4). Check contrast: text on coloured fills must reach 4.5:1 (axe tests enforce it).
- Filters like Current / Completed are `Segmented` radio groups, not tabs (tabs need panels).
- Icon-only buttons need an `aria-label`; visible text must start the accessible name.
- Charts: colour follows the entity (goal/project), and every chart has a table view. The
  palette was validated for both themes; re-validate if you change it.
- shadcn installer quirk: `npx shadcn add …` may add a stray `cn` dependency and wrong import
  paths. Remove the dependency and fix imports to `@/lib/utils` after every install.

## 6. Database

### 6.1 Rules

- **Change the schema only with a new migration** in `supabase/migrations/`, named
  `YYYYMMDDHHMMSS_description.sql`. Never edit a migration that has been applied anywhere.
- **Never run `supabase db reset`** unless you are happy to lose all local data (it wiped a real
  local account once). Apply new migrations with `npx supabase migration up`.
- Hosted: `npx supabase db push --remote --dry-run`, then without `--dry-run`. Never reset.
- After any schema change: `npm run db:types`, then `npx prettier --write src/lib/database.types.ts`
  (CI fails if the generated types differ from the schema).

### 6.2 Schemas and helpers

- `public`: tables and the API functions the app calls.
- `private`: helpers the API cannot call directly — `assert_owned` (cross-table ownership),
  `enter_rpc` / `exit_rpc` / `in_rpc` (marks "inside a trusted function" for triggers),
  `award_xp` (idempotent ledger insert), `user_today` (the user's local date), and more.

### 6.3 New table checklist

1. `user_id uuid not null default auth.uid() references auth.users on delete cascade`.
2. `alter table … enable row level security;` plus explicit SELECT/INSERT/UPDATE/DELETE
   policies `using (user_id = auth.uid())` / `with check (user_id = auth.uid())`.
3. If it references another user-owned row, add an ownership trigger using
   `private.assert_owned`.
4. If users must not write it directly, grant SELECT only and change it in RPCs.
5. Indexes for the foreign keys you delete or filter by (the hosted performance advisor checks).
6. pgTAP tests, including "another user cannot read or change it".

### 6.4 New RPC template

```sql
create or replace function public.do_thing(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''              -- mandatory: always fully qualify names (public.x, private.y)
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;
  perform private.enter_rpc();
  -- read rows with "where user_id = v_uid", lock with "for update" when changing them
  -- award XP only through private.award_xp(v_uid, '<event_type>', '<unique event key>', …)
  perform private.exit_rpc();
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function public.do_thing(uuid) from public, anon;
grant execute on function public.do_thing(uuid) to authenticated;
```

Postgres error codes are mapped to friendly messages in `src/lib/errors.ts`; raise with a
meaningful `errcode` (`no_data_found`, `check_violation`, …).

### 6.5 Database tests (pgTAP)

`npx supabase test db` (≈2 s). Each file runs in one transaction and rolls back. Helpers in the
test files create users and switch roles (`tests.as_user`, `tests.as_anon`,
`tests.as_service`). **Make tests independent of the clock**: never use fixed times of day
for things that fire "today" — see TROUBLESHOOTING → "pgTAP fails only at certain times".

## 7. The focus timer (flagship)

- One active session per user (partial unique index + advisory lock).
- Elapsed time = sum of stored segments, from server timestamps; pausing closes a segment.
- Every action sends a fresh `request_id`; replays are no-ops. Pomodoro intervals are capped
  server-side. Sessions running longer than 4 h are flagged for review (D-5); past sessions can
  be shortened or deleted, and XP is adjusted but never below what other events earned (D-8).
- Cross-tab sync via `BroadcastChannel`; other devices catch up by polling and on focus.
- Code: `supabase/migrations/…_focus_timer.sql`, `src/features/focus/` (`useFocusTimer.ts`,
  `domain.ts`). Critical cases are listed in TESTING.md.

## 8. Reminders and push

1. `sync_notifications()` (called by the app on load/focus) and the Worker plan reminders for
   today and tomorrow in the user's timezone, then **fire** due ones: an in-app notification,
   plus a push job if the user has a device.
2. Relevance is re-checked at fire time (task done → cancelled). Reminders more than 6 h late are
   dropped; habit and review prompts more than 15 min late are not planned.
3. The Worker (`workers/reminders/src/tick.ts`) runs every minute, claims jobs with
   `worker_tick`, sends Web Push (VAPID), reports with `worker_report`. Expired devices
   (404/410) are removed; 5xx is retried.
4. Users choose types and quiet hours in Settings → Notifications.

The VAPID **public** key is in the app build and the Worker vars; the **private** key exists only
as a Worker secret. Local and production use different key pairs.

## 9. PWA and service worker

`src/sw.ts` (vite-plugin-pwa, injectManifest). It precaches the built files so the app opens
offline, **never caches API data**, and waits for the user to tap "Reload" before updating (so a
running timer is never interrupted). `src/app/PwaStatus.tsx` shows the update prompt and the
offline banner. Icons: `npm run icons` regenerates them from `public/favicon.svg`.

## 10. Versions and pins (don't "upgrade" blindly)

| Package        | Pin / note                                                                       |
| -------------- | -------------------------------------------------------------------------------- |
| TypeScript     | 6.0.3 — TypeScript 7 isn't supported by typescript-eslint yet                    |
| Supabase CLI   | v3 targets the **local** stack by default; add `--remote` for the hosted project |
| workbox-build  | 4 moderate advisories in this build-only tool, accepted (not shipped to users)   |
| GitHub Actions | checkout / setup-node / upload-artifact v7 (Node 24 runtime)                     |

## 11. Testing

| Layer                     | Command                          | Notes                                                                                   |
| ------------------------- | -------------------------------- | --------------------------------------------------------------------------------------- |
| Types, lint, format, unit | `npm run check`                  | Vitest + jsdom; pure logic in `domain.test.ts` files                                    |
| Database                  | `npx supabase test db`           | needs the local stack                                                                   |
| Worker ↔ database         | `npm run test:integration`       | real encrypted push to a local receiver                                                 |
| End-to-end                | `npx playwright test`            | builds, then runs under the production CSP; desktop Chrome, Pixel 7, iPhone 15 (WebKit) |
| Accessibility             | part of E2E (`e2e/a11y.spec.ts`) | axe WCAG 2.1 AA on every screen + keyboard test                                         |

Write new results into TESTING.md (real outcomes only; failures included).

## 12. Daily workflow and releasing

1. Branch, change, `npm run check`, relevant pgTAP / E2E.
2. Push → CI runs everything (`.github/workflows/ci.yml`).
3. On `main`, Cloudflare **builds and publishes the site automatically** (`npm run build:hosted`).
   It does not wait for CI, so keep `main` green — merge via pull requests when possible.
4. New migrations: push them to hosted **before** the code that needs them is merged.
5. Reminder Worker changes: `npm run deploy:worker`.

Rollback and details: DEPLOYMENT.md.

## 13. Security rules (non-negotiable)

- Never put the service-role / `sb_secret_` key, VAPID private key or any password in the app,
  in `VITE_` variables, or in git. Worker secrets go in with `wrangler secret put`.
- Every table: RLS + explicit policies. Every `SECURITY DEFINER` function: `set search_path = ''`,
  checks `auth.uid()`, execute revoked from `public`/`anon`.
- New external origins (APIs, fonts, images) must be added to `security-headers.ts`, or the CSP
  blocks them — on purpose.
- Run Supabase's advisors after schema changes (dashboard → Advisors, or the MCP/CLI).
