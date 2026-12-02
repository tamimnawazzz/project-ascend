# Troubleshooting

Symptom → cause → fix. Almost every entry below actually happened while building Project Ascend;
the TESTING.md log has the details. Start with the **quick checks**, then find your section.

## Quick checks

| Check                           | How                                                                                      |
| ------------------------------- | ---------------------------------------------------------------------------------------- |
| Is the local stack up?          | `npx supabase status` (needs Docker Desktop running)                                     |
| Do all tests pass?              | `npm run check`, `npx supabase test db`                                                  |
| What does the browser say?      | DevTools → Console (CSP, network and service-worker errors show here)                    |
| Is the live site the latest?    | `curl -s https://project-ascend.tamimnawaz-co.workers.dev/ \| findstr index-` vs `dist/` |
| Is the reminder Worker running? | `npx wrangler tail ascend-reminders` (wait up to a minute for a tick)                    |
| What did the hosted API see?    | Supabase dashboard → Logs (API / Postgres), or the advisors                              |

## 1. Setup and local database

**`docker: command not found` / `npx supabase start` fails immediately**
Docker Desktop isn't running (or the terminal was opened before it was installed). Start Docker
Desktop, wait until it says "Engine running", open a **new** terminal, run `npx supabase start`.

**`supabase start`: `failed to resolve reference "…/postgrest:v17.1": not found`**
Linking the hosted project (`supabase link` / `db push --remote`) saves the hosted server's
component versions in `supabase/.temp/*-version`, and `supabase start` then tries to pull those
for the local stack. Delete them (gitignored, safe; your data is in Docker volumes):
`del supabase\.temp\rest-version supabase\.temp\gotrue-version supabase\.temp\storage-version supabase\.temp\postgres-version`,
then `npx supabase start`.

**`supabase start` complains a port is in use**
Another stack or app holds 54321–54324. `npx supabase stop` (in any old project folder), or stop
the conflicting container in Docker Desktop.

**My local account and data disappeared**
`npx supabase db reset` (or `npm run db:reset`) rebuilds the database from scratch. Don't use it
for schema changes: add a migration and run `npx supabase migration up`. Recreate the account
(sign up + Mailpit) and re-run the sample seed if needed (DEVELOPER_GUIDE §4).

**The app shows a raw auth error after the database was reset**
The browser still had a session for a user that no longer exists. The app now verifies the
session on start-up and signs out on 401/403/404; if it persists, clear site data in DevTools.

**I signed up locally but got no email**
Local email never leaves your PC: open Mailpit at http://127.0.0.1:54324.

## 2. Configuration and builds

**"Connect a Supabase project" screen**
The build has no database settings. Locally: create `.env.local` from `.env.example` with the
values from `npx supabase status`, restart `npm run dev`. On the live site: someone published a
plain build — see §6 "Live site shows the setup screen".

**Build fails: `VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are not set`**
Intentional guard (`vite.config.ts`). Use `npm run build:hosted` for the live site, or create
`.env.local` for local builds. CI sets placeholder values.

**App refuses to start: "is a SECRET key"**
A `sb_secret_…` key was put in a `VITE_` variable. Use the publishable key; secret keys must never
reach a browser. If it was ever committed or deployed, rotate it in Supabase.

**`npm run build` warns about a chunk over 500 kB**
Something large got imported eagerly (it happened with the chart library). Import heavy modules
with `lazy()` / dynamic `import()`; inspect with `npx vite build --sourcemap`.

**Console: "No `HydrateFallback` element provided…"**
A lazy route without a loading screen. Routes get one automatically through `withLoadingScreen`
in `src/app/router.tsx`; make sure new routes are inside `appRoutes`.

**Type errors after pulling: database types don't match**
Run `npm run db:types` and `npx prettier --write src/lib/database.types.ts` against an up-to-date
local stack (`npx supabase migration up` first). CI compares these files.

**`npx shadcn add` broke imports / added a `cn` package**
Known installer quirk: uninstall the stray `cn` dependency and point imports at `@/lib/utils`.

**ESLint crashes after a TypeScript upgrade**
TypeScript is pinned to 6.0.3 because typescript-eslint doesn't support 7 yet. Revert the bump.

## 3. Signing in and email

