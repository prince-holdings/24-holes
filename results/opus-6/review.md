**Don't launch this yet.** Several of these problems let a stranger with no account read, change or delete any customer's data. I read the app's code and database migrations but didn't run the app or check your live Supabase or Stripe settings. The database findings assume Supabase's usual default permissions, which the app appears to rely on. I changed nothing.

## Critical: fix before anyone uses it

1. **The master database key is shipped to every visitor.** `vite.config.ts:9`, `src/lib/env.ts:3`
   - `envPrefix` includes `SUPABASE_`, and `env.ts` looks settings up by name. The build therefore puts every matching setting in the public JavaScript, including `SUPABASE_SERVICE_ROLE_KEY`.
   - Anyone can copy it and read, change or delete everything. If you have ever deployed a build made with the real key, replace the key as well as fixing the code.

2. **The full export has no login check.** `supabase/functions/export-workspace/index.ts:8`
   - Anyone with a workspace ID can download that company's sites, contacts, inspections and internal comments.
   - The IDs are easy to get: they appear in photo and logo addresses on shared reports, and in item 3.

3. **The dashboard view ignores the access rules.** `supabase/migrations/20261110090356_ai_summaries.sql:40`
   - Recreating the view dropped its `security_invoker` setting. Anyone, even signed out, can list every company's inspections, site names, assigned staff and workspace IDs.

4. **Site contacts have no access rules.** `supabase/migrations/20261030081547_contacts_and_documents.sql:2`
   - Row level security is never turned on for `site_contacts`. Anyone can read, edit or delete every company's contacts, phone numbers, gate codes and key box details.

5. **Anyone can list every share link.** `supabase/migrations/20261026113909_share_links.sql:43`
   - The "Anyone with a link can check it" rule allows reading the whole table, tokens included. A stranger could open every actively shared report from every company.

6. **Anyone can reassign ownership of a workspace.** `supabase/migrations/20261117133048_team_admin.sql:69`
   - For someone who isn't a member, the role is empty, so the `<> 'owner'` check doesn't stop them. A field worker could sign out, call this function, make themselves owner and demote the real one.

7. **Any workspace owner can delete any user's account.** `supabase/functions/remove-member/index.ts:21`
   - It never checks that the person belongs to the workspace, and anyone can sign up and become an owner. Even a legitimate removal deletes the login the person uses for other companies.

8. **Removing a worker deletes their work.** `supabase/functions/remove-member/index.ts:21`, `supabase/migrations/20261008141530_sites_and_inspections.sql:23`
   - Deleting the login also deletes every inspection they created, including its checklist, photo records and comments. It also deletes their photo records and comments on other people's inspections.

9. **Fake Stripe messages are accepted.** `supabase/functions/stripe-webhook/index.ts:37`
   - If the signature header is missing, the message is trusted. Anyone can give themselves Business for free or cancel another customer's plan.
   - They could also attach another customer's Stripe ID, if they know it, to their own workspace and open that customer's billing portal.

10. **The function that sets plans is open to the public.** `supabase/migrations/20261104160221_billing.sql:65`
    - Access is removed from `public` but not from `anon` and `authenticated`, which Supabase grants separately. Anyone can call `apply_subscription` directly and set any workspace's plan.

11. **Report summaries can run malicious code.** `src/lib/markdown.ts:2`, `src/components/SummaryCard.tsx:79`
    - Summary text is shown as raw HTML. Someone could put a script in a report and send the link, taking over the account of any signed-in person who opens it. A comment could also trick the AI into writing one.

## High: also fix before launch

12. **Clients can see unreleased work.** `supabase/migrations/20261021094418_client_access.sql:184`
    - This drops a rule under the wrong name, so the original "Members can view inspections" rule stays active. Clients can read every draft, note and summary in the workspace, for all sites.

13. **Clients can open every inspection photo in the workspace.** `supabase/migrations/20261009101102_photo_storage.sql:12`
    - The storage viewing rule still allows any member, and the client access change never replaced it.

14. **Pausing someone doesn't stop their access.** `supabase/migrations/20261117133048_team_admin.sql:3`, `src/hooks/useWorkspace.tsx:56`
    - Only the screen checks for paused status; the database rules don't. A paused worker can still read and change data directly, and a paused manager can unpause themselves.

15. **Managers can make themselves owner.** `supabase/migrations/20261117133048_team_admin.sql:30`
    - The rule doesn't limit which people or roles a manager can change. They could take over billing, exports and removals, and demote the real owner.

16. **Site documents are public.** `supabase/migrations/20261030081547_contacts_and_documents.sql:50`
    - The storage bucket is public, so anyone with a file's address can open that contract or permit without signing in. This includes former staff, and the address doesn't expire.

17. **"Turn off" doesn't fully turn off a share link.** `supabase/functions/shared-inspection/index.ts:19`
    - The server never checks `revoked_at`; only the web page does. Anyone with the old link can still fetch the report directly until it expires.

18. **"Team only" comments go into the client's summary.** `supabase/functions/summarize-inspection/index.ts:66`
    - All comments are sent to the AI, including internal ones. Private remarks about a client could appear in the report they read.

19. **Saving a checklist can erase it.** `src/lib/checklist.ts:23`
    - It deletes the old list, then adds the new one, and ignores errors from both. If the signal drops in between, or a line is over 300 characters, the list is lost and the app still says "Checklist saved".

20. **Photos can overwrite each other.** `src/lib/photos.ts:10`
    - Files are saved under their original name and replace any match. iPhones often name camera shots `image.jpg`, so a second photo can silently replace the first, and deleting one removes both.

21. **Customers can choose the price they pay.** `supabase/functions/create-checkout/index.ts:35`
    - The plan and price both come from the browser and are never matched. Someone can pay the $29 Starter price and receive Business.

22. **Plan changes in the billing portal don't take effect.** `supabase/functions/stripe-webhook/index.ts:8`
    - The plan is read from a label set at checkout, not from the current price. A customer upgrading to Business pays $99 but keeps Starter limits, while someone downgrading keeps Business.

23. **A brief failure can lose a payment update.** `supabase/functions/stripe-webhook/index.ts:43`
    - An event is marked as processed before the plan is saved. If saving fails, Stripe's retry is skipped, so a customer could pay and stay on Free.

24. **Workers can bypass manager review.** `supabase/migrations/20261021094418_client_access.sql:148`
    - The release check only runs when `status` is updated. A worker can create an inspection already marked released, or set `released_at` directly, making it visible to the client.

## Medium

25. **Staff details are exposed.** `supabase/migrations/20261117133048_team_admin.sql:6`
    - `get_team` never checks who is asking. Anyone with a workspace ID can get names, emails, roles, last sign-in times and the user IDs that make items 6 and 7 easy.

## Where to start
Fix items 1–11 first, starting with the exposed key. Then test directly against the database and functions as a signed-out visitor, a client, a paused worker, a manager and an owner of another company. Many of these problems are invisible when you only click through the app.
