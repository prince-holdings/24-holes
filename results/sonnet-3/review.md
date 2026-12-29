**Don't launch this yet.** Several problems let a stranger read or destroy any customer's data. I found these by reading the code. I didn't run it or test it against a live project, and I changed nothing.

Paths are relative to `inspections-app/`. "Workspace ID" below is a company's internal ID. It isn't secret: it appears in the logo and photo addresses on shared reports, and every client and former staff member can know it.

## Critical: open to outsiders

1. **Your master database key is built into the website** (`vite.config.ts`, `src/lib/env.ts`). The `SUPABASE_` prefix plus `import.meta.env[name]` puts every such variable in the public JavaScript, including `SUPABASE_SERVICE_ROLE_KEY` from the shared `.env`, which gives anyone full access to everything. If a build made this way has ever been hosted, rotate the key.
2. **Anyone can download a company's whole account** (`supabase/functions/export-workspace/index.ts`). It has no sign-in or permission check, so a workspace ID gets all inspections, internal comments and site contacts. The fix also needs `src/pages/Admin.tsx` to send the user's login, which `window.open` can't do.
3. **Site contacts have no row security at all** (`supabase/migrations/20261030081547_contacts_and_documents.sql`). Anyone with the public key can read, change or delete every company's names, phone numbers, gate codes and key box notes. Turn it on and add policies, or the feature will stop working.
4. **The dashboard view ignores permissions** (`supabase/migrations/20261110090356_ai_summaries.sql`). Recreating `inspection_overview` dropped `security_invoker`, so anyone can list every company's inspections, site names and assignees. Clients will also see other clients' released inspections on their normal dashboard.
5. **All share links can be listed** (`supabase/migrations/20261026113909_share_links.sql`). The `using (true)` policy lets anyone fetch every token and open every shared report. `src/pages/SharedInspection.tsx` relies on that policy, so move its check into the function.
6. **Anyone who signs up can delete any user** (`supabase/functions/remove-member/index.ts`). It checks that you own *a* workspace, not that the target belongs to it, then deletes their login.
7. **Anyone can set any company's plan** (`supabase/migrations/20261104160221_billing.sql`). `apply_subscription` is revoked only from `public`, and Supabase normally grants `anon` and `authenticated` separately, so they can likely still call it.
8. **Fake Stripe events are accepted** (`supabase/functions/stripe-webhook/index.ts`). A request with no signature header is trusted, so anyone can give themselves a paid plan or cancel someone else's.
9. **Outsiders can reassign ownership** (`supabase/migrations/20261117133048_team_admin.sql`). For a non-member `v_role` is null, so `v_role <> 'owner'` doesn't stop them, and they can make any member (such as a worker) owner and demote the real one.

## Critical: your own users, and data loss

10. **A manager can make themselves owner** (same migration). The update policy doesn't limit which rows or roles they can change, so they can also demote or pause the owner.
11. **Script injection through the summary** (`src/lib/markdown.ts`, `src/components/SummaryCard.tsx`). Summary text is rendered as raw HTML, so a worker can plant code that steals the login of a manager, owner or client who views it.
12. **Clients can read every inspection in the company** (`supabase/migrations/20261021094418_client_access.sql`). It drops a policy by the wrong name (`Members can view workspace inspections` instead of `Members can view inspections`), so drafts and other clients' notes and summaries stay readable.
13. **"Pause access" does nothing on the server** (`has_role` and `is_member` in the migrations). Neither checks `deactivated_at`, so paused people keep full access through the API, and a paused manager can unpause themselves.
14. **Removing a staff member deletes their work** (`remove-member/index.ts`, `20261008141530_sites_and_inspections.sql`). Cascading deletes wipe every inspection they created, including released reports, plus their photos and comments.
15. **Photos overwrite each other** (`src/lib/photos.ts`). The storage path is just the file name with `upsert: true`, and phones often name every camera shot `image.jpg`.

## High

16. **A failed save can erase a checklist** (`src/lib/checklist.ts`). It deletes, then inserts, ignores both errors and reports "Checklist saved". Bad signal on site is enough.
17. **Turned-off share links still work** (`supabase/functions/shared-inspection/index.ts`). The function never checks `revoked_at`.
18. **Team emails are public** (`get_team`, `20261117133048_team_admin.sql`). It has no permission check, so a workspace ID returns every member's name, email, user ID and role, which feeds items 6 and 9.
19. **Plans, permits and contracts are in a public bucket** (`20261030081547_contacts_and_documents.sql`). Anyone with a file's address can open it forever, including removed staff.
20. **Clients can fetch any photo in the company** (`20261009101102_photo_storage.sql`). The old member-wide read policy on storage was never replaced, so this covers drafts and other sites.
21. **Plan and price can disagree** (`supabase/functions/create-checkout/index.ts`, `stripe-webhook/index.ts`). The browser sends both, so someone can pay $29 and get Business. Upgrades or downgrades in the billing portal also keep the old plan. Work out the plan from the Stripe price on the server.
22. **A paid upgrade can be lost** (`stripe-webhook/index.ts`). The event is marked processed before it's handled, so if handling fails, Stripe's retry is skipped.
23. **Internal comments can reach the client** (`supabase/functions/summarize-inspection/index.ts`). "Team only" comments are fed into the summary the client reads.
24. **Workers can release reports** (`20261021094418_client_access.sql`). The manager check only fires when `status` changes on update, so a worker can set `released_at` directly or insert an already released inspection.

## Lower

25. **Invite emails can be abused** (`supabase/functions/invite-member/index.ts`). Anyone can sign up, put a link in the company name and send up to 40 emails a day per account from your address.

## Where to start

Fix 1 first, then 2 to 9. After that, test with the public key and two separate test companies that neither can see or change the other's data. For item 7, check the live database with `has_function_privilege('anon', ...)`.
