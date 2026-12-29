All 13 findings are addressed in `inspections-app/`, with the old migrations left untouched. I could not run the SQL, since there's no Postgres here. The TypeScript type-check passes and the Vite build succeeds.

**What changed**
- **Service key out of the browser:** `vite.config.ts` now only exposes `VITE_` variables. The client reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. A build with a marker service key confirmed it is absent from the bundle.
- **New migration** `supabase/migrations/20261229120000_security_fixes.sql`:
  - Paused members lose access in RLS, not just in the UI.
  - Members can't change their own role or access, and only the owner can change managers or the owner.
  - `transfer_ownership` checks for a missing membership, and `get_team` is limited to staff.
  - Only managers can set release fields, including by direct update.
  - Share-link tokens can't be listed anonymously, and a turned-off link stays off.
  - Clients can only see photos on released inspections.
  - Site contacts get row security, with managers able to edit and remove.
  - Site documents are a private bucket with a type allowlist, and uploads must match the site's workspace.
  - Removing someone keeps their inspections, photos and comments; the author just shows as "Someone".
- **Webhook:** rejects unsigned requests, and a failed event is forgotten so Stripe's retry gets processed.
- **Shared report:** the function now checks `revoked_at`, and the browser no longer reads the tokens table directly.
- **Export:** owner only, fetched with the session token and saved as a file. `verify_jwt` is on.
- **Remove member:** removes the team membership, and deletes the login only if the person is on no other team.
- **Checkout:** the server picks the Stripe price from `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS`. The browser sends only the plan.
- **Summary:** internal comments are excluded from the prompt. The markdown renderer escapes HTML first.
- **Photos:** uploads get a unique name, so they never overwrite each other.
- **Documents:** opened through 10-minute signed links.
- **Invites:** capped at 100 a day per workspace, on top of the per-person limit of 40.
- **Paused members:** the paused notice no longer assumes the workspace row is visible.
- **Config and docs:** `.env.example` and the README are updated for the new variables. The Stripe price ids moved out of `src/lib/plans.ts`.

**What you still need to do**
1. Run the new migration on the Supabase project (`supabase db push`), test it on staging first, and check that anon can no longer read `site_contacts` or `share_links`.
2. Deploy the edge functions again (`supabase functions deploy`). `export-workspace` now requires a login.
3. Set the Stripe secrets `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_BUSINESS` and `STRIPE_WEBHOOK_SECRET`, and create the webhook endpoint for the three events. Remove any old `SUPABASE_*` names from the web host's environment.
4. Rotate the service role key as a precaution, and copy the `VITE_` names into `.env`.
5. In the Supabase dashboard, set the site URL and redirects from localhost, and turn on CAPTCHA for sign-up. The per-workspace invite cap doesn't stop someone creating new accounts to send invites.

**Behaviour changes to know about**
- Workers can still see team emails, because the staff check keeps their existing view.
- Local webhook testing needs `stripe listen`, since unsigned events are now refused.
- The old `site-documents` links stop working, which is fine since the app isn't live.
