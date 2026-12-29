I read the migrations, all nine Edge Functions, and the frontend paths that touch data. I changed nothing and did not run or build the app, so these findings come from reading the code. Items marked **verify** depend on Supabase defaults I couldn't check here.

**Critical: fix before launch**

1. **Service role key ends up in the browser bundle.** `vite.config.ts` sets `envPrefix: ["VITE_", "SUPABASE_"]`, and your real `.env` will hold `SUPABASE_SERVICE_ROLE_KEY` (it's in `.env.example`). `src/lib/env.ts` reads `import.meta.env` dynamically, so the prefixed values get bundled. Anyone who loads the site could take the key, which bypasses all RLS. Change the prefix to `["VITE_"]`, and rotate the key if a build has already been deployed. *Verify by grepping `dist/` after a build.*

2. **Site contacts have no RLS.** `supabase/migrations/20261030081547_contacts_and_documents.sql` creates `site_contacts` but never enables RLS. The anon key is public by design, so anyone can read, edit or delete every company's contacts, including phone numbers and gate codes.

3. **Every share token is readable.** `supabase/migrations/20261026113909_share_links.sql` adds `for select to anon, authenticated using (true)` on `share_links`. Anyone with the anon key can list all tokens and open every released report, including its photos.

4. **Stripe webhook accepts unsigned events.** In `supabase/functions/stripe-webhook/index.ts`, `if (signature && secret) {verify} else {JSON.parse(body)}` means a request with no `stripe-signature` header is accepted. An attacker can post a fake `customer.subscription.updated` with `metadata: {workspace_id, plan: "business"}` and `status: "active"`, and the service-role RPC will apply it. Reject the request when the signature or secret is missing.

5. **Full workspace export needs no login.** `supabase/functions/export-workspace/index.ts` has `verify_jwt = false` in `supabase/config.toml` and no caller check. Anyone with a workspace UUID can download contacts with access codes, internal comments and photo paths. Those UUIDs appear in public bucket URLs, so they aren't secret. Require an owner or manager session and check membership.

6. **Remove-member can delete any account, and cascades wipe data.** `supabase/functions/remove-member/index.ts` checks that the caller owns `workspace_id`, but never that `user_id` belongs to that workspace. It then calls `auth.admin.deleteUser`, so an owner of one company can delete any login on the platform. Deleting the profile cascades to `inspections.created_by`, `photos.uploaded_by` and `comments.author_id`, so removing one worker deletes every inspection they created, with their photos and comments. Check membership, and remove only the membership row.

7. **Managers can make themselves owner.** In `supabase/migrations/20261117133048_team_admin.sql`, "Managers can update members" has no column restriction and no `with check`. A manager can set their own `role` to `owner`, or demote the real owner. The UI only offers worker and manager, but the database doesn't enforce that. Owners control billing, removals and handover, so this is a full takeover path.

8. **Verify: `apply_subscription` may be callable by any logged-in user.** `supabase/migrations/20261104160221_billing.sql` revokes EXECUTE only `from public`. Supabase's default privileges grant functions to `anon` and `authenticated` directly, and that revoke doesn't remove those grants. If so, `POST /rest/v1/rpc/apply_subscription` sets any workspace's plan. Check with `has_function_privilege('authenticated', 'public.apply_subscription(uuid,text,text,text,text,timestamptz,timestamptz)', 'EXECUTE')`. The fix is the one `use_ai_credit` already uses.

**High**

9. **Turning off a share link doesn't work.** `supabase/functions/shared-inspection/index.ts` never checks `revoked_at`. The report stays open to anyone with the token until expiry, which is up to 30 to 91 days. The UI hides the link, but the server still serves it.

10. **Workers can release inspections.** The release trigger in `supabase/migrations/20261021094418_client_access.sql` is `before update of status`. A worker can set `released_at` directly, or insert a row with `status='released'`. Client access is keyed on `released_at`, so the worker exposes the inspection.

11. **Clients can read every photo in the company.** The storage policy "Members can view inspection photos" from `20261009101102_photo_storage.sql` uses `is_member`, which clients pass. The client-access migration dropped the upload, replace and delete policies but not this one. A client can read unreleased photos from any site.

12. **Paused members keep full access.** `deactivated_at` is checked only in the UI (`src/hooks/useWorkspace.tsx`). No RLS policy or function reads it, so a paused worker's session still reads and writes through the API. Add `deactivated_at is null` to `is_member`, `is_staff` and `has_role`.

13. **Customers can pay one price and get another plan.** `supabase/functions/create-checkout/index.ts` takes `plan` and `price_id` separately and writes `plan` into subscription metadata, which the webhook trusts. An owner can pay the Starter price and get Business. Look up the plan from the price on the server.

14. **Plan goes stale after billing-portal changes.** The webhook reads the plan from subscription metadata, which Stripe doesn't update when a customer switches price in the portal. Upgrades stay on the old limits, and downgrades keep the higher plan. Derive the plan from `items.data[0].price.id`.

15. **Stored XSS in report summaries.** `src/lib/markdown.ts` doesn't escape HTML, and `src/components/SummaryCard.tsx` renders it with `dangerouslySetInnerHTML`. The summary appears on the public share page. Its inputs include a manager's manual edit and AI output built from comments and captions, which clients can write. A script there runs on the app's origin, where the Supabase session lives in localStorage. Escape before formatting, as `src/lib/comments.ts` does.

16. **Failed webhooks are never retried successfully.** `stripe-webhook/index.ts` inserts the event ID into `stripe_events` before processing. If `apply_subscription` fails, Stripe's retry hits the duplicate key, gets a 200, and the change is lost. Record the event only after processing succeeds.

17. **Team lists are readable across companies.** `get_team` in `20261117133048_team_admin.sql` is security definer with no membership check, and nothing revokes its default grant. Anyone who can call the API can pass any workspace UUID and get staff emails and roles.

**Medium**

18. **Site documents are publicly readable.** `src/lib/documents.ts` uses `getPublicUrl` on the public `site-documents` bucket. Anyone with a URL can open permits and plans, even though the table is staff-only. The paths contain the workspace and site UUIDs.

19. **Non-members can demote the owner.** In `transfer_ownership` (`20261117133048_team_admin.sql`), `if v_role <> 'owner'` evaluates to NULL for non-members, so the check never raises. Such a caller can demote the owner and promote any member whose UUID they know. Use `is distinct from`.

20. **Possible internal notes on public reports.** `shared-inspection` returns `inspection.notes` to anyone with the link, while the share dialog only promises the report. Confirm the notes field is meant to be client-facing.

**Launch items, not security**

- `src/lib/plans.ts` still has `price_example_*` IDs, so checkout will fail.
- `appUrl` in `_shared/http.ts` falls back to `localhost:5173` if `APP_URL` isn't set, which breaks invite links, Stripe return URLs and CORS.
- No Content-Security-Policy or other security headers are set in `index.html` or the hosting config.

**Suggested order:** check item 8 first, since it's a quick query. Then fix items 1 to 7 before any real customer data goes in.
