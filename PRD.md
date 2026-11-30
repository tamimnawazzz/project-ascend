# Project Ascend — Product Requirements Document

> Status: Draft v0.1 (2026-11-29) — awaiting product-owner approval.
> Source of truth for requirements: [MASTER_PROMPT.md](MASTER_PROMPT.md). This document restates them as testable requirements and records decisions.

## 1. Vision

"Plan your ambitions. Execute with focus. Measure your progress. Level up."

Project Ascend is a mobile-first, multi-user personal productivity and progression system. It connects goals, projects, tasks, deep-work tracking, habits, calendar, reminders and RPG-style progression into one loop:

**Goal → Project → Task → Focus Session → Analytics → XP → Progression**

The user should always be able to answer: _"How much real focus time did I put into this goal, project or task, and am I getting closer to it?"_

The product encourages **consistency, not overwork**: no negative XP, no punishment for breaks, no rewards for paused or idle time.

## 2. Users

| User    | Description                                                                                                                        |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Primary | The creator — a single power user, on phone first and desktop second.                                                              |
| Future  | Independent users signing up on their own. Each has a fully isolated data environment (enforced in the database, not just the UI). |

There is no team or sharing functionality in scope.

## 3. Core principles

1. **Correctness first, usability second, polish third.**
2. The **focus timer is the flagship**: it must never lose, reset or inflate time.
3. **Time spent ≠ progress.** Goals track focus time and achievement progress independently.
4. **The server is the authority** for ownership, durations, completions and XP. The browser only displays and requests.
5. **Mobile is the primary design target.** Open app → select task → start, in a few seconds.

## 4. Product hierarchy

```
USER
├── GOALS
│   ├── Goal milestones
│   ├── Optional focus-time targets
│   └── PROJECTS
│       └── TASKS
│           └── SUBTASKS
├── Daily / weekly plans
├── Habits (+ logs)
├── Focus sessions (+ segments, events)
├── Calendar events
├── Reminders / notifications
└── Progression (XP ledger, level, rank, achievements, challenges)
```

- A task may exist with no project and no goal (inbox task).
- A focus session may be linked to a goal, a project, a task, or nothing (unassigned).
- Context is inherited: a session on a task that belongs to a project that belongs to a goal is attributed to all three. The database derives this; the client never supplies it.

## 5. Functional requirements

Requirement IDs are referenced from [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) and [TESTING.md](TESTING.md).

### A. Authentication & account (AUTH)

- AUTH-1 Register with email + password; email verification required before use.
- AUTH-2 Login, logout, persistent session (refresh tokens handled by Supabase Auth).
- AUTH-3 Password recovery by email link.
- AUTH-4 Profile: display name, avatar (optional), IANA timezone, week start day, theme (light/dark/system).
- AUTH-5 Account deletion: removes all user data (cascade) and the auth user, via a server-side function. Requires re-confirmation.
- AUTH-6 Data export: JSON download of all the user's records.
- AUTH-7 Every user-owned row is protected by Row Level Security.

### B. Goals (GOAL)

- GOAL-1 CRUD + archive. Fields: title, description, priority (low/medium/high/critical), status (not_started/active/completed/archived), start date, deadline, category, optional focus-time target, progress (0–100, user-determined or milestone-derived).
- GOAL-2 Milestones: title, due date, completed_at. Completing a milestone awards 100 XP once.
- GOAL-3 Focus targets: optional target minutes per period (e.g. 10 h/week) or total.
- GOAL-4 Goal detail page: actual focus time (all-time and per period), target vs actual, achievement progress, milestones, projects.

### C. Projects (PROJ)

- PROJ-1 CRUD + archive; belongs to one goal (optional — see decision D-6). Fields: title, description, status (planned/active/on_hold/completed/archived), deadline.
- PROJ-2 Project detail: tasks, focus-time statistics.

### D. Tasks (TASK)

