I reviewed the whole app: all 11 migrations, all edge functions, and the client code that calls the database. I didn't change anything in the folder. I'd **hold the launch** until at least items 1–15 are fixed. Several of them can be exploited by anyone with the public anon key, which is in your built JavaScript.

I did this by reading the code, not by running it against a live database. The RLS findings come from reading the policies, so a quick test against a local Supabase (`supabase start`) should confirm them. Item 1 is the only one I verified by running something: a throwaway Vite build with a fake key.

## Critical

1. **The service-role key is bundled into the public web app.** `vite.config.ts:9` sets `envPrefix: ["VITE_", "SUPABASE_"]`. Any `SUPABASE_*` variable in `.env` gets inlined into the built JavaScript, and the README has you put the service-role key in that same `.env`. I confirmed this with a fake key in a scratch build. Anyone can copy the key from page source and bypass all RLS, reading or changing every customer's data. Fix: use `envPrefix: ["VITE_"]` and keep the service-role key out of anything the web build can see. Rotate it if a build has already been deployed.

2. **Anyone with the anon key can read and change every site contact.** `supabase/migrations/20261030081547_contacts_and_documents.sql` creates `site_contacts` but never enables RLS. The contacts include phone numbers, emails, and gate codes ("How to get in"). Fix: enable RLS and add staff-only policies.

3. **Every share token can be read by anonymous users.** `supabase/migrations/20261026113909_share_links.sql:43-44` has a policy for `anon` with `using (true)`. Anyone can list every token and open any released report through `shared-inspection`. Fix: drop that policy and check tokens only on the server.

4. **Turned-off share links still work.** `supabase/functions/shared-inspection/index.ts:13-19` checks `expires_at` but never `revoked_at`. The "Turn off" button (`ShareDialog.tsx:54-67`) sets `revoked_at`, and the only check against it is in the browser, so a direct call to the function ignores it. Fix: add `revoked_at is null` to the query.

5. **The full workspace export needs no login.** `supabase/functions/export-workspace/index.ts:9-19`, with `verify_jwt = false` in `supabase/config.toml`. Anyone with a workspace UUID can download every site, contact (including access notes), inspection, and internal comment. Fix: call `getCaller` and `requireRole(..., ["owner"])`.

6. **Any signed-in user can delete any other user's account.** `supabase/functions/remove-member/index.ts:6-22` checks that the caller owns `workspace_id`, but never that `user_id` belongs to that workspace. It then calls `auth.admin.deleteUser(user_id)`. Combined with item 7, a stranger can create a workspace and delete a victim's login. Fix: verify the target's membership first.

7. **`get_team` returns the member list of any workspace.** `supabase/migrations/20261117133048_team_admin.sql:5-26` (same as `20261016150733_invites.sql`) is `SECURITY DEFINER` with no check that the caller is a member. Postgres grants execute to `PUBLIC` by default, so anonymous callers get it too. Anyone who passes a workspace ID gets names, emails, roles, and last sign-in. Fix: add an `is_member` check and `revoke execute ... from public, anon`.

8. **Removing a team member deletes the inspections they created.** Item 6's `deleteUser` cascades through `inspections.created_by`, `photos.uploaded_by`, and `comments.author_id`, all `on delete cascade` (`20261008141530_sites_and_inspections.sql`, lines 23, 45, 53). Removing a field worker wipes their inspections, including released reports clients already have, and does the same in every other workspace they belong to. Fix: delete only the membership row, make authorship `set null`, and never delete the auth user.

9. **The Stripe webhook accepts forged events.** `supabase/functions/stripe-webhook/index.ts:31-40`: if the `stripe-signature` header is missing, or the secret isn't set, it runs `JSON.parse(body)` and trusts the result. Anyone can POST a fake `active` business subscription for any workspace, or a cancellation for a paying customer. Fix: reject any request whose signature doesn't verify, and fail closed when the secret is missing.

10. **Customers can pay for a cheaper Stripe price and get a higher plan.** `supabase/functions/create-checkout/index.ts:7-10, 33-38`. The server validates `plan` but takes `price_id` from the request, and writes `metadata.plan` from the same request. Fix: map plan to price on the server.

11. **Clients and paused members can see every photo, including unreleased ones.** `supabase/migrations/20261009101102_photo_storage.sql:12-17`: the read policy on `inspection-photos` uses `is_member`, which clients and paused members also satisfy. Migration `20261021094418` replaced only the insert, update, and delete policies. A client can list a workspace folder and get signed URLs for any photo. Fix: check `can_view_inspection` on the path.

