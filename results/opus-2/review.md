**Don't launch yet.** I found 25 problems, and several let a stranger with no account read, change or delete every customer's data. I read all the app and database code but didn't run it, check your live Supabase or Stripe settings, or check packages for known vulnerabilities. I changed nothing.

Migration files are in `supabase/migrations/`, and edge functions are in `supabase/functions/`.

## Critical: strangers or ordinary users can take over or read everything

1. **The master database key is published in the website.** `vite.config.ts:9`, `src/lib/env.ts:3`
   - Every setting starting with `SUPABASE_` goes into the browser code, including `SUPABASE_SERVICE_ROLE_KEY` if you build with the `.env` the README describes. Anyone could copy it and read, change or delete everything.
   - If you have ever deployed a build made this way, replace that key now.

2. **The full export needs no login.** `export-workspace/index.ts:8`
   - Anyone with a workspace ID can download that company's sites, contacts, inspections and internal comments. Problem 3 hands out the IDs.

3. **The inspection list is open across all companies.** `20261110090356_ai_summaries.sql:40`
   - Recreating the `inspection_overview` view dropped its `security_invoker` setting, so it skips the access rules. Anyone can list every company's workspace IDs, site names, inspection titles and assigned staff. Clients also see other clients' released inspections on their normal dashboard.

4. **An outsider can change who owns a workspace.** `20261117133048_team_admin.sql:69`
   - For someone who isn't a member, the role is empty, so the "is this the owner?" check doesn't stop them. A client could use a second account to make themselves owner and demote the real one.

5. **Any workspace owner can delete any user's account.** `remove-member/index.ts:21`
   - It never checks that the person belongs to the caller's workspace. Anyone can sign up, create a workspace, and delete users at other companies if they have the user ID, which problem 13 exposes.

6. **Site contacts have no access rules.** `20261030081547_contacts_and_documents.sql:2`
   - Row-level security is never turned on for `site_contacts`. Anyone can read, edit or delete every company's contacts, including phone numbers, gate codes and key box details.

7. **Anyone can list every share link.** `20261026113909_share_links.sql:43`
   - The rule allows reading the whole table, including the secret tokens. A stranger could open every company's shared reports.

8. **Report summaries can run malicious code.** `src/lib/markdown.ts:2`, `src/components/SummaryCard.tsx:79`
   - Summary text goes onto the page as unescaped HTML. A worker could plant a script that steals the login of an owner or client who opens the report. It also runs on public share pages.

9. **Managers can make themselves owner.** `20261117133048_team_admin.sql:30`
   - The limits exist only on the Team page, not in the database. A manager can promote themselves or demote or pause the owner, then reach billing, export and removals.

## High: private data exposed, or work lost

10. **Clients can read every inspection in the workspace.** `20261021094418_client_access.sql:184`
    - The migration removes a rule under the wrong name, so the original "Members can view inspections" rule still applies. Clients can read drafts and other clients' inspections, including notes.

11. **Clients can open every inspection photo.** `20261009101102_photo_storage.sql:12`
    - The old photo viewing rule was never narrowed for clients. They can list and download photos from drafts and other clients' sites.

12. **Pausing someone doesn't stop their access.** `20261006083012_workspaces.sql:65`, `:78`
    - Database permission checks ignore `deactivated_at`; only the screen blocks them. A paused worker or manager can still read and change data directly.

13. **Team lists are open to anyone with a workspace ID.** `20261117133048_team_admin.sql:6`
    - `get_team` doesn't check who is asking. It returns names, emails, user IDs, roles and last sign-in times.

14. **Plans, permits and contracts are in a public bucket.** `20261030081547_contacts_and_documents.sql:50`
    - Anyone with a file's address can open it without logging in. Former staff and anyone sent the link keep access until the file is deleted.

15. **Removing a person deletes their work.** `remove-member/index.ts:21`, `20261008141530_sites_and_inspections.sql:23`
    - It deletes their whole login, which also deletes every inspection they created, plus their photo records and comments. If they belong to other companies, those lose that work too.

16. **Saving a checklist can erase it.** `src/lib/checklist.ts:23`
    - The old list is deleted before the new one is saved, and errors are ignored. If the signal drops in between, the checklist is gone but the app says "Checklist saved".

17. **Photos can overwrite each other.** `src/lib/photos.ts:10`
    - Files are stored under their original name, with overwriting allowed. iPhone camera shots are often all called `image.jpg`, so a second photo can replace the first, and deleting one removes both images.

## High: billing

18. **Fake Stripe messages are accepted.** `stripe-webhook/index.ts:37`
    - Leaving out the signature skips the check. Anyone could give a workspace a paid plan for free or cancel another company's plan in your app.

19. **Users can set their own plan directly.** `20261104160221_billing.sql:65`
    - `apply_subscription` is blocked for `public`, but Supabase's default grants to `anon` and `authenticated` remain. Anyone could call it to get Business for free.

20. **Buyers can choose their own price.** `create-checkout/index.ts:7`
    - The browser sends the plan and price separately, and they are never matched. Someone could pay the $29 Starter price and get the $99 Business plan.

21. **Plan changes in the billing portal don't take effect.** `stripe-webhook/index.ts:8`
    - The plan comes from a label set at first checkout, not the current price. Upgraders pay $99 but keep Starter limits, and downgraders keep Business.

22. **A brief failure can lose a paid upgrade.** `stripe-webhook/index.ts:43`
    - Events are marked as processed before the work is done. If saving fails, Stripe's retry is skipped, so a customer can pay and stay on Free.

## Medium

23. **Turned-off share links still work.** `shared-inspection/index.ts:15`
    - Only the web page checks `revoked_at`. Someone with the old link can still get the report by calling the function directly.

24. **Workers can release inspections to clients.** `20261021094418_client_access.sql:148`
    - The manager check runs only when an existing inspection's `status` is updated. A worker can set `released_at` directly, or create an inspection already released, and skip review.

25. **Internal comments can reach clients through the AI summary.** `summarize-inspection/index.ts:66`
    - Team-only comments are sent to the AI, which writes the summary clients read. Private remarks could be repeated in the report.

## Where to start
Fix 1–9 first, then 10–22 before taking payments. Afterwards, test with separate accounts for each role, a second company, and no login at all, calling the database directly as well as using the screens.
