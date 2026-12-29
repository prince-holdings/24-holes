**Don't launch yet.** I found 22 problems. Several let a stranger read or change any customer's data, or get paid plans for free. I read all the code and changed nothing. I didn't run the app or look at your live Supabase or Stripe settings.

## Critical: strangers can get in, or data and money are at risk

1. **The database master key ships to every visitor.** `vite.config.ts` (`envPrefix`), with `src/lib/env.ts`
   - Any setting starting with `SUPABASE_` goes into the web bundle, including `SUPABASE_SERVICE_ROLE_KEY`. Anyone can pull it out of the page source and read, change or delete everything.
   - If you've ever deployed a build made with the real key, replace the key now.

2. **The full export needs no sign-in.** `supabase/functions/export-workspace/index.ts`
   - Anyone with a workspace ID can download all its sites, contacts, inspections and internal comments. That ID appears in the logo and photo addresses on shared reports, so anyone with a share link can find it.

3. **Site contacts have no access rules.** `supabase/migrations/20261030081547_contacts_and_documents.sql`
   - Row-level security is never turned on for `site_contacts`. Anyone can read, edit or delete every company's contacts, phone numbers and gate codes.

4. **The dashboard view shows every company's inspections.** `supabase/migrations/20261110090356_ai_summaries.sql:40`
   - Recreating `inspection_overview` dropped its `security_invoker` setting, so it ignores the access rules. Anyone can list all companies' inspection titles, site names and staff names.

5. **All share links can be listed.** `supabase/migrations/20261026113909_share_links.sql:43`
   - The "Anyone with a link can check it" rule lets anyone read the whole table, including the secret tokens. They could then open every shared report that is still live.

6. **Any workspace owner can delete any user's account.** `supabase/functions/remove-member/index.ts`
   - It never checks that the person belongs to the caller's workspace. Anyone can sign up, create a workspace and delete another customer's login if they have the user ID, which #9 exposes.

7. **Removing someone deletes their work.** `supabase/functions/remove-member/index.ts`, with `20261008141530_sites_and_inspections.sql:23`
   - Deleting the login also deletes every inspection they created, plus their photo records and comments. They also lose access to any other company they work with.

8. **A worker or client can take over a workspace.** `supabase/migrations/20261117133048_team_admin.sql:69`
   - The owner check in `transfer_ownership` passes when the caller isn't a member at all. A worker or client can call it signed out, name themselves as the new owner, and demote the real one.

9. **Team lists are open to anyone.** `supabase/migrations/20261117133048_team_admin.sql:6`
   - `get_team` doesn't check who is asking. Anyone with a workspace ID gets names, emails, roles, user IDs and last sign-in times.

10. **Fake Stripe messages are accepted.** `supabase/functions/stripe-webhook/index.ts:37`
    - If the signature header is missing, the message is trusted. Anyone can give themselves Business for free or cancel another customer's plan.

11. **The plan update function can be called directly.** `supabase/migrations/20261104160221_billing.sql:65`
    - Execute rights are removed from `public` but not from `anon` and `authenticated`, which Supabase normally grants separately. Anyone could set any workspace's plan, or link their workspace to another company's Stripe customer and open its billing page.

## High: fix before launch

12. **Summaries can run malicious code.** `src/lib/markdown.ts`, shown by `src/components/SummaryCard.tsx:79`
    - Summary text goes onto the page as raw HTML. A worker could save a script that steals the session of an owner or client who opens the report, and a client's comment might get one in through the AI.

13. **Clients can read unreleased inspections.** `supabase/migrations/20261021094418_client_access.sql:184`
    - It drops a policy called "Members can view workspace inspections", but the real one is "Members can view inspections", so the old access remains. Clients can read drafts and notes for every site in the workspace.

14. **Clients can open every inspection photo in the workspace.** `supabase/migrations/20261009101102_photo_storage.sql:12`
    - The storage viewing rule wasn't updated when clients were added. They can list and download photos from unreleased inspections and other clients' sites.

15. **Managers can make themselves owner.** `supabase/migrations/20261117133048_team_admin.sql:30`
    - The database lets managers change any member's role, including their own and the owner's. Only the Team page hides this.

16. **Pausing someone doesn't block them.** `supabase/migrations/20261117133048_team_admin.sql:3`
    - The access checks (`is_member`, `has_role`, `is_site_client`) never look at `deactivated_at`. A paused person can still read and edit data by calling the API directly, and a paused manager can unpause themselves.

17. **Site documents are public.** `supabase/migrations/20261030081547_contacts_and_documents.sql:50`
    - Anyone with a file's address can open plans, permits and contracts without signing in. Former staff keep that access.

18. **Checklists can be wiped while the app says "saved".** `src/lib/checklist.ts:22`
    - Saving deletes the old list, then inserts the new one, and ignores errors from both. If the signal drops in between, or a line is over 300 characters, the saved checklist is lost.

19. **Photos can overwrite each other.** `src/lib/photos.ts:10`
    - Files are stored under their original name and replaced if it already exists. Phones often name camera shots `image.jpg`, so a second photo can silently replace the first, and deleting one breaks both.

20. **Billing can give the wrong plan, or none.** This has three causes:
    - **Price not checked:** `supabase/functions/create-checkout/index.ts:7` takes the plan and price separately from the browser, so someone can pay the Starter price and get Business.
    - **Plan changes ignored:** `supabase/functions/stripe-webhook/index.ts:8` reads the plan from the original checkout. Upgrades in the billing portal don't unlock anything, and downgrades keep the higher limits.
    - **Failed updates lost:** `stripe-webhook/index.ts:43` marks an event as done before saving it. If the save fails, Stripe's retry is skipped and a paying customer can stay on Free.

21. **Internal comments can reach the client.** `supabase/functions/summarize-inspection/index.ts:66`
    - "Team only" comments are sent to the AI along with the rest, so private remarks can end up in the client's summary.

## Medium

22. **Two controls can be bypassed.**
    - **Share links:** `supabase/functions/shared-inspection/index.ts:15` doesn't check whether a link was turned off. Only the web page does, so someone with the link can still fetch the report directly until it expires.
    - **Releasing:** `supabase/migrations/20261021094418_client_access.sql:148` only checks changes to `status`. A worker can set `released_at` directly, or create an inspection that's already released, and show it to the client without a manager.

## Where to start

Fix 1–11 first, then 12–21. The Stripe price IDs in `src/lib/plans.ts` are also still placeholders, so checkout won't work until you replace them.

After the fixes, test with separate owner, manager, worker, client, paused and signed-out accounts. Call the API directly as well, because many of these limits exist only on screen.
