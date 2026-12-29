I've read through all the code and cross-checked the database rules, and I'm writing it up now.

**Don't launch this yet.** Several of these let a stranger read or take over your customers' accounts. I found these by reading the code; I didn't run anything or change any files, and I didn't check your live Supabase or Stripe settings or your dependencies for known vulnerabilities.

`…_name.sql` below means the file in `supabase/migrations/` ending in that name.

## Critical: fix before anyone pays

1. **Your master database key is built into the website.** `vite.config.ts`, `src/lib/env.ts`
   Every `SUPABASE_*` variable is exposed to the browser, including `SUPABASE_SERVICE_ROLE_KEY`, and the `import.meta.env[name]` lookup puts them all in the bundle. Any visitor could read and delete everything; if a build has ever been online, replace the key as well as fixing this.

2. **Anyone can download a company's entire data.** `supabase/functions/export-workspace/index.ts`
   There is no sign-in check, so a workspace ID is enough to get sites, gate codes, inspections and internal comments. That ID appears in the logo address on shared reports. The download button in `src/pages/Admin.tsx` will need to send the login once you add the check.

3. **Site contacts have no access rules at all.** `…_contacts_and_documents.sql`
   Row-level security was never turned on for `site_contacts`, so anyone can read, change or delete every company's phone numbers and access notes.

4. **A stranger can change who owns a workspace.** `…_team_admin.sql` (`transfer_ownership`)
   For a non-member the role is empty, so the "are you the owner?" check is skipped. They can make any member, including a client, the owner and demote the real one.

5. **A manager can make themselves owner.** `…_team_admin.sql` (update policy on `workspace_members`)
   The policy doesn't limit what can be changed, so a manager can promote themselves, then demote or pause the owner.

6. **Anyone can give or remove paid plans.** `…_billing.sql` (`apply_subscription`)
   It is only revoked from `public`, and Supabase's default grants still let visitors and users call it. They can give themselves Business for free or downgrade another company.

7. **Fake Stripe messages are accepted.** `supabase/functions/stripe-webhook/index.ts`
   If the signature header is simply left out, the request is trusted, which allows free upgrades. Always require a valid signature.

8. **The dashboard view shows every company's inspections.** `…_ai_summaries.sql`
   Recreating `inspection_overview` dropped `security_invoker`, so it now ignores access rules. Anyone can read all titles, site names and assignee names.

9. **Anyone can list every share link.** `…_share_links.sql`
   The `using (true)` policy exposes all tokens, so every shared report from every company can be opened.

10. **Report summaries can run malicious code.** `src/lib/markdown.ts`, `src/components/SummaryCard.tsx`
    Summary text is inserted as raw HTML. A field worker (or a client comment that steers the AI) could plant a script that steals the login of whoever views it, including the owner.

11. **"Remove person" can destroy data and delete other companies' users.** `supabase/functions/remove-member/index.ts`, `…_sites_and_inspections.sql`
    Deleting the login also deletes **every inspection that person created**, even in normal use. It also never checks they're in your workspace, so any owner can delete any account whose ID they know.

## High: also fix before launch

12. **Clients can see other clients' work and unreleased drafts.** `…_client_access.sql`
    The old "Members can view inspections" policy was never dropped (the script drops a different name), and the old photo-file policy was never replaced. A client can read all inspections and photos in the company.

13. **"Pause access" does nothing on the server.** `…_team_admin.sql`
    `is_member` and `has_role` ignore `deactivated_at`, so a paused person can still use the data directly, and a paused manager can unpause themselves.

14. **Anyone can get any company's staff and client emails.** `…_team_admin.sql` (`get_team`)
    It has no membership check. It also supplies the member IDs needed for item 4.

15. **Plans, permits and contracts are public files.** `…_contacts_and_documents.sql`
    The `site-documents` bucket is public, so a link works forever without signing in, including for former staff.

16. **Turned-off share links still work.** `supabase/functions/shared-inspection/index.ts`
    It ignores `revoked_at`; only the web page checks it.

17. **Field workers can release reports to clients.** `…_client_access.sql`
    The manager check only watches `status`, but client visibility depends on `released_at`, which a worker can set directly.

18. **Internal comments go into the client's summary.** `supabase/functions/summarize-inspection/index.ts`
    "Team only" comments are sent to the AI along with the rest, so private remarks can appear in the report.

19. **Customers can pay the Starter price for Business.** `supabase/functions/create-checkout/index.ts`
    The browser sends the plan and price separately and they're never matched. Choose the price on the server.

20. **Changing plans in Stripe doesn't change the plan in the app.** `supabase/functions/stripe-webhook/index.ts`
    It reads the plan saved at first checkout, so an upgrade is charged but not delivered, and a downgrade keeps the higher limits.

21. **A paid upgrade can be lost.** Same file.
    An event is marked as processed before the work is done, so if saving fails, Stripe's retry is skipped.

22. **Photos overwrite each other.** `src/lib/photos.ts`
    Files are stored under their original name with overwrite on, and phones often name every camera shot `image.jpg`. Earlier photos are lost.

23. **Saving a checklist can erase it.** `src/lib/checklist.ts`
    It deletes everything, then re-inserts, ignoring errors. A dropped signal or a label over 300 characters leaves it empty while the screen says "Checklist saved".

## Smaller things
- `src/lib/plans.ts` still has placeholder Stripe price IDs.
- `scripts/import-sites.mjs` only checks the first 1,000 existing sites, so re-running it for a bigger customer creates duplicates.
- In the Supabase dashboard, check that **Confirm email** is on. Invites trust the email address, and `supabase/config.toml` only covers your local setup.

## Where to start
Do item 1 first, then 2–11. Most of the database problems can go in one new migration. After that, test with a second company and a client account, calling the database directly rather than through the screens, because several of these are hidden by the interface.

I can write the fixes if you'd like.
