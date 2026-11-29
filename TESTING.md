# Project Ascend — Testing Strategy

> Rule: results recorded here are copied from real runs. Nothing is marked passing unless it was run.

## Layers

| Layer       | Tool                                                     | What it covers                                                                                                                                                            |
| ----------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit (TS)   | Vitest                                                   | Pure domain logic: timer elapsed calc, Pomodoro schedule, clock offset, level/rank, period & comparison date math, timezone boundaries, streak calc, recurrence expansion |
| Component   | Vitest + Testing Library                                 | Forms validation, timer controls state, empty/error/loading states                                                                                                        |
| Database    | pgTAP via `supabase test db` (local stack)               | RLS isolation for every table, ownership triggers, RPC state machines, idempotency, concurrent starts, XP exactly-once, analytics SQL incl. midnight/DST splitting        |
| Integration | Vitest against local Supabase                            | Auth flows, supabase-js calls through real RLS with two test users                                                                                                        |
| End-to-end  | Playwright (Chromium desktop + mobile emulation, WebKit) | The 13-step journey in the master prompt, multi-tab timer, offline/online                                                                                                 |
| Manual      | Real Android + iOS devices                               | Screen lock during focus, app switching, PWA install, push delivery                                                                                                       |

## Critical timer test cases (Phase 2 gate)

1. Start creates exactly one session and one open segment with server timestamp.
2. Two concurrent `focus_start` calls → one session; second call returns the existing one.
3. Same `request_id` replayed → no duplicate events/segments.
4. Pause closes segment; resume opens new one; total = Σ segments.
5. Pause while paused / resume while running → rejected with current state.
6. Finish awards focus XP once; replay of finish awards nothing extra.
7. Discard → no XP, excluded from analytics.
8. Recovery after reload reproduces elapsed time within 1 s.
9. Session spanning 23:30–00:45 local → 30 min on day 1, 45 min on day 2.
10. DST transition day handled (23 h / 25 h days).
11. Segment longer than abandoned threshold → `needs_review`, no XP until resolved.
12. User B cannot read or mutate user A's session (RLS + RPC checks).
13. Break time never counted.

## Test results log

| Date       | Phase | Command                                                              | Result                                                                     |
| ---------- | ----- | -------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 2026-11-29 | 0     | `npm run check` (typecheck, lint, format, Vitest)                    | Pass — 3 files, 21/21 tests                                                |
| 2026-11-29 | 0     | `npm run test:e2e` (desktop Chromium, Pixel 7, iPhone 15 WebKit)     | Pass — 17 passed, 1 skipped (mobile-only test on desktop project)          |
| 2026-11-29 | 0     | Manual: dev server in browser at 375×812 (light + dark) and 1280×800 | Layout OK; only console error is the expected "Supabase is not configured" |

Not yet done: real-device testing (needs a deployed or LAN-served build; planned for Phase 2 timer checks and Phase 6).