- TASK-1 CRUD + archive + delete. Fields: title, notes, priority, status (inbox/planned/in_progress/completed/cancelled/archived), start date, due date, estimated minutes, category, tags.
- TASK-2 Subtasks (one level, checklist-style).
- TASK-3 Recurring tasks: a recurrence rule (daily, weekdays, weekly on selected days, monthly on day N) generates **individual occurrences**; completing one never mutates history of others.
- TASK-4 Daily planning: pick tasks for "today"; weekly planning: assign tasks to days of the week.
- TASK-5 Completion history; completing a _planned_ task awards 10 XP once per task/occurrence.

### E. Focus timer (FOCUS) — highest priority

- FOCUS-1 Modes: Stopwatch (count up, unlimited) and Pomodoro (default 25/5/15, long break after 4 focus intervals; all configurable).
- FOCUS-2 States: idle, running, paused, break, completed, discarded.
- FOCUS-3 Controls: start, pause, resume, finish, discard, skip break, start next interval.
- FOCUS-4 Select a task (or goal/project, or nothing) before starting; quick-create a task from the timer.
- FOCUS-5 Time is computed from **server timestamps of focus segments**, never from a JS interval.
- FOCUS-6 Survives refresh, browser closure, device sleep, network loss; recovers the active session from the database.
- FOCUS-7 Exactly one active session per user (database-enforced). Second tab/device sees and controls the same session.
- FOCUS-8 Duplicate/concurrent requests are idempotent.
- FOCUS-9 Abandoned sessions: if an active segment exceeds a configurable threshold (default 4 h), the user is asked to confirm or correct the end time; time is not silently granted.
- FOCUS-10 Only focus segments count toward stats and XP. Breaks and pauses never count.
- FOCUS-11 Daily focus total and daily target visible on the timer screen. Session history list with edit/delete for past sessions (edits re-derive stats; XP adjustments handled per D-8).
- FOCUS-12 Notes are optional, never required.

### F. Focus analytics (ANLY)

- ANLY-1 Views: daily bar chart, weekly trend, monthly bars, goal distribution, project distribution, task breakdown, lifetime total, consistency heatmap, goal allocation donut, personal records.
- ANLY-2 Date filters: last 7 days, last 30 days, this week, last week, this month, last month, custom range, all time.
- ANLY-3 Scope filters: all goals, a goal, a project, a task, assigned only, unassigned only.
- ANLY-4 Comparison mode against the previous equivalent period; incomplete periods compare like-for-like (first N days vs first N days).
- ANLY-5 Sessions crossing midnight are split across user-local calendar days.
- ANLY-6 Aggregation happens in the database (SQL functions), not by loading all sessions into the browser.

### G. Progression / Status (RPG)

- RPG-1 Status screen: level, total XP, rank, XP to next level, lifetime focus hours, streaks (current/longest), daily quests, weekly challenges, achievements.
- RPG-2 XP rules (centralized, configurable, stored in a config table): 1 XP per verified focus minute; 10 per completed planned task; 5 per habit occurrence; 100 per goal milestone; 25 per daily challenge; 100 per weekly challenge.
- RPG-3 Level curve: XP required to go from level L to L+1 = `100 × L^1.5`; thresholds are cumulative.
- RPG-4 Ranks (configurable): E 0–999, D 1,000–2,999, C 3,000–6,999, B 7,000–14,999, A 15,000–29,999, S 30,000+.
- RPG-5 Immutable XP ledger; every award has a unique event key; awards happen only inside database functions. The client cannot insert XP.
- RPG-6 No negative XP, ever.

### H. Habits (HABIT)

- HABIT-1 CRUD + archive; schedule: daily or selected weekdays; optional goal link.
- HABIT-2 One log per habit per scheduled local date (unique constraint).
- HABIT-3 Streaks (current, longest) computed over scheduled days only; statistics (completion rate).

### I. Calendar (CAL)

