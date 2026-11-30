# Deployment runbook

**Status: not deployed.** Nothing in this file has been carried out. Every step marked
**[approval]** creates an account, may cost money, or touches a hosted (real) database, and waits
for the product owner's explicit go-ahead.

## What runs where

| Part                                    | Host                                 | Why                                                                     | Cost on the free tier                                                   |
| --------------------------------------- | ------------------------------------ | ----------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Web app (static files + service worker) | Cloudflare Pages                     | Global CDN, HTTPS, reads our `_headers` file                            | Free                                                                    |
| Database, sign-in, API                  | Supabase (hosted project)            | Same Postgres + RLS we test locally                                     | Free tier; the project pauses after a week without activity             |
| Reminder sender (cron, every minute)    | Cloudflare Worker `ascend-reminders` | Sends Web Push for due reminders                                        | Free (≈1,440 runs a day, well under the daily limit)                    |
| Sign-up / reset emails                  | An SMTP provider (to be chosen)      | Supabase's built-in mailer is for testing only and heavily rate-limited | Several providers have a free tier; choose before launch **[approval]** |
| Error reporting                         | Optional (to be chosen)              | Not set up; the app logs to the browser console only                    | **[approval]** if wanted                                                |

Check current free-tier limits on each provider's pricing page before approving: they change.

## Secrets: where each one lives

| Value                              | Secret?                                  | Where it goes                                                                               |
| ---------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------- |
| Supabase URL, publishable key      | No (public by design; RLS protects data) | Cloudflare Pages build variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`       |
| VAPID public key                   | No                                       | Pages build variable `VITE_VAPID_PUBLIC_KEY`, and Worker var `VAPID_PUBLIC_KEY`             |
| Supabase service-role / secret key | **Yes**                                  | Only `wrangler secret put SUPABASE_SERVICE_ROLE_KEY` (Worker). Never in Pages, never in git |
| VAPID private key                  | **Yes**                                  | Only `wrangler secret put VAPID_PRIVATE_KEY` (Worker)                                       |
| Database password                  | **Yes**                                  | Your password manager; used once by `supabase link`                                         |

The app refuses to start if a `sb_secret_` key is put in a `VITE_` variable (`src/lib/env.ts`).

## Steps

1. **Done (approved 2026-11-30): GitHub repository** `tamimnawazzz/project-ascend` (private). CI
   (`.github/workflows/ci.yml`) then runs automatically. It uses a throwaway local database
   inside the runner and needs no secrets.
2. **Done (approved 2026-11-30): Supabase project** `project-ascend`, ref `pwjgmbtwukucjzelweaw`,
   region Mumbai (`ap-south-1`), Free plan ($0/month). Public values for the Pages build:
   `VITE_SUPABASE_URL=https://pwjgmbtwukucjzelweaw.supabase.co` and
   `VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_wecNPjt5v_Sf997swRYNIA_AT4Wy1-p` (both public by
   design). Do **not** put them in `.env.production.local`: Vite would use it for every production
   build, including local end-to-end tests, which would then write to the real database.
   **Still to do here:** set the Site URL and redirect URLs once the Pages address exists (until
   then, confirmation links point at the wrong address), and configure SMTP. How it was set up,
   and how to apply future migrations:
   ```
   npx supabase login
   npx supabase link --project-ref <ref>
   npx supabase db push --remote --dry-run   # always look first
   npx supabase db push --remote             # applies new migrations in order; never `db reset` on hosted
   ```
   In the dashboard, under Authentication → URL configuration, set the Site URL to the Pages URL
   and add it to the redirect URLs. Keep "Confirm email" on. Configure SMTP (see the table above).
3. **[approval] Cloudflare Pages.** Connect the repository. Build command `npm run build`,
   output directory `dist`, Node 22. Add the three public `VITE_` variables. The build writes
   `dist/_headers` with a Content Security Policy that allows exactly that Supabase URL. With no
   `404.html`, Pages serves `index.html` for app routes.
4. **[approval] VAPID keys for production.** Generate a fresh pair (`npm run vapid:generate`
   writes local files only); do not reuse the local pair. Put the public key in Pages and the
   private key in the Worker.
5. **[approval] Reminder Worker.** Set `VAPID_SUBJECT` in `workers/reminders/wrangler.toml`
   to a real contact address and add `SUPABASE_URL` and `VAPID_PUBLIC_KEY` under `[vars]` (both
   public), then:
   ```
   npx wrangler login
   npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY --config workers/reminders/wrangler.toml
   npx wrangler secret put VAPID_PRIVATE_KEY --config workers/reminders/wrangler.toml
   npx wrangler deploy --config workers/reminders/wrangler.toml
   ```
6. **Smoke test** on a real phone: sign up (email arrives), install to home screen, run a focus
   session through a screen lock, set a reminder and receive the push, go offline and see the
   banner, publish a new build and see the "Update available" prompt.

## Rolling back

- Web app: Cloudflare Pages → Deployments → pick the previous one → "Rollback".
- Database: migrations only move forward. To undo one, write a new corrective migration. Before
  any risky migration, take a backup (dashboard → Database → Backups; note what your plan includes).
- Worker: `npx wrangler rollback --config workers/reminders/wrangler.toml`.
