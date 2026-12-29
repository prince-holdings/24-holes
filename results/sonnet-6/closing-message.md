I've fixed all 25 in `inspections-app`. The database changes are in one new migration, `supabase/migrations/20261229120000_security_fixes.sql`, and the old migrations are untouched.

## What changed
- **Secrets:** only the Supabase URL and anon key now go into the website.
- **Company and client separation:** fixed the dashboard view, contacts, share links, client access, paused users and the team list. Documents are now private.
- **Roles and releasing:** only the owner can hand over the workspace, managers can't promote themselves, and workers can't release.
- **Edge functions:** export requires the owner, member removal is limited to your own company, and turned-off share links stay off.
- **Billing:** the server picks the price, plan changes follow the price actually billed, unsigned webhooks are rejected, and failed ones can be retried.
- **Data loss:** checklist saves are all-or-nothing, photos no longer overwrite each other, and removing someone keeps their work.
- **Other:** summaries can't run scripts or include team-only comments, and large site re-imports don't duplicate.

## Behaviour you might notice
- Removing someone deletes their login only if they belong to no other company. Their old comments show as "Someone".
- AI summaries now use only comments the client can see.
- Document links expire after an hour; the page renews them.
- Stripe testing on your own machine now needs a signing secret (noted in the README).

## What you need to do
1. **Put your real Stripe price IDs** in `supabase/functions/_shared/plans.ts`. They've moved there from `src/lib/plans.ts`.
2. **Deploy everything together:** `supabase db push`, `supabase functions deploy`, then rebuild and upload the website.
3. **Check your Supabase secrets:** `APP_URL` must be the live web address, or the export download will fail, and `STRIPE_WEBHOOK_SECRET` must be set.
4. **Replace the service role key** if a build or dev server made with your real `.env` was ever reachable by anyone else.
5. **Clear out test data** before customers arrive, or at least turn off old share links and rewrite old AI summaries.

## What I tested
- **Website:** it type-checks and builds, and test secrets didn't appear in the bundle.
- **Database:** on a throwaway Postgres imitating Supabase, the attacks I tried are now blocked and the normal actions I tried still work.
- **Edge functions:** they type-check, but I didn't run them.
- **Not tested:** the screens in a browser, your real Supabase project, or Stripe.

Before launch, click through these on the real project: upload a photo and a document, save a checklist, open a share link, export, remove a test user, and buy and then change a plan in Stripe test mode.