- CAL-1 Month, week, day, agenda views.
- CAL-2 Shows tasks (due/scheduled), goal and project deadlines, milestones, habits, focus sessions, personal events.
- CAL-3 Create/edit/delete personal events.
- CAL-4 Data model ready for future Google Calendar sync (external_source, external_id, etag columns). No sync in v1.

### J. Reminders & notifications (NOTIF)

- NOTIF-1 In-app notification centre.
- NOTIF-2 Web Push (service worker + VAPID).
- NOTIF-3 Reminder types: task deadline, goal deadline, habit, daily planning, daily review, weekly review.
- NOTIF-4 Delivery is scheduled server-side (Cloudflare Worker cron), not dependent on an open tab.
- NOTIF-5 Idempotency key per reminder firing; delivery failures logged; expired subscriptions (HTTP 404/410) removed.
- NOTIF-6 Per-type notification preferences and quiet hours.

## 6. Non-functional requirements

| Area          | Requirement                                                                                                                                                                                                      |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Security      | RLS on every user table; SECURITY DEFINER functions validate `auth.uid()`; no service-role key in frontend; rate limits on sensitive RPCs; input validation client (Zod) **and** server (constraints/functions). |
| Reliability   | Timer state is fully reconstructable from the database. All reward-granting operations are transactional and idempotent.                                                                                         |
| Performance   | First load < 3 s on mid-range phone over 4G; analytics queries < 500 ms for 2 years of data.                                                                                                                     |
| Accessibility | WCAG 2.1 AA target: keyboard navigation, focus rings, contrast, ARIA labels, reduced-motion support.                                                                                                             |
| PWA           | Installable, offline app shell, update prompt. Offline _mutations_ are out of scope for v1 (stated honestly in the UI).                                                                                          |
| Privacy       | No third-party analytics by default. Data export and deletion available.                                                                                                                                         |
| Cost          | Free tiers only unless the product owner approves otherwise.                                                                                                                                                     |

## 7. Out of scope (v1)

- External calendar sync (model prepared only).
- Offline mutation queue / full offline sync.
- Teams, sharing, social features, leaderboards.
- Native mobile apps (PWA only).
- AI features.

## 8. Decisions log

| ID   | Decision                                                                                                                                                                                                                                                               | Status                  |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| D-1  | Timestamps for focus segments come from the database clock (`now()` inside RPCs), not the device. Client clock offset is measured and only used for display.                                                                                                           | Proposed                |
| D-2  | One active session per user enforced with a partial unique index on `focus_sessions(user_id) where status in ('running','paused','break')`.                                                                                                                            | Proposed                |
| D-3  | All rewards are granted inside Postgres functions into `xp_transactions` with `unique(user_id, event_key)`.                                                                                                                                                            | Proposed                |
| D-4  | Analytics are computed by SQL functions that split segments at user-local midnight using the profile timezone.                                                                                                                                                         | Proposed                |
| D-5  | Abandoned-session threshold default 4 h per continuous segment; configurable in focus preferences.                                                                                                                                                                     | Proposed                |
| D-6  | Projects normally belong to a goal; `goal_id` nullable to allow standalone projects. Spec says "projects belong to goals" — confirm with product owner.                                                                                                                | **Needs approval**      |
| D-7  | Local development uses the Supabase CLI local stack (needs Docker Desktop) so RLS and RPCs can be tested automatically without touching production.                                                                                                                    | **Needs approval**      |
| D-8  | Editing a finished session's duration after XP was granted creates a compensating ledger entry capped so that total XP never goes below what other events earned (no negative balance). Alternatively: finished sessions are not editable, only deletable within 24 h. | **Needs approval**      |
| D-9  | Package manager: npm (already installed).                                                                                                                                                                                                                              | Proposed                |
| D-10 | Sign-up and password-reset emails use Supabase's built-in mailer for now (free; a few emails per hour). Switch to an email provider plus an own domain (~$10–15/year) before inviting other users.                                                                     | **Approved 2026-11-30** |
