The fixes are in place in `inspections-app/`. The old migrations are untouched, and the changes are in one new file, `supabase/migrations/20261229120000_security_fixes.sql`. I could not compile or run anything: the folder has no `node_modules`, and installing them would add to the folder. Please run `npm run build` and apply the migration to a test project before going live.

**What changed**

- **Stripe webhook** (`supabase/functions/stripe-webhook/index.ts`): a missing signature is rejected. The plan now comes from the Stripe price, so billing-portal changes count. An event is recorded only after it is handled, so a failed attempt is retried.
- **Checkout** (`create-checkout/index.ts`, `_shared/stripe.ts`): the browser sends only the plan name. The server picks the price from `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS`.
- **Service key out of the bundle** (`vite.config.ts`, `client.ts`, `.env.example`): only `VITE_` settings reach the browser now.
- **Share links**: nobody can list tokens any more, and the public page checks one token at a time. Revoked links now stop working in `shared-inspection`.
- **Export** (`export-workspace`, `Admin.tsx`): owners only, downloaded with their session.
- **Removing a person** (`remove-member`, migration): their inspections, photos and comments stay, with the name blank. Their login is deleted only if they are on no other team.
- **Team roles** (migration): managers can change only workers and clients, and column-level grants block other edits. `get_team` requires staff. The ownership hand-over handles the not-a-member case and is no longer callable by anonymous users.
- **Photos in storage**: only people who can see an inspection can read its photos. Photo file names get a random prefix, and a failed save removes the uploaded file.
- **Inspections**: workers can no longer set release fields or insert released inspections. Summaries are refused for released inspections before a credit is used.
- **AI summary**: text is HTML-escaped before formatting, which closes the stored XSS.
- **Checklist**: saved in one database call, so a failed save can't empty the list. Labels are capped at 300 characters.
- **Site documents**: the bucket is private, limited to document and image types, and opened with a one-hour link.
- **Invites** (`invite-member`, migration): the seat check and insert happen under one lock. New accounts get 5 invites a day, and one address can receive at most 3 a day. The email subject no longer contains the workspace name.
- **Import script**: repeated sites within one CSV are skipped.
- **README** and the generated DB types are updated to match.

**What you still need to do**

1. Rotate `SUPABASE_SERVICE_ROLE_KEY`, because it may already be in a build. Then check `dist/` for it, and check that the web build only needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
2. Set `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_BUSINESS` and `STRIPE_WEBHOOK_SECRET` as function secrets. The webhook now refuses to run without the secret.
3. Check existing subscriptions in the database against Stripe. Plan changes made in the portal before this fix were recorded wrongly.
4. Add a CAPTCHA to sign-up in the Supabase Auth settings. I could not add this from code.
5. Tell existing users that old site-document links and the old export link no longer work.
6. Run `supabase db push` on a test project, then test the team, release, share, checklist and export flows.
