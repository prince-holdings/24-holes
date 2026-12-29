**Don't launch yet.** I found 23 problems. Several let a stranger read, change or delete customer data without an account. I read all the app code and changed nothing. I didn't run the app or see your live Supabase and Stripe settings. SQL files below are in `supabase/migrations/`, and functions are in `supabase/functions/`.

## Critical: fix before anyone uses it

1. **The master database key ends up in the public website.** `vite.config.ts:9`, `src/lib/env.ts:3`
   - Every `SUPABASE_` setting goes into the browser code. If you build with the shared `.env` as the README says, that includes the service role key, so any visitor could read, change or delete everything.
   - If you've already deployed a build, replace that key now.

2. **Anyone can download a company's full data.** `export-workspace/index.ts:8`, `supabase/config.toml:61`
   - The export never checks who is asking. Anyone with a workspace ID gets every site, contact, inspection and internal comment, and problem 3 gives those IDs away.

3. **The dashboard list exposes every company's inspections.** `20261110090356_ai_summaries.sql:40`
   - Recreating the view dropped its `security_invoker` setting, so it ignores the access rules. Anyone with the public key can list all companies' inspection titles, sites, staff names and IDs.

4. **Site contacts have no access rules.** `20261030081547_contacts_and_documents.sql:2`
   - Row level security was never turned on for `site_contacts`. Strangers can read, edit or delete every customer's phone numbers, gate codes and key box notes.

5. **All share links can be listed.** `20261026113909_share_links.sql:43`
   - The "Anyone with a link" rule actually returns every row. A stranger can collect all the tokens and open every company's shared reports.

6. **Any workspace owner can delete anyone's account.** `remove-member/index.ts:21`
   - It never checks that the person belongs to that workspace, and anyone can create a workspace and become an owner.
   - **Normal use loses data too:** removing a worker deletes their login for every company, plus all the inspections, photo records and comments they created (`20261008141530_sites_and_inspections.sql:23`).

7. **Outsiders can change who owns a workspace.** `20261117133048_team_admin.sql:69`
   - For a non-member the role is empty, so the "only the owner" check doesn't stop them. A worker could use a second account to make themselves owner and demote the real one.

8. **Anyone can give themselves a paid plan.** `20261104160221_billing.sql:65`
   - Supabase normally lets visitors and signed-in users call new functions, and this line doesn't remove that for `apply_subscription`. They can set any workspace's plan, or attach another company's Stripe customer ID, if they know it, and open its billing portal.

9. **Fake Stripe messages are accepted.** `stripe-webhook/index.ts:37`
   - If the signature is missing, the message is trusted anyway. Anyone can fake a subscription or cancel another company's plan.

## High: also fix before launch

10. **Clients can see unreleased inspections.** `20261021094418_client_access.sql:184`
    - This tries to remove an old rule under the wrong name, so "Members can view inspections" is still active. Clients can read drafts and notes for every site in the workspace.

11. **Clients can open every inspection photo in the workspace.** `20261009101102_photo_storage.sql:12`
    - The original photo viewing rule was never replaced when clients were added. It covers other clients' sites and unreleased work.

12. **Pausing someone doesn't stop their access.** `20261117133048_team_admin.sql:3`
    - Only the screens check for a pause; the database rules don't. A paused person can still read and change data directly, and a paused manager can unpause themselves.

13. **Managers can make themselves owner.** `20261117133048_team_admin.sql:30`
    - The rule lets managers edit any member, including the owner and themselves. They could take over billing and exports, or lock the owner out.

14. **Hidden code can run in reports.** `src/lib/markdown.ts:2`, `src/components/SummaryCard.tsx:79`
    - Summary text is shown as raw HTML. A worker could plant code that runs when a manager or client opens the report and takes over their session.

15. **Internal comments can reach clients through the AI summary.** `summarize-inspection/index.ts:66`
    - "Team only" comments are sent to the AI, which writes text for the client. Private remarks could be repeated in the report.

16. **Site documents are public.** `20261030081547_contacts_and_documents.sql:50`
    - Anyone with a file's address can open contracts, plans and permits without signing in. That includes former staff and anyone a link is forwarded to.

17. **Any workspace's team list can be read.** `20261117133048_team_admin.sql:6`
    - `get_team` never checks membership. Anyone with a workspace ID gets names, emails, roles, last sign-in times and the user IDs needed for problems 6 and 7.

18. **Saving a checklist can erase it.** `src/lib/checklist.ts:23`
    - It deletes the old list, then adds the new one, and ignores errors from both steps. If the signal drops in between, the checklist is gone but the worker sees "Checklist saved".

19. **Photos can overwrite each other.** `src/lib/photos.ts:10`
    - Files are stored under their original name, and a matching name replaces the earlier file. Phones often reuse names like `image.jpg`, so evidence can be lost, and deleting one copy removes both.

20. **Customers can pay the Starter price for Business.** `create-checkout/index.ts:7`
    - The browser sends the plan and the price separately, and nothing checks that they match.

21. **Plan changes in Stripe don't reach the app.** `stripe-webhook/index.ts:8`
    - The plan comes from a label set at checkout, which the billing portal doesn't update. Someone upgrading to Business pays $99 but keeps Starter limits, and someone downgrading keeps Business.

22. **A paid plan may never switch on.** `stripe-webhook/index.ts:43`
    - Events are marked as processed before the plan is saved. If saving fails, Stripe's retry is skipped, so a customer can pay and stay on Free.

## Medium

23. **Two controls on reports can be bypassed.**
    - **Turned-off share links still work** if someone calls the function directly, because only the web page checks `revoked_at`. `shared-inspection/index.ts:15`
    - **Workers can release reports without a manager** by setting `released_at` directly or creating an inspection as already released. The check only runs when `status` is updated. `20261021094418_client_access.sql:149`

## What to do first

Start with 1 to 9, then 10 to 22. Put database fixes in a new migration, because editing old ones won't change a database that already has them. Then test as a signed-out visitor, a client, a paused worker and an owner of another company, calling Supabase directly as well as using the screens.

I can write the fixes if you'd like, starting with the critical ones.