**No confirmation / reset email on the live site**
The hosted project uses Supabase's built-in mailer (decision D-10): only a few emails per hour,
and it may not deliver to addresses outside the project's team. Check spam, wait, don't retry
repeatedly. Real fix: an email provider + own domain (DEPLOYMENT.md → "Still to do").

**Email link opens `localhost` or the wrong site**
Supabase → Authentication → URL configuration: Site URL must be the live address and the
redirect list must include `https://project-ascend.tamimnawaz-co.workers.dev/**`.

**Phone on Wi-Fi can't use links from sign-up emails**
Local email links point at the PC. Sign up on the PC (Mailpit), then sign in on the phone.

## 4. Focus timer, XP and analytics

**Timer shows a wrong time on one device**
Display uses server time plus a measured clock offset; the stored timestamps are authoritative.
Reload the page; if a session ran for hours by mistake, it appears in the review dialog (> 4 h)
where it can be shortened or deleted.

**Pressing Start shows a session I started somewhere else**
By design: one active session per user across all devices. Starting while one exists returns the
running session instead of creating a second. Finish or discard it first. Other tabs update
instantly (BroadcastChannel); other devices catch up by polling and when the app regains focus.

**XP stopped being awarded for everything**
A database function failed inside the award path. It happened once when a function overload
(`week_start_of(date, integer)`) was missing — fixed by migration 0801. Run
`npx supabase test db`: the Phase 1/2 suites catch this immediately. Check Postgres logs.

**Analytics: error about the date range / numbers look shifted by a day**
Ranges must be `from <= to` (enforced since migration 0701). Daily totals are split at the
user's **local** midnight; check the timezone in Settings.

## 5. PWA, service worker and offline

**I deployed but still see the old version**
The service worker serves the cached app until the user taps **Reload** in the "A new version of
Ascend is available" toast (deliberate, so a running timer isn't interrupted). The browser checks
for updates on navigation; to force: DevTools → Application → Service workers → Update /
Unregister, or close all tabs of the app and reopen.

**`fetch('/index.html')` in the console returns an old build**
The service worker answers it from cache. Compare with `curl` from a terminal instead.

**Service worker fails to register in the Claude desktop browser pane on `localhost:4173`**
A limitation of that pane, not of the app. Use `npx playwright test e2e/pwa.spec.ts` or a normal
Chrome window.

**Console shows a Content-Security-Policy violation**
Something tried to load from an origin the policy doesn't allow. If it's legitimate, add the
origin in `security-headers.ts` (one place for production and `vite preview`). Example that
happened: the build inlines small fonts as `data:` URLs → `font-src 'self' data:`.

**`crypto.randomUUID is not a function` on a phone**
The page isn't a secure context (plain `http://` LAN address). `src/lib/uuid.ts` has a fallback;
use it instead of calling `crypto.randomUUID` directly.

## 6. Hosting (Cloudflare)

**Live site shows the setup screen after a push**
Cloudflare Workers Builds rebuilt `main` with the wrong command. Build command must be
`npm run build:hosted` (Cloudflare → Workers & Pages → `project-ascend` → Settings → Build).
Restore immediately with `npx wrangler rollback` (pick the last good version from
`npx wrangler deployments list --name project-ascend`). A build without settings now fails, so
this should not recur.

**Cloudflare build check failed on a commit**
Open the "Workers Builds" check on GitHub for the log. The previous version stays live. Common
causes: wrong build command, type errors (CI fails too), missing `.env.hosted`.

**`error code: 1042` or 404 on the workers.dev address**
The Worker isn't published on that address (wrong account subdomain or workers.dev route off).
`npx wrangler deploy` prints the real URL. The account subdomain is `tamimnawaz-co`.

**`wrangler pages …` fails with "delegating to Workers"**
Cloudflare folded Pages into Workers. The site is a Worker with static assets (`wrangler.jsonc`);
use `npx wrangler deploy` / `npm run deploy:web`.

**`npx wrangler login` times out**
Sign in at dash.cloudflare.com in the browser **first**, then run the command and click Allow
within about two minutes.

## 7. Reminders and push notifications

Work through these in order:

1. **Permission**: Settings → Notifications shows the browser permission. If "blocked", the user
   must allow notifications for the site in browser settings.
