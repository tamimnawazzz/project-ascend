# Project Ascend — Implementation Plan & Checklist

Legend: `[ ]` not started · `[~]` in progress · `[x]` done **and verified** (feature works, persists, tested). A UI alone never counts as done.

## Phase 0 — Project foundation _(done)_

- [x] Inspect working directory (empty, no Git repo) and toolchain
- [x] Draft PRD, ARCHITECTURE, DATABASE_SCHEMA, IMPLEMENTATION_PLAN, TESTING, README, CHANGELOG, MASTER_PROMPT
- [x] `git init` (branch `main`), `.gitignore`, `.gitattributes` (LF line endings)
- [x] Vite 8 + React 19 + TypeScript 6.0 (strict, `noUncheckedIndexedAccess`) with npm
- [x] Tailwind CSS v4 + shadcn/ui (button, card, sheet, separator, sonner, tooltip); design tokens as CSS variables for light/dark (incl. dedicated `focus` colour and chart palette)
- [x] Theme provider (light/dark/system), persisted per device, inline script prevents flash on load
- [x] React Router: all sections routed; unbuilt sections are code-split placeholders labelled "Coming in Phase N" (no fake data, no dead controls)
- [x] Responsive shell: desktop sidebar with prominent "Start focus"; mobile top bar + bottom nav (Home, Goals, Tasks, Focus, Status) + "More" sheet; skip link; safe-area padding
- [x] TanStack Query provider with global error toasts, route error screen, 404 page
- [x] Supabase client module; env validated with Zod; refuses `sb_secret_` keys; clear console + Settings message when unconfigured
- [x] `.env.example`
- [x] ESLint 10 (flat config) + Prettier (Tailwind class sorting) + `tsc -b --noEmit`
- [x] Vitest + Testing Library (21 tests); Playwright with desktop Chromium, Pixel 7 and iPhone 15 (WebKit) projects (18 tests)
- [x] npm scripts: `dev`, `build`, `preview`, `typecheck`, `lint`, `format`, `format:check`, `test`, `test:e2e`, `check`
- [x] Supabase CLI as dev dependency (`npx supabase`); `supabase/config.jsonc` created with dev auth URLs
- [x] Verify: dev server runs, build succeeds, lint/typecheck/format/tests pass, mobile + desktop + dark mode checked in a browser
- [x] First commit (`d89b09a`)

**Deliverable:** running, navigable application shell with tooling; no fake data. ✅

## Phase 1 — Authentication & productivity hierarchy _(complete, verified locally)_

- [x] Local Supabase stack (`npx supabase start`); migrations apply cleanly
- [x] Generated database types (`npm run db:types`); `src/lib/types.check.ts` fails the type check if hand-written row types drift from the database
- [x] Migrations: profiles, goals, goal_milestones, goal_targets, projects, tasks, task_schedules, task_occurrences + RLS + ownership triggers
- [x] XP ledger created early: xp_rules, xp_transactions (append-only), user_progression, `private.award_xp`
- [x] RPCs: complete_task, reopen_task, skip_occurrence, complete_milestone, reopen_milestone, generate_occurrences, export_my_data, delete_my_account
- [x] pgTAP: 77/77 passing — RLS isolation for every table, cross-owner links rejected, anon denied, RPC-only completion, XP exactly once, recurrence, delete behaviour, export, account deletion
- [x] Auth: register with email verification, login, logout, forgot/reset password, protected routes, open-redirect protection
- [x] Profile & preferences: name, timezone, week start (theme stays per device)
- [x] Goals: CRUD, archive, milestones (XP via RPC), focus targets, manual or milestone-based progress
- [x] Projects: CRUD, archive, optional goal, task counts
- [x] Tasks: CRUD, subtasks (one level), tags, categories, estimates, archive/delete, completion via RPC
- [x] Recurring tasks: daily / weekdays / monthly rules generating individual occurrences; skip an occurrence
- [x] Daily planning (Today + overdue) and weekly planning (7-day view, assign unplanned tasks to days)
- [x] Account deletion (typed confirmation) + JSON data export
- [x] Unit/route tests: 60/60
- [x] E2E (local stack, 3 browser projects): register → confirm email → goal → milestone → project → task → complete → plan today → reload → second user isolated → sign out/in — 20 passed, 1 skipped (mobile-only on desktop)
- [x] Docs + commit

