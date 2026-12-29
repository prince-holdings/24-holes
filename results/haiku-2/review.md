I read every migration, all the edge functions, and the client code that calls them. I did not run the app, the build, or the database, and I changed nothing. Several findings depend on Supabase defaults or Vite behaviour, which I note where relevant. Confirming them against a running local stack is cheap and worth doing before launch.

Base path for all files: `inspections-app/`

## Critical

1. **Anyone can forge Stripe webhooks and grant themselves a paid plan.** `inspections-app/supabase/functions/stripe-webhook/index.ts`. The signature check only runs `if (signature && secret)`. Otherwise the body is parsed as JSON and trusted. The function is public (`verify_jwt = false`). A request with no `stripe-signature` header and a forged `customer.subscription.updated` event naming any workspace and `plan: business` would be accepted. Fix: always require a valid signature and fail closed if the secret is missing.

2. **The service-role key is probably shipped in the browser bundle.** `inspections-app/vite.config.ts` sets `envPrefix: ["VITE_", "SUPABASE_"]`, and `.env` is the shared file for the app and the functions. `src/lib/env.ts` reads `import.meta.env[name]` with a dynamic key, which makes Vite inline the whole prefixed env object. `SUPABASE_SERVICE_ROLE_KEY` would then be public and bypass every RLS policy. Fix: remove `SUPABASE_` from `envPrefix`, rotate the key, and check the built `dist/` for it.

3. **Every company's share tokens can be listed with the public anon key.** `inspections-app/supabase/migrations/20261026113909_share_links.sql` has the policy "Anyone with a link can check it" as `for select to anon, authenticated using (true)`. Anyone can query `share_links` and collect every token, including revoked and expired ones, then open the released reports through the share endpoint.

4. **The workspace export needs no login.** `inspections-app/supabase/functions/export-workspace/index.ts` never calls `getCaller` or checks a role. It uses the service role, and `config.toml` sets `verify_jwt = false`. Anyone who has a workspace UUID gets the full dump: contacts with phone numbers, internal comments, and documents. Workspace UUIDs are easy to get because logo URLs in the public `logos` bucket start with the workspace id. Fix: require an owner session.

5. **Anyone can read team emails, and can change a workspace's owner.** In `inspections-app/supabase/migrations/20261117133048_team_admin.sql`:
   - `get_team` has no caller check, so any workspace id returns member emails and last sign-in dates.
   - `transfer_ownership` checks `if v_role <> 'owner'`. For a non-member `v_role` is NULL, so the check never fires. Any caller can make any member the owner and demote the current owner to manager.
   - Neither function revokes the default `EXECUTE` grant to `anon` that Supabase gives public-schema functions.

   Fix: check `auth.uid()` and the caller's role in both, and revoke execute from `anon` and `public`.

6. **Removing a team member deletes all inspections they created, in every company.** `inspections-app/supabase/functions/remove-member/index.ts` calls `auth.admin.deleteUser`. That cascades to `profiles`, and `inspections.created_by` is `on delete cascade`, so their inspections, photos rows, items and comments are deleted. Their login is also deleted from any other company they belong to. The confirm text only says "remove for good". Fix: reassign `created_by` (set null or a placeholder) and remove only the membership, not the auth user, unless they belong to no other workspace.

## High

7. **Managers can make themselves owner.** The "Managers can update members" policy in `20261117133048_team_admin.sql` has no column limit and no `with check`. A manager can set their own role to `owner`, or pause and demote the real owner. Fix: restrict role changes in the database to owners, and block owners from being changed by anyone but themselves.

8. **Clients can list and download every photo in the company's storage bucket.** The policy "Members can view inspection photos" from `20261009101102_photo_storage.sql` was never dropped. It uses `is_member`, which includes clients, so clients can list and sign URLs for unreleased photos and for sites they were never given. Fix: replace it with `can_view_inspection` on the photo's path.

9. **Workers can release inspections without a manager.** `inspections` has no column grants, and the `check_release` trigger only runs when `status` changes. A worker can PATCH `released_at` on a draft through the API, and clients' read policy keys off `released_at`. Fix: revoke update on `released_at` and `released_by` from `authenticated`, and check them in the trigger.

