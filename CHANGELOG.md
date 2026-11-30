# Changelog

All notable changes to Project Ascend. Format based on Keep a Changelog.

## [Unreleased]

### Added

- 2026-11-30 — Phase 6 production preparation: installable PWA (manifest, icons, offline app shell, update prompt, offline banner); Content Security Policy and security headers; accessibility checks (axe, WCAG 2.1 AA) on every screen plus a keyboard-only test; CI workflow; deployment runbook (not deployed).

### Changed

- 2026-11-30 — Developer guide and troubleshooting guide for future developers.
- 2026-11-30 — **Live**: web app on Cloudflare (https://project-ascend.tamimnawaz-co.workers.dev) and the reminder sender running every minute; `npm run deploy:web` / `deploy:worker`; hosted build settings in `.env.hosted`.
- 2026-11-30 — A loading screen shows while a page's code downloads on the first visit (previously blank).
- 2026-11-30 — Hosted Supabase project created (Mumbai, Free plan) with all migrations; index on `habits.goal_id` (migration 1000) after the hosted performance advisor.
- 2026-11-30 — First page load is about half the size (gzipped JS 408 kB → about 190 kB): the dashboard and its chart load on demand, the settings check no longer uses Zod, and libraries ship as separately cached files.
- 2026-11-30 — Filters such as Current / Completed / Archived are now radio groups (arrow keys move between options) instead of tabs without panels.

### Fixed

- 2026-11-30 — Light-theme focus colour failed contrast with white text (3.5:1 → 4.9:1).
- 2026-11-30 — The focus page's context button had a spoken name that didn't match its visible text.
- 2026-11-30 — The calendar month view misused grid roles, confusing screen readers.

- 2026-11-30 — Phase 5 calendar & notifications (verified locally: 311 pgTAP, 156 unit, 2 integration, 40 E2E): calendar with month/week/day/agenda and personal events; reminder planning and delivery in the database; in-app notifications; notification settings and quiet hours; Web Push subscriptions and service worker; Cloudflare reminder Worker (not deployed).

### Fixed

- 2026-11-30 — A wall-clock time skipped by a DST jump converted to before the jump.
- 2026-11-30 — "Send a test" twice within a second raised an error (migration 0901).
- 2026-11-30 — The reminder Worker called `fetch` unbound, which the Workers runtime rejects.

- 2026-11-30 — Phase 4 progression & habits (verified locally: 244 pgTAP, 139 unit, 33 E2E): computed levels (100 × level^1.5) and ranks E–S from central config, daily quests and weekly challenges, 18 achievements, Status screen, habits with streaks and check-ins.

### Fixed

- 2026-11-30 — Progress evaluation called a missing (date, integer) function, breaking all XP awards (migration 0801; never released).
- 2026-11-30 — Status quest sections had no accessible name (heading IDs contained spaces).

- 2026-11-30 — Phase 3 dashboard & analytics (verified locally: 193 pgTAP, 103 unit, 31 E2E): database-side analytics (series, breakdowns, summaries, records, streaks) split at local midnight; Analytics page with 10 views, 8 date presets, scope filters, previous-period comparison and table views; Home dashboard; focus stats on goal and project pages.

### Fixed

- 2026-11-30 — Analytics accepted a reversed date range silently (migration 0701).
- 2026-11-30 — Analytics page was wider than phone screens, making Android Chrome zoom out.
- 2026-11-30 — Scrolled-to or keyboard-focused controls could hide under the sticky mobile header.
- 2026-11-30 — Focus "today" total could briefly over-count in Pomodoro after a pause.

- 2026-11-30 — Phase 2 focus timer (verified locally: 151 pgTAP, 78 unit, 25 E2E): stopwatch and Pomodoro with server-timestamp segments, single active session, idempotent RPCs, abandoned-session review, server-side interval capping, focus XP and corrections, midnight/DST-split daily totals, Focus screen, mini timer, cross-tab sync, offline retry, focus settings.

### Fixed

- 2026-11-30 — Daily focus totals counted days without focus as 24 hours (Postgres LEAST/GREATEST ignore NULLs). Found by pgTAP before release.
- 2026-11-30 — A stored sign-in rejected by the server (deleted account / reset database) showed a raw error; the app now verifies the session on startup and signs out cleanly.

### Added (earlier)

- 2026-11-30 — Phase 1 (verified locally: 77 pgTAP, 60 unit, 20 E2E tests passing): migrations for profiles, goals, milestones, targets, projects, tasks, recurring schedules/occurrences, XP ledger and account functions, with RLS and ownership triggers; pgTAP test suite; sign-up/sign-in/password-reset screens; goals, projects, tasks, subtasks, recurrence, Today and Week planning; profile, data export and account deletion in Settings.
- 2026-11-29 — Phase 0 foundation: Vite + React 19 + TypeScript 6 app shell; Tailwind v4 design tokens (light/dark); shadcn/ui; theme switcher with no-flash load; responsive navigation (desktop sidebar, mobile bottom bar + More sheet); code-split placeholder pages for unbuilt sections; error screen and 404; TanStack Query with error toasts; Supabase client with env validation that refuses secret keys; ESLint, Prettier, Vitest (21 tests), Playwright (desktop, Android, iOS projects); Supabase CLI config.
- 2026-11-29 — Planning documents: PRD, ARCHITECTURE, DATABASE_SCHEMA, IMPLEMENTATION_PLAN, TESTING, README, MASTER_PROMPT. No application code yet.