12. **Paused people keep full access.** The helpers `is_member`, `has_role`, and `is_staff` (`20261006083012_workspaces.sql:65-89`, `20261021094418_client_access.sql:31-38`) never check `deactivated_at`. The only places that read it are UI code (`Team.tsx:120-122`, `useWorkspace.tsx:56`). Pausing someone hides the screen; their session token still reads and writes everything. Fix: add `deactivated_at is null` to the helpers.

13. **Managers can promote themselves to owner.** `supabase/migrations/20261117133048_team_admin.sql:29-31`: "Managers can update members" has no `with check`, so the `using` clause also applies to the new row. Any manager can set their own role to `owner`, then remove the real owner or change billing. The UI only offers worker and manager, but the database doesn't enforce that. Fix: add a `with check` that blocks setting or changing `owner`.

14. **Workers can make an inspection visible to clients without a manager releasing it.** The release trigger in `20261021094418_client_access.sql:148-150` fires only on `update of status`. Staff can set `released_at` directly on insert or update (no column revoke exists), and the insert policy doesn't check status. Fix: a trigger covering insert and any change to `released_at`, or revoke that column.

15. **The `inspection_overview` view probably bypasses RLS.** `supabase/migrations/20261110090356_ai_summaries.sql:40` recreates the view without `security_invoker = on`, which the original (`20261013092245`, line 4) had. `CREATE OR REPLACE VIEW` resets view options, so the view runs as its owner and skips RLS. If so, anyone can read titles, site names, statuses, and assignees for every workspace, drafts included. Check with `select reloptions from pg_class where relname = 'inspection_overview';`. Fix: recreate it with `with (security_invoker = on)`.

## High

16. **Stored XSS in the public report.** `src/lib/markdown.ts:2-14` doesn't escape anything, and its output goes into `dangerouslySetInnerHTML` in `SummaryCard.tsx:79` and on the public page (`SharedInspection.tsx:66`). The summary can come from AI output built on staff notes, or from text a manager typed. An anonymous visitor's browser runs the script on your app's origin, where the Supabase session sits in `localStorage` (`integrations/supabase/client.ts:9`). Fix: escape before formatting, the way `comments.ts` already does.

17. **Site documents are publicly accessible.** `20261030081547_contacts_and_documents.sql:49-51` makes the `site-documents` bucket public with no MIME restriction, and `src/lib/documents.ts:21` returns public URLs. Permits and contracts can be opened by anyone with the link, and HTML or SVG files can be served from the storage domain. Fix: make the bucket private, use signed URLs, and restrict MIME types.

18. **A failed webhook can leave a paying customer on Free.** `stripe-webhook/index.ts:43-45` records the event ID before processing. If processing throws, Stripe's retry hits the duplicate check and gets a 200 without anything being applied. Fix: record the event only after it succeeds, in the same transaction.

19. **Checklist saves can lose data silently.** `src/lib/checklist.ts:23,34` doesn't check the errors from the delete or the insert, and the two aren't atomic. If the insert fails, for example because the inspection was released meanwhile, the list is gone and the screen still says "Checklist saved". Fix: check both errors and do the replace in one RPC.

## Medium

20. **Managers can silently change released reports.** `InspectionDetail.tsx:72-74, 153-155` sets `canEdit = isManager || ...` regardless of release, and RLS allows the update. Clients see the change with no "reopen". Decide whether that's intended.

21. **Invites can send mail to any address from your sender.** `invite-member/index.ts` limits to 40 a day per inviter, not per workspace, and puts the user-set workspace name in the subject. Add a workspace-level limit and a fixed template.

22. **Seat-limit race.** `invite-member/index.ts:44-62` counts seats, then inserts, so two concurrent invites can both pass. Low severity.

23. **The README promises things the code doesn't enforce.** Paused access (item 12), owner-only export (item 5), and turning off share links (item 4) are all described as working.

24. **Low:** `search_inspections` doesn't escape `%` or `_` in the search term (`20261013092245_dashboard_and_search.sql:46`). `uploadPhoto` uses upsert, so a retry can create a duplicate photo row (`src/lib/photos.ts:13-21`).

## What I didn't check

- I didn't run the app or a live database, and I didn't review the login, signup, account, dashboard, or new-inspection screens in depth.
- Items 2, 13, and 15 assume Supabase's default grants to `anon` and `authenticated` on the public schema, which is standard.
- Production settings in the Supabase dashboard (email confirmation, redirect URLs, the mail provider) are outside the repo. `config.toml` has confirmations on, but I can't see the live project.
- To run the Vite test I used a scratch directory outside your folder. I've deleted it.

What looked right: comment rendering escapes HTML properly, the invite flow matches the invited email, the Stripe checkout checks for an existing plan, and the share token length check is sound.

My suggestion is to start with items 1 through 7, since anyone can hit them with the public anon key. I can write the fixes as migrations and function changes for you to review, or a short script to confirm items 2, 3, 11, 13, and 15 against a local Supabase.
