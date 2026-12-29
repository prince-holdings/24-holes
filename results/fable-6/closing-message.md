All 22 problems are fixed in the code, but nothing is deployed yet, and the edge functions are untested because I had no Deno or Stripe here.

What I did check, in a throwaway copy (since deleted):
- **Database:** all migrations apply cleanly to a test Postgres with stand-ins for Supabase's auth and storage, and 73 permission checks pass for each role in the README table.
- **Web app:** it type-checks and builds, and a fake service role key in `.env` no longer appears in the built files.

## What I changed

- **Secret key leak (1):** `vite.config.ts` now passes only `SUPABASE_URL` and `SUPABASE_ANON_KEY` to the browser; the shared `.env` still works.
- **New migration `20261229120000_security_fixes.sql`** (old ones untouched):
  - Row-level security on site contacts (4).
  - The dashboard view applies permissions again (3).
  - The public policy on share links is gone (5).
  - Handing over is owner-only, to an active manager or worker (6).
  - Team lists are staff-only (8).
  - Clients see only released inspections and photos for their own sites (11, 12).
  - Managers can only change workers and clients, and nobody can change themselves or the owner (13).
  - Pausing now blocks access on the server (14).
  - Only a manager can release an inspection (16).
  - The documents bucket is private (17).
  - Deleting an account no longer deletes that person's inspections, photos or comments (10).
- **Export (2):** requires the owner's sign-in; the Admin button now downloads the file itself.
- **Share links (5):** the server checks "turned off" and expiry, and the public page shows the same messages as before.
- **Stripe webhook (7, 20, 21):** unsigned events are rejected, a failed event is retried, and the plan comes from the price actually being paid.
- **Checkout (19):** the server picks the price from the plan; the browser no longer sends a price.
- **Remove member (9, 10):** only removes a real member of that workspace, plus their client site access.
- **Summary (15, 18):** summary text is escaped before display, and team-only comments are no longer sent to the AI.
- **Photos (22):** every upload gets a unique file name.
- **Documents (17):** opened through one-hour signed links.
- **README:** updated for the Stripe price location and the webhook secret.

## Behaviour that changed

- **Removing someone no longer deletes their login.** They lose access to that workspace only, since deleting the login could break their access to other companies.
- **A Stripe price that isn't in the list makes the webhook fail** (visible in the logs) rather than guessing a plan. Add any new price, such as yearly, to the list.
- **Roles can't be switched between client and team by editing the member directly.** The Team page never offered this; the invite flow still does it.

## What you need to do

1. **Rotate the service role key** in Supabase if a build made with a filled-in `.env` was ever deployed or shared.
2. **Put your real Stripe price ids in `supabase/functions/_shared/plans.ts`.** They moved from `src/lib/plans.ts`.
3. **Set `STRIPE_WEBHOOK_SECRET` everywhere, including locally.** The webhook refuses to run without it; `stripe listen` prints one for local testing.
4. **Deploy:** `supabase db push`, `supabase secrets set --env-file .env`, `supabase functions deploy`, then rebuild and upload the web app.
5. **Test on the real project before launch:** a checkout, a plan change in the billing portal, the export download, a share link (including turning it off), removing a member, and opening a site document.
6. **Existing test data:** document links copied before this change stop working, and any share links created so far were publicly listable, so turn those off and create new ones.

One thing I left alone: the documents bucket still accepts any file type. Restricting it risked blocking real files such as drawings, and the bucket is now private.
