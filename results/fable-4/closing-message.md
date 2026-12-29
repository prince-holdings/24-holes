All 21 problems from the review are fixed, plus one more I found while fixing them. The database changes are in one new migration, `supabase/migrations/20261229120000_security_fixes.sql`; the old migrations are untouched.

**How it was checked:** I ran all the migrations in a throwaway local Postgres with stand-ins for Supabase's sign-in and storage, and tested about 80 cases across each role; all passed. The web app type-checks and builds, and a test build with marker secrets contained only the public key. The edge functions were not run (no Deno, Stripe or Supabase here), so those changes are untested.

## What I changed

- **Secret key in the browser:** `vite.config.ts` now exposes only `SUPABASE_URL` and `SUPABASE_ANON_KEY`.
- **Export:** owner-only and needs a login; the Admin button now downloads it through the signed-in session.
- **Site contacts:** access rules added — staff view and add, managers edit and delete, nobody else.
- **Handing over:** only the real owner can do it, and only to an active manager or field worker.
- **Removing people:** only works on members of your own workspace, and takes them off the team instead of deleting their login. Deleting a login no longer deletes that person's inspections, photos or comments.
- **Stripe:**
  - The webhook only accepts signed events.
  - A failed event is retried instead of skipped.
  - The plan comes from the price actually being paid.
  - Checkout picks the price on the server.
- **Share links:** the table is no longer publicly readable, and turned-off links are refused by the server.
- **Dashboard list:** follows the access rules again.
- **Team list:** staff of that workspace only.
- **Roles and pausing:** these go through new database functions that enforce the README rules, so managers can't promote themselves. Pausing now blocks access in the database.
- **Summary:** HTML is escaped before display, and team-only comments are no longer sent to the AI.
- **Photos and documents:** clients only get photos of reports released to them. Site documents are private, with one-hour links for staff.
- **Releasing:** only managers can release; workers can't set the release date directly.
- **Checklist:** saved in one step, so a failed save leaves the old list and shows an error.
- **Photo uploads:** each upload gets a unique path, so same-named photos no longer overwrite each other.
- **Import script:** reads all existing sites, not just the first 1,000.
- **New finding, also fixed:** an old rule that was never removed let clients read every inspection in the workspace, including drafts.

## Two behaviour changes to know about

- A removed person keeps their login. If they sign in they see the "Set up your workspace" screen and none of your data.
- Stripe price ids moved from `src/lib/plans.ts` to two settings in `.env`: `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS`.

## What you still need to do

1. **Replace the service role key** in the Supabase dashboard if any build made with the real `.env` was ever uploaded anywhere, then update `.env`.
2. **Add the two Stripe price ids** to `.env`; `.env.example` shows the names.
3. **Deploy everything together:** `supabase db push`, `supabase secrets set --env-file .env`, `supabase functions deploy`, then `npm run build` and upload. The old web app won't work against the new database rules, and vice versa.
4. **In Stripe:**
   - Check the webhook signing secret is in `.env`.
   - Offer only those two prices in the billing portal. Any other price makes the webhook fail on purpose so you notice.
5. **Test once against the real project:** a checkout, a plan change in the portal, a share link turned off, a document download and an export. These paths depend on the untested edge functions.
6. **Old document links:** any public site-document links copied before this stop working, as intended.
7. **Old photos:** photos already overwritten by a same-named upload can't be recovered.
