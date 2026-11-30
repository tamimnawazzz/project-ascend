# Project Ascend — Database Schema (design)

> Status: Design draft v0.1. Migrations are written in Phase 1+. Conventions below apply to every table.

## Conventions

- PK `id uuid default gen_random_uuid()`.
- `user_id uuid not null references auth.users(id) on delete cascade` on every user-owned table.
- `created_at timestamptz default now()`, `updated_at timestamptz` maintained by trigger.
- All instants are `timestamptz` (UTC). Calendar dates the user picks (due date, habit date) are `date`, interpreted in `profiles.timezone`.
- Enums as Postgres `text` + `check` constraints (easier to evolve than enum types).
- RLS enabled on every table; explicit policies for SELECT/INSERT/UPDATE/DELETE. "RPC-only" tables grant SELECT only.
- Cross-owner references blocked by `ensure_same_owner` triggers.

## Tables

| Table                      | Key columns                                                                                                                                                                                         | Constraints / notes                                                                                                       | Write path                                                              |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `profiles`                 | id (= auth user id), display_name, timezone (IANA), week_start (0–6), theme, onboarding_done                                                                                                        | Created by trigger on `auth.users` insert; timezone validated against `pg_timezone_names`                                 | Direct (own row)                                                        |
| `goals`                    | title, description, priority, status, category, start_date, deadline, progress_mode (manual/milestones), progress (0–100), archived_at                                                              | `check (deadline >= start_date)`, status/priority checks                                                                  | Direct                                                                  |
| `goal_milestones`          | goal_id, title, due_date, completed_at, sort_order                                                                                                                                                  | FK cascade on goal                                                                                                        | Direct; completion via `complete_milestone` RPC (XP)                    |
| `goal_targets`             | goal_id, period (week/month/total), target_minutes                                                                                                                                                  | `unique(goal_id, period)`, `target_minutes > 0`                                                                           | Direct                                                                  |
| `projects`                 | goal_id (nullable — D-6), title, description, status, deadline, archived_at                                                                                                                         | same-owner trigger on goal_id                                                                                             | Direct                                                                  |
| `tasks`                    | project_id?, goal_id? (derived), parent_task_id? (subtask), title, notes, priority, status, start_date, due_date, planned_date, estimated_minutes, category, tags text[], completed_at, archived_at | subtasks one level deep (trigger); goal_id auto-derived from project; GIN index on tags                                   | Direct for edits; completion via `complete_task` RPC                    |
| `task_schedules`           | task_id (template), rule (daily/weekly/monthly), weekdays smallint[], month_day, start_date, end_date, last_generated_on                                                                            | One schedule per template task                                                                                            | Direct                                                                  |
| `task_occurrences`         | schedule_id, task_id, occurrence_date, status, completed_at                                                                                                                                         | `unique(schedule_id, occurrence_date)` — history never overwritten                                                        | Generated by `generate_occurrences` RPC; completion via `complete_task` |
| `focus_preferences`        | user_id PK, focus_min, short_break_min, long_break_min, long_break_every, daily_target_min, abandoned_threshold_min, auto_start_break                                                               | sane ranges via checks                                                                                                    | Direct (own row)                                                        |
| `focus_sessions`           | mode (stopwatch/pomodoro), status, task_id?, project_id?, goal_id?, config snapshot jsonb, interval_index, break_started_at, started_at, ended_at, total_focus_seconds, needs_review, version       | **partial unique index `(user_id) where status in ('running','paused','break')`**                                         | RPC-only                                                                |
| `focus_segments`           | session_id, started_at, ended_at, end_reason                                                                                                                                                        | **partial unique `(session_id) where ended_at is null`**; `check (ended_at >= started_at)`; index `(user_id, started_at)` | RPC-only                                                                |
| `focus_events`             | session_id, type, request_id, payload jsonb, occurred_at                                                                                                                                            | **`unique(user_id, request_id)`** for idempotency; append-only                                                            | RPC-only                                                                |
| `habits`                   | goal_id?, title, schedule (daily/weekdays), weekdays smallint[], reminder_time, archived_at                                                                                                         |                                                                                                                           | Direct                                                                  |
| `habit_logs`               | habit_id, log_date, completed_at                                                                                                                                                                    | **`unique(habit_id, log_date)`**; date must be a scheduled day (trigger)                                                  | `complete_habit` RPC                                                    |
| `calendar_events`          | title, description, starts_at, ends_at, all_day, location, external_source, external_id, external_etag                                                                                              | `check (ends_at >= starts_at)`; `unique(user_id, external_source, external_id)` for future sync                           | Direct                                                                  |
| `reminders`                | type, entity_type, entity_id, fire_at, status (pending/sent/failed/cancelled), idempotency_key, attempts, last_error                                                                                | **`unique(idempotency_key)`**; index `(status, fire_at)`                                                                  | Direct create; Worker updates via service role                          |
| `push_subscriptions`       | endpoint, p256dh, auth, user_agent, last_success_at, failure_count                                                                                                                                  | `unique(endpoint)`                                                                                                        | Direct (own)                                                            |
| `notifications`            | type, title, body, link, read_at, reminder_id?                                                                                                                                                      | in-app centre                                                                                                             | Created server-side; user may mark read/delete                          |
| `notification_preferences` | user_id PK, per-type booleans, quiet_hours_start/end, daily_planning_time, daily_review_time, weekly_review_day/time                                                                                |                                                                                                                           | Direct (own row)                                                        |
| `xp_rules`                 | event_type PK, xp_amount                                                                                                                                                                            | global config, no user_id; SELECT for authenticated                                                                       | Admin migration only                                                    |
| `rank_tiers`               | rank PK, min_xp, sort_order                                                                                                                                                                         | global config                                                                                                             | Admin migration only                                                    |
| `xp_transactions`          | event_type, event_key, amount, source_table, source_id, created_at                                                                                                                                  | **`unique(user_id, event_key)`**, `check (amount >= 0)`; immutable (no UPDATE/DELETE policies)                            | `award_xp` (internal) only                                              |
| `user_progression`         | user_id PK, total_xp, level, rank, current_streak, longest_streak, lifetime_focus_seconds, last_active_date                                                                                         | derived cache, rebuildable from ledger                                                                                    | Internal only                                                           |
| `achievements`             | code PK, title, description, criteria jsonb, xp_reward, icon                                                                                                                                        | global catalogue                                                                                                          | Admin migration only                                                    |
| `user_achievements`        | achievement_code, unlocked_at                                                                                                                                                                       | `unique(user_id, achievement_code)`                                                                                       | Internal only                                                           |
| `daily_challenges`         | code PK, period (daily/weekly), title, criteria jsonb, xp_reward                                                                                                                                    | global catalogue                                                                                                          | Admin migration only                                                    |
| `user_challenges`          | challenge_code, period_start (local date), progress, completed_at                                                                                                                                   | `unique(user_id, challenge_code, period_start)`                                                                           | Internal only                                                           |
| `rate_limits`              | user_id, action, window_start, count                                                                                                                                                                | `primary key(user_id, action, window_start)`                                                                              | Internal only                                                           |

