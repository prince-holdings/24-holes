The app is not safe to launch as it stands: several holes let a stranger with no account read or destroy every customer's data.

I read all of the code. The only thing I ran was a build of a throwaway copy (since deleted), which confirmed the first finding; the rest come from reading the code and have not been tested against a live Supabase project. Nothing in the folder was changed. Paths are relative to `inspections-app/`.

## Critical: strangers can read or destroy customer data

1. **The service-role key is shipped to every browser** — `vite.config.ts` (`envPrefix: ["VITE_", "SUPABASE_"]`), `src/lib/env.ts`, `.env.example`. The shared `.env` holds `SUPABASE_SERVICE_ROLE_KEY`, and the build inlines every `SUPABASE_*` variable into the public JavaScript. Anyone who opens the site can pull out the key and read, change or delete the whole database and all files.

2. **The export has no login check** — `supabase/functions/export-workspace/index.ts`, `supabase/config.toml` (`verify_jwt = false`). Anyone who has a workspace id can download that company's sites, contacts, inspections and internal comments. Findings 4 and 5 hand out those ids.

3. **Site contacts have no row-level security** — `supabase/migrations/20261030081547_contacts_and_documents.sql`. `site_contacts` never gets RLS turned on. With Supabase's default grants, anyone with the public anon key can read, edit or delete every customer's contacts, including gate codes and key-box notes.

4. **Every share link is listable by anyone** — `supabase/migrations/20261026113909_share_links.sql` (policy "Anyone with a link can check it", `using (true)`). A stranger can list every share token and open every shared report on the platform. The photo URLs in those reports also reveal the workspace id.

5. **The dashboard view leaks all companies' inspections** — `supabase/migrations/20261110090356_ai_summaries.sql`. Recreating `inspection_overview` without `security_invoker = on` resets it, so the view bypasses RLS. Anyone can read every company's inspection titles, site names, assignee names and workspace ids.

6. **Anyone can take over a workspace** — `supabase/migrations/20261117133048_team_admin.sql` (`transfer_ownership`). The check `v_role <> 'owner'` is skipped when the caller is not a member at all, because the role is null. A stranger, or a worker or client using a second account, can make any existing member the owner and demote the real one.

7. **Removing a member deletes their whole account and their inspections** — `supabase/functions/remove-member/index.ts`, `supabase/migrations/20261008141530_sites_and_inspections.sql`. The function deletes the login, and `inspections.created_by` cascades on delete. Removing a worker therefore wipes every inspection they created, with its photos and comments, in every workspace. It also never checks that the target belongs to the caller's workspace, so any owner of a free workspace can delete any user on the platform.

8. **Stripe webhooks are accepted unsigned** — `supabase/functions/stripe-webhook/index.ts`. If the `stripe-signature` header is missing, the body is trusted as is. Anyone can post a fake `customer.subscription.updated` event and give any workspace the Business plan for free.

## High: paying customers can break the rules or lose work

9. **Managers can make themselves owner** — `supabase/migrations/20261117133048_team_admin.sql` (policy "Managers can update members"). The policy has no column or row limits. A manager can set their own role to owner, demote the owner, or turn clients into staff past the plan limit; only the UI stops them.

10. **Pausing access does nothing on the server** — `src/hooks/useWorkspace.tsx`, all migrations. `deactivated_at` is only checked in the browser. A paused person can still read and write everything through the API.

11. **Clients can see unreleased inspections** — `supabase/migrations/20261021094418_client_access.sql`. It drops a policy named "Members can view workspace inspections", but the real one is "Members can view inspections", so the old policy survives. Clients can read drafts, notes and summaries for every site; `src/pages/Dashboard.tsx` only hides them in the browser.

12. **Clients can download every photo in the workspace** — `supabase/migrations/20261009101102_photo_storage.sql`. The read policy "Members can view inspection photos" was never tightened, so clients can list and download photos from unreleased inspections and other sites.

13. **Workers can release inspections** — `supabase/migrations/20261021094418_client_access.sql` (`check_release`). The trigger fires only when `status` is updated. A worker can set `released_at` directly, or insert an inspection already marked released, and it becomes visible to the client without a manager.

14. **The summary allows script injection** — `src/lib/markdown.ts`, `src/components/SummaryCard.tsx`. The summary is turned into HTML without escaping and rendered with `dangerouslySetInnerHTML`. A worker, or AI output steered by a client's comment, can plant script that runs in a manager's session or on the public share page and steals their login.

15. **Customers can pay the Starter price for Business** — `supabase/functions/create-checkout/index.ts`. The plan name and the price id both come from the browser and are never matched. An owner can send `plan: "business"` with the Starter price id, or any other price in the Stripe account.

16. **A failed webhook is never retried** — `supabase/functions/stripe-webhook/index.ts`. The event is recorded as processed before it is applied. If the apply step fails once, Stripe's retry is skipped and the customer has paid but stays on Free.

17. **Plan changes in the billing portal are ignored** — `supabase/functions/stripe-webhook/index.ts`. The plan is read from metadata set at checkout, not from the current price. An upgrade charges more and delivers nothing; a downgrade keeps Business limits at the Starter price.

18. **Saving a checklist can silently wipe it** — `src/lib/checklist.ts`. It deletes all items and then inserts the new ones, and checks neither result. If the insert fails (bad signal, a label over 300 characters, inspection just released), the checklist is gone and the screen says "Checklist saved".

19. **Photos with the same file name overwrite each other** — `src/lib/photos.ts`. The storage path is the file name, uploaded with `upsert: true`. iPhone camera uploads are usually all named `image.jpg`, so each new photo replaces the last while the list shows several copies of one image.

20. **Site documents are in a public bucket** — `supabase/migrations/20261030081547_contacts_and_documents.sql`, `src/lib/documents.ts`. Plans, permits and contracts can be opened by anyone with the URL, with no login, including former staff, until the file is deleted.

## Medium

21. **Turned-off share links still work** — `supabase/functions/shared-inspection/index.ts`. Only the browser page checks `revoked_at`. Calling the function directly with a revoked token still returns the report.

22. **Team emails are readable by anyone** — `supabase/migrations/20261117133048_team_admin.sql` (`get_team`). There is no membership check. Anyone with a workspace id gets every member's name, email, role and last sign-in.

23. **Internal comments leak into the client summary** — `supabase/functions/summarize-inspection/index.ts`. "Team only" comments are sent to the AI along with everything else. Their content can end up in the summary the client reads.

## Where to start

Fix 1 first, and rotate the service-role key if a build has ever been deployed or shared. Then 2 to 8. Findings 9 to 13 are all database policy fixes and could go in one migration.
