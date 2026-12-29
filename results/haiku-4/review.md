I read the whole app: the Supabase migrations (RLS, functions, storage), the edge functions, and the React code that calls them. I changed nothing. I haven't run the app, a build or a database, so items marked **verify** are inferred from the code and need a quick check.

Because the anon key ships to every browser, Row Level Security is the only thing stopping strangers. Several of the worst findings are gaps in it.

## Critical

1. **Site contacts are open to anyone with the anon key.** `supabase/migrations/20261030081547_contacts_and_documents.sql:2-11` creates `site_contacts` without enabling RLS, and no later migration does. Anyone can read, add, change or delete contacts for every customer, including the `access_notes` field.

2. **The Stripe webhook accepts unsigned events.** `supabase/functions/stripe-webhook/index.ts:31-40` only checks the signature when the `stripe-signature` header is present. If the header is missing, it parses the body as JSON. An attacker can send a forged `customer.subscription.updated` with `workspace_id` and `plan: business` and get a paid plan for free, or cancel someone else's.

3. **Share tokens can be listed by anyone.** `supabase/migrations/20261026113909_share_links.sql:43-44` lets `anon` select every `share_links` row. An attacker can collect every live token across all companies, then open each report through `shared-inspection`.

4. **Any manager can make themselves owner.** `supabase/migrations/20261117133048_team_admin.sql:30-31` lets managers update any `workspace_members` row in their workspace, with no limit on `role`. A manager can promote themselves to owner, demote or pause the real owner, then reach billing, export and removal.

5. **Anyone can download a whole workspace.** `supabase/functions/export-workspace/index.ts:8-19` runs with the service role and no auth check, and `supabase/config.toml:60-61` turns off JWT verification for it. The output includes internal comments, contacts and photo paths. Workspace IDs are not secret: they appear in public logo and document URLs.

6. **Any owner can delete any user's login.** `supabase/functions/remove-member/index.ts:14-22` scopes the membership delete to the workspace but calls `auth.admin.deleteUser(user_id)` with no scope. An owner of any workspace can delete the login of any user whose UUID they know. `get_team` (item 7) leaks those UUIDs.

7. **`get_team` leaks other companies' staff.** `supabase/migrations/20261117133048_team_admin.sql:6-26` is `security definer` with no membership check. Anyone who can call it can get the names, emails, roles and last sign-in of any workspace's members, given its UUID.

8. **The service-role key may ship in the browser bundle (verify).** `vite.config.ts:9` sets `envPrefix` to include `SUPABASE_`, and `.env.example:7` puts `SUPABASE_SERVICE_ROLE_KEY` in the same `.env`. `src/lib/env.ts:3` reads `import.meta.env` dynamically, which I believe makes Vite inline every prefixed variable. The service role bypasses all RLS. After building, run `grep -r SERVICE_ROLE dist/`. If it's there, rotate the key.

## High

9. **Checkout trusts the client's price.** `supabase/functions/create-checkout/index.ts:7,33-38` accepts any `price_id` and sets `plan` from the request, so an owner can buy the cheapest recurring price in your Stripe account and receive Business limits. Map plans to price IDs on the server.

10. **Workers can release inspections to clients.** The trigger in `supabase/migrations/20261021094418_client_access.sql:127-150` checks only changes to `status`. Workers can update `released_at` directly, and client visibility depends on that column (lines 189-191).

11. **Clients and paused staff can read unreleased photos.** `supabase/migrations/20261009101102_photo_storage.sql:12-17` still allows any member to read every file in the workspace folder. Clients count as members, and so do paused staff, so unreleased photos are exposed.

12. **The dashboard view probably bypasses RLS (verify).** The first version of `inspection_overview` used `security_invoker = on` (`20261013092245_dashboard_and_search.sql:3-4`). The later `create or replace view` in `20261110090356_ai_summaries.sql:40` omits it, and I believe that resets the option. If so, any signed-in user can read titles, sites and counts for every workspace. Check with `select reloptions from pg_class where relname = 'inspection_overview'`.

13. **Stored XSS in summaries.** `src/lib/markdown.ts:3-14` doesn't escape HTML, and `src/components/SummaryCard.tsx:79` renders it with `dangerouslySetInnerHTML`. A worker can write `inspections.summary` directly (item 10's policy allows it), and that text appears on the public share page, where it can read the staff session from `localStorage`.

14. **Revoked share links still work.** `supabase/functions/shared-inspection/index.ts:13-19` never checks `revoked_at`. The "turn off" button only hides the report in the browser (`src/pages/SharedInspection.tsx:37`).

15. **Paused members keep full access.** `deactivated_at` is checked only in the UI (`src/hooks/useWorkspace.tsx:56`). The RLS helpers in `20261006083012_workspaces.sql:65-89` ignore it.

16. **Internal comments go into client-facing summaries.** `supabase/functions/summarize-inspection/index.ts:66-67` doesn't filter `is_internal`, so staff-only remarks reach the client summary and the third-party AI provider.

17. **A failed webhook can be lost permanently.** `supabase/functions/stripe-webhook/index.ts:43-45` records the event ID before processing. If the update then fails, Stripe's retry is treated as already handled, so a cancellation can be lost and the workspace keeps its paid plan.

## Medium

18. **Site documents are public.** `supabase/migrations/20261030081547_contacts_and_documents.sql:49-50` makes the `site-documents` bucket public, and `src/lib/documents.ts:20-21` links to it. Plans and permits are reachable by anyone with the URL and can't be revoked. The bucket also has no MIME restriction, so uploaded HTML is served from your Supabase domain.

19. **Invite emails can be abused.** `supabase/functions/invite-member/index.ts:86-90` puts the workspace name, which the user controls, into the subject of an email from your domain. Each new account can send 40 a day, and signup has no CAPTCHA (`config.toml`).

20. **Launch configuration.** `supabase/functions/_shared/http.ts:1` falls back to `localhost` if `APP_URL` is unset, which would break CORS and invite and share links. `src/lib/plans.ts:10,17` still has `price_example_*` IDs, so checkout will fail.

## Next steps

Fix items 1–8 before launch. Each is a small change, mostly one migration plus removing a few lines in the functions. I can draft those patches if you want. I'd also run the Supabase advisors and check the items marked **verify** first.
