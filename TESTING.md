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

| 2026-11-30 | 1 | `npx vitest run` | Pass — 8 files, 60/60 tests (dates/timezones, errors, forms, task-list logic, auth schemas, routes with a fake Supabase client) |
| 2026-11-30 | 1 | `npx supabase test db` (pgTAP) | **Not run** — Docker Desktop installed but not started |
| 2026-11-30 | 1 | `npm run test:e2e` | **Not run** — shell tests predate sign-in and need rework against the local stack |

| 2026-11-30 | 1 | `npx supabase start` | All 5 migrations applied cleanly |
| 2026-11-30 | 1 | `npx supabase test db` | **Pass — 77/77** (`supabase/tests/phase1_hierarchy.test.sql`) |
| 2026-11-30 | 1 | `npm run typecheck` with generated types + deliberate-mismatch probe | Pass; probe correctly failed, then removed |
| 2026-11-30 | 1 | `npm run check` | Pass — typecheck, lint, format, 60/60 unit tests |
| 2026-11-30 | 1 | `npm run test:e2e` (local stack; desktop Chromium, Pixel 7, iPhone 15 WebKit) | **Pass — 20 passed, 1 skipped** (mobile-only test on desktop) |
| 2026-11-30 | 1 | Manual: register → confirm via Mailpit → signed in (375×812); Week view at 1280×800 | Works; layout OK |

| 2026-11-30 | 2 | `npx supabase test db` | First run 73/74 — daily totals counted empty days as 24 h (real bug, fixed). Re-run: **Pass — 151/151** (77 Phase 1 + 74 timer) |
| 2026-11-30 | 2 | `npm run check` | Pass — typecheck, lint, format, 78/78 unit tests |
| 2026-11-30 | 2 | `npm run test:e2e` | **Pass — 25 passed, 5 skipped** (device-specific skips) |
| 2026-11-30 | 2 | Manual browser check (375×812) | Found: stale sign-in after DB reset showed a raw error → fixed (session verified with server on startup); timer, today total and mini timer render correctly |

