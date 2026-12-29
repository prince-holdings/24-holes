I found 21 problems, and the first nine each let an outsider read, take over or destroy customer data, so this isn't ready to launch. This comes from reading the code only; I didn't run the app or attack a live instance, and I changed nothing.

## Critical: anyone on the internet can exploit these

1. **The master database key ships to every browser** — `vite.config.ts:9`, `src/lib/env.ts:3`. The `SUPABASE_` prefix exposes every variable with that name to the web app, including `SUPABASE_SERVICE_ROLE_KEY` from the shared `.env`, and the way `env.ts` reads settings puts all of them into the built JavaScript. Anyone who opens the site could pull out the key and read or delete every customer's data.

2. **The data export has no login check** — `supabase/functions/export-workspace/index.ts`, `supabase/config.toml:60`. Anyone who knows a workspace id can download that company's sites, contacts, inspections and internal comments. Workspace ids are leaked by problem 4.

3. **Site contacts have no access rules at all** — `supabase/migrations/20261030081547_contacts_and_documents.sql`. Row-level security was switched on for documents but never for `site_contacts`. Anyone with the public key can read, edit or delete every company's contacts, including phone numbers and gate codes.

4. **The dashboard view shows every company's inspections** — `supabase/migrations/20261110090356_ai_summaries.sql:40`. Recreating the view dropped the `security_invoker` setting, so it now bypasses the access rules. Anyone, signed in or not, can list titles, site names, assignee names and ids across all customers.

5. **Anyone can hand a workspace to another member** — `supabase/migrations/20261117133048_team_admin.sql:69`. The owner check passes when the caller isn't a member at all (the role is empty, so the comparison never fails). A worker or client could use a second account, or no account, to make themselves owner.

6. **"Remove member" can delete any account on the platform, and wipes their work** — `supabase/functions/remove-member/index.ts:21`. It never checks the person belongs to the caller's workspace, so any owner of a free workspace can delete any user's login. Even in normal use, removing a departing worker deletes every inspection, photo and comment they created, in every workspace (`created_by ... on delete cascade` in `20261008141530_sites_and_inspections.sql:23`).

7. **The Stripe webhook accepts fake events** — `supabase/functions/stripe-webhook/index.ts:37`. If the signature header is simply left off, the event is trusted as-is. Anyone can post a fake "subscription active" event and get the Business plan for free, or downgrade someone else.

8. **Share links can be listed by anyone, and turning one off doesn't work** — `supabase/migrations/20261026113909_share_links.sql:43`, `supabase/functions/shared-inspection/index.ts:15`. The "anyone can check a link" rule lets anyone read every token for every company and open those reports. The server never checks `revoked_at`; only the web page does, so a turned-off link still returns the full report.

9. **Team lists are open to everyone** — `get_team` in `supabase/migrations/20261117133048_team_admin.sql:6`. It has no membership check, so anyone can fetch names, emails, roles and last sign-in times for any workspace id.

## High: needs an account, or costs you money

10. **Managers can make themselves owner** — `supabase/migrations/20261117133048_team_admin.sql:30`. The rule lets managers update any member row and any column; only the Team page limits them. A manager can promote themselves, demote the owner, or pause anyone.

11. **Clients can see every inspection in the workspace, including drafts** — `supabase/migrations/20261021094418_client_access.sql:184`. The migration drops a rule under the wrong name, so the old "Members can view inspections" rule is still active. The old photo storage rule (`20261009101102_photo_storage.sql:12`) was also left in place, so clients can download every photo too.

12. **Script injection through the summary** — `src/lib/markdown.ts`, `src/components/SummaryCard.tsx:79`. The summary is turned into HTML without escaping, and any staff member can type it by hand. A worker, or a client steering the AI through a comment, could plant script that runs for managers and on the public share page, and steals their login.

13. **Pausing a member doesn't stop their access** — `src/hooks/useWorkspace.tsx:56`. `deactivated_at` is only checked in the web app; no database rule or server function looks at it. A paused person can still read and change everything by calling the API directly.

14. **Site documents are in a public bucket** — `supabase/migrations/20261030081547_contacts_and_documents.sql:50`, `src/lib/documents.ts:21`. Plans, permits and contracts can be downloaded by anyone with the link, forever, including people you've removed. The paths use the original file name plus ids that problem 4 leaks.

15. **Customers can pay the Starter price for Business** — `supabase/functions/create-checkout/index.ts:7`. The plan and the price id both come from the browser and are never matched against each other. Someone can send `plan: "business"` with the Starter price id.

16. **Plan changes in the billing portal are ignored** — `supabase/functions/stripe-webhook/index.ts:8`. The plan is read from metadata set at first checkout, which doesn't change when the customer switches plans in the portal. A customer who downgrades keeps Business limits, and one who upgrades doesn't get what they paid for.

17. **A failed webhook is never retried properly** — `supabase/functions/stripe-webhook/index.ts:43`. The event is recorded as processed before the work is done. If the update fails, Stripe's retry is skipped and a paying customer stays on Free.

18. **Workers can release an inspection without a manager** — `supabase/migrations/20261021094418_client_access.sql:148`. The manager check only runs when `status` changes. A worker can set `released_at` directly and the report becomes visible to clients.

19. **Internal comments feed the client-facing AI summary** — `supabase/functions/summarize-inspection/index.ts:66`. All comments are sent to the AI, including "Team only" ones. Private remarks can end up in the summary the client reads.

## Serious bugs that lose data

20. **Saving a checklist can wipe it** — `src/lib/checklist.ts:23`. It deletes all items and then inserts the new ones, with no error checking on either step. If the insert fails on a bad signal, the checklist is gone and the screen still says "Checklist saved".

21. **Photos with the same file name overwrite each other** — `src/lib/photos.ts:10`. The storage path is just the file name, uploaded with overwrite on. Two photos with the same name on one inspection become one image shown twice, and deleting either removes the file for both.

Problems 1–9 are the launch blockers. If the service-role key has ever been in a deployed build, rotate it as well as fixing the config.
