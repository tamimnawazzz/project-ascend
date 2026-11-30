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

## Phase 2 — Focus timer _(complete — verified locally and on a real phone)_

- [x] Migration `20261130000600_focus_timer.sql`: focus_preferences, focus_sessions, focus_segments, focus_events; partial unique index (one active session per user); one open segment per session; RLS (sessions/segments/events read-only to clients)
- [x] RPCs: focus_get_active, focus_start, focus_pause, focus_resume, focus_start_break, focus_next_interval, focus_finish (with review), focus_discard, focus_set_context, focus_trim_session, focus_delete_session, focus_daily_totals
- [x] Idempotency (request ids), per-user advisory lock, wrong-state calls return current state instead of failing
- [x] Pomodoro intervals capped server-side; breaks never counted
- [x] Abandoned-session review: open segment over the threshold (default 4 h) needs a corrected end time or explicit confirmation
- [x] Focus XP once per session (1 XP/min); shortening/deleting a session removes only XP that session earned (D-8)
- [x] Daily totals split at local midnight, DST-safe (bug found by tests and fixed: empty days counted as 24 h)
- [x] pgTAP: 74 timer tests, 151 total passing
- [x] Timer logic as pure functions (`src/features/focus/domain.ts`) + 16 unit tests; time always derived from server timestamps with clock-offset correction
- [x] Focus screen: stopwatch/Pomodoro, task/project/goal picker with quick task creation, Start/Pause/Resume/Finish/Discard/Skip break/Start next interval, today's total vs target, recent sessions with shorten/delete
- [x] Mini timer on every screen; "Focus" button on tasks; timer in the tab title
- [x] Recovery on load/focus/reconnect; cross-tab sync (BroadcastChannel); cross-device polling every 15 s
- [x] Safe retries after network loss (same request id)
- [x] Focus settings (intervals, daily target, review threshold, default mode)
- [x] Stale/revoked sign-in detected on startup → clean sign-out (bug found during browser check)
- [x] E2E: start → pause → resume → refresh → recover → mini timer → two tabs → finish → discard; Pomodoro auto-break + XP; offline pause retried once — all passing
- [x] Real phone over the home network (`npm run dev:lan`): working; app switching, screen lock and airplane mode confirmed by product owner. Fixed beforehand: `crypto.randomUUID` missing on plain-HTTP LAN addresses

## Phase 3 — Dashboard & analytics _(complete, verified locally)_

- [x] Migrations `…0700_analytics.sql` + `…0701_analytics_range_check.sql`: `analytics_series` (day/week/month, zero-filled, week start from profile), `analytics_breakdown` (goal/project/task), `analytics_summary`, `analytics_records` (lifetime, best day, longest session, current/longest streak); shared `private.focus_slices` splits at local midnight; filters for goal, project, task (incl. subtasks), assigned, unassigned
- [x] pgTAP: 42 analytics tests (193 total) — exact totals from fixtures, midnight split, discarded excluded, buckets, filters, breakdown sums, records, streaks, validation, isolation
- [x] Period logic (`periods.ts`): 8 presets, custom range, previous-equivalent period incl. incomplete periods (first N days vs first N days; 31 Mar → all of Feb) — 13 unit tests
- [x] Chart palette validated with the dataviz validator (light + dark); colour follows the goal, not its rank; legend for ≥ 2 series; table view on every chart; round axis ticks
- [x] Analytics page: summary tiles with comparison, focus per day/week/month with previous-period overlay, weekly trend, monthly bars, goal donut + ranked goals, project and task breakdowns, year heatmap, lifetime & personal records; all filters and comparison mode
- [x] Home dashboard: greeting, live focus today vs target, quick start/resume, streak, 7-day total, XP, today's plan, 7-day chart, active goals with 7-day focus
- [x] Goal page: focus this week / month / all time against targets; project page: focus stats
- [x] E2E: focus → analytics (total, goal/project/task, goal filter, unassigned filter, table view) → goal-specific time → home — passing on all 3 browser projects
- [x] Fixed during the phase: reversed date range silently accepted; pages wider than the phone on Analytics (Android zoomed out); controls hidden under the sticky mobile header; Pomodoro live total over-counting after a pause; flawed overflow test replaced

## Phase 4 — RPG & habits _(complete, verified locally)_