> `notification_preferences` and `rate_limits` are additions to the list in the master prompt, needed for NOTIF-6 and the rate-limiting requirement.

## Key functions (planned)

- Focus: `focus_start`, `focus_pause`, `focus_resume`, `focus_start_break`, `focus_skip_break`, `focus_next_interval`, `focus_finish`, `focus_discard`, `focus_get_active`, `focus_correct_session`.
- Productivity: `complete_task`, `reopen_task`, `complete_milestone`, `complete_habit`, `generate_occurrences`.
- Progression (internal): `award_xp`, `level_for_xp`, `rank_for_xp`, `evaluate_achievements`, `evaluate_challenges`.
- Analytics: `analytics_daily_focus`, `analytics_breakdown` (by goal/project/task), `analytics_summary` (totals, records, comparison), `analytics_heatmap`.
- Account: `export_my_data`, `delete_my_account` (Edge Function using service role to remove the auth user after DB cascade).

## Phase 1 implementation notes (2026-11-30)

Written in `supabase/migrations/20261130000100…000500`. Differences from the design table above:

- **No `archived_at` columns.** Archiving is a status value (`archived`) on goals, projects and tasks.
- **`rate_limits` lives in a `private` schema**, with all internal helpers (`private.award_xp`, `private.assert_owned`, …). The API cannot see that schema, so these functions cannot be called directly.
- **`user_progression` holds only `total_xp` for now.** Level, rank, streaks and lifetime focus are added in Phases 2–4.
- **`xp_rules` is a config table** (event type → XP); `rank_tiers` arrives in Phase 4.
- **Delete behaviour:** goal deleted → projects/tasks keep existing, goal link cleared; project deleted → tasks move to the inbox; task deleted → subtasks, schedule and occurrences deleted; account deleted → everything cascades from `auth.users`.
- **RPC-only fields:** task completion (`status = completed`, `completed_at`), milestone `completed_at`, occurrence rows and the schedule generation cursor can only change inside server functions. Triggers enforce this using a transaction flag that each RPC sets and clears.
- **"Planned task" XP rule:** a top-level task earns `task_completed` XP once if it had a planned date, a due date, or was moved out of the inbox. Subtasks and plain inbox captures earn nothing. Each recurring occurrence earns once.
- **Account deletion** runs `delete from auth.users` inside a SECURITY DEFINER function. If the hosted project refuses this, the fallback is an Edge Function using the service role — to be confirmed when the tests run.

