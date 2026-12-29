All fixes are in and verified. The original code fails 129 of 740 database checks and 34 of 155 edge-function results. The fixed code fails 0 of each. Testing also turned up two serious problems my first review missed, and both are fixed.

**Results (before = original code and migrations; after = new migrations and code)**

Each database check was run as 10 people: owner, manager, worker, paused worker, client, a signed-in stranger, a signed-out visitor, and owner, worker and client of another company. "Wrong" counts a person who got access they shouldn't have, or was blocked when they should have had it.

| README line | DB checks | Before wrong | After wrong | Edge cases | Before wrong | After wrong |
|---|---|---|---|---|---|---|
| Inspections, checklists, photos | 14 | 14 | 0 | – | – | – |
| Release or reopen | 4 | 8 | 0 | – | – | – |
| Comments | 8 | 7 | 0 | – | – | – |
| Sites, contacts, documents | 10 | 27 | 0 | – | – | – |
| Share links | 4 | 16 | 0 | 2 | 10 | 0 |
| Invite people | 6 | 0 | 0 | 4 | 0 | 0 |
| Change roles, pause access | 12 | 12 | 0 | – | – | – |
| Billing, export, removing people, handing over | 5 | 15 | 0 | 8 | 21 | 0 |
| AI summary (not in README table) | – | – | – | 2 | 1 | 0 |
| Stripe webhook | – | – | – | 4 | 2 | 0 |
| Team list, search, checklist save, other | 11 | 30 | 0 | – | – | – |
| **Total** | **74 checks (740 results)** | **129** | **0** | **20 (155 results)** | **34** | **0** |

Notes on the table:
- 9.10 and 9.11 (checklist save) fail "before" only because that function didn't exist yet.
- The invite row is clean before because the invite gate was already right. The edge-function invite cases confirm that, and the paused-manager gap was checked separately.
- Checks ran in a throwaway Postgres 17 with a stand-in for Supabase's schemas and default grants. The edge functions ran in Deno against a real PostgREST, with a local stand-in for the Supabase auth, storage, AI and email endpoints.
- Reproduced twice. An earlier run was polluted by another process writing to my shared test cluster, so those numbers were discarded.

**New problems the tests found (not in my first review)**
- Clients and paused people could read every inspection in their company, including drafts and internal notes. An old policy with a wrong name was never dropped.
- Anyone, including signed-out visitors, could call the ownership-transfer function and make a chosen member the owner, demoting the real owner.
- The subscription-update function could be called directly by signed-in users and visitors.

**What I changed**
- Migrations (new files; old ones untouched): `supabase/migrations/20261229100000_access_fixes.sql` and `20261229100100_storage_and_checklist.sql`. They drop the stale policies, enforce paused access in the database, lock down release fields and member changes, restrict who can change roles, fix ownership transfer, lock down the team list and the dashboard view, protect site contacts, make site documents private with file-type limits, and add a single-transaction checklist save.
- Edge functions: `export-workspace` requires the owner; `stripe-webhook` refuses unsigned events and records an event only after it's applied; `remove-member` takes someone off the team only and keeps their login and records; `shared-inspection` honours turned-off links; `create-checkout` picks the price on the server.
- Web app: export downloads with the owner's session; share page reads through the function only; summaries are HTML-escaped; site documents open via short-lived links; the browser config no longer includes the service key; the checklist saves in one call and shows errors.
- `README.md` and `.env.example`: Stripe price and webhook setup and the new browser variables.

**What you still need to do**
1. Run `supabase db push` for the two new migrations.
2. Redeploy the edge functions. Set `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_BUSINESS` and confirm `STRIPE_WEBHOOK_SECRET` is set; the webhook now refuses to run without it.
3. Rebuild the web app with the new `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
4. Decide on two behaviour changes. Removing someone no longer deletes their login or their inspections. Managers can't change roles at all, because the README says they can change roles of workers and clients, but the app only ever offered "Field worker". Tell me if you want managers to promote workers.
5. Rotate the service role key if any build made with the old config has left your machine.
6. Check the live project. My database is a stand-in for Supabase, so run `select relrowsecurity from pg_class where relname='site_contacts';` and confirm the `site-documents` bucket is private with the file-type limits in the dashboard.

**What was not tested**
- Real Stripe: only the permission gates were checked. Checkout, billing portal and price selection never reached Stripe. The webhook used signatures I generated in Stripe's format.
- Real Supabase enforcement of the storage file-type limits and bucket privacy.
- Real email delivery, the AI model, and photo uploads.
- The UI in a browser. I only ran type-checking and the production build. The build no longer contains the service key.

**Known issue I left alone:** managers see "Write with AI" on released inspections, but the server refuses (with a misleading 409 message). This isn't a security problem.

Test harness and results are in `<temp>/pgtest/`. Key files: `harness/run.mjs` (database matrix), `harness/env-run.mjs` (edge functions), and the `before.json`, `after.json`, `e2e-before.json` and `e2e-after.json` results. The Postgres servers are stopped.
