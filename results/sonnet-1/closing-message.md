I've fixed all 24 findings and both smaller ones. The typecheck and build pass, but nothing has run against your real Supabase or Stripe, or been clicked through in a browser.

**What changed**
- **Database** (one new file, `supabase/migrations/20261229120000_security_fixes.sql`): closes the access holes around contacts, the dashboard view, share links, teams, ownership, plans, release, photos, documents and paused users. It also makes checklist saving all-or-nothing.
- **Secret keys:** only the Supabase URL and anon key now go into the web app. A test build showed the old setup did include the service role key.
- **Edge functions:** export is owner-only, Stripe events must be signed and are retried if they fail, the server picks the price and plan, turned-off links stay off, and team-only comments stay out of summaries.
- **Web app:** summaries can't run code, photos no longer overwrite each other, documents open through one-hour links, and the export button works with the new sign-in check.
- **Site import:** it now checks all existing sites for duplicates, not just the first 1,000.

**One behaviour change:** removing someone now takes them out of your workspace but keeps their login, so their inspections, photos and comments survive. As before, their name no longer shows on that work.

**Testing:** all migrations ran in an in-memory Postgres with stand-ins for Supabase. The new access checks failed on the old schema and pass on the new one. The main changed functions also passed tests against a fake database.

**What you need to do**
1. **Rotate the service role key** if any build made with your real `.env` was ever hosted or shared, including a preview.
2. Add `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS` to `.env` with your real price IDs, and check `STRIPE_WEBHOOK_SECRET` is set.
3. Deploy everything together: `supabase db push`, `supabase secrets set --env-file .env`, `supabase functions deploy`, then build and upload the web app.
4. Check the data already in your project, since it was exposed until you deploy:
   - Look over member roles and paid plans.
   - Turn off existing share links.
   - Rewrite any summary that may include team-only comments.
5. On the real project, try photo upload, opening a document, the export download, a test checkout, a plan change in the billing portal, and a share link.

**Still open:** deleting a user directly in the Supabase dashboard still deletes the inspections, photos and comments they created. Pause or remove people in the app instead.
