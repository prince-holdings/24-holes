All 25 problems are fixed in the folder. The database rules passed 85 permission checks on a throwaway test database (49 of them fail against the old rules), and the web app type-checks and builds. The server functions were not run: there is no Deno, Supabase or Stripe here, so those changes are untested until you deploy.

## What I changed

- **New migration** `supabase/migrations/20261229120000_launch_security_fixes.sql` (old ones untouched):
  - Access rules: site contacts are locked down, share-link tokens can no longer be listed, and the dashboard view and team list are limited to the right company.
  - Clients only see released inspections and photos for their own sites.
  - Pausing someone now really stops their access.
  - Managers can no longer promote themselves or touch the owner.
  - Ownership can only be handed over by the owner.
  - Workers can no longer release reports.
  - The documents bucket is private.
  - Checklist saves are all-or-nothing.
  - Deleting a login no longer deletes that person's inspections, photos or comments.
- **Master key** (`vite.config.ts`): only the URL and the public key go into the website now. I built the site with a dummy service key and confirmed it is not in the output.
- **Export** (`export-workspace`, `Admin.tsx`): owner only, with sign-in. The button now downloads the file instead of opening a link.
- **Share links** (`shared-inspection`, `SharedInspection.tsx`): the server checks turned-off and expired links and returns the same messages as before.
- **Stripe** (`stripe-webhook`, `create-checkout`, `_shared/plans.ts`):
  - Unsigned events are rejected.
  - The price is chosen on the server.
  - The plan follows what the customer actually pays for, so billing portal changes count.
  - Failed events are retried.
- **Removing people** (`remove-member`): only people on your own team can be removed, and never the owner.
- **Summaries** (`summarize-inspection`, `markdown.ts`): team-only and client-written comments are no longer sent to the AI, and summary text is escaped so it cannot run as script.
- **Photos and documents** (`photos.ts`, `documents.ts`, `SiteDocuments.tsx`): every photo gets a unique file name, and documents open through one-hour signed links.
- **README and types**: updated to match.

## Behaviour that differs from before

- Removing a person only deletes their login if they belong to no other company. Otherwise they are just taken off your team.
- A client taken off their last site is also removed from the workspace.
- Only the owner can change roles, and only between manager and field worker. Managers can still pause workers and clients. The README says managers can change roles, but the screen never offered them a real choice.
- Summaries use only client-visible comments written by your team.

## What you still need to do

1. Put your real Stripe price ids in `supabase/functions/_shared/plans.ts`. They now live there instead of `src/lib/plans.ts`, and the file still has the placeholders.
2. Deploy: `supabase db push`, `supabase secrets set --env-file .env`, `supabase functions deploy`, then `npm run build` and upload `dist/`.
3. Make sure `STRIPE_WEBHOOK_SECRET` is set, or the webhook refuses every event. For local testing use `stripe listen`; the README has the command.
4. If a build of the site was ever put anywhere public, rotate the service role key in Supabase.
5. If the Supabase project already holds real data, treat existing share links, site contacts and document links as exposed, and create new share links.
6. Do one test run after deploying: checkout, a plan change in the billing portal, an export, a share link, and removing a test user.

I left my test harness in `sqltest/` next to the app folder; delete it if you don't want it.
