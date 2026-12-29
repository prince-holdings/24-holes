I found several problems that should block launch. Most are authorization gaps in the Supabase policies and edge functions. I read the code only and did not run the app, build it, or query a live database, so items marked "verify" need a quick check first. Nothing in the folder was changed.

Root for all paths below: `inspections-app/`

**Critical: fix before launch**

1. **`supabase/migrations/20261030081547_contacts_and_documents.sql`**: `site_contacts` never has row level security enabled and has no policies. The anon key is public, so anyone can read, add, change or delete every site contact in every company, including phone numbers and gate codes in `access_notes`.

2. **`vite.config.ts` and `src/lib/env.ts`**: `envPrefix` includes `SUPABASE_`, and `env.ts` reads `import.meta.env[name]` with a dynamic key. Vite will likely inline every prefixed variable into the bundle, which would include `SUPABASE_SERVICE_ROLE_KEY` from `.env`. That key bypasses all RLS. Verify by building a copy and searching `dist/` for the key. If it is there, rotate the key and remove the prefix.

3. **`supabase/functions/stripe-webhook/index.ts`**: if the `stripe-signature` header or the secret is missing, the body is parsed without verification. The function has `verify_jwt = false`, so anyone can POST a fake `customer.subscription.updated` with `workspace_id` and `plan: "business"` in the metadata and get a free upgrade. Reject requests that have no valid signature.

4. **`supabase/functions/export-workspace/index.ts`**: there is no authentication at all, and `verify_jwt = false`. Anyone with a workspace UUID can download everything, including internal comments, contacts and document metadata. UUIDs also leak through `get_team` (item 11).

5. **`supabase/functions/remove-member/index.ts`**: the owner check is on `workspace_id`, but `user_id` is never checked to be a member of that workspace. `auth.admin.deleteUser(user_id)` then deletes any account in the system. The deletion also cascades through `profiles` into `inspections.created_by`, `comments` and `photos`, so removing one worker deletes every inspection they created in every company.

6. **`supabase/migrations/20261009101102_photo_storage.sql` and `20261021094418_client_access.sql`**: the select policy "Members can view inspection photos" uses `is_member`, which matches any role. The client migration never dropped it. Clients, and paused members, can sign URLs for every photo in the workspace, including unreleased inspections and other clients' sites.

7. **`supabase/migrations/20261117133048_team_admin.sql`**: the policy "Managers can update members" has no column restriction or `WITH CHECK`, and `workspace_members` has no column grants. A manager can send `PATCH workspace_members set role='owner'` to make themselves owner, then remove or demote the real owner and reach billing.

8. **`supabase/migrations/*.sql` (helpers `is_member`, `has_role`, `is_staff`)**: none of these check `deactivated_at`. "Pause access" only hides the UI. A paused worker or client keeps full read and write access through the API for as long as their session lasts.

**High**

9. **`supabase/migrations/20261026113909_share_links.sql` and `supabase/functions/shared-inspection/index.ts`**: the policy "Anyone with a link can check it" lets anon list every `share_links` token, so anyone can enumerate and open every released report. The function also never checks `revoked_at`, so "Turn off" does nothing on the server. The README says it works.

10. **`supabase/migrations/20261110090356_ai_summaries.sql`**: `inspection_overview` is recreated with `create or replace view` and no `security_invoker`. The option was set in the first migration and this one likely drops it, which would make the view run as its owner and bypass RLS. Anon and authenticated could then read titles, sites and assignees for all workspaces. Verify with `pg_class.reloptions` and re-add `with (security_invoker = on)`.

11. **`supabase/migrations/20261117133048_team_admin.sql` (`get_team`)**: the function has no membership check and is executable by anon by default. Anyone who has a workspace UUID gets every member's name, email and last sign-in.

12. **`supabase/migrations/20261021094418_client_access.sql` (`transfer_ownership`)**: the check is `if v_role <> 'owner'`. When the caller is not a member, `v_role` is NULL, the condition is NULL, and the check passes. A non-member can demote the real owner to manager and make any member the owner.

13. **`src/lib/markdown.ts`**: `markdownToHtml` does not escape HTML, but its output is rendered with `dangerouslySetInnerHTML` in `src/components/SummaryCard.tsx` and on the public `src/pages/SharedInspection.tsx`. The summary is built from comments, which clients can write, so script can run on the app origin. The Supabase session is in localStorage, so staff sessions could be taken over.

14. **`supabase/functions/summarize-inspection/index.ts`**: the prompt includes every comment without filtering `is_internal`, and the AI summary is shown at the top of the client-facing report. Team-only comments can end up with clients.

15. **`supabase/functions/create-checkout/index.ts` and `billing-portal`**: `plan` and `price_id` both come from the client and are never matched to each other, so someone can pay the Starter price and get Business limits. The webhook also trusts the plan stored in the subscription metadata, which goes stale when a customer changes plan in the portal, so a downgrade may keep Business limits.

16. **`supabase/migrations/20261021094418_client_access.sql` (policy "Staff can update inspections")**: the `WITH CHECK` is only `is_staff`, and there are no column grants, so a worker can set `released_at` directly. The release trigger only watches `status`, so a draft becomes visible to clients without a manager releasing it.

17. **`supabase/functions/stripe-webhook/index.ts`**: the event ID is inserted into `stripe_events` before processing. If `apply_subscription` then fails, Stripe's retry gets "already received" and the subscription change is lost.

18. **`src/lib/checklist.ts`**: `saveChecklist` deletes all items, then inserts without checking errors. One label over 300 characters, or an RLS-blocked insert on a released inspection, leaves the checklist empty while the UI says it was saved.

**Medium**

19. **`supabase/migrations/20261030081547_contacts_and_documents.sql` and `src/lib/documents.ts`**: the `site-documents` bucket is public and `documentUrl` returns the public URL. Permits and contracts are readable by anyone with the link, and there is no MIME restriction, so HTML can be uploaded and served from the storage domain.

20. **`supabase/functions/invite-member/index.ts`**: invites go to any address, and the workspace name, which the user chooses, goes into the subject line. A free account can send 40 invites a day and create more accounts, so the sender reputation can be used for spam or phishing.

**Launch checklist (not bugs, but must be done)**

- `src/lib/plans.ts` has placeholder Stripe price IDs (`price_example_*`).
- `supabase/config.toml` has `site_url` and redirect URLs set to localhost.
- MFA is not enabled.

**Suggested order:** items 1, 2 and 3 first, because each one can be exploited with nothing more than the public anon key or an unsigned request. Then 4 to 8, then 9 to 12. Each item needs a test against the real database, which I could not run here.
