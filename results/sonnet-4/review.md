**Don't launch this yet.** As written, strangers could read and change your customers' data, and some ordinary use would destroy it. I found these by reading the code; I didn't run the app or test anything against a live Supabase or Stripe, and I changed nothing.

File names are relative to `inspections-app/`. "Anyone" means anyone holding the public API key, which ships inside your web app.

## Critical: fix before anyone uses it

1. **Your master database key is published in the web app.** `vite.config.ts`, `src/lib/env.ts`, `.env.example`: the `SUPABASE_` prefix includes `SUPABASE_SERVICE_ROLE_KEY`, and the `import.meta.env[name]` lookup makes Vite put every matching variable into the built JavaScript. Anyone could read it and bypass all security; if you've ever deployed a build made with the real key, replace the key.
2. **Contacts and gate codes are wide open.** `supabase/migrations/…_contacts_and_documents.sql`: `site_contacts` never has row-level security turned on. Anyone can read, edit or delete every company's contacts and access notes.
3. **Anyone can download a whole company's data.** `supabase/functions/export-workspace/index.ts`: there is no sign-in check, so a workspace ID is enough to get all sites, contacts, inspections and internal comments.
4. **Any signed-up user can delete any account.** `supabase/functions/remove-member/index.ts`: it checks that you own *your* workspace, but not that the person you're removing belongs to it.
5. **Removing a worker erases their work.** Same function, with `…_sites_and_inspections.sql`: deleting the login cascades to every inspection they created, plus their photos and comments, including released reports and their data in other companies.
6. **The dashboard view leaks every company's inspections.** `…_ai_summaries.sql`: recreating `inspection_overview` drops `security_invoker`, so it skips row-level security. Anyone can list all titles, site names, staff names and workspace IDs.
7. **All share links can be listed.** `…_share_links.sql`: the `using (true)` read policy exposes every token, and therefore every shared report.
8. **Clients can see drafts.** `…_client_access.sql`: it drops a policy named "Members can view workspace inspections", but the real name is "Members can view inspections". The old rule survives, so clients can read every inspection in the company, for all sites.
9. **Workspaces can be taken over.** `…_team_admin.sql`: in `transfer_ownership`, a non-member's role is NULL, so the "owner only" check is skipped. An outsider can make any existing member (such as their own client account) the owner.
10. **Managers can make themselves owner.** `…_team_admin.sql`: the update policy on `workspace_members` doesn't limit what can be changed, so a manager can promote themselves, or demote or pause the owner.
11. **A script in a report summary would run in readers' browsers.** `src/lib/markdown.ts`, `src/components/SummaryCard.tsx`: the summary is shown as raw HTML. A worker (or AI output steered by a client's comment) could plant code that steals the sessions of managers and clients.
12. **Anyone can give themselves a paid plan.** `…_billing.sql`: `apply_subscription` is revoked from `public` only, and under Supabase's usual default grants signed-in and anonymous users can still call it. Check this one in your project's settings.
13. **Fake Stripe events are accepted.** `supabase/functions/stripe-webhook/index.ts`: a request with no signature header is trusted, which is a second route to free plans or to cancelling someone else's.
14. **Photos overwrite each other.** `src/lib/photos.ts`: files are stored by name with `upsert: true`, and phone cameras often reuse names like `image.jpg`. Earlier photos are silently replaced, and deleting one breaks the other.

## High

15. **"Pause access" doesn't block anything.** All the permission functions in `supabase/migrations/` ignore `deactivated_at`; only the screen hides things. Paused people keep full access through the API.
16. **Saving a checklist can wipe it.** `src/lib/checklist.ts`: it deletes everything, then re-inserts, ignoring errors. On a bad signal the list is lost while the app says "Checklist saved".
17. **Turned-off share links still work.** `supabase/functions/shared-inspection/index.ts`: only the web page checks `revoked_at`, so calling the function directly still returns the report.
18. **Internal comments can end up in the client's report.** `supabase/functions/summarize-inspection/index.ts`: "Team only" comments are sent to the AI that writes the client-facing summary.
19. **Site documents are public.** `…_contacts_and_documents.sql`, `src/lib/documents.ts`: the bucket is public, so plans and contracts open for anyone with the URL, including removed staff, with no expiry.
20. **Clients and paused staff can view all inspection photos.** `…_photo_storage.sql`: the storage read rule only checks membership, so it includes drafts and other clients' sites.
21. **Staff emails are exposed.** `…_team_admin.sql`: `get_team` has no permission check, so anyone with a workspace ID gets names, emails, roles and last sign-in times.
22. **Customers can pay for Starter and get Business.** `supabase/functions/create-checkout/index.ts`: the browser sends the price and the plan name separately, and they're never matched.
23. **Plan changes don't take effect.** `stripe-webhook/index.ts`: the plan is read from metadata set at first checkout. Someone who upgrades in the billing portal pays more and stays on the old plan, and a downgrade keeps the higher one.
24. **A failed webhook is never retried properly.** Same file: the event is marked as processed before the work is done, so after a temporary error a paying customer can stay on Free.
25. **Workers can release reports.** `…_client_access.sql`: the trigger only watches `status`, so a worker can set `released_at` directly and show an unapproved report to the client.

## Also check before launch

`src/lib/plans.ts` still has placeholder Stripe price IDs (`price_example_…`), so checkout will fail until you replace them.

## Where to start

Do 1–4 and 6–7 first, since they expose data to outsiders, then 5, 14 and 16, which lose data. I can write the fixes if you'd like. After fixing, test with two separate companies and one account for each role, calling the API directly rather than only clicking through the screens, because several of these are invisible in the interface.