Not yet verified (planned): real phone testing (Phase 2), hosted Supabase project (needs your approval before connecting), export/delete exercised through the UI by E2E (covered at database level by pgTAP).

Known follow-up: shadcn's installer adds a stray `cn` package and wrong imports each time it runs — remove/fix after `npx shadcn add`.

## Phase 2 — Focus timer _(highest priority)_

- [ ] Migrations: focus_preferences, focus_sessions, focus_segments, focus_events + indexes + RLS (SELECT only)
- [ ] RPCs: start/pause/resume/break/skip/next/finish/discard/get_active/correct
- [ ] xp ledger + `award_xp` + focus XP on finish (idempotent)
- [ ] pgTAP: single active session, concurrent starts, duplicate request ids, state-machine rejections, segment math, XP exactly once
- [ ] Pure TS timer domain module (elapsed calc, Pomodoro schedule, clock offset) + unit tests
- [ ] Timer screen: mode switch, task picker with quick-create, big display, controls, daily total/target
- [ ] Mini-timer pill on every screen
- [ ] Recovery on load/visibility/online; BroadcastChannel multi-tab; cross-device refresh
- [ ] Abandoned-session review flow
- [ ] Session history with edit/delete (per decision D-8)
- [ ] E2E: start → pause → resume → refresh → recover → finish; two-tab test; offline-then-online test
- [ ] Manual test on a real phone (screen lock / app switch)
- [ ] **Gate:** all critical timer tests green before Phase 3

## Phase 3 — Dashboard & analytics

- [ ] SQL aggregation functions with midnight/DST splitting + pgTAP fixtures
- [ ] Home dashboard (today's plan, focus today, quick start, streak)
- [ ] Analytics page: all 10 views, 8 date filters, scope filters, comparison mode
- [ ] Goal/project/task detail statistics
- [ ] Unit tests for period/comparison date math (TS)
- [ ] E2E: focus session appears in analytics and goal time

## Phase 4 — RPG & habits

- [ ] xp_rules, rank_tiers, achievements, challenges catalogue migrations
- [ ] Level/rank functions (SQL + TS, shared fixtures)
- [ ] Achievements & daily/weekly challenge evaluation
- [ ] Status screen (immersive RPG styling)
- [ ] Habits CRUD, schedule, `complete_habit`, streaks, stats
- [ ] Tests: XP idempotency, level thresholds, rank boundaries, streak edge cases

## Phase 5 — Calendar & notifications

- [ ] Calendar month/week/day/agenda with all item types; event CRUD
- [ ] Reminders model + auto-creation from deadlines/habits/reviews
- [ ] In-app notification centre
- [ ] Service worker push handler, subscription management, VAPID keys
- [ ] Cloudflare Worker cron: claim due reminders (`FOR UPDATE SKIP LOCKED`), send, record result, prune expired subs
- [ ] Notification preferences & quiet hours
- [ ] Tests: reminder processing idempotency, expired subscription handling

## Phase 6 — Production preparation

- [ ] PWA manifest, icons, install prompt, update prompt, offline shell
- [ ] Security review (RLS audit, function grants, secrets scan, headers/CSP)
- [ ] Performance (bundle split, query indexes, Lighthouse)
- [ ] Accessibility audit (axe + keyboard + screen reader spot checks)
- [ ] GitHub repo + CI (lint, typecheck, unit, pgTAP, E2E)
- [ ] Cloudflare Pages deployment + production env config
- [ ] Error reporting (free tier — choice requires approval)
- [ ] Real-device testing (Android + iOS)
