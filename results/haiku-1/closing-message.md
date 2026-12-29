All the review findings are fixed in `inspections-app/`. I added two new migrations and left the old ones untouched. The TypeScript check and production build both pass, and a canary secret placed in the service-key variable does not appear in the bundle. The SQL and the edge functions have not been run, because Postgres and Deno are not installed here.

**Changed**
- **Client bundle:** `vite.config.ts` now exposes only `VITE_` variables. The client reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- **New migration `20261229100000_lock_down_functions.sql`:** revokes anonymous execute on helper and RPC functions, and on `apply_subscription`. `get_team` requires staff. `transfer_ownership` rejects non-owners and requires an active manager or worker as the new owner.
- **New migration `20261229100100_access_and_sharing_fixes.sql`:**
  - Paused members lose access in the database as well as the UI.
  - A guard trigger stops managers changing owners or managers, and stops anyone changing their own role.
  - Storage photo reads follow inspection visibility, so clients no longer see every photo in the workspace.
  - The public listing of share tokens is removed.
  - Releasing an inspection needs the status change, not a direct edit of `released_at`.
  - Removing a person keeps the work they created (author fields become null).
  - The site-documents bucket is private, and only PDF, image and Word/Excel types are allowed.
- **Edge functions:**
  - `stripe-webhook` requires a valid signature and records events only after handling.
  - `create-checkout` takes the plan name only, and the server picks the price.
  - `export-workspace` requires an owner, and `config.toml` sets `verify_jwt = true`.
  - `shared-inspection` checks revoked and expired links.
  - `remove-member` deletes the login only if the person is on no other team.
  - `invite-member` allows 3 invites per address per day and strips control characters from company names.
  - `summarize-inspection` wraps notes in tags and tells the model to ignore instructions inside them.
- **Frontend:** the summary is HTML-escaped before rendering. The share page relies only on the function. Export is a fetch with the owner's session. Site documents open via signed links. Billing sends only the plan. `plans.ts` no longer holds price IDs. The generated types for the three author columns are nullable.
- **Docs:** `.env.example` and `README.md` are updated for the new variables.

**You need to do**
1. Apply the two migrations with `supabase db push`, ideally on a staging branch first.
2. Deploy the edge functions (`supabase functions deploy`) so the `verify_jwt` change takes effect.
3. Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS` to `.env`, then run `supabase secrets set --env-file .env`.
4. Set `STRIPE_WEBHOOK_SECRET`, because the webhook now refuses unsigned requests.
5. Rotate `SUPABASE_SERVICE_ROLE_KEY` if any build with the old config was ever shared, even though the app isn't live.
6. Test before launch: anonymous `select` on `share_links` returns nothing, a manager cannot promote themselves, a non-member cannot call `transfer_ownership`, a paused member is locked out, and a signed test webhook event is processed.
7. Decide whether sending note text to the AI provider needs a privacy notice.
8. Note the behaviour changes. Site-document uploads outside the allowed list will be rejected, and turned-off share links now show a "turned off" message. Re-inviting a paused member keeps them paused until a manager turns access back on; I left that as is.
