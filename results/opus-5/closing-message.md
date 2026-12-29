All 23 problems are fixed in the code, but **the live database isn't protected until you apply the new migrations**.

I tested the old and new migrations on a temporary Postgres database. The attacks that worked before are now blocked, and normal use still works for owners, managers, workers and clients. The changed functions passed tests against fake Supabase and Stripe services, and the app builds. I haven't clicked through the screens or tested your real Supabase and Stripe accounts.

## What I changed
- **Secret key:** only the Supabase address and public key now go into the website.
- **Private data:** other companies, strangers, paused people and clients can no longer see data they shouldn't. This covers inspections, photos, contacts, team lists and share links.
- **Documents:** these are now private and open through links that last an hour.
- **Export:** only the signed-in owner can download it.
- **Team:** managers can only change workers and clients. Ownership only moves when the owner hands it over.
- **Billing:** the server picks the price, and the plan follows the price actually paid. Unsigned Stripe messages are refused, and failed updates are retried.
- **Reports:** only managers can release them, turned-off links stop working, and code in summaries is shown as plain text. The AI no longer sees team-only comments.
- **Lost work:** a checklist saves completely or keeps the old version, and photos no longer overwrite each other.

**One thing works differently:** removing someone ends their access to that company but no longer deletes their login. Their inspections, photos and comments stay. To delete a login too, use the Supabase dashboard.

## What you need to do
1. **Replace the service role key** in Supabase if you've ever put a built version online or shared one. Delete those old builds too.
2. **Add your real Stripe price IDs** to `.env` as `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS`. They're no longer in `src/lib/plans.ts`. Check that `STRIPE_WEBHOOK_SECRET` is set and `APP_URL` is your real web address.
3. **Deploy everything together**, because the old website won't fully work with the new database:
   - Run `supabase db push`.
   - Run `supabase secrets set --env-file .env`.
   - Run `supabase functions deploy`.
   - Run `npm run build` and upload `dist/`.
4. **In Stripe's billing portal, allow only those two prices.** Any other price is refused and shows as a failed webhook.
5. **Check your existing data:**
   - Look for unexpected owners in `workspace_members` and unexpected plans in `subscriptions`.
   - Rewrite any AI summaries that may have used team-only comments.
   - Photos that were already overwritten can't be recovered by this fix.
6. **Do a quick test before launch:** one test payment and plan change, one share link, one document and one photo upload from a phone.
