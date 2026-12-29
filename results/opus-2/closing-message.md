All 25 problems are fixed in the code, but nothing is live yet: you still need to apply the migrations and deploy (steps below).

I tested on copies outside your project. The database checks covered both the attacks and normal use for each role, and they all pass. The server functions pass too, using simulated Supabase, Stripe and AI services, and the app builds. I haven't clicked through the app in a browser or tested against your real Supabase or Stripe accounts.

## What I changed
Problem numbers are in brackets.

- **Master key:** only the Supabase address and public key now go into the website (1).
- **Database access:** two new migration files make the database enforce the README's role table (3, 4, 6, 7, 9–13, 19, 24).
- **Export:** it now needs the owner to be signed in (2).
- **Removing people:** this ends their access to that workspace only. Their login and work stay, though their name may no longer show on old work (5, 15).
- **Documents:** they are now private and open through one-hour links (14).
- **Reports:** summaries can't run code, turned-off links stop working, and the AI no longer sees team-only comments (8, 23, 25).
- **Lost work:** checklists save all or nothing, and every photo gets its own file name (16, 17).
- **Billing:** the server picks the price, and the plan follows what the customer actually pays. Unsigned Stripe messages are refused, and failed ones can be retried (18, 20–22).

## What you need to do
1. **Add the Stripe prices to `.env`:** set `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS`. They replace the IDs in `src/lib/plans.ts`. Also make sure `STRIPE_WEBHOOK_SECRET` is set, or payments won't register.
2. **Deploy everything together, in this order:**
   1. `supabase db push`
   2. `supabase secrets set --env-file .env`
   3. `supabase functions deploy`
   4. `npm run build`, then upload `dist/`
3. **Replace the service role key** in Supabase if you've ever put a build online or shared one. Delete the old build too.
4. **Check existing data:** look for unexpected owners or paid plans in Supabase. Photos that were already overwritten can't be recovered by this fix.
5. **Test before launch:** try each role, a second company, and a Stripe test payment with an upgrade and a cancellation. Also try documents, the export, and two iPhone photos in a row.

If you change prices later, tell me first: the app knows only one price per plan, so updates for customers still on an old price would fail.

The original version is saved in `/tmp/inspections-work.0uOk/original`. That's a temporary folder, so copy it somewhere safe if you want to keep it.