| 2026-11-30 | 2 | Real phone over home network (`npm run dev:lan`, http://192.168.10.157:5174), reported by product owner | **Pass** — "everything is working fine"; timer kept correct time when switching apps. Follow-up report: **screen lock** and **airplane mode** (offline action applied after reconnecting) also pass. Not separately reported: browser closed and reopened, two devices at once, Pomodoro across screen sleep. |
| 2026-11-30 | 2 | Insecure-context check at the LAN address (in-app browser) | `isSecureContext = false`, `crypto.randomUUID` missing → UUID fallback added and verified |

Critical timer cases 1–13 above are covered by `supabase/tests/phase2_focus.test.sql` (DB) and `src/features/focus/domain.test.ts` (client). Device sleep and browser closure are covered by design (time derives from stored timestamps) and by the reload test, but **not yet tested on a real phone**.

| 2026-11-30 | 3 | `npx supabase test db` | First run 191/192: reversed date range was accepted (real bug) → fixed in migration 0701. Later a tie-order flake in one test → made order-independent. Final: **Pass — 193/193** (3 consecutive runs) |
| 2026-11-30 | 3 | `npm run check` | Pass — typecheck, lint, format, **103/103** unit tests (3 consecutive runs after fixing a timing flake in route tests) |
| 2026-11-30 | 3 | `npm run test:e2e` | **Pass — 31 passed, 5 skipped**. Earlier runs: browser crashes from 6 parallel workers on 8 GB (now 3 workers); a real mobile bug (Analytics wider than the screen) caught by a new device-width test, which was shown to fail without the fix |
| 2026-11-30 | 3 | Palette validator (dataviz skill), light on #ffffff and dark on #13161d | Categorical: all checks pass; 3 light slots < 3:1 → legend + table view provided. A gray "previous period" colour failed the chroma check → replaced with categorical slot 2 |
| 2026-11-30 | 3 | Manual (desktop 1280 + phone 375, dark mode) with sample data from `supabase/dev/seed_visual_check.sql` | Found and fixed: odd axis ticks, near-invisible "No goal" slice, ambiguous month labels ("Nov 25"), mislabelled "this week" on Home |

| 2026-11-30 | 4 | `npx supabase test db` | First run: every XP award failed (`week_start_of(date, integer)` missing) — caught by the Phase 1 and 2 suites → fixed in migration 0801. Two test bugs fixed (Phase 2 net XP now excludes quest XP; one Phase 4 check could never fail). Final: **Pass — 244/244** |
| 2026-11-30 | 4 | `npm run check` | Pass — **139/139** unit tests |
| 2026-11-30 | 4 | `npm run test:e2e` | **33 passed, 1 flaky, 5 skipped.** The flaky test's first attempt failed in `browserContext.newPage` — the Playwright **WebKit** browser crashed on start. All crashes in this phase were WebKit on Windows (none in Chromium); local runs now use 2 workers and 1 retry, and retried passes are reported as "flaky". Real Safari/iPhone not yet tested. |
| 2026-11-30 | 4 | Manual (desktop + 375 px) | Status and Habits layouts OK; found quest sections without accessible names (IDs with spaces) → fixed |

| 2026-11-30 | 5 | `npx supabase test db` | One clock-dependent test made time-independent; **real bug**: two test notifications within one second collided → migration 0901. Final: **Pass — 311/311** (3 consecutive runs) |
| 2026-11-30 | 5 | `npm run check` | Pass — **156/156** unit tests (incl. 13 timezone/DST, 7 calendar, 6 Worker); DST skipped-time bug found and fixed |
| 2026-11-30 | 5 | `npm run test:integration` | First run: push library refuses http endpoints → localhost-only test seam. Then **Pass — 2/2**: real encrypted push to a local receiver, payload decrypted correctly, expired device removed, no duplicate send, HTTP 500 retried |
| 2026-11-30 | 5 | `wrangler dev --test-scheduled` (real Workers runtime) | **Found "Illegal invocation"** (fetch called unbound) — would have broken every production run → fixed. Re-check with a throwaway user: reminder pending → sent, 1 notification |
| 2026-11-30 | 5 | `npm run test:e2e` | **Pass — 40 passed, 5 skipped, 0 flaky** |
| 2026-11-30 | 5 | Manual (1280 px + 375 px) | Month view crowded by repeated focus lines → one "Focus · total" per day; settings and bell OK; the in-app browser pane blocks notification permission (shown correctly) |

| 2026-11-30 | 6 | `npx playwright test e2e/a11y.spec.ts` (axe, WCAG 2.1 A/AA, every screen, dark mode, a dialog) | First run found 4 real issues: light focus colour contrast 3.5:1, a button whose spoken name didn't match its text, tabs without panels, grid roles misused in the month view → all fixed. Then **Pass**. Keyboard-only test (skip link → start/pause timer → arrow keys in filters): **Pass** |
| 2026-11-30 | 6 | Bundle analysis (`vite build`, source maps) | Chart library was in the first page load → dashboard and chart load on demand; Zod dropped from start-up; libraries split for caching. First-load JS **1,401 kB → ~650 kB** (gzip 408 → ~193 kB); no chunk-size warnings |
| 2026-11-30 | 6 | Load under mobile throttling (Pixel 7, 150 ms RTT, 1.6 Mbps, CPU ×4), production preview | /login and /register: **first paint ≈ 2.5 s, layout shift 0, ≈ 295 KB transferred**. Lighthouse itself was **not run** (downloading it was blocked in this session); this measures the same core metrics with the installed Chromium |
| 2026-11-30 | 6 | `npm run check` · `npx supabase test db` · `npm run test:integration` | Pass — **160** unit tests (158 + 2 skipped by design), **311/311** pgTAP, **2/2** integration |
| 2026-11-30 | 6 | CI steps run locally: generated types vs schema, `npm audit --omit=dev` | Types match; **0** production vulnerabilities |
| 2026-11-30 | 6 | `npm run test:e2e` (now under the production Content Security Policy) | First run: 6 failures from 2 tests. **Real bug**: the CSP blocked a small font the build inlines as a `data:` URL → allowed `data:` fonts. The other was a test matching "Focusing" inside the new screen-reader label → exact match. Re-run: **Pass — 51 passed, 12 skipped, 0 flaky** |

| 2026-11-30 | 6 | **GitHub Actions CI**, first run on push to `main` (Ubuntu, fresh local Supabase stack) | **Pass, both jobs**: 158 unit (+2 skipped), 311/311 pgTAP, 2/2 integration, **51 E2E passed, 12 skipped, 0 flaky** (Linux WebKit ran without the Windows crashes). Warning about Node 20 actions → actions updated to current versions |

| 2026-11-30 | 6 | Hosted Supabase (`project-ascend`, Mumbai): `db push --remote --dry-run`, then push | Exactly the 12 migrations listed, no seed data; all applied without error |
| 2026-11-30 | 6 | Hosted audit (SQL) + Supabase advisors | 28 tables, **0 without RLS**, **0** anon grants or executable functions, **0** definer functions without `search_path`. Security advisor: 32 warnings = exactly the 32 intended API functions (each checks the caller; covered by pgTAP) — by design. Performance advisor: unindexed `habits.goal_id` → **migration 1000** (local pgTAP 311/311 still pass, then pushed) |
| 2026-11-30 | 6 | Hosted API probed as a signed-out visitor | Tables (incl. config catalogue) → permission denied; `focus_start` and `worker_tick` → 401 permission denied; sign-up requires email confirmation |

| 2026-11-30 | 6 | CI run 3 (pgTAP) | **Failed 1/311**: "mark all read" got 2, expected 1. Cause: the **test** used fixed times (planning prompt 08:00 UTC, habit 12:00 UTC); CI ran at ~08:10 UTC, inside the 15-minute grace window, so a real (correct) prompt fired. Reproduced locally by setting the time 5 minutes ago (same failure), then fixed with a time that is never due during the test. App behaviour unchanged. Re-run: **311/311** |

| 2026-11-30 | 6 | **Live site** https://project-ascend.tamimnawaz-co.workers.dev (curl) | Every app route 200; manifest, service worker, icons served; all security headers incl. HSTS; `sw.js` no-cache, build files immutable; bundle points at the hosted database, no local URL, no secrets |
| 2026-11-30 | 6 | Live site in a browser | Sign-in page renders; no CSP violations; service worker installs; **update flow verified**: new deploy → "A new version of Ascend is available" → Reload → new build, same page |
| 2026-11-30 | 6 | Reminder Worker in production (`wrangler tail` + Supabase API logs) | Cron runs every minute, outcome `ok`; `worker_tick` calls reach Supabase with HTTP 200 |
| 2026-11-30 | 6 | Router warning "No HydrateFallback" on first load (found on the live site) | Pages load on demand and the router had no waiting screen → a loading screen on every on-demand route. Checked on a fresh local load (warning gone), `npm run check`, PWA + shell + Phase 1 E2E (32 passed) |

| 2026-11-30 | 6 | **Live site broke after a push** (reported by product owner: "Connect a Supabase project" screen) | Cause: the Cloudflare project had been connected to GitHub (Workers Builds), which rebuilt with plain `npm run build` and no settings. Rolled back to the last good version within minutes; a production build without database settings now **fails** instead of publishing a broken app (verified: no settings → error; local, hosted and CI builds → pass) |

Skipped by design in Phase 6: service-worker/offline and axe tests on Playwright WebKit (its service-worker support on Windows is unreliable; Chromium covers them); the keyboard test runs on desktop only. Still to do: screen-reader spot check and install/push/offline on real phones (needs the HTTPS deployment).

Push notifications have **not** been received on a real device yet: phones need HTTPS (Phase 6); Chrome on the PC at localhost can be tried manually.

Not yet done: real-device testing (needs a deployed or LAN-served build; planned for Phase 2 timer checks and Phase 6).
