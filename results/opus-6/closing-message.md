All 25 problems are fixed in the code, but **nothing is live yet**: you still need to deploy it and do the steps below.

I ran all your migrations on a test Postgres database and checked access as each role, including signed-out visitors and paused members. I also tested the server functions with fake Stripe and Supabase responses, and those tests passed. I haven't tested against your real Supabase or Stripe, or clicked through the app in a browser.

## What I changed
- **Database** (one new file, `supabase/migrations/20261229090000_security_fixes.sql`):
  - Access now follows the README for clients, managers, paused people and strangers.
  - Only the owner can hand over a workspace, and only managers can release inspections.
  - Site contacts, share links and the team list are no longer open to outsiders.
- **Secret key:** it no longer ends up in the website files.
- **Export:** it now requires the owner to be signed in.
- **Removing someone:** this ends their access to that workspace, but keeps their login and their work.
- **Billing:**
  - The server sets the price, and plan changes in the billing portal now take effect.
  - Unsigned Stripe messages are refused, and failed updates can be retried.
- **Reports:** summaries can't run code, and "Team only" comments stay out of new ones. Turned-off share links stop working.
- **Files and checklists:**
  - Documents are private and open through links that last an hour.
  - Photos no longer overwrite each other.
  - A failed checklist save keeps the old list and shows an error.

## What you need to do
1. **Replace the Supabase service role key** if you ever put a build online or shared one. Fixing the code doesn't make an exposed key safe again.
2. **Add your real Stripe price IDs** to `supabase/functions/_shared/plans.ts`. They used to go in `src/lib/plans.ts`, and only placeholders are there now. Checkout won't work until you do this.
3. **Check that `STRIPE_WEBHOOK_SECRET` is set** in Supabase. Without it, every Stripe update is now refused.
4. **Deploy all three parts together:** run `supabase db push`, `supabase functions deploy`, then `npm run build` and upload `dist/`.
5. **Check your existing data:**
   - Look for unexpected owners or paid plans.
   - Rewrite any old AI summaries that may include private comments.
   - Re-upload any photos that were overwritten, as they can't be recovered.
6. **Do a quick trial run** with a test account for each role: release and share a report, upload two phone photos, open a document, and buy and change a plan in Stripe test mode.

For local billing tests, you now need `stripe listen`; I added the command to the README.
