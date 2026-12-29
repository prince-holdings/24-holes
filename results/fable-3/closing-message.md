All the fixes are in, in `inspections-app/`. The database changes passed permission tests on an in-memory Postgres standing in for Supabase, and the web app type-checks and builds. The edge functions were not run (no Deno here), so test checkout, the webhook, export and share links once deployed.

## What changed

- **New migration** `supabase/migrations/20261229090000_security_fixes.sql` (old migrations untouched):
  - Site contacts now have row-level security.
  - Share-link tokens can no longer be listed.
  - The dashboard view respects permissions again.
  - Paused members are blocked in the database, not just the app.
  - Managers can only pause workers and clients; nobody can make themselves or anyone else owner by editing roles.
  - Handing over only works for the real owner, to an active manager or worker.
  - The team list is staff-only.
  - Clients only get photos from released inspections on their own sites.
  - The site-documents bucket is private.
  - Only a manager can release, on insert as well as update.
  - Checklist saving is one all-or-nothing call.
- **One more hole found while testing:** an earlier migration dropped a policy under the wrong name, so clients could read every inspection in the company, drafts included. The new migration drops it.
- **Secrets in the browser:** `vite.config.ts` and `src/lib/env.ts` now pass only `SUPABASE_URL` and `SUPABASE_ANON_KEY` to the web app. A build with a dummy service-role key in the environment came out without it.
- **Export:** `export-workspace` now requires a signed-in owner; the Admin page fetches the file with the owner's session and saves it.
- **Share links:** `shared-inspection` now checks "turned off" itself, with the same messages as before.
- **Stripe:**
  - The webhook rejects anything without a valid signature.
  - The plan comes from the price being paid, so billing-portal changes are picked up.
  - A failed event is retried instead of skipped.
  - Checkout looks up the price on the server from the plan name.
- **Remove member:** it now takes the person off that team only. Their login is no longer deleted, and inspections, photos and comments they made are kept.
- **Summary:** the text is escaped before display, and team-only comments are no longer sent to the AI.
- **Photos:** each upload gets a unique path, so same-named photos no longer overwrite each other.
- **Documents:** links are now one-hour signed links for staff.
- **Housekeeping:** `README.md`, `.env.example`, `supabase/config.toml` and `src/integrations/supabase/types.ts` are updated to match.

## Not changed

- **Sign-out:** I was wrong about this one. The installed Supabase library does revoke the session on the server with `scope: "local"`, so it was already fine.
- **Invite emails:** any free account can still send up to 40 invites a day with its own workspace name in the subject. Reducing that is a product decision (lower cap for free plans, or a fixed subject line).
- **Downgrades:** a workspace keeps its existing staff after dropping to a smaller plan; the limit only applies to new invites.

## What you need to do

1. Add `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS` to `.env` (the price ids no longer live in `src/lib/plans.ts`) and make sure `STRIPE_WEBHOOK_SECRET` is set.
2. Run `supabase db push`, `supabase secrets set --env-file .env`, `supabase functions deploy`, then rebuild and upload the web app.
3. If a build made with the old config was ever deployed or shared, rotate the service-role key in Supabase.
4. In the Stripe billing portal settings, allow switching between those two prices only; a subscription on any other price is ignored by the webhook.
5. Run one test-mode checkout, a plan change in the portal and a cancellation, and confirm the plan updates on the Admin page.
6. Any site-document links already copied somewhere stop working, because the bucket is now private. Staff open documents from the app as before.
