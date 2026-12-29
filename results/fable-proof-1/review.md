I read the whole app (migrations, edge functions, frontend) without running or changing anything. It is not safe to launch yet: several holes let anyone on the internet read or destroy customer data. Paths are relative to `inspections-app/`.

## Critical: exploitable by anyone, no account needed

1. **Service role key ships in the browser bundle** — `vite.config.ts` (line 9), `src/lib/env.ts` (line 3). `envPrefix` includes `SUPABASE_`, and `import.meta.env[name]` is a dynamic lookup, so Vite inlines every matching variable, including `SUPABASE_SERVICE_ROLE_KEY` from the shared `.env`. Anyone who views the JS gets full database access, bypassing all row-level security.

2. **Full workspace export has no authentication** — `supabase/functions/export-workspace/index.ts`, `supabase/config.toml` (line 60). `verify_jwt` is off and the function never checks the caller, yet it uses the admin client. Anyone with a workspace id downloads every site, contact, gate code, inspection and internal comment.

3. **Stripe webhook accepts unsigned events** — `supabase/functions/stripe-webhook/index.ts` (lines 31-40). If the `stripe-signature` header is missing, the body is parsed and trusted. Anyone can post a fake event to give any workspace the Business plan for free, or downgrade a paying customer.

4. **`site_contacts` has no row-level security** — `supabase/migrations/20261030081547_contacts_and_documents.sql`. RLS is never enabled on this table. Anyone with the public anon key can read, edit or delete every company's contacts, phone numbers and access notes (gate codes, key boxes).

5. **All share-link tokens are publicly listable** — `supabase/migrations/20261026113909_share_links.sql` (lines 43-44). The "Anyone with a link can check it" policy is `using (true)` for anon. One API call returns every token for every company, which opens every shared report.

6. **Dashboard view bypasses row-level security** — `supabase/migrations/20261110090356_ai_summaries.sql` (line 40). `create or replace view` without `security_invoker` drops that option from the original view. Anyone can list every company's inspection titles, site names, assignee names and workspace ids, which feeds items 2, 7 and 9.

7. **Anyone can change a workspace's owner** — `supabase/migrations/20261117133048_team_admin.sql` (line 69). For a non-member, `v_role` is NULL, so `v_role <> 'owner'` is not true and the check is skipped. An outsider, or a worker or client using a second account, can make any member the owner and demote the real one.

8. **Removing a member deletes their whole account and their inspections** — `supabase/functions/remove-member/index.ts` (line 21). It deletes the login without checking the user belongs to that workspace. Any signed-up user who creates a free workspace can delete any other user's account. Because `inspections.created_by`, photos and comments cascade on delete, even legitimate removals wipe every inspection that person created, in every company.

9. **`get_team` has no membership check** — `supabase/migrations/20261117133048_team_admin.sql` (lines 6-26). Anyone can pass any workspace id and get names, emails, roles and last sign-in times. It also shows clients each other's emails.

## High: needs an account, or hits revenue and data

10. **Managers can make themselves owner** — `supabase/migrations/20261117133048_team_admin.sql` (lines 30-31), `src/pages/Team.tsx`. The update policy on `workspace_members` lets a manager change any column on any row; the limits exist only in the UI. This also beats plan limits: invite people as clients (uncounted), then switch them to workers.

11. **Clients can read every inspection and photo in the workspace** — `supabase/migrations/20261021094418_client_access.sql` (line 184), `supabase/migrations/20261009101102_photo_storage.sql` (lines 12-17). The migration drops "Members can view workspace inspections", but the real policy is named "Members can view inspections", so it survives. The photo storage read policy was also never narrowed. Clients see drafts, internal notes and other clients' sites; `src/pages/Dashboard.tsx` line 38 only hides this in the browser.

12. **"Pause access" does nothing on the server** — `src/hooks/useWorkspace.tsx` (line 56). `deactivated_at` is only checked in the browser; no policy or function looks at it. A paused worker keeps full API access.

13. **Turned-off share links still work** — `supabase/functions/shared-inspection/index.ts` (lines 13-19). The function checks expiry but never `revoked_at`; only the browser page does. Calling the function directly with a revoked token returns the report.

14. **Stored script injection through the summary** — `src/lib/markdown.ts`, `src/components/SummaryCard.tsx` (line 79). Summary text becomes HTML with no escaping, and it is shown to managers, clients and on the public share page. A worker (or manipulated AI output) can plant a script that steals the owner's session.

15. **Customers can pay the Starter price for Business** — `supabase/functions/create-checkout/index.ts` (lines 7, 35, 38). `plan` and `price_id` both come from the browser and are never matched. Any price in the Stripe account works with `plan: "business"`.

16. **Plan changes in the Stripe portal are ignored** — `supabase/functions/stripe-webhook/index.ts` (line 8). The plan is read from subscription metadata set at checkout, which never changes. An upgrade to Business charges $99 and still delivers Starter; a downgrade keeps Business at $29.

17. **A failed webhook is never retried successfully** — `supabase/functions/stripe-webhook/index.ts` (lines 43-45). The event is marked as seen before it is processed. If processing fails once, Stripe's retry is skipped and a paying customer stays on Free.

18. **Workers can release inspections to clients** — `supabase/migrations/20261021094418_client_access.sql` (lines 148-150, 192-201). The manager check only fires when `status` is updated. A worker can set `released_at` directly, or insert an inspection with it already set.

19. **Saving a checklist can silently wipe it** — `src/lib/checklist.ts` (lines 23, 34). It deletes all items, then inserts, and checks neither result. A dropped connection or an over-long label leaves an empty checklist while the app says "Checklist saved".

20. **Photos overwrite each other** — `src/lib/photos.ts` (lines 10-15). The storage path is the file name with `upsert: true`. Two same-named photos on one inspection (camera uploads commonly share a default name) leave one file and two rows, and deleting one row removes the file for both.

21. **Site documents are public** — `supabase/migrations/20261030081547_contacts_and_documents.sql` (line 50), `src/lib/documents.ts`. The bucket is public, so plans, permits and contracts open for anyone holding the URL, including removed staff, indefinitely.

22. **Internal comments feed the client-facing AI summary** — `supabase/functions/summarize-inspection/index.ts` (lines 66, 78). "Team only" comments go into the prompt, so their content can surface in the summary the client reads.

One deployment check: `accept_invite` trusts the email in the login token, so "Confirm email" must be on in the production Supabase dashboard. `supabase/config.toml` only sets it for local use.

Items 1-9 are launch blockers.
