# Local test accounts

These accounts exist **only in the local Supabase stack on this PC** (`npx supabase start`).
They are not real accounts and do not work anywhere else. A `npx supabase db reset` deletes them.

| Purpose                           | Email                   | Password          |
| --------------------------------- | ----------------------- | ----------------- |
| Manual / phone testing (verified) | `visual-check@e2e.test` | `Ascend-e2e-2026` |

The password is the same `TEST_PASSWORD` used by the end-to-end tests (`e2e/helpers.ts`).
Browser tests create their own throwaway accounts (`*@e2e.test`) on each run.

The manual-test account can be given ~6 weeks of sample focus history for reviewing charts:
`docker exec -i supabase_db_project-ascend psql -U postgres -d postgres < supabase/dev/seed_visual_check.sql`
(local only; safe to re-run). The sample sessions are inserted directly, so they carry **no XP** — XP only comes from real actions in the app.

To create another verified local account: sign up at http://localhost:5173/register on the PC and
open the confirmation email in the local inbox at http://127.0.0.1:54324.