## Phase 2 implementation notes (2026-11-30)

`supabase/migrations/20261130000600_focus_timer.sql`:

- **focus_sessions** stores `task_id`, `project_id` and `goal_id` as they were at focus time (derived server-side). If a project later moves to another goal, past sessions keep the original goal — time is attributed to what you were working towards then.
- **No `needs_review` column:** a session needs review when its open segment is older than `focus_preferences.abandoned_threshold_minutes`; this is computed, not stored.
- **Pomodoro state** on the session: `config` (settings snapshot), `interval_index`, `interval_focus_base`, `break_kind`, `break_started_at`.
- **XP corrections:** `xp_transactions.amount` may be negative only for `event_type = 'focus_correction'`, which never exceeds what that session earned.
- **user_progression.lifetime_focus_seconds** added.
- Deleting a task, project or goal keeps its focus sessions (links set to null).

## Phase 3 implementation notes (2026-11-30)

`…0700_analytics.sql`, `…0701_analytics_range_check.sql` — functions only, no new tables:

- `private.focus_slices(uid, from, to, filters)` — the single source of truth: per-day slices of closed segments of non-discarded sessions, split at local midnight. All analytics build on it.
- `analytics_series`, `analytics_breakdown`, `analytics_summary`, `analytics_records` (SECURITY DEFINER, scoped to `auth.uid()`), ranges up to 3700 days.
- History is bucketed with the **current** profile timezone; changing timezone re-buckets past days.
- A day counts towards a streak with at least 1 minute of focus. Today without focus does not break a streak that ran until yesterday.
- New index `focus_segments (user_id, ended_at)` for range queries.

## Phase 4 implementation notes (2026-11-30)

`…0800_progression_habits.sql`, `…0801_week_start_overload.sql`:

- **Level and rank are computed** from `user_progression.total_xp` by `level_for_xp` / `rank_for_xp`, using `progression_config` and `rank_tiers` — no stored level column that could drift.
- **habits** / **habit_logs** (`unique (habit_id, log_date)`); logs are written only by `complete_habit` (today or yesterday, scheduled days, active habits). Undoing a check-in keeps the XP; checking in again grants none.
- **daily_challenges** is the catalogue for both daily quests and weekly challenges (`period`). **user_challenges** stores progress per period; completion awards XP once (`challenge:<code>:<period_start>`). Progress is not reduced if sessions are later deleted, and earned challenge XP is kept.
- **achievements** / **user_achievements**: unlocked once, no XP (the brief defines no achievement XP).
- Evaluation runs in a trigger on `user_progression` (after any XP or lifetime-focus change), guarded by `pg_trigger_depth()`, and in `status_overview()`.

## Phase 5 implementation notes (2026-11-30)

`…0900_calendar_reminders.sql`, `…0901_test_notification_key.sql`:

- **calendar_events**: timed (`starts_at`/`ends_at`) or all-day (`start_date`/`end_date`), enforced by a check constraint; `external_source/external_id/external_etag` reserved for Google Calendar sync (unused in v1).
- **reminders** are planned for today and tomorrow (local time) by `private.plan_reminders`, keyed by `idempotency_key`. `private.fire_due_reminders` re-checks relevance (task still open and due that day, habit not done, preference still on), cancels reminders more than 6 hours late, and creates one **notification** per reminder.
- Status flow: `pending → sent` (in-app only) or `pending → push_due → pushing → sent | push_due (retry) | failed (5 attempts)`; `cancelled` when no longer relevant.
- **push_subscriptions**: written only by `save_push_subscription` (reassigns a browser to whoever is signed in); clients read only non-secret columns; endpoint must be https (http://localhost allowed only for local tests, and refused by the Worker unless `ALLOW_INSECURE_PUSH`).
- **worker_tick / worker_report** are executable by `service_role` only.

## Phase 6 notes (2026-11-30)

- Migration `20261130001000_habits_goal_index`: partial index on `habits (goal_id)`. Found by the hosted performance advisor: without it, deleting a goal (which sets `habits.goal_id` to null) scanned every user's habits. The other three unindexed foreign keys point at configuration catalogues (`achievements`, `challenges`, `xp_event_types`) that only change through migrations, so they stay unindexed.
- Hosted project `project-ascend` (ref `pwjgmbtwukucjzelweaw`, Mumbai `ap-south-1`, Free plan): all 13 migrations applied with `npx supabase db push --remote`, the same files as local, so the migration history matches.
