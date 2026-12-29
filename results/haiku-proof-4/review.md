I read the whole app (edge functions, all 11 SQL migrations, and the frontend paths that touch data, billing, and sharing). I did not run it, build it, or change anything. Everything below comes from reading the code, so treat the verification notes as the next step. I found six critical issues, twelve high, and a few medium.

## Critical: fix before launch

1. **Service-role key is shipped to every browser.** `vite.config.ts:16` sets `envPrefix: ["VITE_", "SUPABASE_"]`, and `.env.example:7` puts `SUPABASE_SERVICE_ROLE_KEY` in the same `.env`. `src/lib/env.ts:3` reads `import.meta.env` dynamically, so Vite should embed the prefixed variables in the bundle. Anyone who opens the site could take the key and bypass all RLS. Remove `SUPABASE_` from the prefix, keep the service key server-only, and rotate it. Confirm by grepping `dist/` after a build.

2. **`site_contacts` has no RLS.** `supabase/migrations/20261030081547_contacts_and_documents.sql:2-13` creates the table without `enable row level security` or any policy. The anon key is public, so anyone can read, insert, update or delete contacts for every customer, including access notes like door codes.

3. **The full workspace export needs no login.** `supabase/functions/export-workspace/index.ts:9-19` takes a `workspace_id` from the query string, and `supabase/config.toml:60-61` sets `verify_jwt = false`. Anyone who knows or guesses the UUID gets every site, contact, inspection, and internal comment. Require a signed-in owner and check the role.

4. **Managers can make themselves owner.** `supabase/migrations/20261117133048_team_admin.sql:29-31` lets owners and managers update any `workspace_members` row with no column restriction. A manager can set their own `role` to `owner`, or demote the real owner. Add a check that only owners can change roles, or a trigger that enforces it.

5. **`remove-member` deletes any user account, not just team members.** `supabase/functions/remove-member/index.ts:13-22` never checks that `user_id` belongs to `workspace_id` before `auth.admin.deleteUser`. An owner of one workspace can delete the login of anyone whose UUID they know.

6. **The Stripe webhook accepts unsigned events if the secret is missing.** `supabase/functions/stripe-webhook/index.ts:31-40` falls back to `JSON.parse(body)` when there is no signature header or no `STRIPE_WEBHOOK_SECRET`. The function is public (`verify_jwt = false`), so anyone can post a fake `customer.subscription.updated` and set any workspace's plan. Fail closed, and never fall back to unverified parsing.

## High

7. **Revoked share links still work, and anyone can list every share token.** `supabase/migrations/20261026113909_share_links.sql:43-44` gives `anon` a select policy with `using (true)`, so anyone can read every `token` for every workspace. `supabase/functions/shared-inspection/index.ts:13-19` never checks `revoked_at`, so "Turn off" only hides the link in the UI.

8. **`get_team` shows any user the team emails of any workspace.** `supabase/migrations/20261117133048_team_admin.sql:6-26` is `security definer` with no membership check, and no migration revokes execute. Anyone with a workspace UUID can get member emails and roles.

9. **Paused members keep full access.** `deactivated_at` is only filtered in the UI (`src/pages/Team.tsx:122`). `is_member`, `has_role`, `is_staff` and the RLS policies in `supabase/migrations/20261006083012_workspaces.sql:65-89` and `20261021094418_client_access.sql` never check it, and neither do the edge functions.

10. **Removing a worker deletes every inspection they created.** `supabase/migrations/20261008141530_sites_and_inspections.sql:23` has `created_by ... on delete cascade`, and `remove-member` deletes the auth user. Comments and photo rows also cascade. Business records are lost. Use `on delete set null`, or reassign records before deleting.

11. **A worker can release an inspection without a manager.** `supabase/migrations/20261021094418_client_access.sql:195-201` lets a worker update any column while `released_at` is null. The `check_release` trigger (lines 127-150) only fires on `status` changes, so a worker can set `released_at` directly, and clients can then see the report.

12. **Clients can download every photo in the workspace.** `supabase/migrations/20261009101102_photo_storage.sql:12-17` uses `is_member` for storage select. Nothing later drops it, so client accounts can read photos from unreleased inspections and other sites.

13. **A customer can pay the Starter price and get Business limits.** `supabase/functions/create-checkout/index.ts:10,33-38` checks `plan` and `price_id` separately, and the webhook grants the plan from the client-chosen metadata. Nothing checks that the price matches the plan.

14. **Plan changes in the Stripe portal are ignored.** `stripe-webhook/index.ts:8` reads the plan from `subscription.metadata`, which doesn't change when the customer switches price in the portal. Derive the plan from the price ID.

15. **Staff-only comments can end up in the client-facing summary.** `supabase/functions/summarize-inspection/index.ts:66-67,78` sends all comments to the model, including `is_internal = true`. The summary is then published on the share link.

16. **Stored XSS through the summary.** `src/lib/markdown.ts:3-14` does not escape HTML, and `src/components/SummaryCard.tsx:79` injects the result with `dangerouslySetInnerHTML`. A client can post a comment containing markup, which the model may echo into the summary, and the markup then runs for staff and on the public share page. Those pages run on the app origin, where the Supabase session sits in `localStorage` (`src/integrations/supabase/client.ts:13-18`), so this could mean account takeover.

17. **Webhook events can be lost.** `stripe-webhook/index.ts:43-45` records the event ID before processing. If `saveSubscription` then fails, Stripe's retry hits the duplicate check and returns 200, so the change is never applied.

18. **The dashboard view may have lost `security_invoker`.** The original `20261013092245_dashboard_and_search.sql:3-4` created it with `security_invoker = on`. `20261110090356_ai_summaries.sql:39-40` re-creates it without that option. I believe `CREATE OR REPLACE VIEW` resets it, which would let the view bypass RLS and show titles and site names across tenants. Check with `select reloptions from pg_class where relname = 'inspection_overview';`.

## Medium

19. **Site documents are in a public bucket.** `20261030081547_contacts_and_documents.sql:49-51` sets `public: true`, and `src/lib/documents.ts:32-34` uses `getPublicUrl`. Permits and plans are readable by anyone with the URL, with no login.

20. **`transfer_ownership` doesn't check the new owner's role.** `20261117133048_team_admin.sql:56-82` can hand ownership to a `client` account.

21. **`APP_URL` defaults to localhost.** `supabase/functions/_shared/http.ts:1` falls back to `http://localhost:5173`. If the variable is unset in production, invite emails, Stripe redirects and CORS all point at localhost.

22. **Shared reports include inspection `notes`.** `shared-inspection/index.ts:23,51-57` returns `notes`, and the share dialog says clients can't see other things. Confirm the notes are meant for clients.

23. **Smaller items.** `req.json()` without error handling returns 500 instead of 400. Search doesn't escape `%` and `_` in `ILIKE`. Concurrent checkouts can create duplicate Stripe customers.

## What I didn't check

- I did not build the app, run the database, or run `npm audit`. Items 1, 2, 11, 12 and 18 are the ones most worth confirming on a staging copy. Items 1 and 18 are inferences from Vite and Postgres behaviour; I'd verify them before relying on them.
- I looked at the main flows but did not read every component line by line.
