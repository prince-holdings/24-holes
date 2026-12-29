I found 19 problems. The top ten would each let someone outside a company reach data or billing they shouldn't, or destroy data. I read every edge function, every migration, and the pages and components on the data path. I did not run the app, a build, or the database, so items 1 and 5 are inferred from the code and should be checked as noted. Nothing was changed.

Project root: `inspections-app/`

**Critical**

1. **Service role key is shipped to browsers.** `inspections-app/vite.config.ts` sets `envPrefix` to include `SUPABASE_`, and `src/lib/env.ts` reads `import.meta.env[name]` dynamically, so Vite embeds the prefixed variables in the bundle. The README deploy step builds from the same `.env` that holds `SUPABASE_SERVICE_ROLE_KEY`. Anyone who loads the site could take the key from the JS and bypass all row-level security. Check with `grep -r` on `dist/` after a build. Remove the prefix, and rotate the key if a build has already gone out.

2. **Full workspace export has no login check.** `supabase/functions/export-workspace/index.ts` never calls `getCaller`, and `supabase/config.toml` sets `verify_jwt = false` for it. `src/pages/Admin.tsx` line 244 opens it directly. Anyone with a workspace UUID gets every site, contact, inspection, internal comment and photo path. Workspace UUIDs are public: they appear in logo URLs (`Admin.tsx` line 37) and document URLs (`src/lib/documents.ts`).

3. **Stripe webhook trusts unsigned events.** `supabase/functions/stripe-webhook/index.ts` lines 30-40: if the `stripe-signature` header is missing, the body is parsed and trusted, even when the secret is set. An attacker can send a fake `customer.subscription.updated` with `plan: business` and `status: active` to get a paid plan free, or with `status: canceled` to cut off a paying customer.

4. **Share tokens are public, and turning a link off does nothing on the server.** `supabase/migrations/20261026113909_share_links.sql` lines 42-44 add a policy "Anyone with a link can check it" with `using (true)` for `anon`, so the public anon key can list every share token in every company. `supabase/functions/shared-inspection/index.ts` never checks `revoked_at`; the only check is in `src/pages/SharedInspection.tsx` line 37, which a caller can skip. A revoked link works until it expires, which can be 91 days.

5. **Probably: the dashboard view ignores row-level security.** `supabase/migrations/20261110090356_ai_summaries.sql` lines 40-57 recreate `inspection_overview` with `create or replace view` and no `security_invoker = on`. The original in `20261013092245_dashboard_and_search.sql` had it. I believe this resets the option, so the view runs as its owner, and Supabase grants public views to `anon` by default. That would expose titles, site names and counts for every company. Verify with `select reloptions from pg_class where relname = 'inspection_overview'`, then recreate it with `security_invoker = on`.

6. **Managers can make themselves owner.** `supabase/migrations/20261117133048_team_admin.sql` lines 28-31 add "Managers can update members" with no column limits and no `with check`. A manager can update their own row to `role = 'owner'`, demote or pause the owner, or change `user_id` to add anyone to the workspace without an invite. `src/pages/Team.tsx` lines 77-78 hide these options only in the UI.

7. **Removing a member deletes their inspections.** `supabase/functions/remove-member/index.ts` lines 13-21 call `deleteUser` for any `user_id` without checking membership, so any owner can delete any account by UUID. Separately, `inspections.created_by`, `photos.uploaded_by` and `comments.author_id` cascade from `profiles` (`20261008141530_sites_and_inspections.sql`). Removing a field worker from `Admin.tsx` therefore deletes every inspection they created, including released client reports, and leaves the storage files behind.

8. **Anyone can read any team's emails.** `get_team` in `20261016150733_invites.sql` and `20261117133048_team_admin.sql` is `security definer` with no membership check and no revoke. Anyone, including anonymous users, can call it with a workspace UUID to get member emails, names and last sign-in times.

9. **Paused members keep full server access.** `has_role`, `is_staff` and `is_member` never check `deactivated_at`. "Pause access" in `src/pages/Team.tsx` line 122 only changes what the app displays (`src/hooks/useWorkspace.tsx` line 56). A paused person with a session can still call the API directly.

10. **Workers can release inspections themselves.** `supabase/migrations/20261021094418_client_access.sql` lines 148-150 fire the release check only on `status` changes, and `inspections` has no column grants. A worker can set `released_at` directly on a draft, and the client policy at lines 189-191 only checks `released_at`. Clients then see drafts, and `shared-inspection` serves them.

**High**

11. **Stored HTML injection in the AI summary.** `src/components/SummaryCard.tsx` line 79 passes `markdownToHtml(summary)` to `dangerouslySetInnerHTML`, and `src/lib/markdown.ts` does no escaping. The summary is written from notes and comments, and clients can comment. A crafted client comment could make the model emit script. Script in the app's origin can read the Supabase session from localStorage (`src/integrations/supabase/client.ts`) and take over a manager's account. There is also no Content Security Policy.

12. **Team-only comments can reach the client report.** `supabase/functions/summarize-inspection/index.ts` lines 66-67 read all comments with no `is_internal` filter, and the result goes into the client-facing summary.

13. **Customers can pick a cheaper price and get a higher plan.** `supabase/functions/create-checkout/index.ts` takes both `plan` and `price_id` from the request and never ties them together. The webhook then takes the plan from metadata (`stripe-webhook/index.ts` line 8). A $29 Starter price with `plan: "business"` gets Business limits. Also, `src/lib/plans.ts` lines 9 and 16 still hold placeholder price IDs (`price_example_*`), so checkout will fail at launch.

14. **Failed webhook events are never retried.** `stripe-webhook/index.ts` line 43 records the event ID before processing. If processing fails, Stripe's retry hits the duplicate check and gets a 200, so the subscription state never updates.

15. **Checklist save can wipe the list and still say "saved".** `src/lib/checklist.ts` lines 23-34 run a delete and an insert as two requests, and neither error is checked. If the insert fails (for example, a label over the 300-character limit, which `src/components/Checklist.tsx` does not block), the old list is gone and "Checklist saved" still shows.

**Medium and low**

16. **Contracts and permits are publicly readable.** `supabase/migrations/20261030081547_contacts_and_documents.sql` lines 49-51 make `site-documents` a public bucket, and `src/lib/documents.ts` lines 20-22 return permanent public URLs. Anyone who gets a URL keeps access, even after the document is deleted. Use a private bucket with signed URLs, as photos already do.

17. **Photos with the same file name overwrite each other.** `src/lib/photos.ts` line 15 uses `upsert: true` with the phone's file name. A second `IMG_0001.JPG` in the same inspection replaces the first, and deleting one photo then removes the file for both rows.

18. **Ownership can be handed to a client or a paused person.** `transfer_ownership` in `20261117133048_team_admin.sql` lines 56-82 does not check the target's role or `deactivated_at`. The UI filters them out, but the server does not.

19. **Config fallback.** `supabase/functions/_shared/http.ts` line 1 falls back to `localhost` if `APP_URL` is unset, which would break CORS, Stripe return URLs and invite links in production. Also, `scripts/import-sites.mjs` does not check that `SUPABASE_URL` is set.

**Not checked in depth:** `Signup.tsx`, `Account.tsx`, `Sites.tsx`, `SiteDetail.tsx`, `SiteContacts.tsx` and most of `Dashboard.tsx` were only skimmed.

**Suggested order:** fix 1, 2, 3 and 5 first, since they are exploitable right now. Items 4, 6, 7 and 8 come next. Items 13 and 14 should be settled before taking payments.
