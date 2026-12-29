All 20 items are fixed in the project folder. Nothing has been deployed or pushed. The frontend type-checks and builds, but I couldn't run the SQL or the Deno functions, because this sandbox has no Postgres or Deno.

**What I changed**

*Database (new file `supabase/migrations/20261229120000_security_fixes.sql`; no old migrations edited)*
- **Site contacts:** turned on RLS. Workers can view and add, managers and owners can edit and remove.
- **Share links:** removed the public read policy on `share_links`.
- **Team roles:** owners can change anyone. Managers can change only workers and clients, not themselves, and can't promote to manager. A trigger stops a membership being moved to another person or workspace.
- **Paused members:** the access helpers now ignore paused members, so pausing actually blocks access.
- **`get_team`:** only members of that workspace can call it. Clients don't see other clients' emails or sign-in dates.
- **Releasing:** workers can no longer set `released_at` or `released_by` directly. Only managers can release or reopen.
- **Photos:** the storage read rule now matches the photos table, so clients and paused members can't download unreleased photos.
- **Site documents:** the bucket is private, and uploads are limited to document and image types.
- **Dashboard view:** recreated with `security_invoker`, so it respects RLS.
- **Anonymous access:** anon loses table access and function execute rights. Only `invite_details` is given back.

*Edge functions*
- **Stripe webhook:** rejects any request without a valid signature. A failed event is removed so Stripe's retry gets processed.
- **Checkout:** the browser sends only the plan name. Prices come from `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS`.
- **Export:** requires an owner's login, and the admin page fetches it with that login.
- **Remove member:** checks the person is on this team first. The login is deleted only if they're on no other team.
- **Shared links:** the server checks revocation and expiry, and the share page no longer reads the table directly.
- **Summaries:** only client-visible comments go into the summary.
- **Invites:** the email subject no longer contains the company name.
- **`APP_URL`:** required, with no localhost fallback.

*Frontend*
- **Env vars:** `vite.config.ts` only exposes `VITE_` variables. The app reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- **Summary HTML:** escaped before formatting, which stops script injection.
- **Documents and export:** open through signed links, and the export downloads through the app.
- **Plans:** removed the placeholder price IDs.

*Checks run:* the type check and build pass. The service-role marker is absent from the bundle, and a control value confirmed the test can detect a leak. The changed functions pass a syntax check.

**What you still need to do**
1. Push the migration with `supabase db push`, then deploy the functions with `supabase functions deploy`. `export-workspace` now needs JWT verification, which `config.toml` already sets.
2. Set `APP_URL`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS` for the functions. Update your local `.env` to add the `VITE_` lines (see `.env.example`).
3. Rotate `SUPABASE_SERVICE_ROLE_KEY` if any build made with the old config has left your machine.
4. Turn on CAPTCHA for sign-up in the Supabase Auth settings. I didn't do this, because it needs a frontend change and a provider key.
5. Create the two Stripe monthly prices and put their IDs in the function secrets.
6. Test the database before launch. Without a live database, I'd check these as separate users: an anonymous read of `site_contacts` returns nothing; a manager can't change their own role; a client can't open a photo from an unreleased inspection; a paused worker gets no data.

**Behaviour changes to know about**
- Managers can no longer make someone a manager. The UI never offered this, so nothing visible changes.
- Old public document links stop working, and staff must use the new open button.
