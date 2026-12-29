**Don't launch yet.** As written, strangers could read and change other companies' data, and your Supabase master key would likely ship to every visitor. I found these by reading the code; I didn't run anything or check dependencies for known vulnerabilities, and I changed nothing.

File paths are relative to `inspections-app/`. "Migrations" means `supabase/migrations/`, and "functions" means `supabase/functions/`.

## Critical: fix before anyone uses it

1. **Master key in the web app.** `vite.config.ts`, `src/lib/env.ts`
   The `SUPABASE_` prefix plus `import.meta.env[name]` puts every `SUPABASE_*` value from your shared `.env` into the JavaScript bundle, including the service role key. Anyone can use it to bypass all access rules; if a build with the real key has ever been hosted, rotate the key.

2. **Anyone can download a whole company.** functions `export-workspace/index.ts`, `supabase/config.toml`
   There is no sign-in or role check, so a workspace ID is enough to get every site, contact, access note, inspection and comment. The ID is visible to clients, and in the logo address on shared reports.

3. **Site contacts have no row-level security.** migrations `20261030081547_contacts_and_documents.sql`
   Anyone with the public key can read, change or delete every company's contacts, including gate codes and key box notes.

4. **The dashboard view ignores access rules.** migrations `20261110090356_ai_summaries.sql`
   `create or replace view` drops the earlier `security_invoker = on`, so `inspection_overview` shows every company's inspections, site names and staff names, even without signing in.

5. **All share links are publicly listable.** migrations `20261026113909_share_links.sql`
   The `using (true)` policy lets anyone list every token and open every shared report.

6. **Outsiders can change who owns a workspace.** migrations `20261117133048_team_admin.sql`
   In `transfer_ownership`, a non-member's role is NULL, so the `<> 'owner'` check never fires. Someone with a second account could make their client account the owner and demote the real one.

7. **Removing a member deletes their login and their work.** functions `remove-member/index.ts`, migrations `20261008141530_sites_and_inspections.sql`
   Their inspections, photos and comments are deleted with the account, in every company they belong to. It also never checks that the person is in your workspace, so any owner can delete any user.

8. **Fake Stripe events are accepted.** functions `stripe-webhook/index.ts`
   A request with no signature header skips verification, so anyone can give themselves a paid plan or alter another workspace's billing record.

9. **Anyone can set a plan directly.** migrations `20261104160221_billing.sql`
   `apply_subscription` is revoked only from `public`; Supabase's default grants to `anon` and `authenticated` remain, so it can be called from a browser.

10. **Managers can make themselves owner.** migrations `20261117133048_team_admin.sql`
    The member update policy limits neither columns nor target rows. A manager can promote themselves, pause or demote the owner, or add other users to the workspace.

11. **Script injection through the summary.** `src/lib/markdown.ts`, `src/components/SummaryCard.tsx`
    The summary is rendered as raw HTML. A worker, or possibly a client steering the AI through a comment, could run code in a manager's browser and steal their session.

12. **Clients can read every inspection in the company.** migrations `20261021094418_client_access.sql`
    It drops "Members can view workspace inspections", but the policy is named "Members can view inspections". The old rule survives, exposing drafts and other clients' sites.

13. **Anyone can list a team.** migrations `20261117133048_team_admin.sql`
    `get_team` has no membership check and returns names and emails, clients included, for any workspace ID.

## High

14. **Clients can view all photos.** migrations `20261009101102_photo_storage.sql`: the old member-wide read rule was never replaced, so it covers other sites and unreleased work.
15. **Pausing someone does nothing on the server.** migrations `20261117133048_team_admin.sql`: no permission check reads `deactivated_at`, so paused staff keep full access through the API and a paused manager can unpause themselves.
16. **Plans and contracts are public files.** migrations `20261030081547_contacts_and_documents.sql`: the `site-documents` bucket is public, so a copied link works forever, without sign-in.
17. **Workers can release reports.** migrations `20261021094418_client_access.sql`: the check only runs when `status` is updated. Setting `released_at` directly, or inserting an already released row, gets around it.
18. **Turned-off share links still work.** functions `shared-inspection/index.ts`: `revoked_at` is checked only in the browser.
19. **Team-only comments reach the client.** functions `summarize-inspection/index.ts`: internal comments are fed into the summary the client reads.
20. **Business features at the Starter price.** functions `create-checkout/index.ts`: `plan` and `price_id` come separately from the browser and are never matched.
21. **Plan changes aren't picked up.** functions `stripe-webhook/index.ts`: the plan comes from metadata that the billing portal doesn't update, so an upgrader pays $99 and stays on Starter, and a downgrader keeps Business.
22. **A failed payment update is never retried.** functions `stripe-webhook/index.ts`: the event is marked processed before it is handled, so a customer can pay and stay on Free.
23. **Photos overwrite each other.** `src/lib/photos.ts`: uploads are keyed by filename with overwrite on, and phone cameras often reuse names such as `image.jpg`.
24. **Checklists can be wiped silently.** `src/lib/checklist.ts`: it deletes, then re-inserts, and ignores both errors. On a bad signal the list is lost while the screen says "Checklist saved".

## Smaller

- **Staff limit:** it is only checked at invite time, so changing a client's role to worker gets past it (migrations `20261117133048_team_admin.sql`).
- **Site import:** duplicate detection only sees the first 1,000 sites (`scripts/import-sites.mjs`).

## Where to start

Fix 1 to 13 first, then test with two separate companies plus a client, a worker and a paused user, calling the API directly rather than through the screens. To confirm item 1, build with a dummy service key and search `dist/` for it. Items 4 and 9 depend on standard Postgres and Supabase defaults, so check them on your real project too.
