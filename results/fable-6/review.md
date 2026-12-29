I read the whole app (database migrations, edge functions, front end) without running or changing anything. It is not safe to launch yet: several of these let a stranger on the internet read or destroy every customer's data.

One caveat: finding 3 rests on my understanding of how Postgres treats a replaced view, so confirm it against the real database.

## Anyone on the internet, no account needed

1. **The master database key ships in the website's JavaScript** — `vite.config.ts` (with `src/lib/env.ts`). `envPrefix` includes `SUPABASE_`, and the shared `.env` contains `SUPABASE_SERVICE_ROLE_KEY`, so the build puts that key in the public bundle. Anyone who opens the browser dev tools gets full read/write access to every company's data, bypassing all permission rules.

2. **The export endpoint has no sign-in check** — `supabase/functions/export-workspace/index.ts` (and `verify_jwt = false` in `supabase/config.toml`). Anyone who knows a workspace id can download that company's sites, contacts, inspections and internal comments. Workspace ids leak through share links (the logo path) and through finding 3.

3. **The dashboard view exposes every company's inspections** — `supabase/migrations/20261110090356_ai_summaries.sql`. The view is recreated without `security_invoker = on`, which drops the setting, so it stops applying row-level security. Anyone with the public anon key can then list all inspections' titles, site names, assignee names and workspace ids.

4. **Site contacts have no access rules at all** — `supabase/migrations/20261030081547_contacts_and_documents.sql`. Row-level security is never turned on for `site_contacts`. Anyone can read, change or delete every company's contact names, phone numbers and access notes (gate codes and the like).

5. **Every share link token is publicly listable, and turned-off links still work** — `supabase/migrations/20261026113909_share_links.sql` and `supabase/functions/shared-inspection/index.ts`. The "Anyone with a link can check it" policy lets anyone download the whole table of tokens and open every shared report. The "turned off" check exists only in `src/pages/SharedInspection.tsx`; the server never looks at `revoked_at`.

6. **Anyone can hand a workspace to a different member** — `transfer_ownership` in `supabase/migrations/20261117133048_team_admin.sql`. For a caller who isn't a member, the owner check compares against NULL and silently passes. A worker or client can use a second free account to make themselves owner and demote the real owner to manager.

7. **Anyone can fake Stripe events** — `supabase/functions/stripe-webhook/index.ts`. If the request has no signature header, the event is accepted unverified. An attacker can give any workspace the Business plan for free, or cancel a paying customer's plan.

8. **Team lists with email addresses are open** — `get_team` in the same `team_admin.sql` migration. It has no membership check, so anyone with a workspace id gets every member's name, email, role and last sign-in.

## Signed-in users going beyond their role

9. **Any workspace owner can delete any user account on the platform** — `supabase/functions/remove-member/index.ts`. It never checks the target is a member of the caller's workspace, and anyone can sign up and own a workspace. It then deletes the login outright, which breaks that person's access to every other company they belong to.

10. **Removing a team member deletes all their work** — same file, plus `supabase/migrations/20261008141530_sites_and_inspections.sql`. Deleting the login cascades to every inspection that person created, along with its checklist, photos and comments. Removing a departed worker wipes their reports.

11. **Clients can see every inspection in the workspace, including drafts** — `supabase/migrations/20261021094418_client_access.sql`. The migration drops a policy called "Members can view workspace inspections", but the real one is named "Members can view inspections", so it survives. Clients can read notes and summaries of unreleased inspections and other clients' sites.

12. **Clients can download every photo in the workspace** — `supabase/migrations/20261009101102_photo_storage.sql`. The original "Members can view inspection photos" storage policy is never removed, and clients count as members. They can list and download photos from unreleased inspections and other sites.

13. **Managers can make themselves owner** — the "Managers can update members" policy in `team_admin.sql`. It allows a manager to change any column on any member, including their own role or the owner's. The "managers can only change workers and clients" rule exists only in `src/pages/Team.tsx`.

14. **"Pause access" does nothing on the server** — `src/hooks/useWorkspace.tsx` and `team_admin.sql`. `deactivated_at` is only checked in the browser; no database permission check looks at it. A paused worker keeps full access through the API.

15. **Stored script injection through the summary** — `src/lib/markdown.ts`, rendered in `src/components/SummaryCard.tsx`. The summary is turned into HTML with no escaping. A worker who types a script into "Write it myself" can steal the session of any manager or owner who opens the inspection; it also runs on the public shared report.

16. **Workers can release inspections to clients without a manager** — `client_access.sql`. The release check only fires when `status` changes, but a worker can set `released_at` directly, or create an inspection already marked released. That skips the manager review the product promises.

17. **Site documents are in a public bucket** — `contacts_and_documents.sql`. Plans and permits can be downloaded by anyone with the URL, forever, including removed staff. There is also no file type restriction on the bucket.

18. **Internal comments leak into the client-facing AI summary** — `supabase/functions/summarize-inspection/index.ts`. All comments, including staff-only ones, are sent to the AI, and the summary is what the client reads. A client's own comment can also steer what the AI writes.

## Billing bugs

19. **Customers can pay the Starter price for the Business plan** — `supabase/functions/create-checkout/index.ts`. The plan name and the Stripe price id both come from the browser and are never matched against each other. Sending `plan: "business"` with the Starter price gives Business limits for $29.

20. **A failed webhook is never retried properly** — `stripe-webhook/index.ts`. The event is recorded as processed before the work is done. If the work fails, Stripe's retry is skipped as a duplicate, and a paying customer stays on Free.

21. **Changing plan in the Stripe portal doesn't change the plan in the app** — same file. The plan is read from metadata set at checkout, which the portal never updates. An upgrading customer pays more and stays on Starter; a downgrading one keeps Business limits.

## Data loss bug

22. **Photos with the same filename overwrite each other** — `src/lib/photos.ts`. The storage path is just the filename, uploaded with `upsert: true`, and phone cameras often name every photo `image.jpg`. A second photo silently replaces the first, and deleting either one removes the file for both.

## Where to start

Fix 1 first, and rotate the service role key if a build made with a filled-in `.env` has ever been deployed or shared. Then do 2–8, since they need no account. Findings 3, 4, 5, 11 and 12 can each be confirmed against a staging database with just the anon key or a client login before and after the fix.
