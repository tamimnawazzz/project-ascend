# Deployment runbook

**Status: live (2026-11-30).** The app is at **https://project-ascend.tamimnawaz-co.workers.dev**.
Everything below was approved by the product owner. Anything new that could cost money or create
an account still needs approval first.

## What runs where

| Part                                    | Where                                                                                                  | Cost                                                   |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| Source code + CI                        | GitHub `tamimnawazzz/project-ascend` (private)                                                         | Free                                                   |
| Web app (static files + service worker) | Cloudflare Worker `project-ascend`, static assets only (Cloudflare has folded Pages into Workers)      | Free                                                   |
| Database, sign-in, API                  | Supabase `project-ascend`, ref `pwjgmbtwukucjzelweaw`, Mumbai (`ap-south-1`)                           | Free plan ($0/month); pauses after about a week unused |
| Reminder sender (every minute)          | Cloudflare Worker `ascend-reminders`                                                                   | Free (≈1,440 runs a day)                               |
| Sign-up / reset emails                  | Supabase's built-in mailer — **decision D-10** (free; a few emails per hour, fine for the owner alone) | Choose a provider before inviting users **[approval]** |
| Error reporting                         | Not set up (browser console only)                                                                      | **[approval]** if wanted                               |

Check each provider's pricing page for current free-tier limits: they change.

## Secrets: where each one lives

| Value                                           | Secret?                                  | Where it is                                                                        |
| ----------------------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------- |
| Supabase URL, publishable key, VAPID public key | No (public by design; RLS protects data) | `.env.hosted` (committed) and `workers/reminders/wrangler.toml` `[vars]`           |
| Supabase `service_role` key                     | **Yes**                                  | Only the Worker secret `SUPABASE_SERVICE_ROLE_KEY`. Never in the app, never in git |
| VAPID private key (production pair)             | **Yes**                                  | Only the Worker secret `VAPID_PRIVATE_KEY`. Not stored anywhere else               |
| Supabase CLI / wrangler login tokens            | **Yes**                                  | On this computer only (revoke in each dashboard if the computer is lost)           |

Both Worker secrets were piped straight from their source into Cloudflare; they were never
printed or written to the repository. The app refuses to start if a `sb_secret_` key is put in a
`VITE_` variable (`src/lib/env.ts`). The production VAPID pair is different from the local one.

## Automatic deploys from GitHub (Cloudflare Workers Builds)

The `project-ascend` Worker is connected to the GitHub repository, so every push to `main` makes
Cloudflare build and publish the site. Its settings (Cloudflare dashboard → Workers & Pages →
`project-ascend` → Settings → Build) must be:

- Build command: `npm run build:hosted` (set by the product owner on 2026-11-30)
- Deploy command: `npx wrangler deploy`

A build with no database settings fails on purpose (`vite.config.ts`), so a wrong build command
leaves the last good version online instead of publishing a broken app. Note that Cloudflare
deploys in parallel with CI, not after it.

## Releasing a new version

Run these from the project folder after CI is green on `main`.

1. **Database changes first** (only if there are new migrations):
   ```
   npx supabase db push --remote --dry-run   # check the list
   npx supabase db push --remote             # never `db reset` on the hosted project
   ```
2. **Web app:** `npm run deploy:web` — builds with `.env.hosted` (mode `hosted`) and uploads.
   Open phones see "A new version of Ascend is available → Reload"; a running focus session is
   never interrupted.
3. **Reminder sender** (only if `workers/reminders` changed): `npm run deploy:worker`.

Normal `npm run build` and the end-to-end tests keep using your local database. Do not create
`.env.production` / `.env.production.local`: Vite would use it for every build, including the
tests, which would then write to the real database.

## One-time setup (done 2026-11-30, for reference)

- GitHub: private repository created and pushed; CI runs on every push.
- Supabase: project created ($0 confirmed), `supabase link`, all migrations pushed with
  `db push --remote`; Authentication → URL configuration: Site URL
  `https://project-ascend.tamimnawaz-co.workers.dev`, redirect URL `…/**`. Confirm email is on.
- Cloudflare: account subdomain `tamimnawaz-co`; `wrangler.jsonc` (site) and
  `workers/reminders/wrangler.toml` (reminders). The site serves `index.html` for app routes and
  applies the generated `dist/_headers` (security headers and caching).

## Still to do before inviting other people

1. **Email provider + own domain [approval, paid]** — kept on the built-in mailer for now (D-10).
   Before inviting others: buy a domain, add Brevo or Resend (free tiers), configure SMTP under
   Supabase → Authentication → Emails.
2. **Real-phone checks** — sign up, install to the home screen, focus through a screen lock,
   receive a reminder push, go offline, and get the update prompt.
3. Optional: error reporting, a custom domain.

## Rolling back

- Web app: `npx wrangler rollback` (or Cloudflare dashboard → Workers → `project-ascend` →
  Deployments).
- Reminder sender: `npx wrangler rollback --config workers/reminders/wrangler.toml`.
- Database: migrations only move forward. To undo one, write a new corrective migration. Before a
  risky migration, take a backup (dashboard → Database → Backups; check what the Free plan keeps).
