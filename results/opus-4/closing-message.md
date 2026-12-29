All 25 problems are fixed in the code, but **nothing is live yet**: you still need to apply the migrations and deploy (steps below).

I tested on a temporary copy, and everything passed:
- The app builds, and the secret key is no longer in the public files.
- All the migrations run in a test Postgres database, where I checked what each role can and can't do.
- I ran the changed server functions, except the AI summary, against fake Supabase and Stripe services. I didn't click through the app or use your real Supabase or Stripe accounts.

## What I changed
- **Secret key (1):** only the Supabase address and public key now reach the browser.
- **Access rules (3–6, 10–16):** these now match the README, and paused people lose all access. This is in `20261229090000_lock_down_access.sql`.
- **Documents (16):** files are now private and open through links that last an hour.
- **Export (2):** only the signed-in owner can download it.
- **Removing people (7, 8):** this only takes them out of your workspace. Their inspections, photos and comments stay.
- **Billing (9, 18–20):** unsigned Stripe messages are refused, failed ones can be retried, and the server sets the price. The plan follows the price the customer actually pays.
- **Checklists and photos (21, 22):** a failed save keeps the old checklist, and photos can't overwrite each other.
- **Reports (17, 23–25):** summaries can't run code, and only managers can release. Team-only comments stay out of AI summaries, and turned-off links stop working.

**You'll notice two differences:** a removed person keeps their login, but it no longer opens your workspace. AI summaries now only use comments marked for the client.

## What you need to do
1. **Replace the Supabase service role key** if you've ever put a build online or shared one. Also delete the old build.
2. **Add your Stripe price IDs** in `supabase/functions/_shared/plans.ts`; it only has placeholders. They no longer go in `src/lib/plans.ts`.
3. **Set `STRIPE_WEBHOOK_SECRET`** to your webhook's signing secret. Without it, every Stripe message is now refused.
4. **Deploy everything together**, in this order: `supabase db push`, `supabase secrets set --env-file .env`, `supabase functions deploy`, then `npm run build` and upload `dist/`.
5. **Re-add any test photos that share a file name.** Photos that were already overwritten can't be recovered.
6. **Try it before launch** with an owner, manager, worker and client account. Include a Stripe test payment, a plan change in the billing portal, and opening a document.

**One small gap remains:** an owner or manager with technical skills could turn a client into a worker directly through the database, getting around the plan's people limit. It doesn't expose any data, and I can close it if you'd like.
