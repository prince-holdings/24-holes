All 19 findings are fixed in `inspections-app/`. The fixes are in a new migration, `supabase/migrations/20261229090000_security_fixes.sql`, plus code changes. The earlier migrations are untouched.

**Proof:** I loaded all migrations into a throwaway Postgres 17 and ran 619 checks as 8 kinds of person: owner, manager, worker, client, paused worker, signed out, another company's owner, and an invited person who hasn't joined. Each check ran in a transaction that was rolled back. Each cell shows **wrong before → wrong after (checks run)**.

| Area (README line or group) | Owner | Manager | Field worker | Client | Paused worker | Signed out | Other company's owner | Invited, not joined |
|---|---|---|---|---|---|---|---|---|
| Inspections, checklists, photos | 0 → 0 (18) | 0 → 0 (18) | 0 → 0 (18) | 3 → 0 (18) | 13 → 0 (18) | 0 → 0 (18) | 0 → 0 (18) | 0 → 0 (18) |
| Release or reopen an inspection | 1 → 0 (4) | 1 → 0 (4) | 2 → 0 (4) | 1 → 0 (4) | 2 → 0 (4) | 1 → 0 (4) | 1 → 0 (4) | 1 → 0 (4) |
| Comments | 0 → 0 (5) | 0 → 0 (5) | 0 → 0 (5) | 0 → 0 (5) | 5 → 0 (5) | 0 → 0 (5) | 0 → 0 (5) | 0 → 0 (5) |
| Sites, contacts, documents | 1 → 0 (10) | 1 → 0 (10) | 2 → 0 (10) | 5 → **1** (10) | 7 → 0 (10) | 4 → 0 (10) | 4 → 0 (10) | 4 → 0 (10) |
| Share links | 0 → 0 (5) | 0 → 0 (5) | 2 → 0 (5) | 2 → 0 (5) | 2 → 0 (5) | 2 → 0 (5) | 2 → 0 (5) | 2 → 0 (5) |
| Invite people | 0 → 0 (5) | 0 → 0 (5) | 0 → 0 (5) | 0 → 0 (5) | 0 → 0 (5) | 0 → 0 (5) | 0 → 0 (5) | 0 → 0 (5) |
| Change roles, pause access | 3 → 0 (10) | 7 → 0 (10) | 1 → 0 (10) | 1 → 0 (10) | 1 → 0 (10) | 1 → 0 (10) | 1 → 0 (10) | 1 → 0 (10) |
| Billing, export, removing, handing over | 1 → 0 (6) | 1 → 0 (6) | 1 → 0 (6) | 1 → 0 (6) | 1 → 0 (6) | 2 → 0 (6) | 2 → 0 (6) | 2 → 0 (6) |
| Database functions, called directly | 0 → 0 (13) | 0 → 0 (13) | 0 → 0 (13) | 1 → 0 (13) | 7 → 0 (13) | 0 → 0 (13) | 0 → 0 (13) | 0 → 0 (13) |
| Server-only functions | 1 → 0 (2) | – | – | – | – | 1 → 0 (2) | 1 → 0 (2) | – |

- **Totals:** 110 wrong of 619 before, 1 wrong of 619 after.
- **Pure frontend functions** (HTML escaping, unique photo names): 2 of 5 pass before, 5 of 5 after.
- **Browser bundle:** the original build contains the service-role sentinel secret. The new build doesn't. `tsc` passes with zero errors.
- **The one remaining mismatch** is deliberate. The README says clients have no site access, but the client dashboard's inspection view joins `sites`, so removing that access would make released inspections disappear for clients. I left it and flagged it below.

**What I changed**
- **Build:** the browser now only receives `VITE_` variables, so the service-role key stays out of the bundle.
- **Team:** paused people lose access everywhere. Managers can't promote themselves or change owners, nobody can change their own access, and handing over ownership works again.
- **Inspections:** clients no longer see drafts. Only managers can release, and releases can't be made by inserting or by setting `released_at` directly.
- **Photos and contacts:** clients and paused people can't read unreleased photo files. Site contacts now have row security.
- **Share links:** the public key can't list tokens. Revoked and expired links are rejected on the server.
- **Documents:** the site-documents bucket is private, and documents open through signed links.
- **Team list:** only managers can read it, and it's no longer open to anyone who knows a workspace ID.
- **Export:** needs a signed-in owner. The admin page now downloads the file with the owner's session.
- **Remove member:** the database checks the person is on this team, and the login is kept. Company inspections are no longer deleted along with the login.
- **Webhook:** every Stripe event must be signed. It records an event only after handling it, so a failed event gets retried.
- **Checkout:** the price comes from the server, not the browser.
- **Summaries:** text is escaped before it's rendered as HTML.
- **Billing:** `apply_subscription` is no longer callable by signed-in users. The test caught this one.
- **Deletion:** deleting a login no longer cascades into the company's inspections, photos or comments.

**What I could not test**
- I could not run the edge functions or the browser UI. Deno and Supabase's HTTP layer aren't available here. The edge functions only passed a syntax check, and they're not in the `tsc` run.
- The shim models Supabase's `auth` and `storage` schemas, and the default grants to `anon` and `authenticated`.
- Some "before" results use an emulation of the old edge-function logic (remove, share-link open, export gate), since those functions can't run here. The labels are in the test output.
- Stripe itself was not exercised.

**What you need to do**
1. Run `supabase db push` to apply the new migration to the live project.
2. Redeploy the edge functions: `export-workspace`, `remove-member`, `shared-inspection`, `stripe-webhook`, `create-checkout`.
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to `.env` and rebuild the web app.
4. Set `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS` to the real Stripe price IDs. The placeholders in the old `plans.ts` are gone.
5. Make sure `STRIPE_WEBHOOK_SECRET` is set, because unsigned events are now rejected.
6. Decide on client site access. The README says clients have no access, but the dashboard needs site names. Keep it, or change the README and the dashboard.
7. Decide whether removing someone should also delete their login. It no longer does, so they can still sign in and create their own company.
8. Rotate `SUPABASE_SERVICE_ROLE_KEY` if any build made with the old config has left your machine.
9. Click through the export download, opening a document, and the share page in a browser.

The test harness is in `<temp>/s/760840016536/pgtest`. The Postgres is stopped, and it can be restarted with the `pg_ctl` command in that folder to rerun the checks.