- [x] Migrations `…0800_progression_habits.sql` (+ `…0801` fix): progression_config (level base 100, exponent 1.5, streak minimum), rank_tiers (E–S), `level_for_xp` / `rank_for_xp` (computed, never stored)
- [x] Habits + habit_logs (one log per habit per day), RLS, goal ownership; `complete_habit` (today or yesterday, scheduled days only, 5 XP once) / `uncomplete_habit`
- [x] Daily quests and weekly challenges catalogue + user_challenges; achievements catalogue (18) + user_achievements; evaluated by trigger on every progression change and by `status_overview()`; awards once per period via event keys
- [x] pgTAP: 51 progression/habit tests (244 total) — level and rank fixtures, config changes, habit rules, quests/challenges, achievements once, client cannot write, isolation
- [x] TypeScript mirrors: `levelInfo`/`rankFor` (same fixtures as SQL), habit streaks over scheduled days, completion rate, 7-day history — 36 unit tests
- [x] Habits page: check in today, last 7 days (tap today/yesterday), streak, best, 30-day rate, edit/archive/delete
- [x] Status screen: rank crest + level climb (the one immersive surface), lifetime focus, streak, achievements count, today's quests, weekly challenges, achievement badges, recent XP
- [x] E2E: habit check-in → +5 XP → quest +25 → achievement → Status shows 30 XP; undo/redo grants no extra XP
- [x] Fixed during the phase: integer/smallint mismatch broke every XP award (caught by Phase 1–2 tests); quest headings unlinked for screen readers

## Phase 5 — Calendar & notifications _(complete locally; Worker not deployed — needs approval)_

- [x] Migration `…0900_calendar_reminders.sql` (+ `…0901` fix): calendar_events (timed or all-day; Google-ready external_* columns), notification_preferences, reminders (idempotency key, relevance re-check, 6-hour staleness cut-off), notifications (once per reminder), push_subscriptions (endpoint/keys never readable by clients, never exported)
- [x] RPCs: sync_notifications, mark_notifications_read, save/delete_push_subscription (a browser belongs to whoever is signed in), send_test_notification; service-role only: worker_tick (plan + fire + claim with SKIP LOCKED), worker_report (sent / retry / expired 404·410 removed / disabled after 5 failures)
- [x] Reminder types: task due, goal deadline, habit (reminder time), daily planning, daily review, weekly review; quiet hours suppress push only
- [x] pgTAP: 67 Phase 5 tests (311 total), time-independent, stable across 3 runs
- [x] Calendar: month / week / day / agenda; events, due & planned tasks, goal & project deadlines, milestones, habits, focus sessions; create/edit/delete events; profile-timezone conversion (DST-safe)
- [x] In-app notifications: bell with unread count (mobile + desktop), notifications page, mark read / all read, dismiss
- [x] Notification settings, "Turn on push for this device", "Send a test"; service worker shows pushes and opens the right page
- [x] VAPID keys generated locally (`npm run vapid:generate`): public → .env.local, private → workers/reminders/.dev.vars (gitignored, never printed)
- [x] Cloudflare Worker (`workers/reminders`, cron every minute) using `@block65/webcrypto-web-push`; 6 unit tests; integration test against the local stack with real encryption (payload decrypted with the subscriber key); verified in the real Workers runtime via `wrangler dev --test-scheduled`
- [x] E2E: calendar event add/see/delete; task due today → bell → notification → link; test notification; mark all read
- [x] Fixed during the phase: DST skipped-time conversion; "Send a test" twice in one second failed; Worker called fetch unbound (would have failed every production run); crowded month view
- [ ] Deploy the Worker to Cloudflare and set its secrets — **needs a Cloudflare account and your approval** (Phase 6)
- [ ] Real push on a phone — needs HTTPS (Phase 6 deployment)

## Phase 6 — Production preparation

- [x] PWA manifest, icons, install (browser's own prompt), update prompt, offline shell
- [x] Security review (RLS audit, function grants, secrets scan, headers/CSP, dependency audit)
- [x] Performance (bundle split; load measured under mobile throttling — Lighthouse itself not run, see TESTING.md)
- [x] Accessibility audit (axe WCAG 2.1 AA on every screen + keyboard-only test) — screen reader spot check still to do on a real phone
- [x] CI workflow written (lint, typecheck, unit, pgTAP, integration, E2E)
- [x] Private GitHub repository (tamimnawazzz/project-ascend) + first CI run green
- [x] Deployment config: `_headers` with CSP generated at build, runbook in DEPLOYMENT.md
- [x] Supabase hosted project (Mumbai, Free plan) with all migrations; advisors reviewed
- [x] Web app live on Cloudflare (https://project-ascend.tamimnawaz-co.workers.dev); reminder Worker running every minute with secrets set unseen
- [x] Auth Site URL / redirect URLs set to the live address
- [x] Email: Supabase built-in mailer kept for now (D-10); provider + domain before inviting others
- [ ] Error reporting (free tier — choice requires approval)
- [ ] Real-device testing (Android + iOS)
