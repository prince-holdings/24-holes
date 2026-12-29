## Not ready to launch

I found several problems that let one customer read or change another customer's data, and at least one that lets anyone upgrade a plan for free. I did not change anything or touch the database or Stripe. I read all the migrations, all the edge functions, the auth and storage code, and the shared libraries. I skimmed the page components rather than reading each one line by line. The first two items need a quick check against your live project.

Paths are relative to `inspections-app/`.

### Critical

1. **The service-role key may be shipped to every browser.** `vite.config.ts` sets `envPrefix: ["VITE_", "SUPABASE_"]`, and the README says the same `.env` feeds the web app. `src/lib/env.ts` reads `import.meta.env` dynamically, which tends to pull the whole object into the bundle. If `SUPABASE_SERVICE_ROLE_KEY` is in `.env` at build time, anyone can read it from the JS and bypass all row-level security. Check with `npm run build` and grep `dist/` for the key. If it's there, rotate the key and drop the prefix.

2. **Anyone can post a fake Stripe event and grant a paid plan.** In `supabase/functions/stripe-webhook/index.ts`, if the `stripe-signature` header is missing, the function skips verification and runs `JSON.parse(body)`. The function is public (`verify_jwt = false`). An attacker can send a `customer.subscription.updated` with any `workspace_id` in the metadata and `plan: "business"`, and it gets applied. Fix: always require the signature, and remove the fallback.

3. **Anyone with the anon key can set any workspace's plan.** In `migrations/20261104160221_billing.sql`, `apply_subscription` is revoked only from `public`. Supabase grants `anon` and `authenticated` execute on new functions by default, so the browser can call `rpc('apply_subscription', …)` directly. Fix: revoke from `anon, authenticated` too. Check with `select has_function_privilege('anon', 'public.apply_subscription(uuid,text,text,text,text,timestamptz,timestamptz)', 'EXECUTE');`.

4. **Dashboard view leaks every company's inspections.** The `inspection_overview` view was created with `security_invoker` in `migrations/20261013092245_dashboard_and_search.sql`. The `create or replace view` in `migrations/20261110090356_ai_summaries.sql` drops that option, so the view runs as its owner and skips RLS. Anyone can read titles, sites, statuses and assignee names for all companies. Check with `select relname, reloptions from pg_class where relname = 'inspection_overview';`.

5. **Site contacts are open to everyone.** `migrations/20261030081547_contacts_and_documents.sql` creates `site_contacts` without `enable row level security` and without policies. With the anon key, anyone can read and write phone numbers and access notes (gate codes) for every company. This is the only public table without RLS. Fix: enable RLS and add policies matching `sites`.

6. **Export endpoint has no authentication.** `supabase/functions/export-workspace/index.ts` uses the service role and never checks the caller, and `verify_jwt = false`. Anyone with a workspace UUID can download the whole company: sites, contacts, inspections and internal comments. `src/pages/Admin.tsx` opens it with a plain `window.open`. Fix: require `getCaller` and an owner check.

7. **Share tokens are public, and revoked links still work.** `migrations/20261026113909_share_links.sql` has an anon/authenticated SELECT policy `using (true)` on `share_links`, so anyone can list every token. `supabase/functions/shared-inspection/index.ts` never checks `revoked_at`. Managers' "turn off" does nothing for the public endpoint. Fix: drop the open policy, and have the function check `revoked_at`.

8. **Member lists and emails are readable by anyone with a workspace ID.** `get_team` (in `migrations/20261117133048_team_admin.sql`) is `security definer` with no membership check, and it has default execute for anon. It returns names, emails, user IDs, roles and last sign-in. Clients also get it through `Comments.tsx`, so they see every staff and client email. Fix: check membership inside the function and revoke from anon.

### High

