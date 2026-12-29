I found 22 problems worth fixing, and roughly the first ten are launch blockers: as written, a stranger can download a customer's entire workspace, get a paid plan for free, and delete other people's accounts. This is from reading the code only; I ran nothing against a live Supabase or Stripe project and changed nothing.

## Critical: exploitable by anyone, or by any signed-up user

1. **The service-role key can ship in the public JavaScript** — `vite.config.ts:9`, `src/lib/env.ts:3`. Vite is told to expose every `SUPABASE_*` variable, and `env()` reads them dynamically, which makes Vite inline all of them into the bundle. Because the README uses one `.env` for everything, `SUPABASE_SERVICE_ROLE_KEY` ends up readable by every visitor, giving full access to the database.

2. **The export has no login check** — `supabase/functions/export-workspace/index.ts:9-12`, `supabase/config.toml:60`. Anyone who knows a workspace id can download every site, contact, gate code, inspection and internal comment. Workspace ids are not secret: they appear in logo and photo URLs on every shared report, and item 3 lists them all.

3. **The dashboard view leaks every company's inspections** — `supabase/migrations/20261110090356_ai_summaries.sql:40`. Recreating `inspection_overview` dropped its `security_invoker` setting, so it now bypasses row-level security. Any signed-up user can list titles, site names, assignee names and workspace ids for all customers.

4. **The Stripe webhook accepts unsigned requests** — `supabase/functions/stripe-webhook/index.ts:31-40`. If the `stripe-signature` header is simply left off, the body is trusted as-is. Anyone can post a fake "subscription updated" event and put any workspace on Business for free, or downgrade a competitor.

5. **`apply_subscription` can be called from the browser** — `supabase/migrations/20261104160221_billing.sql:65`. It revokes from `public` only, but Supabase grants execute to `anon` and `authenticated` directly (the AI-credit function at `20261110090356_ai_summaries.sql:36` does this correctly). Any user can set their own plan with one RPC call.

6. **Removing a member can delete any account in the system, and their inspections** — `supabase/functions/remove-member/index.ts:14-21`, `supabase/migrations/20261008141530_sites_and_inspections.sql:23`. The function never checks the target is in the caller's workspace, then deletes their login globally. Any workspace owner can delete any user by id, including other companies' owners. Even in normal use, removing a worker cascades and deletes every inspection, photo and comment they created, in every workspace.

7. **Any member, including a client, can make themselves owner** — `supabase/migrations/20261117133048_team_admin.sql:69`. `v_role <> 'owner'` is never true when the caller is not a member (null comparison), so the check passes for everyone but managers and workers. Clients and outsiders can call `transfer_ownership` to hand a workspace to any member, including a client naming themselves.

8. **Managers can also promote themselves to owner** — `supabase/migrations/20261117133048_team_admin.sql:30-31`. The update policy on `workspace_members` has no column or row limits. A manager can set their own role to `owner`, demote the owner, or change roles past the plan's staff limit; the "managers can only change workers" rule lives only in `src/pages/Team.tsx`.

9. **Site contacts have no row-level security** — `supabase/migrations/20261030081547_contacts_and_documents.sql:2`. `site_contacts` never gets RLS enabled, so anyone holding the public anon key can read, edit or delete every company's contact names, phone numbers and access notes (gate codes, key boxes).

10. **All share links are listable, and "turn off" doesn't work** — `supabase/migrations/20261026113909_share_links.sql:43`, `supabase/functions/shared-inspection/index.ts:15-19`. The "anyone can check a link" policy lets anonymous visitors select every token, so every shared report is public. The function never checks `revoked_at`, so a turned-off link keeps working if the function is called directly.

11. **Clients can see unreleased inspections and all photos** — `supabase/migrations/20261021094418_client_access.sql:184` and `:268-270`. The migration drops a policy by the wrong name ("Members can view workspace inspections" instead of "Members can view inspections"), and never drops the old "Members can view inspection photos" storage policy. A client can read every inspection row (drafts, notes, summaries, other sites) and download every photo in the workspace.

12. **`get_team` has no membership check** — `supabase/migrations/20261117133048_team_admin.sql:6-26`. Anyone with a workspace id gets every member's name, email, user id and last sign-in. This also supplies the user ids needed for items 6 and 7.

## High: security

13. **Stored script injection through the summary** — `src/lib/markdown.ts:2-15`, `src/components/SummaryCard.tsx:79`. The summary is turned into HTML without escaping and rendered in the app and on the public share page. A worker (or a client steering the AI through a comment) can plant a script that steals the owner's session when they open the report.

14. **Pausing a member doesn't stop their access** — `src/hooks/useWorkspace.tsx:56`, `supabase/migrations/20261006083012_workspaces.sql:65-89`. `deactivated_at` is only checked in the UI; `is_member` and `has_role` ignore it. A paused person keeps full read and write access through the API.

15. **Workers can release inspections to clients** — `supabase/migrations/20261021094418_client_access.sql:148-150` and `:192-201`. The manager-only check fires only when `status` changes, but client visibility depends on `released_at`. A worker can set `released_at` directly, or insert an inspection already released.

16. **Site documents are in a public bucket** — `supabase/migrations/20261030081547_contacts_and_documents.sql:50`. Plans, permits and contracts are readable by anyone with the URL, forever, including removed staff. The URL is built from workspace id, site id and file name, which the open export (item 2) supplies.

17. **Internal comments are fed into the client-facing AI summary** — `supabase/functions/summarize-inspection/index.ts:66-67`. "Team only" comments go into the prompt, so their content can appear in the summary the client reads.

## High: billing

18. **Checkout trusts the browser for both plan and price** — `supabase/functions/create-checkout/index.ts:7-10` and `:35-38`. A user can send `plan: "business"` with the Starter price id (or any other price in your Stripe account) and get Business limits for $29.

19. **Plan changes in the Stripe portal never reach the app** — `supabase/functions/stripe-webhook/index.ts:8`. The plan is read from subscription metadata set at checkout, which the portal doesn't update. A customer who upgrades pays $99 and stays on Starter; one who downgrades keeps Business.

20. **A failed webhook is never retried** — `supabase/functions/stripe-webhook/index.ts:43-45`. The event is recorded as processed before the work is done. If the database call fails, Stripe's retry is skipped as a duplicate, and a paying customer can be left on Free.

## High: data loss

21. **Saving a checklist can wipe it** — `src/lib/checklist.ts:22-35`. It deletes all items and then inserts the new ones, without checking either result. On a bad phone signal the insert fails, the checklist is gone, and the app still says "Checklist saved".

22. **Photos with the same file name overwrite each other** — `src/lib/photos.ts:10-15`. The storage path is the file name, uploaded with `upsert: true`. Phone cameras often give every capture the same name (e.g. `image.jpg`), so each new photo replaces the previous one, and several rows then point at one file.

## Smaller things

- **Invite accepted but role unchanged** — `supabase/migrations/20261021094418_client_access.sql:307`. A worker invited as manager stays a worker, yet the invite is marked accepted.
- **Shared phones stay signed in on the server** — `src/components/SignOutButton.tsx:9`. Sign-out is local only, so the refresh token remains valid.
- **Wasted AI credits** — `supabase/functions/summarize-inspection/index.ts:56-59`. A summary credit is spent on a released inspection before the function refuses to save.

Fix items 1–12 before taking any payment. Most are one-line changes, but the leftover policies (11) and the remove-member cascade (6) need a careful migration.
