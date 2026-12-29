I haven't changed anything in the project. I read every migration, all edge functions, and the frontend paths that touch data, but I didn't run the app, the database, or a build. Several findings depend on Supabase default grants, so I've listed a check for each. **Don't launch yet.** Eight of these are critical and easy to reach, including one that lets anyone upgrade any workspace to a paid plan.

## Critical

1. **Anyone can forge Stripe events.** `supabase/functions/stripe-webhook/index.ts:31-40`. If the `stripe-signature` header is missing, the code parses the body as JSON and trusts it. The function has `verify_jwt = false`, so anyone can POST a fake `customer.subscription.updated` with a workspace ID, `plan: "business"` and `status: "active"`. It also fails open if `STRIPE_WEBHOOK_SECRET` is unset.

2. **The service-role key is probably in the browser bundle.** `vite.config.ts:9` sets `envPrefix` to include `SUPABASE_`. The shared `.env` (`.env.example:7`) holds `SUPABASE_SERVICE_ROLE_KEY`. `src/lib/env.ts:3` reads `import.meta.env[name]` dynamically, which makes Vite inline the whole env object. Anyone who opens the site could read the key and bypass all RLS. Rename or move it, and rotate it if a build has already been deployed. Check by grepping `dist/` after a build.

3. **`site_contacts` has no RLS.** `supabase/migrations/20261030081547_contacts_and_documents.sql:2-13` creates the table and never enables RLS. Supabase's default grants let the public anon key read, insert, and delete rows. Phone numbers and `access_notes` (which often hold door codes) are exposed. Verify with `select relrowsecurity from pg_class where relname='site_contacts'`.

4. **Anyone can read every share link, and revoked links still work.** `20261026113909_share_links.sql:43-44` lets `anon` select all rows with `using (true)`, so anyone can list every token. `supabase/functions/shared-inspection/index.ts:13-19` never checks `revoked_at`, so a link a manager turned off keeps working until it expires, up to 91 days.

5. **The full export needs no login.** `supabase/functions/export-workspace/index.ts:8-10` never authenticates, and `supabase/config.toml:60-61` sets `verify_jwt = false`. Anyone with a workspace UUID can download the sites, contacts, inspections, and internal comments. Workspace UUIDs are easy to get, since logo URLs and document URLs contain them. The admin page links to this endpoint (`src/pages/Admin.tsx:244`).

6. **`get_team` leaks members of any workspace.** `20261117133048_team_admin.sql:6-26` is `security definer` with no membership check, and it's callable by `anon` by default. Anyone who has a workspace UUID can get every member's email, name, and last sign-in.

7. **`inspection_overview` ignores RLS.** `20261110090356_ai_summaries.sql:40-57` recreates the view without `with (security_invoker = on)`. Postgres resets the option when a replacement doesn't restate it, so the view runs with the owner's rights. The dashboard filters by workspace only in the client, so any user, and probably anon, can read titles, sites, and statuses from every company. Verify with `select reloptions from pg_class where relname='inspection_overview'`.

8. **Users may be able to set anyone's plan.** `20261104160221_billing.sql:65-66` revokes `apply_subscription` from `public` only. Supabase's default grants to `anon` and `authenticated` probably remain, so any signed-in user could call the RPC for any workspace. `use_ai_credit` in the next file revokes both roles explicitly, which this one doesn't. Verify with `select has_function_privilege('authenticated', 'public.apply_subscription(uuid,text,text,text,text,timestamptz,timestamptz)', 'execute')`.

## High

9. **Managers can make themselves owner.** `20261117133048_team_admin.sql:29-31` allows managers to update any `workspace_members` row with no limit on `role` or `user_id`. A manager can promote themselves to owner, demote the real owner, or add arbitrary users by rewriting a row. The README says managers can only change workers and clients.

10. **Paused members keep full access.** `is_staff` and `has_role` (`20261021094418_client_access.sql:31-39`, `20261006083012_workspaces.sql:78-89`) don't check `deactivated_at`. The pause only hides the workspace in the UI (`src/hooks/useWorkspace.tsx:56`), so a paused worker can still use the API.

11. **Workers can release inspections to clients.** The trigger `check_release` (`20261021094418_client_access.sql:127-150`) only fires when `status` changes, and nothing restricts column updates. A worker can set `released_at` directly, which makes the report visible to clients and to share links, with no manager approval.

12. **Stored XSS in client reports.** `src/lib/markdown.ts:33-46` doesn't escape input. `SummaryCard.tsx:79` renders it with `dangerouslySetInnerHTML`, and `SharedInspection.tsx:66` shows it on the public `/s/` page. Summary text comes from workers' notes, comments, and the model. The script would run on the app's origin, where the Supabase session sits in `localStorage` (`src/integrations/supabase/client.ts:15`), and there's no CSP. `comments.ts` already escapes correctly; reuse that.

13. **Team-only comments reach the client.** `supabase/functions/summarize-inspection/index.ts:61-68` reads all comments without filtering `is_internal`, sends them to the model, and the output goes into the client's report.

14. **Removing one person can delete other people's work.** `supabase/functions/remove-member/index.ts:12-22` doesn't check that `user_id` belongs to this workspace, and `deleteUser` is global. Removing a worker also cascades to every inspection, comment, and photo row they created (`20261008141530_sites_and_inspections.sql:23,45,53`).

15. **Checkout trusts client-supplied plan and price.** `supabase/functions/create-checkout/index.ts:7-10,33-38` takes both `plan` and `price_id` from the request. An owner can pay the $29 price and get Business limits, or use any price in the Stripe account.

16. **Failed webhook events are never retried.** `supabase/functions/stripe-webhook/index.ts:43-45` records the event ID before applying it. If `apply_subscription` then fails, Stripe's retries are acknowledged but skipped, and the plan stays wrong.

17. **Site documents are public with no expiry.** `src/lib/documents.ts:21` uses `getPublicUrl`, and the bucket is created with `public: true` (`20261030081547_contacts_and_documents.sql:49-51`). Anyone with a URL can download permits and plans without signing in, and deleting the row doesn't revoke a link that's already been shared.

## Medium and low

18. **Photos with the same filename overwrite each other.** `src/lib/photos.ts:12-15` uses `upsert: true` on a path built from the original filename. Phones reuse names like `IMG_0001.jpg`, so a second upload silently replaces the first photo's file while a second row points at it.

19. **The staff-seat limit can be exceeded.** `supabase/functions/invite-member/index.ts:44-63` counts seats, then inserts with no lock. Concurrent invites can go past the plan's limit.

20. **Ownership can go to a client.** `transfer_ownership` (`20261117133048_team_admin.sql:73-74`) doesn't check the new owner's role, so a client can become owner.

21. **Managers can read invite tokens.** The `invites` select policy (`20261016150733_invites.sql:19-20`) exposes `token` to managers. Accepting still requires a matching email, so the risk is limited.

## Launch blockers outside the code

- `src/lib/plans.ts` still has `price_example_*` placeholder price IDs.
- `supabase/config.toml` has `localhost` site and redirect URLs. Those settings are local only, so check the hosted project's Auth settings separately.

I didn't run the app, the database, or a build, so items 2, 3, 7, and 8 rest on code reading plus Supabase's standard default grants. The queries above will confirm them quickly.
