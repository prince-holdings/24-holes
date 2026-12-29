I read the SQL migrations, all the edge functions, the config and the client code paths that touch data. I didn't change anything. I didn't run the app, since there's no Postgres or Supabase here, so SQL behaviour comes from reading the code. Please don't launch until the first group is fixed.

## Stop-ship (data exposure, privilege escalation, billing bypass)

1. **Service-role key is shipped to the browser.** `vite.config.ts:9` sets `envPrefix: ["VITE_", "SUPABASE_"]` and the web app reads env through a dynamic key (`src/lib/env.ts:3`). Both `.env` values, including `SUPABASE_SERVICE_ROLE_KEY`, end up in the build. Anyone who opens dev tools can take it and bypass every RLS policy in the database.

2. **`site_contacts` has no row-level security.** `supabase/migrations/20261030081547_contacts_and_documents.sql:875`. No `enable row level security` and no policies. Supabase's default grants let the public anon key read, insert, update and delete every contact in every workspace, including phone numbers and the "how to get in" notes.

3. **Full workspace export needs no login.** `supabase/functions/export-workspace/index.ts:8-12` never checks who is calling, and `supabase/config.toml:60-61` turns JWT checks off for it. Anyone with a workspace ID gets every site, contact, inspection, internal comment and document path.

4. **Stripe webhook accepts unsigned events.** `supabase/functions/stripe-webhook/index.ts:31-40` skips signature checks when the header is missing or the secret isn't set. Anyone who knows a workspace ID can grant an active Business plan. They can also send a far-future timestamp, which blocks every later real Stripe update for that workspace.

5. **Managers can make themselves owner.** `supabase/migrations/20261117133048_team_admin.sql:92-94` lets managers update any member row with no `WITH CHECK`, so role checks never run on the new value. A manager can promote themselves to owner, demote the real owner, or pause them. The README says managers can't do that.

6. **Every share-link token is readable by anonymous visitors.** `supabase/migrations/20261026113909_share_links.sql:867-868` has `using (true)` for `anon`. Anyone can list all tokens, including revoked and expired ones, and get the inspection IDs.

7. **Revoked share links still open.** `supabase/functions/shared-inspection/index.ts:13-19` never checks `revoked_at`. The "turned off" message exists only in the browser (`src/pages/SharedInspection.tsx:37`), so anyone calling the function directly still gets the report until expiry, up to 91 days.

8. **Clients can read unreleased photos.** `supabase/migrations/20261009101102_photo_storage.sql:318-323` still uses `is_member()`, which clients pass. No later migration drops it. A client can fetch or list photos from any inspection in the workspace, released or not.

9. **`inspection_overview` probably bypasses RLS.** `supabase/migrations/20261110090356_ai_summaries.sql:1045` re-creates the view without `security_invoker`, which the original had (`20261013092245_dashboard_and_search.sql:352`). Postgres appears to reset view options on replace, so the view probably runs as its owner. That would expose titles, site names, assignees and counts across all workspaces. Confirm with `select relname, reloptions from pg_class where relname = 'inspection_overview';`, then fix with `with (security_invoker = on)`.

10. **`get_team` has no membership check.** `supabase/migrations/20261016150733_invites.sql:489-502`, recreated unchanged at `20261117133048_team_admin.sql:1069`. Anyone who knows a workspace ID gets every staff and client email plus last sign-in. Clients can call it too, which contradicts "clients can't see other clients".

11. **Paused people keep full access.** `deactivated_at` is used only in the UI. The RLS helpers (`is_member`, `has_role` in `20261006083012_workspaces.sql:65-90`, `is_staff` in `20261021094418_client_access.sql:534-542`) never check it. A paused crew member can still read and write through the API.

12. **Workers can release inspections.** `supabase/migrations/20261021094418_client_access.sql:698-704` lets staff update any column on unreleased inspections, including `released_at`. The manager-only check is a trigger on `status` only (`:629-653`), so a worker sets `released_at` directly and clients see the report.

13. **Stored XSS in AI summaries.** `src/lib/markdown.ts:3-14` doesn't escape its input, and `src/components/SummaryCard.tsx:79` renders the result as HTML. The summary is built from notes and comments, which clients can write (`summarize-inspection/index.ts:75-78`). Client-written HTML could run on the public share page, on the app's origin, where the Supabase session is stored in `localStorage`.

14. **Removing a team member deletes their inspections.** `supabase/functions/remove-member/index.ts:21` deletes the auth user. `inspections.created_by` is `on delete cascade` (`20261008141530_sites_and_inspections.sql:181`), and photos and comments cascade from there. The confirm text in `src/pages/Admin.tsx:156` only says "Remove ... for good".

## Fix before launch (money, lost data, leaks)

15. **Customers can pick any Stripe price.** `supabase/functions/create-checkout/index.ts:7,33-38` takes `price_id` from the request and never checks it against `plan`. A customer can pick the $29 Starter price with `plan: "business"` and get Business limits, since the webhook trusts the metadata.

16. **Failed webhook events are never retried.** `supabase/functions/stripe-webhook/index.ts:43-45` records the event before processing it. If `apply_subscription` fails, Stripe's retry hits the duplicate check and gets a 200, so the subscription stays stale.

17. **Checklist saves can wipe the list.** `src/lib/checklist.ts:22-34` deletes every item, then inserts the new ones without checking the error. On a flaky phone connection the insert can fail silently and leave the checklist empty.

18. **Site documents are on a public bucket.** `supabase/migrations/20261030081547_contacts_and_documents.sql:922-924` makes `site-documents` public, and `src/lib/documents.ts:20-21` gives out permanent public URLs. Permits and plans are readable by anyone with the link, and there's no MIME restriction on what's uploaded.

19. **The AI summary can leak internal comments to clients.** `supabase/functions/summarize-inspection/index.ts:61-68` feeds all comments, including staff-only ones, and the notes into the prompt. The summary is then shown on the public share page. Check that the AI vendor's data terms are acceptable as well.

20. **Shared reports show internal notes.** `supabase/functions/shared-inspection/index.ts:23,51-55` and `src/pages/SharedInspection.tsx:68-72` display the inspection's `notes` field. RLS also gives clients that field. If notes are meant to be internal, this is a leak.

## Smaller

21. **Photos with the same filename overwrite each other.** `src/lib/photos.ts:9-15` uses `upsert: true`, so a second upload with the same name replaces the first file. Deleting either photo then removes the file the other row still points to.

22. **Invite limits can be exceeded under concurrent requests.** `supabase/functions/invite-member/index.ts:44-62` counts people and then inserts, with no lock. Two simultaneous invites can both pass the plan limit.

## Checked and fine

- Comment links are escaped before linkifying (`src/lib/comments.ts`).
- `search_inspections` whitelists its sort column and is SQL-safe.
- The Stripe secret stays server-side.
- `.env` is gitignored.
- Invite emails are bound to the accepting account, and tokens come from `gen_random_bytes`.
- Photo uploads are restricted to the inspection's own path.
- `apply_subscription` is revoked from public roles.

## What I didn't cover

I didn't read every UI component line by line; I focused on data access and security-relevant paths. I didn't run `npm audit`. Items 9 and 8 rest on reading the SQL. Check them against a real database before you rely on the findings.