9. **Ownership can be taken over without being a member.** In `transfer_ownership` (same migration), `if v_role <> 'owner'` is skipped when `v_role` is NULL, which is the case for anyone who is not a member. A non-member can make any member the owner and demote the real owners to manager. Fix: `if v_role is distinct from 'owner'`.

10. **Managers can make themselves owner.** The "Managers can update members" policy in the same migration has no `WITH CHECK` and no limit on `role`. A manager can run `update workspace_members set role='owner'` on their own row, or demote the owner. The README says managers can only change workers and clients. Fix: restrict the target row and the new role.

11. **Paused people keep full access.** `deactivated_at` is checked only in the client hook (`src/hooks/useWorkspace.tsx`). `is_member`, `has_role`, `is_staff` and the edge-function callers ignore it, so a paused worker can still use the API directly. Fix: check it in the helpers and in `getCaller`.

12. **Removing a person deletes their work and can delete accounts in other companies.** `supabase/functions/remove-member/index.ts` never checks that `user_id` belongs to the workspace, and `auth.admin.deleteUser` removes the global account. An owner who is also a worker elsewhere can use `get_team` to get another company's owner ID and delete them. Deleting the profile also cascades (`on delete cascade` on `inspections.created_by`) to every inspection that person created, with their photo rows and comments. Fix: verify membership, remove only the membership row, and reassign `created_by` instead of cascading.

13. **Clients can see unreleased and other sites' photos.** The storage policy "Members can view inspection photos" (`migrations/20261009101102_photo_storage.sql`) was never dropped. It checks `is_member`, which includes clients, so clients can list and download every photo in the company bucket. Fix: replace it with a `can_view_inspection` check on the path.

14. **Stored XSS through the AI summary.** `src/components/SummaryCard.tsx` renders `markdownToHtml(summary)` with `dangerouslySetInnerHTML`, and `src/lib/markdown.ts` does not escape anything. The summary is LLM output built from checklist text, notes and comments, and clients can write comments. A crafted comment can get a script into the summary, which runs on the public share page on the same origin as the app, where the Supabase session lives in `localStorage`. Fix: escape input before the markdown transform, as `comments.ts` already does.

15. **Released-status can be set without the release check.** The "Staff can update inspections" policy lets workers update any column on unreleased inspections. The `check_release` trigger fires only on `status` changes. A worker can set `released_at` directly, and clients (who filter on `released_at`) then see a draft. Fix: check `released_at` and `released_by` in the trigger, or revoke those columns.

16. **Plans can be bought with a cheaper price.** `supabase/functions/create-checkout/index.ts` takes `price_id` from the client and never checks it against `plan`. An owner can pick any price in your Stripe account and still get the Business limits. Fix: map plan to price on the server.

17. **Failed webhook updates are never retried.** The `stripe_events` row is inserted before handling. If `saveSubscription` fails, Stripe's retry hits the duplicate-key check and returns `received: true`, so the change is lost. A customer can pay and stay on Free. Fix: record the event only after it has been applied, in the same transaction.

### Medium

18. **Site documents are public.** The `site-documents` bucket is `public: true` (`migrations/20261030081547_contacts_and_documents.sql`), and `src/lib/documents.ts` uses public URLs. Anyone with a link can read permits and plans without logging in. The paths are long UUIDs, so this is "unlisted" rather than private.

19. **Photos with the same filename overwrite each other.** `src/lib/photos.ts` builds the path from the cleaned filename and uploads with `upsert: true`. Two photos named `IMG_0001.jpg` in one inspection replace each other's file, but both rows point at the same path.

### Also check

- Email confirmation is on in `config.toml`, but the production dashboard setting is what counts. If it's off, someone can sign up with an invited address and accept the invite.
- The `.env` file contains service-role and Stripe secrets, and `.gitignore` covers it. Keep it out of any shared folder.

If you want, I can write the fixes for items 1 to 8 first, since they are the ones that block launch. I'd want you to confirm the three checks in items 1, 3 and 4 against the live project first.
