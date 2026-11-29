# MASTER IMPLEMENTATION PROMPT — PROJECT ASCEND

> Saved verbatim (formatting converted to Markdown) from the product owner's brief, 2026-11-29. Requirements derived from it live in [PRD.md](PRD.md).

## 1. Your role
You are acting as a senior full-stack engineer, software architect, UI/UX designer, database engineer and QA engineer.
Your task is to build a production-minded, mobile-first, multi-user productivity application called Project Ascend.
Do not treat this as a simple to-do list or a static dashboard prototype.
The application must connect:
- Personal goals
- Projects
- Daily and weekly tasks
- Deep-work tracking
- Focus-time analytics
- Habits
- Calendar and reminders
- RPG-style personal progression

The focus timer is the flagship feature and must receive the highest engineering priority.
The application must be usable by its creator first, but its architecture must support multiple independent users from the beginning.

## 2. Critical development instructions
Follow these rules throughout development:
1. Do not attempt to implement the entire application in one step.
2. Work in clearly defined phases.
3. Before implementing a phase, inspect the existing codebase and understand the architecture.
4. Maintain a working README and implementation checklist.
5. Use Git commits after completing stable milestones.
6. Never fabricate successful tests.
7. Never leave major buttons or controls nonfunctional.
8. Never use hardcoded demonstration data as a substitute for database integration.
9. Do not expose privileged API keys.
10. Implement database security, not just frontend authentication.
11. Write automated tests for critical business logic.
12. Never silently ignore errors.
13. Keep the interface responsive and mobile-first.
14. Do not overengineer features that are not required for the current phase.
15. Ask before introducing paid services or external dependencies that create recurring costs.
16. Never proceed to a later phase while critical defects remain in the current phase.

Maintain the following project documentation: `README.md`, `MASTER_PROMPT.md`, `PRD.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `IMPLEMENTATION_PLAN.md`, `TESTING.md`, `CHANGELOG.md`.
If these documents already exist, update them instead of creating unnecessary duplicates.

## 3. Product vision
Project Ascend is a personal productivity and progression system.
Its central philosophy: "Plan your ambitions. Execute with focus. Measure your progress. Level up."
The primary user journey: Goal → Project → Task → Focus Session → Analytics → XP → Progression.
The user must be able to understand how much time they dedicate to each goal, project and task.
The product should encourage consistency, not unhealthy overwork.

## 4. Technology stack
Use the following technologies unless a technical incompatibility is identified:

**Frontend:** React, TypeScript, Vite, Tailwind CSS, shadcn/ui, React Router, TanStack Query, Recharts, Lucide icons, a suitable form validation library such as Zod with React Hook Form.

**Backend:** Supabase, PostgreSQL, Supabase Auth, Supabase Edge Functions where appropriate, PostgreSQL RPC functions for critical transactional operations.

**Hosting:** GitHub, Cloudflare Pages, Cloudflare Workers for scheduled notification delivery where appropriate.

**Application:** Progressive Web App, service worker, Web Push API, IndexedDB only where local caching or offline support is required.

Use stable, compatible package versions. Avoid unnecessary dependencies.

## 5. Product hierarchy
```
USER
└── GOALS
    ├── Goal milestones
    ├── Optional focus targets
    └── PROJECTS
        └── TASKS
            └── SUBTASKS
