**Do not launch yet.** The app has several holes that let a stranger read or destroy every customer's data, and several ways to get a paid plan for free.

I read all the code and changed nothing in the folder. I confirmed #1 by building a throwaway copy elsewhere (since deleted). The rest comes from reading the code, not from running attacks against a live database.

## Critical: anyone on the internet can exploit these

1. **The master database key is shipped to every browser** — `vite.config.ts`, `src/lib/env.ts`. The build bundles every `SUPABASE_` setting, including `SUPABASE_SERVICE_ROLE_KEY`, into the public JavaScript. Anyone who opens the site can pull out the key and read, change or delete everything for every company.

2. **The data export has no login check** — `supabase/functions/export-workspace/index.ts`, `supabase/config.toml`. Anyone who knows a workspace id can download every site, contact, inspection and internal comment for that company. The ids are not secret: they leak through #5 and through the address of the company logo on shared reports.

3. **Anyone can take over any workspace** — `supabase/migrations/20261117133048_team_admin.sql` (`transfer_ownership`). The owner check passes when the caller is not a member at all, or not even signed in. A worker or client can sign out, call it, and make themselves owner while the real owner is demoted to manager.

4. **Site contacts are open to everyone** — `supabase/migrations/20261030081547_contacts_and_documents.sql`. The `site_contacts` table has no row-level security. Anyone can read, edit or delete every company's contact names, phone numbers and access notes (gate codes, key boxes).

5. **The dashboard view leaks across companies** — `supabase/migrations/20261110090356_ai_summaries.sql`. Re-creating `inspection_overview` dropped its `security_invoker` setting, so it now ignores access rules. Anyone can list every company's inspection titles, site names, assignee names and workspace ids.

6. **Every share link is readable, and "Turn off" does not work** — `supabase/migrations/20261026113909_share_links.sql`, `supabase/functions/shared-inspection/index.ts`. The "Anyone with a link can check it" policy lets anyone list all share tokens and open every shared report. The function that serves the report never checks `revoked_at`, so a turned-off link still works when called directly.

7. **Stripe webhooks can be forged** — `supabase/functions/stripe-webhook/index.ts`. If the request has no signature header, the function skips verification and trusts the body. Anyone can post a fake event to give themselves the Business plan or cancel someone else's.

8. **Any signed-in user can set their own plan** — `supabase/migrations/20261104160221_billing.sql`. `apply_subscription` is revoked from `public` but not from `anon` and `authenticated`, which Supabase grants separately. One direct call gives a free Business plan.

9. **"Remove" can delete any account and wipes that person's inspections** — `supabase/functions/remove-member/index.ts`. It never checks that the person belongs to the caller's workspace, so any workspace owner can delete any user in the system, including other companies' owners. Even in normal use, removing a departed worker deletes every inspection, photo record and comment they created, in every workspace.

## High: needs an account, or hits ordinary use

10. **Clients can see unreleased inspections and all photos** — `supabase/migrations/20261021094418_client_access.sql`. The migration drops a policy by the wrong name, so the old "Members can view inspections" policy survives; the old photo-storage read policy is never dropped either. A client can read every inspection's title, notes and summary and download every photo in the workspace, including drafts and other clients' sites.

11. **Managers can make themselves owner** — `supabase/migrations/20261117133048_team_admin.sql`. The "Managers can update members" policy allows any change to any member row. The limits on who can change whom exist only in `src/pages/Team.tsx`.

12. **"Pause access" does nothing on the server** — `supabase/migrations/20261006083012_workspaces.sql`, `src/hooks/useWorkspace.tsx`. No database rule looks at `deactivated_at`; only the web page hides things. A paused worker keeps full access through the API.

13. **Workers can release inspections** — `supabase/migrations/20261021094418_client_access.sql`. The manager-only check fires only when `status` changes. A worker can set `released_at` directly, or create an inspection already released, and it becomes visible to clients and share links.

14. **Customers can pay the Starter price for Business** — `supabase/functions/create-checkout/index.ts`. The plan name and the Stripe price id both come from the browser and are never matched, so "business" can be sent with the Starter price. Plan changes in the billing portal also never update the plan, so an upgrade charges more but stays on Starter.

15. **Script injection through the summary** — `src/lib/markdown.ts`, `src/components/SummaryCard.tsx`. The summary is rendered as raw HTML with no escaping. Any worker, or AI output steered by text in a comment, can put script into a report; it runs for managers, clients and public share-link viewers and can steal their login.

16. **Photos overwrite each other** — `src/lib/photos.ts`. Files are stored under their original name with overwrite on, and iPhones name camera uploads `image.jpg`. Each new photo replaces the previous file, so every photo slot shows the last picture, and deleting one deletes them all.

17. **Site documents are public** — `supabase/migrations/20261030081547_contacts_and_documents.sql`. The `site-documents` bucket is public, so plans, permits and contracts can be downloaded by anyone with the address, with no login and no expiry. Removed staff keep access.

18. **Saving a checklist can wipe it** — `src/lib/checklist.ts`. It deletes all items and then inserts the new ones, checking neither result. If the insert fails on a bad signal, the checklist is gone and the screen still says "Checklist saved".

19. **A failed webhook is never retried** — `supabase/functions/stripe-webhook/index.ts`. The event is marked as processed before the work is done. If the work fails once, Stripe's retries are skipped and a paying customer stays on Free.

## Medium

20. **Team emails are readable by anyone with a workspace id** — `supabase/migrations/20261117133048_team_admin.sql` (`get_team`). There is no membership check, so emails, roles and last sign-in times of every member are exposed.

21. **Internal comments feed the client-facing AI summary** — `supabase/functions/summarize-inspection/index.ts`. "Team only" comments are included in the prompt, so their content can end up in the summary the client reads.

22. **Staff limits can be bypassed** — same policy as #11. A manager can invite unlimited clients (not counted) and then change their role to worker.

Fix #1 first, and rotate the service role key if a build has ever been published. Items 2–9 are each small changes. After the fixes, the access rules need a test pass against a real Supabase instance: signed out, as a client, as a worker and as a manager.