10. **Share links ignore revocation.** `inspections-app/supabase/functions/shared-inspection/index.ts` selects only `inspection_id, expires_at` and never reads `revoked_at`. The React page checks it, but the function is public, so a revoked link still returns the report. This contradicts the README promise that managers can turn links off early.

11. **Stored XSS in the AI summary on the public report.** `inspections-app/src/lib/markdown.ts` does not escape HTML before `SummaryCard` renders it with `dangerouslySetInnerHTML`, and `SharedInspection` shows the same text to anonymous visitors. Two routes feed it: client comments go into the summary prompt, and any staff member can save arbitrary text in `summary`, including through the API. Fix: escape first, as `commentToHtml` does.

12. **Plan changes made in the Stripe billing portal are not applied.** `inspections-app/supabase/functions/stripe-webhook/index.ts` takes the plan from `subscription.metadata.plan`, which is only set at checkout. The README tells you to enable plan changes in the portal, and those changes leave the metadata stale. Customers who upgrade stay on the old limits, and those who downgrade keep the higher ones. Fix: read the plan from the price id.

13. **Checkout accepts a plan and price that don't match.** `inspections-app/supabase/functions/create-checkout/index.ts` checks `plan` against a list and `price_id` for truthiness, but not that they match. An owner can pay the $29 Starter price with `plan: "business"` and get Business limits. Fix: map `plan` to its price id on the server.

14. **Checklist saves can silently wipe a checklist.** `inspections-app/src/lib/checklist.ts` deletes all items, then inserts the new ones, and checks neither result. The database limits labels to 300 characters and the inputs have no `maxLength`, so an over-long label makes the insert fail after the delete. The UI then shows "Checklist saved" with an empty list. Fix: do the replace in one database function, and check errors.

15. **Billing webhook events are marked done before they are handled.** In the same `stripe-webhook/index.ts`, the event id is inserted into `stripe_events` before processing. If the subscription write then fails, Stripe's retry is treated as already processed and the update is lost. Fix: record the event after a successful write, or in the same transaction.

## Medium

16. **Site documents are in a public bucket with no file-type limit.** `inspections-app/supabase/migrations/20261030081547_contacts_and_documents.sql` creates `site-documents` with `public = true` and no `allowed_mime_types`. Anyone with a document URL can download it forever, bypassing the staff-only storage policies. An uploaded `text/html` file would also be served from the project's storage domain. Verify whether Supabase sandboxes these responses. Fix: make the bucket private and serve signed URLs.

17. **Photos with the same file name overwrite each other.** `inspections-app/src/lib/photos.ts` builds the path from the raw file name with `upsert: true`. Two photos called `IMG_0001.jpg` in one inspection, from two phones, replace each other, and removing one deletes the file the other row points to. Fix: prefix each path with a UUID.

18. **Invites can be used to send phishing email from the app's domain.** `inspections-app/supabase/functions/invite-member/index.ts` puts the workspace name in the email subject and body. Signup is open, each account can create five workspaces, and the cap is 40 invites a day per sender, with no CAPTCHA. Fix: add a signup CAPTCHA and a lower cap for new accounts, and do not put user-chosen names in subjects.

## Low

19. **Failed or released summary attempts still use up credits.** In `summarize-inspection/index.ts` the credit is used before the write, and a released inspection is only caught at the final update. Managers can burn summaries on released reports.

20. **Smaller points:**
   - `invite-member` checks the seat limit without a lock, so concurrent invites can go over the plan limit.
   - `import-sites.mjs` has no transaction or duplicate check within the CSV.
   - `uploadPhoto` and `uploadDocument` can leave orphaned storage objects if the row insert fails.
   - `plans.ts` still has placeholder price ids.

## Not found

I did not find SQL injection. The `search_inspections` sort column goes through `%I` and an allow-list, and the search text is parameterised. The comment renderer escapes HTML before linkifying, so it does not look exploitable. Storage, photo and document policies are otherwise scoped by workspace, and the inspection and comment policies correctly hide internal comments from clients.
