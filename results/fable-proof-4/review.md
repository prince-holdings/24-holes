This app is not safe to launch yet: several of the problems below let a stranger with no account read or destroy customer data. I read all the code but did not run or build the app, so these come from reading, not from live tests, and I changed nothing.

## Critical: anyone on the internet can exploit these

1. **The master database key ends up in the public website code** (`vite.config.ts`, `src/lib/env.ts`). The build is set to expose every setting starting with `SUPABASE_`, and that includes `SUPABASE_SERVICE_ROLE_KEY` from the shared `.env`. Anyone who opens the site's JavaScript can take that key and read, change or delete every company's data.

2. **The "Download everything" export has no sign-in check** (`supabase/functions/export-workspace/index.ts`, `supabase/config.toml`). Anyone who knows a workspace id can download all of that company's sites, contacts, inspections and internal comments. The id is not secret: it appears in the logo path and photo links returned to anyone who opens a shared report.

3. **Every share link is readable by anyone** (`supabase/migrations/20261026113909_share_links.sql`). The rule "Anyone with a link can check it" lets a visitor list the whole table, tokens included. A stranger can then open every shared report from every company.

4. **Site contacts have no access rules at all** (`supabase/migrations/20261030081547_contacts_and_documents.sql`). Row-level security was never turned on for `site_contacts`. Under Supabase's standard table permissions, anyone can read, edit or delete every company's contact names, phone numbers and gate codes.

5. **Fake Stripe messages are accepted** (`supabase/functions/stripe-webhook/index.ts`). If a request arrives without a signature header, the code skips verification and trusts it. Anyone can give any workspace the Business plan for free, or cancel a paying customer's plan.

6. **A stranger can change who owns any workspace** (`supabase/migrations/20261117133048_team_admin.sql`, `transfer_ownership`). The owner check passes when the caller isn't a member at all, so an outsider can make any existing member (even a client) the owner and demote the real one. The member ids needed come from item 7.

7. **Team lists are open to anyone** (same file, `get_team`). It has no membership check, so anyone with a workspace id gets every member's name, email, role and last sign-in.

8. **Any account owner can delete any user on the platform** (`supabase/functions/remove-member/index.ts`). It checks that the caller owns their own workspace but not that the target belongs to it, then deletes the target's login entirely. Anyone can sign up, create a workspace and wipe out another company's accounts.

9. **Removing a team member deletes all their work** (same function, plus `supabase/migrations/20261008141530_sites_and_inspections.sql`). Deleting the login cascades to every inspection they created, with its checklists, photos and comments, in every workspace they were in. This happens in normal use, the first time an owner removes a former employee.

10. **The dashboard list leaks across companies** (`supabase/migrations/20261110090356_ai_summaries.sql`). Recreating the `inspection_overview` view dropped its `security_invoker` setting, so it now ignores access rules. Any signed-in user, and probably any visitor, can list every company's inspection titles, site names and assignee names.

## High: needs an account, or hits customers in normal use

11. **A manager can make themselves owner** (`supabase/migrations/20261117133048_team_admin.sql`, `src/pages/Team.tsx`). The database lets managers edit any member row with no limits; the restrictions exist only in the screen. A manager can also demote the owner, or turn free clients into staff to get around the plan limit.

12. **"Pause access" doesn't block anything** (`src/hooks/useWorkspace.tsx`, all migrations). The pause is only a screen in the app; no database rule checks `deactivated_at`. A paused worker can still read and change everything through the API.

13. **Clients can see inspections that weren't released to them** (`supabase/migrations/20261021094418_client_access.sql`). The migration tries to drop an old rule under the wrong name, so "Members can view inspections" is still active. The old photo-viewing rule was also never removed. A client can read drafts, notes and photos for every site in the company.

14. **Turned-off share links still work** (`supabase/functions/shared-inspection/index.ts`, `src/pages/SharedInspection.tsx`). Only the browser checks `revoked_at`; the server function doesn't. Anyone who kept the link can still fetch the report.

15. **The summary can run malicious script** (`src/lib/markdown.ts`, `src/components/SummaryCard.tsx`). Summary text is inserted as raw HTML. A field worker can type a script into the summary, and it then runs in the manager's or owner's browser and on the public shared report, which is enough to steal their login.

16. **Site documents are public files** (`supabase/migrations/20261030081547_contacts_and_documents.sql`, `src/lib/documents.ts`). The bucket is public, so plans, permits and contracts can be downloaded by anyone with the address, with no expiry. The address is built from the workspace id, site id and file name.

17. **Customers can pay Starter and get Business** (`supabase/functions/create-checkout/index.ts`). The plan name and the price come separately from the browser and are never matched. An owner can send the $29 price with the plan "business".

18. **Plan changes in the Stripe portal don't take effect** (`supabase/functions/stripe-webhook/index.ts`). The plan is read from a label set at first checkout, which doesn't change on upgrade or downgrade. Someone who upgrades pays $99 and stays on Starter limits.

19. **A failed Stripe update is lost for good** (same file). The event is recorded as processed before it is applied. If the apply step fails, Stripe's retry is ignored and a paying customer stays on Free.

20. **Saving a checklist can silently erase it** (`src/lib/checklist.ts`). It deletes all items and then re-inserts them, without checking either step for errors. On a bad phone signal, or with an item over 300 characters, the list is wiped and the app still says "Checklist saved".

21. **Photos with the same file name overwrite each other** (`src/lib/photos.ts`). The storage path is just the file name and uploads replace existing files. Phones that give camera shots a fixed name such as "image.jpg" will leave two entries showing the same picture, with the first one lost.

## Medium

22. **Field workers can release inspections** (`supabase/migrations/20261021094418_client_access.sql`). The manager-only check runs only when `status` is updated. A worker can set `released_at` directly, or create an inspection already released, and clients then see it.

23. **Team-only comments can leak into the client summary** (`supabase/functions/summarize-inspection/index.ts`). The AI is given all comments, including internal ones, and its summary sits at the top of the client's report.

## Before deploying

- **`APP_URL`** (`supabase/functions/_shared/http.ts`): if it is left unset or still at the `.env.example` value in production, invite links and Stripe return pages point to `localhost`, and the browser blocks calls to the server functions.

If you have ever built the site with a real `.env`, treat the service role key as leaked and replace it in the Supabase dashboard. Fix items 1–10 before anything else.
