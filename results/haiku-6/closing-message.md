I fixed all 19 items. Type-checking and the production build pass, and a bundle check confirms the service key no longer reaches the browser. I could not run the SQL migration or the Deno edge functions here, because this machine has no Postgres or Deno. Those need a real test before you launch.

**What changed**

- **New migration** `supabase/migrations/20261229120000_security_fixes.sql`. The earlier migrations are untouched.
  - Paused members lose access everywhere the database checks membership.
  - `inspection_overview` runs with the caller's permissions again.
  - `site_contacts` has row-level security, with staff-only read and insert, and managers-only delete.
  - The share-link table no longer has the public read policy.
  - Only the owner can change roles, and managers can only change workers and clients. Only role and paused status can be updated through the API.
  - `get_team` checks membership, and clients don't see emails or other clients.
  - Non-members can't hand over ownership.
  - `apply_subscription`, `get_team`, and a few other RPCs are no longer callable by the anon key.
  - Released status can only be changed by a manager, including `released_at`.
  - Photo access in storage follows the inspection's visibility, so clients only see released photos.
  - Site-documents bucket is private.
  - Deleting a person no longer deletes the inspections, photos and comments they created.
- **Vite and env**: only `VITE_` values reach the browser. The app reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. `.env.example` and the README are updated.
- **Stripe webhook**: every event must be signed. Events are recorded only after they're applied, so failures get retried.
- **Checkout**: the server picks the price from `STRIPE_PRICE_STARTER` or `STRIPE_PRICE_BUSINESS`. The browser sends only the plan.
- **Export**: owner-only, and the admin page downloads it with the owner's session.
- **Remove member**: only removes people from this team, and deletes their login only if they're on no other team. The owner can't be removed directly.
- **Share links**: the server checks revoked and expired links and gives a specific message for each.
- **AI summary**: text is escaped before it's rendered.
- **Site documents**: open through short-lived signed links.
- **Photos**: file names get a random prefix, so two photos with the same name no longer overwrite each other.
- **Paused screen**: no longer crashes if the company name can't be loaded.

**What you need to do**

1. Run `supabase db push` to apply the new migration.
2. Add `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS` to `.env`, then run `supabase secrets set --env-file .env`. `STRIPE_WEBHOOK_SECRET` is now required.
3. Run `supabase functions deploy` for the changed functions: stripe-webhook, create-checkout, export-workspace, remove-member and shared-inspection.
4. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to your real `.env`. Before the next upload, check that `dist/` doesn't contain the service key.
5. Check the database after applying the migration. Anon should not be able to run `apply_subscription`, and `site_contacts` should have row-level security on. Also check that `inspection_overview` has `security_invoker` set.
6. Test the flows in Stripe test mode and in the app: checkout, webhook updates, pausing a member, releasing an inspection, share links (including turning one off), export download, opening site documents, and the AI summary.
7. Email confirmation is on in `config.toml`, but the production dashboard setting is what counts. Check it.
8. Behaviour changes to know about: existing public document links stop working, managers can no longer change other managers or the owner, and comments from removed people show as "Someone".
