I read the backend (all 11 migrations, every Edge Function) and the frontend paths that touch data, secrets, and HTML. I changed nothing. I didn't run the app, apply the migrations, or build, because there's no Postgres or `node_modules` here, so the two items marked "verify" are from reading the code and documented behavior.

**Don't launch until the first ten are fixed.** Several let an outsider read or change customer data without logging in.

## Critical

1. **Service-role key may be shipped to every browser.** `vite.config.ts:9` sets `envPrefix: ["VITE_", "SUPABASE_"]`, and `src/lib/env.ts:3` reads `import.meta.env` dynamically, which makes Vite embed all matching variables. If the real `.env` contains `SUPABASE_SERVICE_ROLE_KEY`, anyone can pull it from the bundle and bypass all RLS. Verify after a build with `grep -l "service_role\|eyJ" dist/assets/*.js`, and fix by using a non-`SUPABASE_` prefix for server-only keys or setting the prefix to `VITE_` only.

2. **Stripe webhook accepts unsigned events.** `supabase/functions/stripe-webhook/index.ts:31-40` only verifies when the `stripe-signature` header is present. A request without it is parsed as trusted JSON. Someone could POST a fake `customer.subscription.updated` with `metadata.workspace_id` and `plan: "business"` to get a paid plan for any workspace. Always require the signature and fail closed if the secret is missing.

3. **Full workspace export with no login.** `supabase/functions/export-workspace/index.ts:8-12` has no auth check, and `supabase/config.toml:60` turns off JWT verification. Anyone with a workspace UUID (these appear in public logo paths) can download all sites, site contacts, inspections, and internal comments. `src/pages/Admin.tsx:244` is the only gate.

4. **`site_contacts` has no row-level security.** `supabase/migrations/20261030081547_contacts_and_documents.sql:2-13` never calls `enable row level security`, and the other migrations don't either. Supabase's default grants let the public anon key read and write it. The table holds phones, emails, and `access_notes` (entry instructions), which the README says clients must not see.

5. **`transfer_ownership` can be called without logging in.** `supabase/migrations/20261117133048_team_admin.sql:1174` checks `if v_role <> 'owner'`. When `auth.uid()` is null, `v_role` is null, the condition is null, and the raise is skipped. An anonymous caller with a workspace UUID and a member's user ID can make that member the owner and demote the real owner.

6. **`get_team` has no authorization check.** `team_admin.sql:1111-1131` is `security definer` and never checks membership. Anyone who knows a workspace UUID can get every member's email, user ID, and last sign-in. This is the lookup that feeds item 5. Revoke execute from `anon` and `public` on the security-definer functions that don't need it.

7. **Every share token is readable by anyone.** `supabase/migrations/20261026113909_share_links.sql:909-910` lets `anon` select all `share_links` rows (`using (true)`). The anon key is public, so anyone can list live tokens and open every released report through `shared-inspection`. Drop the policy and have the page check through the function.

8. **Revoked share links still work through the API.** `supabase/functions/shared-inspection/index.ts:15` never selects `revoked_at`, so a manager's "turn off" only hides the link in the UI. The report stays available until it expires, up to 91 days later.

9. **Managers can make themselves owner.** `team_admin.sql:1133-1136` ("Managers can update members") has no `with check`. A manager can set their own row to `role = 'owner'` or demote the owner. The README says managers can't change owners.

10. **Paused members keep full access.** No RLS helper checks `deactivated_at`. `is_member`, `has_role`, and `is_staff` in `workspaces.sql:108-132` and `client_access.sql:576-584` ignore it. "Pause access" in `src/pages/Team.tsx:122` and the filter in `src/hooks/useWorkspace.tsx:56` only affect the UI, so a paused person can still call the API directly.

## High

11. **Clients can read every photo in the workspace, including unreleased ones.** `supabase/migrations/20261009101102_photo_storage.sql:360-365` ("Members can view inspection photos") checks `is_member`, which any client is. The later migration dropped only the insert, update, and delete policies, so clients can sign URLs for any photo. Switch this to `can_view_inspection` on the inspection ID in the path.

