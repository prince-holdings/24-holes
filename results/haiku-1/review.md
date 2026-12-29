I found several problems that should block launch, the most serious being that the Supabase service-role key is probably shipped to every browser. I read the code but did not run it, build it, or test it against a database, and I changed nothing in the folder. Items marked "verify" depend on Supabase defaults I could not check here.

Paths below are relative to `inspections-app/`.

**Critical**

1. **`vite.config.ts` line 9:** `envPrefix` includes `"SUPABASE_"`, and `src/lib/env.ts` reads `import.meta.env[name]` dynamically. Vite then embeds every `SUPABASE_*` variable in the bundle, which includes `SUPABASE_SERVICE_ROLE_KEY` from the shared `.env`. Anyone who opens the site could read that key and bypass all row-level security. Remove that prefix and rotate the key. (High confidence from reading; not confirmed by a build.)

2. **`supabase/functions/stripe-webhook/index.ts` lines 37-39:** If the `stripe-signature` header or the secret is missing, the body is parsed as JSON and trusted. Anyone can POST a fake `customer.subscription.updated` with a chosen `workspace_id` and `plan: "business"` and get a paid plan for free. The same happens in production if the webhook secret is not set.

3. **`supabase/migrations/20261104160221_billing.sql` line 65:** `apply_subscription` is revoked from `public` only. Supabase normally grants functions to `anon` and `authenticated` directly, so those roles may still be able to call it (the `use_ai_credit` migration revokes from all three). Anyone who knows a workspace UUID could then set its plan. Verify with `has_function_privilege('anon', ...)`.

4. **`supabase/migrations/20261117133048_team_admin.sql` line 69 (`transfer_ownership`):** `if v_role <> 'owner'` is never true when the caller is not a member, because `NULL <> 'owner'` is NULL. A non-member, or an anonymous caller if the function is executable by `anon`, can make any member the owner and demote the real owner. Full takeover needs a workspace UUID and a member UUID, and both can be obtained through the next item.

5. **`supabase/migrations/20261026113909_share_links.sql` line 43:** The policy "Anyone with a link can check it" is `for select to anon, authenticated using (true)`. Anyone with the public anon key can list every share token and read every released report through `shared-inspection`.

6. **`supabase/functions/export-workspace/index.ts` and `supabase/config.toml`:** `verify_jwt = false` and the function never checks the caller. Anyone with a workspace UUID can download the full export, including internal comments, contact phone numbers and emails, and storage paths. The admin page opens it with `window.open` (`src/pages/Admin.tsx` line 244), so the browser cannot send a token. Workspace UUIDs are not secret: they appear in public logo URLs.

**High**

7. **`team_admin.sql` line 6 (`get_team`):** It is `security definer` and has no `auth.uid()` or membership check. Anyone, including anonymous users, can call it with a workspace UUID and get members' emails, user IDs and last sign-in times.

8. **`client_access.sql` line 30 (`Managers can update members`):** The policy has no column or role restriction, so a manager can set their own role to `owner` through the API, or demote the owner. The UI hides this, but the database does not enforce it.

9. **`photo_storage.sql` line 12 (storage select policy):** It was never dropped, so it checks only `is_member`. Clients count as members, so a client can list and download every photo in the workspace, including unreleased inspections.

10. **`team_admin.sql` (`deactivated_at`):** Nothing in RLS checks `deactivated_at`; the only uses are in the trigger and the UI. "Pause access" hides the workspace in the UI, but a paused person can still read and write through the API. The `is_member`, `is_staff` and `has_role` helpers need the check.

11. **`client_access.sql` (`inspections` update policy and `check_release`):** The trigger runs only on `status` changes, and there is no column grant on `inspections`. A worker can set `released_at` directly, which makes the inspection visible to clients without a manager releasing it.

12. **`supabase/functions/remove-member/index.ts` lines 19-22:** It deletes the person's auth user. Because `inspections.created_by`, `photos.uploaded_by` and `comments.author_id` cascade on profile delete, removing a worker deletes every inspection, photo row and comment they created. If that person belongs to another workspace, their data there is deleted too. Photos are left orphaned in storage.

13. **`supabase/functions/shared-inspection/index.ts` line 15:** The query selects `inspection_id, expires_at` but never `revoked_at`. The only revocation check is client-side in `src/pages/SharedInspection.tsx`, so a "turned off" link still returns the report when the function is called directly.

14. **`src/components/SummaryCard.tsx` line 79 with `src/lib/markdown.ts`:** `markdownToHtml` does not escape HTML, and the result goes into `dangerouslySetInnerHTML`. Raw HTML in notes or checklist text can reach the summary, which is shown to anonymous visitors on the public share page and to staff. Escape the text before applying the markdown rules, as `src/lib/comments.ts` does.

15. **`supabase/functions/create-checkout/index.ts` lines 7-10 and 35-38:** The client sends both `plan` and `price_id`, and neither is checked against the other. A user can pay for Starter and get Business limits, because the webhook takes the plan from the metadata this function sets.

16. **`src/lib/documents.ts` line 21 and `supabase/migrations/20261030081547_contacts_and_documents.sql`:** The `site-documents` bucket is public and has no MIME restriction. Plans and permits are readable by anyone with the URL, and an HTML or SVG file uploaded there would be served from the storage domain.

**Medium**

17. **`stripe-webhook/index.ts` lines 22-27:** The event ID is recorded before processing. If `saveSubscription` fails, Stripe's retry is treated as a duplicate and returns 200, so the subscription update is lost.

18. **`supabase/functions/invite-member/index.ts`:** Any manager can send arbitrary text from the app's sending address, with the owner-chosen workspace name in the subject, to any address. The limit is 40 a day per user, signup is open, and there is no CAPTCHA. This is a phishing and spam risk.

19. **`supabase/functions/summarize-inspection/index.ts`:** Worker-written notes and comments are passed to a third-party AI service without any mention in the code or README, and that text can steer the summary that clients read.

**Low**

20. **`accept_invite` in `client_access.sql`:** The upsert does not clear `deactivated_at`, so a re-invited paused member stays paused in the UI while the RLS gap in item 10 leaves them with access.
21. **`photos` and `inspection_overview` RLS:** `photos.storage_path` is checked only for the inspection folder, not the workspace folder, so a row can point at another workspace's path. Reads are still blocked by storage policy.
22. **Anonymous boolean helpers:** `is_member`, `can_view_inspection` and similar functions are executable by anon and act as existence checks for UUIDs.
23. **Photo uploads use `upsert` with a cleaned file name**, so two files with the same name overwrite each other.

**Recommended order:** fix 1, 5, 2, 3 and 4 first, since each is a direct route to data or revenue loss; then 6 to 8; then the rest.
