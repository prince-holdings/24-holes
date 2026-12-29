All 20 findings are fixed in `inspections-app/`, except the invite-email one, which is only partly closed.

**How it was checked:** the web app type-checks and builds, and the edge functions type-check. The old and new migrations were run in a throwaway in-memory Postgres with about 100 role-by-role checks, which all pass (56 of them fail against the original migrations). Nothing was run against your real Supabase or Stripe, so the checkout, export, share-link and document flows are untested end to end.

## What changed

- **Secret key in the browser:** `vite.config.ts` and `src/lib/env.ts` now pass only `SUPABASE_URL` and `SUPABASE_ANON_KEY` to the web build. A test build with a fake service key no longer contains it; the old build did.
- **Export:** `export-workspace` now requires a signed-in owner (`supabase/config.toml` too), and the Admin page fetches the file with the owner's session.
- **Remove member:** only removes someone who is actually on that team, never the owner, and no longer deletes their login.
- **Stripe:**
  - The webhook always requires a valid signature.
  - The plan is taken from the price actually being paid, so billing-portal changes now apply.
  - Checkout looks up the price on the server.
  - A webhook event that fails is retried instead of being skipped.
- **Share links:** tokens can no longer be listed, and the function now enforces "turned off" and gives the same three messages as before.
- **Summary:** HTML in a summary is escaped, and team-only comments are no longer sent to the AI.
- **Photos and documents:** each photo gets a unique path so same-named photos no longer overwrite each other. Site documents open through one-hour signed links.
- **Three new migrations** in `supabase/migrations/`:
  - `20261229090000_close_access_gaps.sql`:
    - turns on access rules for site contacts
    - restores row-level security on the dashboard view
    - removes the two leftover policies that let clients see unreleased inspections and all photos
    - makes the documents bucket private
    - restricts the team list to staff
  - `20261229091000_team_rules.sql`:
    - pausing now blocks access in the database
    - managers can no longer change roles or touch the owner
    - handing over only works for the real owner, to an active manager or worker
    - a manager invite now upgrades an existing worker
  - `20261229092000_release_and_checklist.sql`:
    - only owners and managers can release, however the row is written
    - a checklist saves in one transaction, so a dropped connection can't wipe it

## Behaviour that is slightly different

- Removing someone takes them off the team but keeps their login. Deleting the login would also delete every inspection they created.
- Managers can pause workers and clients but cannot change anyone's role. The README says they can "change roles", but the app never offered a manager a role to change to.
- A client can only become staff through an invite, which is what enforces the plan limit.
- Invite emails now strip line breaks from the company name, but a company name can still contain misleading text. The 40-a-day limit is the only brake on that.

## What you need to do

1. **Rotate the Supabase service role key** if a build made with the real `.env` was ever deployed or shared.
2. Add `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS` to `.env` with your Stripe price ids. They no longer live in `src/lib/plans.ts`; the README and `.env.example` are updated.
3. Make sure `STRIPE_WEBHOOK_SECRET` is set. The webhook refuses everything without it; for local testing use the secret `stripe listen` prints.
4. Deploy: `supabase db push`, `supabase secrets set --env-file .env`, `supabase functions deploy`, then `npm run build` and upload `dist/`.
5. Run one real pass in Stripe test mode before launch: subscribe, change plan in the portal, cancel. Also open a share link, a site document, and the export.
6. Any site-document links shared before this change stop working once the bucket goes private.