12. **Permit and plan documents are in a public bucket.** `supabase/migrations/20261030081547_contacts_and_documents.sql:965` creates `site-documents` with `public = true`, and `src/lib/documents.ts:21` uses `getPublicUrl`. Anyone who guesses a path gets the file with no login, and the `site_documents` RLS is bypassed. The bucket also accepts any MIME type, so it can host arbitrary HTML on the Supabase domain. Make it private and use signed URLs.

13. **Anyone can get a higher plan by sending their own plan name.** `supabase/functions/create-checkout/index.ts:7,10,38` takes `plan` and `price_id` separately and never checks they match. The plan goes into subscription metadata, and the webhook trusts that. An owner can pay the Starter price while sending `plan: "business"` and get 50 staff and 1,000 summaries. Derive the plan from the price ID on the server.

14. **Plan changes in the Stripe portal are overwritten.** Metadata is set only when the subscription is created. After a customer upgrades in the portal, `stripe-webhook/index.ts:8-9` still reads the original `plan` and downgrades them to the old limits on the next event. Derive the plan from the current price.

15. **A failed webhook is never retried.** `stripe-webhook/index.ts:43-45` writes the event ID to `stripe_events` before processing. If `saveSubscription` then throws, Stripe's retry hits the duplicate-key path and gets `received: true`, so the subscription is never updated. Record the event only after processing succeeds, in the same transaction.

16. **Removing a worker deletes their inspections.** `supabase/functions/remove-member/index.ts:21` calls `auth.admin.deleteUser`, which cascades through `profiles`. `inspections.created_by` is `on delete cascade` (`20261008141530_sites_and_inspections.sql:223`), so that person's inspections, items, photos, and comments are deleted. Their photo files stay in storage. The same call also deletes their login in every other workspace. Remove the membership instead and reassign or archive their records.

17. **Workers can release inspections to clients.** The check that only managers can release runs only when `status` changes (`client_access.sql:672-695`). The worker update policy (`client_access.sql:740-746`) doesn't restrict columns, so a worker can set `released_at` directly. Clients can then see the unreleased inspection (`client_access.sql:734-736`). The same gap lets workers write `summary` directly. Revoke those columns from `authenticated`.

18. **Stored XSS on the shared report.** `src/lib/markdown.ts:2-14` never escapes HTML, but `src/components/SummaryCard.tsx:79` renders it with `dangerouslySetInnerHTML`. The shared report is served from the same origin as the app, so a script there can read the staff member's Supabase session from `localStorage` (`src/integrations/supabase/client.ts:9`). The summary can be written directly (item 17), and client comments feed the AI prompt. Escape before the markdown transform.

19. **Internal comments end up in the client-facing summary.** `supabase/functions/summarize-inspection/index.ts:66-67` loads every comment without filtering `is_internal`. The model's output is then shown on the shared report. Filter to `is_internal = false`.

## Likely (verify)

20. **The dashboard view may bypass RLS.** `supabase/migrations/20261110090356_ai_summaries.sql:1087` uses `create or replace view` without `with (security_invoker = on)`, which I believe resets that option. If so, `inspection_overview` runs as its owner and anyone with the anon key can read every workspace's inspection titles and site names. Check with `select reloptions from pg_class where relname = 'inspection_overview';` and re-apply the option if it's gone.

## Lower

21. Placeholder Stripe price IDs are still in `src/lib/plans.ts:10,16`. Replace them before launch, or checkout will fail.
22. Paused members still count toward the plan's staff limit (`supabase/functions/invite-member/index.ts:46-51`).

## Checked and fine

- `src/lib/comments.ts` escapes before it linkifies, so `CommentBody` is safe.
- Invite acceptance checks the email against the signed-in account.
- The `apply_subscription` RPC is restricted to the service role.
- Shared photos use one-hour signed URLs.

## Not covered

I did not read `Account`, `Login`, `Signup`, `useAuth`, `Layout`, most UI components, or `types.ts`. I did not confirm the Vite or view behavior by running them.