2. **Secure context**: push needs HTTPS (or `localhost`). LAN `http://` addresses can't.
3. **iPhone**: Web Push only works from the app added to the Home Screen (iOS 16.4+).
4. **Test**: Settings → "Send a test". An in-app notification should appear at once; the push
   arrives within about a minute (next Worker tick).
5. **Worker running?** `npx wrangler tail ascend-reminders` should show `reminder tick` every
   minute. Supabase API logs should show `POST /rest/v1/rpc/worker_tick` with 200.
6. **Keys match?** The VAPID public key in `.env.hosted` must equal `VAPID_PUBLIC_KEY` in
   `workers/reminders/wrangler.toml`, and the Worker secret `VAPID_PRIVATE_KEY` must belong to the
   same pair. If keys are replaced, every device must subscribe again (toggle push off/on).
7. **Preferences**: the reminder type may be off, or it's inside quiet hours. Reminders more than
   6 h late are cancelled; habit and review prompts more than 15 min late are skipped.

**Worker logs "Missing Worker setting …"**
A var or secret is missing: `npx wrangler secret list --config workers/reminders/wrangler.toml`
must show `SUPABASE_SERVICE_ROLE_KEY` and `VAPID_PRIVATE_KEY`; the other three are `[vars]`.

**Worker logs "Illegal invocation"**
`fetch` was called unbound in the Workers runtime. Keep the wrapper
`fetch: (input, init) => fetch(input, init)` in `tick.ts`.

**Push library refuses an `http://` endpoint in tests**
Only the integration test uses a local receiver; the `ALLOW_INSECURE_PUSH` seam exists for that
(localhost only). Never set it in production.

## 8. Tests and CI

**pgTAP fails only at certain times of day (passes later)**
The test used a fixed time of day (e.g. 08:00 UTC) and the run landed inside a real grace
window. Use `tests.safe_time()` (an hour ago) or tomorrow's date for anything time-sensitive.
Reproduce by setting the time to "5 minutes ago".

**E2E: "strict mode violation: getByText(…) resolved to 2 elements"**
Text also appears elsewhere (often in a screen-reader-only label). Use `{ exact: true }` or a
role-based locator.

**E2E: WebKit tests "flaky" on Windows (`browserContext.newPage` crash)**
Playwright WebKit on Windows crashes under memory pressure. Local config uses 2 workers and 1
retry; retried passes are reported as flaky, never hidden. CI (Linux) doesn't have this problem.

**E2E uses an old build or old security headers**
Playwright reuses a server already on port 4173 locally. Stop any `vite preview` you started
(`Get-NetTCPConnection -LocalPort 4173` → `Stop-Process`) and rerun.

**E2E won't start: "Found another Vite preview process for this project … (PID n)"**
Vite keeps a lock file per running `vite preview`/`dev`. After a crash or restart the lock can
outlive the process (the PID may now belong to something unrelated). If nothing listens on the
port (`Get-NetTCPConnection -LocalPort 4173`), delete `node_modules\.vite\lock\*.json` and rerun.
A running `npm run dev` holds its own lock: stop it before the E2E run if Vite complains.

**CI fails "Generated types match the schema"**
Regenerate and format the types (see §2) and commit them with the migration.

**CI fails `npm audit`**
A production dependency has a known vulnerability: update it. Dev-only advisories are allowed
(see DEVELOPER_GUIDE §10).

**CI warns "Node.js 20 is deprecated"**
Update the `uses: actions/…@vN` versions to the latest major (`gh api repos/actions/checkout/releases/latest`).

## 9. Hosted database (Supabase)

**The app can't reach the database after a quiet week**
Free projects pause after about a week without use. Supabase dashboard → project → Restore.

**`supabase db push` says "Local database is up to date" but hosted isn't**
Supabase CLI v3 targets the local stack by default. Add `--remote`.

**Advisors: "Signed-In Users Can Execute SECURITY DEFINER Function" (32 warnings)**
Expected: these are the app's API functions, each checking the caller. A new warning for a
function that should be internal means it belongs in `private` or needs execute revoked.

**Advisors: unindexed foreign key**
Add an index in a new migration if rows are deleted or filtered by that column (see migration
1000 for `habits.goal_id`).

## Still stuck?

1. Reproduce locally with the full stack and `npx playwright test --headed -g "<test name>"`.
2. Read the TESTING.md log: the same symptom may be there with its root cause.
3. Write the finding into this file once solved.
