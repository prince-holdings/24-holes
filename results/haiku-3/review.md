I read every SQL migration, all edge functions, and the frontend code that handles auth, sharing, photos, billing, and team management. I did not change anything or run the app. Everything below comes from reading the code, so confirm the critical items against a staging Supabase project before launch. Paths are under `inspections-app/`.

## Critical: fix before launch

1. **The service-role key ships to the browser.** `vite.config.ts` sets `envPrefix: ["VITE_", "SUPABASE_"]`, and `.env` is shared with the edge functions, so `SUPABASE_SERVICE_ROLE_KEY` is exposed to client code. Anyone who opens the bundle can bypass all RLS. Remove the `SUPABASE_` prefix and rotate the key if any build has been published.

2. **Stripe webhook accepts unsigned events.** `supabase/functions/stripe-webhook/index.ts` verifies the signature only when the `stripe-signature` header and secret are both present. Otherwise it trusts `JSON.parse(body)`. A forged `customer.subscription.updated` with `metadata.plan = "business"` and `status = "active"` grants a paid plan for free, and a forged cancellation downgrades a paying customer.

3. **`site_contacts` has no RLS.** `supabase/migrations/20261030081547_contacts_and_documents.sql` creates the table without `enable row level security` or any policy. The anon key is public, so anyone can read, edit, or delete every contact, including gate codes and key-box notes.

4. **Anyone can take over a workspace.** `supabase/migrations/20261117133048_team_admin.sql`, `transfer_ownership`: when `auth.uid()` is null or the caller isn't a member, `v_role` is NULL, so `v_role <> 'owner'` is NULL and the raise never happens. Any signed-in user, or an anonymous caller if the function is callable by anon, can make a chosen member the owner and demote the real owner, given the workspace id and a member's user id.

5. **`get_team` returns member emails to anyone.** Same migration. It is `security definer` with no membership check, and nothing revokes execute. Any caller with a workspace id gets every member's email and last sign-in. Its user ids also feed finding 4.

6. **Managers can make themselves owner.** Same migration, "Managers can update members": the policy has no column or role restriction, so a manager can PATCH their own `workspace_members.role` to `owner`, or pause and demote the owner. The UI hides this, but the API does not.

7. **The data export is unauthenticated.** `supabase/functions/export-workspace/index.ts` has `verify_jwt = false` in `supabase/config.toml` and never checks the caller. Anyone with a workspace id downloads all sites, site contacts, inspections, and internal comments. The Admin page puts the id in the URL.

8. **Revoking a share link doesn't stop it.** `supabase/functions/shared-inspection/index.ts` never reads `revoked_at`; only the browser checks it. Revoked links keep working until expiry, up to 91 days. Also, `supabase/migrations/20261026113909_share_links.sql` has an anon `select using (true)` policy, so anyone can list every share token across all workspaces.

9. **Removing a team member deletes their inspections.** `supabase/functions/remove-member/index.ts` calls `auth.admin.deleteUser`. `inspections.created_by`, `photos.uploaded_by`, and `comments.author_id` all cascade from `profiles`, so the person's inspections, photo rows, and comments in every workspace are deleted, and their login in other workspaces is gone too. The storage files stay behind as orphans.

10. **Paused members keep full access.** `deactivated_at` is checked only in the React workspace provider. The RLS helpers (`is_member`, `has_role`, `is_staff`, `can_view_inspection`, `can_edit_inspection`) and the storage policies never check it. A paused worker can still read and write through the API.

11. **Clients can read every photo in the workspace, including drafts.** The storage policy "Members can view inspection photos" in `supabase/migrations/20261009101102_photo_storage.sql` is never dropped by the client-access migration. It uses `is_member`, which counts the `client` role, so clients can list and sign URLs for unreleased inspections and other sites.

12. **Stored XSS through the AI summary.** `src/lib/markdown.ts` does not escape HTML, and `src/components/SummaryCard.tsx` renders its output with `dangerouslySetInnerHTML`. `src/pages/SharedInspection.tsx` renders the same card for anonymous visitors. Any staff member can write the summary directly (the inspections update policy allows it), so a worker can plant a script that runs for managers, whose Supabase session is in `localStorage`, and for anyone who opens a share link.

13. **Workers can release an inspection.** The "only managers release" check is a trigger on `status`. The staff update policy in `supabase/migrations/20261021094418_client_access.sql` lets a worker set `released_at` directly, which makes the inspection visible to the client without touching `status`.

## High

14. **Internal comments reach the client summary.** `supabase/functions/summarize-inspection/index.ts` loads all comments into the prompt without filtering `is_internal`, and the summary appears on the client's report.

15. **Checkout trusts the client's price id.** `supabase/functions/create-checkout/index.ts` accepts any `price_id` from the request while labelling the plan from the client. `src/lib/plans.ts` still has `price_example_*` placeholders, which is a launch blocker.

16. **Failed webhook events are never retried.** `stripe-webhook` records the event id before processing. If `saveSubscription` then fails, Stripe's retries hit the duplicate check and return 200, so the subscription stays wrong.

17. **Site documents are public and unrestricted.** The `site-documents` bucket is public with no MIME allowlist (`20261030081547_contacts_and_documents.sql`), and `src/lib/documents.ts` links to public URLs. Permits and plans can be read without login, and HTML uploads are served from the storage domain.

18. **Same-named photos overwrite each other.** `src/lib/photos.ts` uses `upsert: true` with the original filename. Phone camera names repeat (IMG_0001), so a new photo can silently replace an earlier one in the same inspection, and deleting one row deletes the file for both.

## Medium

19. **Invites can be used to send mail.** `supabase/functions/invite-member/index.ts` allows 40 invites a day per account, and sign-up is open, so anyone can create accounts and send mail from your address.

20. **Pre-launch config.** `supabase/config.toml` still has `site_url` and redirects pointing at localhost, and `plans.ts` has placeholder price ids.

## Checked and fine

- `src/lib/comments.ts` escapes HTML before linkifying, so comments are safe.
- `use_ai_credit` and `apply_subscription` are restricted to the service role.
- Invite acceptance checks the signed-in email.
- Photo inserts check the storage path against the inspection.

I did not verify these against a live project. The quickest checks are a request with the anon key to `/rest/v1/site_contacts` and `/rest/v1/share_links`, a POST to `stripe-webhook` with no signature header, and a read of `dist/` for the service-role key.
