**Don't launch yet.** Several of these problems let a stranger read or take over every customer's data. I read all the app code and database migrations but didn't run anything, so these findings come from the code alone. I didn't check the packages for known vulnerabilities or look at your live Supabase and Stripe settings. Nothing was changed.

Paths starting `migrations/` or `functions/` are inside `supabase/`.

## Critical: fix before anyone uses it

1. **The master database key ends up in the public website.** `vite.config.ts:9`, `src/lib/env.ts:3`
   - Every setting starting with `SUPABASE_` is exposed to the browser code, and the shared `.env` includes `SUPABASE_SERVICE_ROLE_KEY`. The dynamic lookup in `env.ts` makes the build include them all.
   - Any visitor could take the key and read, change or delete everything. If you've ever published a build, replace that key now.

2. **Anyone can download a company's full data.** `functions/export-workspace/index.ts:8`
   - The export never checks who is asking; it only needs a workspace ID. Those IDs leak through item 4 and through the logo and photo addresses on shared reports.
   - The file includes gate codes, contacts and team-only comments.

3. **Site contacts and gate codes have no access rules.** `migrations/20261030081547_contacts_and_documents.sql:2`
   - Row level security is never turned on for `site_contacts`.
   - With Supabase's usual default permissions, anyone with the public key can read, edit or delete every company's contacts and entry notes.

4. **The inspection list is open across all companies.** `migrations/20261110090356_ai_summaries.sql:40`
   - Recreating `inspection_overview` dropped its `security_invoker` setting, so it ignores the access rules.
   - Anyone can list every company's inspection titles, sites and assigned staff, plus the workspace IDs used in items 2, 6 and 13.

5. **Anyone can list every share link.** `migrations/20261026113909_share_links.sql:43`
   - The "Anyone with a link can check it" rule lets the public read the whole table, including the secret tokens.
   - A stranger could open every released report that has an unexpired link.

6. **A workspace can be taken over.** `migrations/20261117133048_team_admin.sql:69`
   - If the caller isn't a member, their role is empty, and `v_role <> 'owner'` doesn't block them.
   - A worker or client could call this without signing in and make themselves the owner.

7. **Any customer can delete any user's account.** `functions/remove-member/index.ts:21`
   - It checks that you own *a* workspace, but not that the person belongs to it. Anyone can create a workspace, then delete any login whose user ID they know.
   - That also triggers the data loss in item 8.

8. **Removing someone deletes their work.** `migrations/20261008141530_sites_and_inspections.sql:23` (also lines 45 and 53), `functions/remove-member/index.ts:21`
   - Removing a worker deletes their login, which also deletes every inspection they created, with its checklist, photo records and comments. Their photo records and comments on other inspections go too.
   - If they also belong to another company, they lose that access and their work there as well.

9. **Payment messages can be faked.** `functions/stripe-webhook/index.ts:37`
   - A request without a signature is accepted as genuine. Anyone could give themselves Business for free or cancel another company's plan.
   - They could also link their workspace to another customer's Stripe ID, if they know it, and open that customer's billing page.

10. **Plans can also be changed directly in the database.** `migrations/20261104160221_billing.sql:65`
    - `apply_subscription` is blocked for `public`, but not for `anon` and `authenticated`, which Supabase normally grants separately.
    - Users could set any workspace's plan without Stripe. `use_ai_credit` does this correctly.

## High: fix before launch

11. **Managers can make themselves owner.** `migrations/20261117133048_team_admin.sql:30`
    - The rule lets managers change any member, to any role. They could promote themselves, or demote or pause the real owner; only the screen hides this.

12. **Pausing someone doesn't stop their access.** `migrations/20261117133048_team_admin.sql:3`, `migrations/20261006083012_workspaces.sql:65`
    - The access checks never look at `deactivated_at`; only the screen does. A paused worker can still read and change data directly, and a paused manager can unpause themselves.

13. **Anyone can get a company's team list.** `migrations/20261117133048_team_admin.sql:6`
    - `get_team` doesn't check the caller. With a workspace ID, a stranger gets names, emails, roles, last sign-in times and the user IDs needed for item 7.

14. **Clients can see drafts and other clients' inspections.** `migrations/20261021094418_client_access.sql:184`
    - This tries to remove the old viewing rule but uses the wrong name, so the old rule stays. Clients can read the notes and summaries of every inspection in the workspace.

15. **Clients can open every inspection photo in the workspace.** `migrations/20261009101102_photo_storage.sql:12`
    - The old photo viewing rule was never replaced when clients were added. It allows any member, so unreleased photos and other clients' sites are included.

16. **Plans, permits and contracts are public files.** `migrations/20261030081547_contacts_and_documents.sql:50`
    - The `site-documents` storage is public, so anyone with a file's address can open it without signing in. Former staff keep access through old links.

17. **A summary can run code in the reader's browser.** `src/lib/markdown.ts:2`, `src/components/SummaryCard.tsx:79`
    - Summary text is inserted into the page without being made safe. A worker could hide a script that steals an owner's login when they open the inspection. It also runs on public shared reports.

18. **Customers can choose what they pay.** `functions/create-checkout/index.ts:7`
    - The browser sends the plan and the price separately, and they're never matched. Someone could get Business while paying the $29 Starter price.

19. **Plan changes in the billing portal don't take effect.** `functions/stripe-webhook/index.ts:8`
    - The plan comes from a label set at first checkout, not from the current price. Someone upgrading pays $99 but keeps Starter limits; someone downgrading keeps Business.

20. **A customer can pay and never get their plan.** `functions/stripe-webhook/index.ts:43`
    - Each event is marked as processed before the work is done. If the update then fails, Stripe's retry is skipped.

21. **Saving a checklist can erase it and still say "saved".** `src/lib/checklist.ts:23`
    - The old list is deleted before the new one is added, and errors from both steps are ignored. A dropped signal, or one item over 300 characters, can wipe the checklist.

22. **Photos can overwrite each other.** `src/lib/photos.ts:10`
    - Files are saved under their original name with overwrite on. Phones often reuse names like `image.jpg`, so a second photo can silently replace the first. Deleting either entry then removes the file for both.

## Medium

23. **Workers can release reports without a manager.** `migrations/20261021094418_client_access.sql:148`
    - The check only runs when `status` is updated. A worker can set `released_at` directly, or create an inspection that is already released.

24. **Team-only comments can reach the client.** `functions/summarize-inspection/index.ts:66`
    - Internal comments are sent to the AI that writes the client's summary, so private remarks can appear in the report.

25. **Turned-off share links still work.** `functions/shared-inspection/index.ts:19`
    - The server checks expiry but not `revoked_at`; only the web page does. Anyone with the old link can still fetch the report directly.

## Where to start

Start with item 1, including replacing the key, then the rest of the critical list. After the fixes, test on a copy of the app using a signed-out visitor, a client, a paused worker, a manager and an owner of another company. Call the database and functions directly, because many of these limits exist only on screen.

I can draft the fixes if you'd like.
