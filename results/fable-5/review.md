I found 25 problems worth fixing, and the first 12 should block the launch. I only read the code; nothing was run or changed, so these are unverified against a live deployment.

## Fix before launch: anyone on the internet can exploit these

1. **The master database key ends up in the website** — `vite.config.ts` (line 9) with `src/lib/env.ts`. The build exposes every setting starting with `SUPABASE_`, and the shared `.env` includes `SUPABASE_SERVICE_ROLE_KEY`. Anyone who opens the site's JavaScript could read that key and read, change or delete every company's data.

2. **The data export has no sign-in check** — `supabase/functions/export-workspace/index.ts`, `supabase/config.toml` (line 61). Anyone who has a workspace id can download that company's sites, contacts, inspections and team-only comments. Item 6 hands out those ids.

3. **Site contacts are readable and editable by anyone** — `supabase/migrations/20261030081547_contacts_and_documents.sql`. The `site_contacts` table has no access rules, so without signing in anyone can read, change or delete every company's contacts, including gate codes and key box notes.

4. **Every share link can be listed by anyone** — `supabase/migrations/20261026113909_share_links.sql` (line 43). The "Anyone with a link can check it" rule lets a visitor list all rows and their secret tokens. They can then open every shared report from every company.

5. **Turned-off share links still work** — `supabase/functions/shared-inspection/index.ts`. The server checks expiry but never `revoked_at`; only the web page checks it. Calling the function directly with a revoked token still returns the report and photos.

6. **The dashboard view leaks every company's inspections** — `supabase/migrations/20261110090356_ai_summaries.sql` (line 40). Recreating `inspection_overview` dropped its `security_invoker` setting, so it no longer applies per-company access rules. Anyone can list inspection titles, site names, assignee names and workspace ids for all companies.

7. **Fake Stripe events are accepted** — `supabase/functions/stripe-webhook/index.ts` (lines 31–40). If a request has no signature header, the event is trusted as is. Anyone can give themselves a Business plan for free, or cancel another company's plan and block real updates with a future-dated event.

8. **Anyone can change who owns a workspace** — `supabase/migrations/20261117133048_team_admin.sql` (line 69). The owner check passes when the caller isn't a member at all, because the comparison against a missing role is neither true nor false. A client with a second account can make themselves owner and demote the real one.

9. **Any owner can delete any account on the platform** — `supabase/functions/remove-member/index.ts`. It never checks that the person being removed belongs to the caller's workspace. Someone who signs up and creates a workspace can delete another company's owner by id.

10. **Removing a person deletes their work** — same file, with `supabase/migrations/20261008141530_sites_and_inspections.sql` (lines 23, 45, 53). Deleting the login cascades to every inspection they created, plus their photos and comments, in every workspace. Removing a former employee wipes their inspection history, and they also lose access to any other company they work for.

11. **Team emails are open to anyone** — `get_team` in `supabase/migrations/20261117133048_team_admin.sql` (line 6). It has no membership check, so anyone with a workspace id gets names, emails, roles and last sign-in times. This also supplies the user ids needed for items 8 and 9.

12. **Site documents are in a public bucket** — `supabase/migrations/20261030081547_contacts_and_documents.sql` (line 50). Plans, permits and contracts can be downloaded by anyone with the URL, with no sign-in, forever. The URL is built from workspace id, site id and file name, so it can be guessed.

## Serious: signed-in users can do more than they should

13. **Managers can make themselves owner** — `supabase/migrations/20261117133048_team_admin.sql` (line 30). The update rule on `workspace_members` lets a manager change any column on any row. The limits in `src/pages/Team.tsx` exist only in the screen, so a manager can promote themselves or demote the owner.

14. **"Pause access" doesn't pause anything** — same migration, with `src/hooks/useWorkspace.tsx`. `deactivated_at` is only checked in the web page; no database rule looks at it. A paused person keeps full access through the API, and a paused manager can un-pause themselves.

15. **Clients can see every inspection in the workspace** — `supabase/migrations/20261021094418_client_access.sql` (line 184). It drops a rule called "Members can view workspace inspections", but the real one is "Members can view inspections", so the old rule survives. Clients can read drafts, unreleased reports and other clients' sites, including notes and summaries.

16. **Clients can see every photo in the workspace** — `supabase/migrations/20261009101102_photo_storage.sql` (line 12). The storage read rule still allows any member, including clients. A client can list and download photos from unreleased inspections and other sites.

17. **Script injection through the summary** — `src/lib/markdown.ts`, `src/components/SummaryCard.tsx` (line 79). The summary is turned into HTML without escaping, and any field worker can type one in. The script would run for managers, the owner and anyone opening a share link, which is enough to steal a signed-in session.

18. **Team-only comments leak into the client summary** — `supabase/functions/summarize-inspection/index.ts` (line 66). All comments, including ones marked team only, are sent to the AI that writes the client-facing summary. Client comments are sent too, so a client can steer what the summary says.

19. **Pay for Starter, get Business** — `supabase/functions/create-checkout/index.ts` (line 7). The plan name and the Stripe price both come from the browser and are never matched. Someone can send the $29 price with `plan: "business"`.

20. **Field workers can release reports** — `supabase/migrations/20261021094418_client_access.sql` (lines 148, 195). The manager check only runs when `status` changes, but workers can set `released_at` directly. That makes an unreviewed inspection visible to the client.

## Serious bugs that lose data or money

21. **Photos overwrite each other** — `src/lib/photos.ts` (lines 10–15). The storage path is the file name, with overwrite switched on. Phones often give every camera shot the same name, so a new photo replaces the previous one; deleting one then breaks the other.

22. **Saving a checklist can wipe it** — `src/lib/checklist.ts` (lines 23, 34). It deletes all items, then inserts the new ones, and ignores errors from both steps. If the insert fails on bad signal, the checklist is gone and the screen still says "Checklist saved".

23. **Failed Stripe events are never retried** — `supabase/functions/stripe-webhook/index.ts` (line 43). The event is recorded as handled before it is processed. If processing fails once, Stripe's retry is skipped, so a customer can pay and stay on Free.

24. **Plan changes in the billing portal are ignored** — `supabase/functions/stripe-webhook/index.ts` (line 8). The plan is read from a label set at first checkout, which the portal never updates. A customer who upgrades pays $99 and stays on Starter; one who downgrades keeps Business for $29.

25. **Removing a client from a site leaves them in the workspace** — `src/pages/SiteDetail.tsx` (line 115). Only the site link is deleted; the membership stays. Combined with items 15 and 16, a removed client still sees everything.

After fixing item 1, rotate the service role key if a build has ever been deployed anywhere public.
