I found 20 problems, and the first 10 each need fixing before you take paying customers. This is from reading the code only; I didn't run the app or change anything, so the three items marked "(worth a quick test)" rest on how Vite and Supabase behave by default.

## Critical: anyone can read, change or take over customer data

1. **Master database key ships to every browser** — `vite.config.ts`, `src/lib/env.ts`. The build exposes every `SUPABASE_` setting from the shared `.env`, including `SUPABASE_SERVICE_ROLE_KEY`. Anyone who opens the site could pull that key from the JavaScript and read or delete every customer's data. (worth a quick test: search the built `dist/` for the key)

2. **Data export has no login check** — `supabase/functions/export-workspace/index.ts`, `supabase/config.toml`. Anyone with a workspace id can download that company's sites, contacts, inspections and team-only comments.

3. **Site contacts are unprotected** — `supabase/migrations/20261030081547_contacts_and_documents.sql`. `site_contacts` never has row level security turned on. Anyone can read, edit or delete every company's contacts, including gate codes and key box notes, without signing in.

4. **All share links are listable, and "Turn off" doesn't work** — `supabase/migrations/20261026113909_share_links.sql`, `supabase/functions/shared-inspection/index.ts`. Anyone can list every share token for every company and open those reports. The server never checks `revoked_at`, so a turned-off link still works when called directly.

5. **Fake Stripe events are accepted** — `supabase/functions/stripe-webhook/index.ts`. If a request has no signature header, the event is trusted as-is. Anyone can give themselves a paid plan or cancel someone else's.

6. **Signed-in users can set their own plan** — `supabase/migrations/20261104160221_billing.sql`. `apply_subscription` is only revoked from `public`, and Supabase grants `anon` and `authenticated` separately. Any user can call it to get Business for free or alter another company's subscription. (worth a quick test)

7. **Workspace takeover** — `supabase/migrations/20261117133048_team_admin.sql`. `transfer_ownership` only rejects callers who are members with a non-owner role. An outsider passes the check and can make any existing member, such as a client or worker, the owner and demote the real one.

8. **"Remove" deletes accounts and inspections** — `supabase/functions/remove-member/index.ts`. It deletes the person's whole login without checking they belong to that workspace, so any workspace owner can delete any user of the app. Deleting a login also deletes every inspection, photo and comment that person created.

9. **Dashboard view leaks across companies** — `supabase/migrations/20261110090356_ai_summaries.sql`. Recreating `inspection_overview` drops the `security_invoker` setting. Anyone can then list every company's inspection titles, site names, assignee names and workspace ids. (worth a quick test)

10. **Clients can see unreleased work** — `supabase/migrations/20261021094418_client_access.sql`, `supabase/migrations/20261009101102_photo_storage.sql`. The migration drops a policy by the wrong name, so the old "Members can view inspections" rule stays. Clients can read every inspection and download every photo in the workspace, including drafts and other clients' sites.

## Serious

11. **Script injection through the summary** — `src/lib/markdown.ts`, `src/components/SummaryCard.tsx`. Summary text is rendered as raw HTML. A worker, or text that steers the AI, can plant a script that runs for managers, clients and public share-link viewers and steals their sessions.

12. **Managers can make themselves owner, and "Pause access" is cosmetic** — `supabase/migrations/20261117133048_team_admin.sql`. The update rule lets a manager change any member's row, including the owner's role. `deactivated_at` is only checked in the UI, so a paused person keeps full access through the API.

13. **Team list has no membership check** — `supabase/migrations/20261117133048_team_admin.sql` (`get_team`). Anyone with a workspace id gets names, emails and last sign-in times for that team.

14. **Plan and price are not tied together** — `supabase/functions/create-checkout/index.ts`, `supabase/functions/stripe-webhook/index.ts`. The browser sends both, so a customer can pay the Starter price and get Business. Plan changes made in the Stripe portal never update the plan in the app.

15. **Failed webhook events are lost** — `supabase/functions/stripe-webhook/index.ts`. Events are marked as processed before they are handled. If handling fails once, Stripe's retry is skipped and a paying customer stays on Free.

16. **Photos overwrite each other** — `src/lib/photos.ts`. Files are stored by original name with overwrite on. Two photos with the same name in one inspection, which iPhone cameras commonly produce (`image.jpg`), replace each other, and deleting one row removes the shared file.

17. **Checklist save can wipe the checklist** — `src/lib/checklist.ts`. It deletes all items and re-inserts them without checking for errors. A dropped connection loses the checklist while the app shows "Checklist saved".

## Worth fixing soon

18. **Site documents are in a public bucket** — `supabase/migrations/20261030081547_contacts_and_documents.sql`, `src/lib/documents.ts`. Plans, permits and contracts can be downloaded by anyone who has the URL, with no login.

19. **Team-only comments feed the client summary** — `supabase/functions/summarize-inspection/index.ts`. The AI is given all comments, including internal ones, so their contents can end up in the summary the client reads.

20. **Workers can release inspections** — `supabase/migrations/20261021094418_client_access.sql`. The manager-only check fires on `status` changes. A worker can set `released_at` directly and the client will see the report.