```
Users must also have: daily planning, weekly planning, habits, focus sessions, calendar events, reminders, RPG progression.
A task can exist without a project or goal.
A focus session can be associated with: a goal, a project, a task, an unassigned activity.
When a task belongs to a project, and that project belongs to a goal, inherit the relevant context automatically.
Validate all relationships on the backend.

## 6. Required application navigation
**Desktop:** Home, Goals, Projects & Tasks, Calendar, Focus Analytics, Habits, Status / Player Profile, Settings.

**Mobile bottom navigation:** Home, Goals, Tasks, Focus, Status.

Make secondary features accessible through the mobile navigation or contextual dashboard shortcuts.

## 7. Feature specifications

### A. Authentication
Implement: registration, login, logout, email verification, password recovery, persistent authenticated sessions, user profile, user preferences, timezone settings, light/dark theme, account deletion.
Every user must have a separate data environment enforced through RLS.

### B. Goals
Implement full goal management.
Fields: title, description, priority, status, start date, deadline, category, optional focus-time target, progress.
Statuses: not started, active, completed, archived.
Support milestones and goal-specific analytics.
Do not equate time spent with goal completion.
Allow the user to measure both actual time and independently determined achievement progress.

### C. Projects
Projects belong to goals.
Support: creation, editing, archiving, project status, project deadlines, associated tasks, focus-time statistics.

### D. Task management
Implement: create, edit, delete, archive, priorities, due dates, start dates, estimated duration, subtasks, categories, tags, recurring tasks, daily scheduling, weekly planning, completion history.
Task statuses: inbox, planned, in progress, completed, cancelled, archived.
Recurring tasks must generate individual occurrences rather than overwrite historical records.

### E. Focus timer — highest priority
Build an exceptionally reliable and minimalist focus timer.
Support two modes:
1. Stopwatch: unlimited count-up timer.
2. Pomodoro: configurable focus and break intervals.

Default Pomodoro: focus 25 minutes, short break 5 minutes, long break 15 minutes, long break after four completed focus intervals. Allow customization.

Timer states: idle, running, paused, break, completed, discarded.

Available controls: start, pause, resume, finish, discard, skip break, start next interval.

The user should be able to select a task before starting, with goal and project context inherited automatically.
Allow: optional unassigned sessions, quick task creation, goal/project/task selection, daily focus-time display, focus targets, session recovery, session history.
Do not require session notes.

#### Timer engineering requirements
CRITICAL: Never use a JavaScript interval as the authoritative source of elapsed time.
Use timestamps and persistent database records.
Implement focus segments.

When starting: create a session; create its first active segment; record a trusted start timestamp.
When pausing: close the active segment; record the pause event; change session state.
When resuming: create a new active segment; update session state.
When finishing: close the active segment; calculate total valid focus duration; finalize the session; trigger eligible progression rewards exactly once.
When recovering: fetch the active session; reconstruct elapsed time from timestamps; do not reset the timer.

Handle: browser closure, page refresh, device sleep, network interruption, multiple browser tabs, multiple devices, duplicate requests, concurrent session starts, sessions crossing midnight.

Use atomic database operations and enforce a single active session per user.
For unusually long abandoned sessions, provide a recovery or correction flow rather than silently granting unlimited focus time.
Only actual focus segments count toward focus statistics and focus XP. Breaks and paused time never count.

### F. Focus analytics
Build a dedicated analytics module.
Required views:
1. Daily focus-time bar chart.
2. Weekly focus-time trend.
3. Monthly focus-time bar chart.
4. Goal-specific time distribution.
5. Project-specific time distribution.
6. Task-specific time breakdown.
7. Lifetime focus time.
8. Daily consistency heatmap.
9. Goal allocation donut chart.
10. Personal records.

Required date filters: last 7 days, last 30 days, this week, last week, this month, last month, custom date range, all time.
Required filters: all goals, individual goal, project, task, assigned sessions, unassigned sessions.
Support two modes: standalone period view; comparison with previous equivalent period.
Comparison should handle incomplete periods correctly. For example, compare the first 10 days of the current month with the first 10 days of the previous month.
Analytics must be calculated from actual focus-session segments. Do not use hardcoded statistics.
When a session crosses midnight, split its duration across the relevant user-local calendar days.
Use database aggregation for larger histories rather than loading every session into the browser.

### G. Gamification / Status system
Create a dedicated Status screen with a premium RPG-inspired visual identity.
Display: player level, total XP, current rank, XP to next level, lifetime focus hours, focus achievements, consistency statistics, current streak, longest streak, daily quests, weekly challenges, unlocked achievements.

Initial XP configuration:
- One verified focus minute: 1 XP
- Completed planned task: 10 XP
- Completed habit occurrence: 5 XP
- Goal milestone: 100 XP
- Daily challenge: 25 XP
- Weekly challenge: 100 XP

These values must be centralized and configurable.
Level progression: XP required for the next level = 100 × level^1.5. Use cumulative XP thresholds.
Initial rank tiers: E 0–999 XP; D 1,000–2,999 XP; C 3,000–6,999 XP; B 7,000–14,999 XP; A 15,000–29,999 XP; S 30,000+ XP.
Make rank thresholds configurable.
Store XP awards in an immutable transaction ledger.
Prevent duplicate rewards using unique event identifiers and transactional backend logic.
Do not allow the frontend to directly award XP.
No negative XP for missed days or breaks.
Do not reward focus breaks or paused sessions.

### H. Habits
Implement: create habits, edit habits, archive habits, daily and selected-weekday schedules, completion history, streaks, habit statistics, optional goal association.
Habit completion records must be unique per scheduled occurrence.

### I. Calendar
Build an internal calendar first.
Views: month, week, day, agenda.
Display: tasks, deadlines, goal milestones, habits, focus sessions, personal events.
Support creating and editing calendar events.
Keep external calendar synchronization out of the initial release.
Prepare the data model so Google Calendar integration can be added later.

### J. Reminders and notifications
Implement: in-app notifications, browser push notifications, task deadline reminders, goal deadline reminders, habit reminders, daily planning reminders, daily review reminders, weekly review reminders.
Use: service worker, Web Push API, VAPID keys, secure push subscription storage, backend scheduled processing.
Cloudflare Worker may process due reminders and deliver push notifications.
Use idempotency keys to prevent duplicate notifications.
Track delivery failures and expired subscriptions.
Do not rely on an open browser tab for scheduled delivery.
Make notification preferences configurable.

## 8. Database implementation
Create SQL migrations for: profiles, goals, goal_milestones, goal_targets, projects, tasks, task_schedules, task_occurrences, focus_sessions, focus_segments, focus_events, focus_preferences, habits, habit_logs, calendar_events, reminders, push_subscriptions, notifications, xp_transactions, achievements, user_achievements, daily_challenges, user_challenges, user_progression.

Use UUID primary keys.
Include: foreign keys, indexes, check constraints, unique constraints, timestamps, user ownership, appropriate delete behavior.
Enable Row Level Security on every user-owned table.
Write explicit policies for SELECT, INSERT, UPDATE and DELETE.
Ensure a user can only access their own records.
Validate relationships between users, goals, projects and tasks.
Use transactional RPC functions for: starting focus sessions, pausing sessions, resuming sessions, finishing sessions, awarding XP, completing tasks, completing habit occurrences.
Never expose the service-role key to the frontend.

## 9. UI and design system
Design the product to feel: minimalist, premium, modern, data-driven, responsive, motivating.
Use a clean productivity interface for daily usage.
Use a more immersive RPG design for the Status screen.
Do not make every screen look like a fantasy game.
Provide: dark mode, light mode, responsive cards, clear charts, consistent spacing, accessible controls, loading states, empty states, error states, confirmation dialogs, toast notifications.
Mobile must be treated as the primary design target.
The timer must be extremely easy to access.
Main user interaction: Open app → Select task → Start. Aim to make this possible in a few seconds.

## 10. PWA requirements
Implement: web application manifest, app icons, installable experience, service worker, HTTPS deployment, offline application shell, appropriate caching, update handling.
Do not claim full offline synchronization until it is implemented and tested.
Offline mutation queues can be a later feature.

## 11. Security requirements
Security is mandatory.
Implement: RLS, secure authentication, ownership validation, input validation, rate limiting for sensitive operations, secure secrets management, protected database functions, safe error handling, account deletion, data export.
Never trust client-supplied: user ownership, XP values, session durations, goal ownership, task ownership, completion rewards.
Derive or validate these on the backend.

## 12. Development phases
Work through these phases in order.

**PHASE 0 — Project foundation:** inspect environment; initialize repository; set up TypeScript, React and Vite; configure Tailwind and UI components; establish routing; create design tokens; create documentation; set up linting and tests; create `.env.example`. Deliverable: running application shell. Do not begin database-dependent features without documenting required Supabase setup.

**PHASE 1 — Authentication and productivity hierarchy:** Supabase authentication; user profile; database migrations; RLS policies; goals; milestones; projects; tasks; subtasks; daily and weekly planning. Deliverable: working account-based goal and task management.

**PHASE 2 — Focus timer** (highest-priority engineering milestone): stopwatch; Pomodoro; session selection; goal/project/task linking; start/pause/resume/finish; focus segments; database recovery; session history; multi-tab safety; atomic operations; timer testing. Deliverable: a reliable timer that survives refreshes, browser closure and device sleep. Do not proceed until critical timer tests pass.

**PHASE 3 — Dashboard and analytics:** home dashboard; daily focus statistics; seven-day bar chart; weekly trends; monthly statistics; goal analytics; project analytics; task breakdown; lifetime statistics; period comparisons; personal benchmarks. Deliverable: accurate data-driven analytics.

**PHASE 4 — RPG and habits:** XP ledger; levels; ranks; Status screen; daily quests; weekly challenges; achievements; habits; streaks. Deliverable: fully functional progression system.

**PHASE 5 — Calendar and notifications:** internal calendar; calendar events; task deadlines; reminders; in-app notifications; Web Push; scheduled Worker; notification preferences. Deliverable: functional reminder system.

**PHASE 6 — Production preparation:** PWA installation; responsive testing; security review; performance optimization; accessibility checks; automated tests; GitHub integration; Cloudflare Pages deployment; production environment configuration; monitoring and error reporting. Deliverable: publicly accessible application.

## 13. Testing requirements
Write unit tests for: timer calculations, focus segments, XP calculations, level progression, rank calculation, analytics aggregation, timezone boundaries, habit streaks, task completion.

Write integration tests for: authentication, goal creation, project/task ownership, timer lifecycle, session recovery, XP idempotency, reminder processing, RLS enforcement.

Write end-to-end tests for:
1. Register and sign in.
2. Create a goal.
3. Create a project.
4. Create a task.
5. Start focus timer.
6. Pause timer.
7. Resume timer.
8. Refresh browser.
9. Recover active session.
10. Complete focus session.
11. Verify focus analytics.
12. Verify XP award.
13. Check goal-specific time.

Test on real mobile devices, not just desktop browser emulation.

## 14. Acceptance criteria
A phase is complete only when: its features work; data persists correctly; database policies are tested; critical edge cases are addressed; automated tests pass; no major console errors remain; mobile layout works; documentation is updated; Git changes are committed.
If a feature cannot be implemented, explain the blocker honestly and document it.
Never mark a feature complete merely because its UI exists.

## 15. How to work with me
I am the product owner, not an experienced full-stack engineer.
Explain important technical decisions in clear language.
When a decision has significant architectural consequences, explain the trade-offs and ask for approval.
Do not overwhelm me with questions about minor implementation details.
Use sensible engineering defaults.
Do not purchase services, deploy paid infrastructure or expose private credentials without my approval.
At the end of each phase, provide:
1. What was built.
2. What works.
3. What was tested.
4. Test results.
5. Remaining defects.
6. Database changes.
7. Security considerations.
8. Next phase.
9. Exact commands I need to run, if any.

## 16. First instruction
DO NOT START BUILDING THE APPLICATION IMMEDIATELY.
Start by:
1. Inspecting the working directory.
2. Checking the installed development environment.
3. Checking whether a Git repository already exists.
4. Reviewing existing files before changing anything.
5. Creating or updating the PRD and architecture documentation.
6. Preparing the detailed implementation checklist.
7. Identifying external accounts and configuration needed, especially Supabase and GitHub.
8. Presenting the proposed Phase 0 implementation plan.

Wait for my approval before beginning implementation.
Your ultimate objective is to deliver a reliable, attractive, secure and genuinely useful personal productivity system — not merely a visually impressive prototype.
Build for correctness first, usability second, and visual polish third.
