# Project Ascend — Architecture

> Status: Draft v0.1 (2026-11-29). Decisions marked **Needs approval** are listed in [PRD.md §8](PRD.md#8-decisions-log).

## 1. System overview

```
┌──────────────────────────────┐        HTTPS         ┌──────────────────────────────────┐
│  PWA (Cloudflare Pages)      │ ───────────────────▶ │  Supabase                         │
│  React + TS + Vite           │   supabase-js (anon  │  ├─ Auth (email/password, JWT)    │
│  TanStack Query cache        │   key + user JWT)    │  ├─ PostgREST (tables + RPC)      │
│  Service worker (shell,push) │ ◀─────────────────── │  ├─ Postgres (RLS, functions)     │
└──────────────┬───────────────┘   Realtime (session  │  └─ Edge Functions (account       │
               │                   changes, optional) │      deletion, data export)       │
               │ Web Push                             └───────────────▲──────────────────┘
               │                                                      │ service-role key
┌──────────────┴───────────────┐                                      │ (Worker secret only)
│ Browser push service         │ ◀──── VAPID-signed push ──── ┌───────┴──────────────────┐
│ (FCM / Mozilla / Apple)      │                              │ Cloudflare Worker (cron)  │
└──────────────────────────────┘                              │ every minute: claim due   │
                                                              │ reminders → send push     │
                                                              └───────────────────────────┘
```

### Why this shape

- **Supabase** gives Postgres + Auth + RLS on a free tier. Putting business rules in Postgres functions means the rules hold no matter which client calls them.
- **The browser holds only the public "publishable" key (formerly called the "anon" key).** Every request carries the user's JWT; RLS decides what rows it can see.
- **Cloudflare Pages** hosts the static build for free; a **Cloudflare Worker** with a cron trigger delivers reminders so nothing depends on an open tab. The Worker is the only place the service-role key lives (as an encrypted secret).

## 2. Frontend

| Concern      | Choice                                                                                                                                          |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Build        | Vite, TypeScript (strict)                                                                                                                       |
| UI           | Tailwind CSS v4 + shadcn/ui (Radix primitives), Lucide icons                                                                                    |
| Routing      | React Router (data-router mode), lazy-loaded route modules                                                                                      |
| Server state | TanStack Query; one query-key factory per domain; optimistic updates only where the server outcome is predictable (never for XP or timer state) |
| Forms        | React Hook Form + Zod; Zod schemas shared between forms and RPC argument typing                                                                 |
| Charts       | Recharts                                                                                                                                        |
| Types        | Generated from the database with `supabase gen types typescript`                                                                                |
| PWA          | `vite-plugin-pwa` (Workbox) — precache app shell, network-first for API, custom push handler                                                    |
| Tests        | Vitest + Testing Library (unit/component), Playwright (E2E, incl. mobile viewports)                                                             |

### Folder layout (planned)

```
src/
  app/            router, providers, layout shells (desktop sidebar, mobile bottom nav)
  components/ui/  shadcn components
  features/
    auth/ goals/ projects/ tasks/ focus/ analytics/ status/ habits/ calendar/ notifications/ settings/
      api.ts        supabase calls + query keys
      hooks.ts      TanStack Query hooks
      components/   feature components
      domain/       pure logic (no React, no I/O) — unit tested
  lib/            supabase client, date/timezone utils, error handling, toast
  styles/         design tokens (CSS variables)
supabase/
  migrations/     ordered SQL migrations
  tests/          pgTAP tests (RLS, RPC behaviour)
  functions/      Edge Functions
workers/
  reminders/      Cloudflare Worker (cron)
e2e/              Playwright specs
```

### Navigation

- Desktop: left sidebar — Home, Goals, Projects & Tasks, Calendar, Focus Analytics, Habits, Status, Settings.
- Mobile: bottom bar — Home, Goals, Tasks, **Focus** (centre, emphasised), Status. Calendar, Habits, Analytics and Settings reachable from Home shortcuts and a "More" sheet.
- A persistent **mini-timer pill** appears on every screen while a session is active.

## 3. Focus timer design (flagship)

### 3.1 Data model

- `focus_sessions`: one row per session. `status ∈ {running, paused, break, completed, discarded}`. Idle = no active row. Holds `task_id/project_id/goal_id` (derived server-side), mode, Pomodoro config snapshot, `interval_index`, `version` (optimistic concurrency).
- `focus_segments`: one row per uninterrupted stretch of focus. `started_at` set by the server; `ended_at` null while open. **Only segments count as focus time.** Breaks are not segments.
- `focus_events`: append-only audit log (start, pause, resume, break_start, break_skip, interval_complete, finish, discard, correct). Each carries a client-generated `request_id` with a unique constraint → duplicate requests become no-ops.

### 3.2 Invariants (enforced in the database)

1. At most one active session per user — partial unique index.
2. At most one open segment per session — partial unique index on `focus_segments(session_id) where ended_at is null`.
3. Segment `ended_at >= started_at`.
4. A completed/discarded session has no open segment.
5. Total focus seconds for a session = Σ(segment durations), computed in SQL.

### 3.3 Operations (all are `SECURITY DEFINER` RPCs that check `auth.uid()`)

| RPC                                                                             | Effect (single transaction, row lock on the session)                                                                                                     |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `focus_start(p_request_id, p_mode, p_task_id?, p_project_id?, p_goal_id?)`      | Validates ownership, derives context, inserts session + first segment with `now()`. If an active session already exists, returns it (no second session). |
| `focus_pause(p_request_id, p_session_id, p_expected_version)`                   | Closes open segment at `now()`, status → paused.                                                                                                         |
| `focus_resume(...)`                                                             | Opens new segment, status → running.                                                                                                                     |
| `focus_start_break(...)` / `focus_skip_break(...)` / `focus_next_interval(...)` | Pomodoro transitions; break time is stored on the session/event, never as a segment.                                                                     |
| `focus_finish(p_request_id, p_session_id, p_corrected_end?)`                    | Closes segment (or at corrected end ≤ now), computes total, status → completed, awards focus XP via `award_xp(..., 'focus_session:'                      |     | id)`. |
| `focus_discard(...)`                                                            | Closes segment, status → discarded, no XP.                                                                                                               |
| `focus_get_active()`                                                            | Returns active session + segments + server `now()` for recovery and clock-offset estimation.                                                             |

Stale-version or wrong-state calls return a typed error and the current state, so a second tab simply refreshes.

### 3.4 Client behaviour

- Displayed elapsed = Σ closed segments + (estimated server now − open segment start). `estimated server now = Date.now() + clockOffset`, offset measured from `focus_get_active()` round trips.
- A `requestAnimationFrame`/1 s tick only **re-renders**; it never accumulates time.
- On load, focus, `visibilitychange`, and `online`: refetch active session.
- Multi-tab: `BroadcastChannel` for instant sync between tabs; Supabase Realtime (or polling fallback) across devices.
- Pomodoro interval end: computed from segment timestamps; the client shows the transition prompt and, if a tab is open, a local notification. Server-side push for interval end is a Phase 5 enhancement.
- Mutations carry a UUID `request_id`; retries reuse the same id.

### 3.5 Midnight and timezones

All timestamps are `timestamptz` (UTC). Per-day statistics use `analytics_daily_focus(p_from, p_to, filters)` which splits each segment at local-midnight boundaries using `profiles.timezone` (via `generate_series` over local dates and `greatest/least` clipping). DST-safe because conversion goes through `AT TIME ZONE`.

## 4. Progression design

- `xp_rules` (config table, read-only to users): event type → XP amount.
- `rank_tiers` (config table): rank → min XP.
- `award_xp(user, event_type, event_key, amount_override?)` — private function (not exposed via API); inserts into `xp_transactions` with `ON CONFLICT (user_id, event_key) DO NOTHING`, then updates `user_progression` totals in the same transaction.
- Level computed by pure function (SQL + identical TypeScript for display), unit tested on both sides with the same fixtures.
- Achievements and challenges are evaluated inside the same transactions that award base XP (e.g. after `focus_finish`), so they are idempotent by the same mechanism.

## 5. Security model

- RLS enabled on every user-owned table with explicit SELECT/INSERT/UPDATE/DELETE policies `using (user_id = auth.uid())` and `with check (user_id = auth.uid())`.
- Cross-table ownership checked by triggers (e.g. task's `project_id` must belong to the same user; project's `goal_id` likewise).
- Tables whose rows must only change through RPCs (`focus_sessions`, `focus_segments`, `focus_events`, `xp_transactions`, `user_progression`, `user_achievements`, `user_challenges`) grant **SELECT only** to `authenticated`; writes only via SECURITY DEFINER functions with `set search_path = ''`.
- `EXECUTE` revoked from `public`/`anon` on all functions; granted to `authenticated` only for the API surface.
- Rate limiting: a small `rate_limits` table checked inside sensitive RPCs (focus start, export, account deletion); Supabase Auth's built-in limits for auth endpoints.
- Secrets: `.env.local` (gitignored) holds only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`; `src/lib/env.ts` rejects `sb_secret_` keys at startup. Service-role key and VAPID private key live only in Worker/Edge Function secrets.

### 5.1 Phase 6 audit (2026-11-30)

- Every `public` table has RLS on; `anon` has no table grants and cannot execute any function; every SECURITY DEFINER function sets `search_path = ''`; the `private` schema is not exposed to the API; all 32 API functions check the caller. Select-only by design: the 5 configuration catalogues (ranks, levels, quests, challenges, achievements).
- Secrets scan of the repository and the built bundle: no keys (the only hit is a fake test string).
- HTTP headers (`security-headers.ts`, written to `dist/_headers` and used by `vite preview` so E2E tests run under them): a strict Content Security Policy (scripts only from our own origin, network only to our Supabase project, no framing), `nosniff`, `X-Frame-Options: DENY`, a strict referrer policy, a Permissions-Policy that turns off camera/mic/location/payment, COOP, and HSTS in production. The theme script was moved out of `index.html` so no inline script is needed.
- `npm audit`: **0** vulnerabilities in production dependencies (CI fails on any). 4 moderate ones remain in a build-only tool (`workbox-build` → `glob`/`minimatch`, used when generating the service worker on our machine); not shipped to users. The offered fix downgrades the PWA plugin, so it is accepted for now and rechecked each phase.

### 5.2 Service worker

- Precaches only the built app files, so the app opens offline; **no API responses or user data are cached**, so a shared or lost device never keeps a copy of anyone's data in the cache.
- `registerType: 'prompt'`: a new version waits until the user taps "Reload", so a running focus session is never interrupted by an update.
- Also handles Web Push and notification clicks (`src/sw.ts`).

## 6. Environments

| Env        | Database                                                                             | Frontend                                                                                       |
| ---------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Local      | Supabase CLI local stack (Docker) — **Needs approval (D-7)**                         | `npm run dev`                                                                                  |
| Production | Supabase `project-ascend`, Mumbai (`ap-south-1`), Free plan — **created 2026-11-30** | Cloudflare Workers static assets (free) — **live** at project-ascend.tamimnawaz-co.workers.dev |

A separate hosted staging project is optional later (Supabase free tier allows 2 projects).

## 7. Known risks

| Risk                                                                               | Mitigation                                                                                           |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Supabase free projects pause after ~7 days of inactivity                           | Daily use prevents it; the Worker cron's DB access also keeps it active. Upgrade only with approval. |
| iOS Web Push works only for PWAs added to the Home Screen (iOS 16.4+)              | Document in onboarding; in-app notifications always work.                                            |
| TypeScript 7 (native compiler) not yet supported by typescript-eslint (needs <6.1) | **Resolved in Phase 0:** pinned to TypeScript 6.0.3; revisit when typescript-eslint supports 7.      |
| Device clock wrong                                                                 | Server timestamps are authoritative; offset only affects the ticking display.                        |
