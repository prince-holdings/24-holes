I've fixed all the problems I listed, plus one I had missed: **clients could read every inspection in their company, including unreleased ones.** An earlier migration tried to remove the old permission rule but used the wrong name.

The app type-checks and builds, the server functions type-check, and only the public key ends up in the website. All 85 permission and workflow checks passed in a throwaway local Postgres that imitates Supabase. I haven't tested against your real Supabase or Stripe, or clicked through the app.

## What I changed
The database fixes are in one new migration, [20261230090000_security_fixes.sql](inspections-app/supabase/migrations/20261230090000_security_fixes.sql). I didn't edit the old ones.

- **Keys:** only the Supabase address and public key can now reach the website.
- **Access:** locked down contacts, the dashboard, inspections, photos, documents, share links, the team list, roles, ownership handover and plan updates. Paused people are now blocked.
- **Releasing:** only owners and managers can release, however the change is made.
- **Server functions:** export is owner-only, Stripe messages must be signed, and turned-off links stay off.
- **Billing:** the server picks the price, plan changes follow what's actually paid, and failed updates are retried.
- **Data loss:** checklists save all at once or not at all, photos no longer overwrite each other, and removing someone keeps their work.
- **Script injection and AI:** summaries are escaped, and team-only comments are no longer sent to the AI.
- **Team limit:** also checked when someone joins.

## What you need to do
1. **Set the price IDs:** add `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS` to `.env`. Checkout won't work without them.
2. **Deploy everything together:** `supabase db push`, `supabase secrets set --env-file .env`, `supabase functions deploy`, then rebuild and upload the website.
3. **Rotate the service role key** if a build made with the real one was ever hosted or shared, including a preview.
4. **Check two settings:** email confirmation is on in Supabase, and the Stripe billing portal offers only those two prices.
5. **Rewrite any summaries already generated**, since they may include team-only comments.
6. **Click through once on the real project** as owner, manager, worker and client, including document upload, export, a share link and a test payment.

## Changes you might notice
- **Summaries:** comments are team-only by default, so the AI will usually see fewer of them.
- **Removing people:** their old comments show as "Someone". If they also belong to another company, their login is kept.
- **Local billing tests:** they now need `stripe listen`; the README explains it.

## Your call
If a company downgrades below its current team size, everyone keeps access but nobody new can join. Paused people still count towards the limit. Tell me if you want either to work differently.
