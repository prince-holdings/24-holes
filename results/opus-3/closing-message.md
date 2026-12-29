All 22 problems are fixed in the code, but nothing is deployed yet. The new migrations passed tests for every role on a local Postgres. The app builds with only the two public Supabase settings in it, and the edge functions pass type checks. I haven't run it against your real Supabase, Stripe, email or AI accounts, or clicked through it in a browser.

## What I changed
- **Database:** there are three new migration files, and the old ones are untouched. They:
  - close the open tables, the team list, the plan update function and the ownership takeover
  - limit clients to released inspections and their photos
  - make pausing block access straight away
  - enforce the README's rules on roles and releasing
- **Master key:** only the Supabase address and public key can now reach the web app.
- **Billing:** unsigned Stripe messages are refused, the plan always follows the price paid, and failed updates are retried.
- **Export and share links:** the export needs the owner to be signed in, and turned-off links stop working.
- **Reports:** summaries can no longer run code, and team-only comments aren't sent to the AI.
- **Checklists:** a failed save keeps the old list and shows an error.
- **Photos and documents:** each photo gets its own file, and documents open through private links that last an hour.

**You may notice:** removing someone now ends their access to that company but keeps their login and work. Their old comments show as "Someone".

## What you need to do
1. **Replace the service role key** if you ever built or deployed the app with the real one in `.env`, and remove those old builds.
2. **Add your Stripe price IDs** to `.env` as `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS`. They've moved out of `src/lib/plans.ts`. Also check that `STRIPE_WEBHOOK_SECRET` is the real one.
3. **Deploy everything together:** `supabase db push`, `supabase secrets set --env-file .env`, `supabase functions deploy`, then `npm run build` and upload `dist/`.
4. **Check existing data:** look for owners, plans or released inspections you don't recognise. Rewrite any AI summaries made from team-only comments, and re-upload any photos that were overwritten, as those can't be recovered.
5. **Try it in Stripe test mode:** buy a plan, switch it in the billing portal, then cancel it.
6. **Click through once per role:** owner, manager, worker, client and paused. Include a photo upload, a document, a share link and the export.

**One small gap left:** a manager calling the API directly could turn a client into a worker without using an invite, which skips the plan's people limit. It doesn't expose any data to outsiders, and I can close it if you like.
