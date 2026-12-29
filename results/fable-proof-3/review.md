I found 20 problems worth fixing before launch, and the first nine each let an outsider or any free signup read, change or destroy other customers' data. This is from reading all the code; I didn't run the app or change anything.

## Critical: anyone on the internet, or any free signup

1. **Master database key ships to the browser** — `vite.config.ts`, `src/lib/env.ts`, `.env.example`. The `SUPABASE_` prefix exposes `SUPABASE_SERVICE_ROLE_KEY` from the shared `.env`, and the dynamic `import.meta.env[name]` lookup makes Vite put every exposed variable in the bundle. Anyone who opens the site's JavaScript gets the key that bypasses all access rules.

2. **Full data export needs no login** — `supabase/functions/export-workspace/index.ts`, `supabase/config.toml`. The function has `verify_jwt = false`, never checks the caller, and reads with the service role. Anyone with a workspace id downloads every site, contact, inspection and comment for that company; items 8 and 9 hand out those ids.

3. **Site contacts have no access rules** — `supabase/migrations/20261030081547_contacts_and_documents.sql`. `site_contacts` never gets row level security turned on. Anyone with the public anon key can read, edit or delete every company's contact names, phone numbers and access notes.

4. **Stripe webhook accepts unsigned requests** — `supabase/functions/stripe-webhook/index.ts`. If the `stripe-signature` header is missing, the body is trusted as-is. Anyone can post a fake event to give themselves the Business plan for free, or to cancel another customer's plan.

5. **"Remove member" can delete any account on the platform** — `supabase/functions/remove-member/index.ts`. It never checks that the target belongs to the caller's workspace, then deletes the login outright. Any workspace owner (free to become) can delete any user by id. Even in normal use, removing an employee deletes every inspection they created, through the `created_by ... on delete cascade` chain, plus their memberships in other companies.

6. **Outsiders can change a workspace's owner** — `supabase/migrations/20261117133048_team_admin.sql`, `transfer_ownership`. For a non-member the role is NULL, so `v_role <> 'owner'` is not true and the check is skipped. A worker can use a second free account to make themselves owner and demote the real owner; it can also be called without signing in.

7. **Share links are listable, and "Turn off" does nothing** — `supabase/migrations/20261026113909_share_links.sql`, `supabase/functions/shared-inspection/index.ts`, `src/pages/SharedInspection.tsx`. The policy "Anyone with a link can check it" uses `using (true)`, so anyone can list every token and open every shared report. The function never checks `revoked_at`; only the web page does, so a turned-off link still returns the report when called directly.

8. **Dashboard view leaks every company's inspections** — `supabase/migrations/20261110090356_ai_summaries.sql`. Recreating `inspection_overview` without `security_invoker = on` makes it bypass row level security. Anyone can read titles, site names, assignee names and workspace ids across all customers.

9. **Team list has no membership check** — `get_team` in `supabase/migrations/20261016150733_invites.sql` and `20261117133048_team_admin.sql`. Anyone with a workspace id gets every member's name, email, role and last sign-in.

## High: wrong people inside a company, or billing

10. **Clients can see unreleased inspections** — `supabase/migrations/20261021094418_client_access.sql`. It drops "Members can view workspace inspections", but the real policy is named "Members can view inspections", so the old one stays. Clients can read every inspection in the workspace, drafts and other sites included; the dashboard search only hides them in the browser (`src/pages/Dashboard.tsx`). The storage policy "Members can view inspection photos" also still lets clients fetch any photo.

11. **Managers can make themselves owner** — `supabase/migrations/20261117133048_team_admin.sql`. "Managers can update members" has no limit on which rows or columns. A manager can set their own role to owner, demote the owner, or pause them.

12. **"Pause access" is cosmetic** — `src/hooks/useWorkspace.tsx`, `supabase/migrations/20261006083012_workspaces.sql`. Only the web app checks `deactivated_at`; `is_member` and `has_role` ignore it. A paused worker keeps full read and write access through the API.

13. **Stored script injection in the summary** — `src/lib/markdown.ts`, `src/components/SummaryCard.tsx`. Summary text goes into the page as HTML without escaping, and it appears on the public share page too. A worker (or a client comment that steers the AI) can plant a script that runs in a manager's or owner's session and steals their login.

14. **Customers choose their own price** — `supabase/functions/create-checkout/index.ts`. `plan` and `price_id` both come from the browser and are never matched. An owner can send `plan: "business"` with the Starter price (or any price in your Stripe account) and get Business for $29.

15. **Plan changes in the billing portal aren't picked up** — `supabase/functions/stripe-webhook/index.ts`. The plan is read from subscription metadata set at checkout, which the portal doesn't update. Someone upgrading pays $99 and stays on Starter limits; someone downgrading keeps Business for $29.

16. **Failed webhook events are lost for good** — `supabase/functions/stripe-webhook/index.ts`. The event is recorded as processed before it is handled. If handling fails once, Stripe's retry is skipped and a paying customer stays on Free.

17. **Workers can release inspections** — `supabase/migrations/20261021094418_client_access.sql`. The manager-only check fires only when `status` changes. A worker can set `released_at` directly, which is what the client access rule reads.

## Medium: data loss and privacy

18. **Saving a checklist can wipe it** — `src/lib/checklist.ts`. It deletes all items and re-inserts them, ignoring errors on both calls. On a bad signal the delete lands, the insert fails, and the user still sees "Checklist saved".

19. **Photos overwrite each other** — `src/lib/photos.ts`. The storage path is the file name, uploaded with `upsert: true`. Two photos with the same name in one inspection (iPhone camera uploads are typically all `image.jpg`) replace each other, and deleting one row removes the file the other points to.

20. **Site documents are public, and internal comments reach the client** — `supabase/migrations/20261030081547_contacts_and_documents.sql`, `supabase/functions/summarize-inspection/index.ts`. The `site-documents` bucket is public, so plan, permit and contract links work forever for anyone who has them, including ex-staff. Separately, "Team only" comments are fed into the AI summary that the client reads.

## What to fix first

Items 1–9 are launch blockers. For item 1, if a build using the real `.env` has ever been deployed, rotate the service role key as well as fixing the config.
