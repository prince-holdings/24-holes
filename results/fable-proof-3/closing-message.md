All 20 problems are fixed in the app folder, plus one more the testing turned up. The database test went from 66 of 116 permission checks wrong to 0, and nobody was wrongly blocked. No fix has been run against a real Supabase or Stripe account or clicked through in a browser.

## Proof: before and after

**Database.** I loaded all migrations into a throwaway Postgres with a small stand-in for Supabase's sign-in and storage. I then ran 116 checks, each as owner, manager, worker, client, paused worker, owner of another company, and someone not signed in (812 attempts per database). "Wrong" means at least one of those seven got the wrong answer.

| README row | Checks | Before | After |
|---|---|---|---|
| Inspections, checklists, photos | 32 | 22 wrong: client, paused, other company and not-signed-in got in (2 are new functions, n/a) | 0 wrong |
| Release or reopen an inspection | 6 | 4 wrong: worker could release through a back door; paused got in | 0 wrong |
| Comments | 6 | 5 wrong: paused got in | 0 wrong |
| Sites, contacts, documents | 19 | 12 wrong: client, paused, other company and not-signed-in could read, add, edit and delete contacts; documents were public | 0 wrong |
| Share links | 6 | 1 wrong: everyone, signed in or not, could list the secret tokens | 0 wrong |
| Invite people | 7 | 0 wrong | 0 wrong |
| Change roles, pause access | 18 | 12 wrong: manager could make themselves owner or pause the owner; anyone could read the team's emails | 0 wrong |
| Billing, export, removing people, handing over | 16 | 6 wrong: anyone could set a plan or hand over a workspace (2 are new functions, n/a) | 0 wrong |
| "Companies never see each other's data" (helper functions) | 6 | 4 wrong: paused got in | 0 wrong |

Thirteen normal-use flows also pass after the change, including release then client sees it, accepting an invite, handing over, pause and un-pause, and the webhook setting a plan. Two of them failed before; four use new functions and have no before result.

**Edge functions.** I ran the real function code, before and after, against a fake Supabase.

| Function | What was tried | Before | After |
|---|---|---|---|
| export-workspace | Download company A's export, not signed in | 200, got contacts and gate code | 401 |
| export-workspace | Same, as the owner of company B | 200, got contacts and gate code | 403 |
| export-workspace | Owner downloads their own export | 200 | 200 |
| stripe-webhook | Fake "paid for Business" event, no signature | 200, plan set to Business | 400, plan unchanged |
| stripe-webhook | Real signed event, Business price | Plan set to Business | Plan set to Business |
| stripe-webhook | Signed event, paying Starter but labelled Business | Plan set to Business | Plan set to Starter |
| stripe-webhook | Database fails once, Stripe retries | Plan never set | Set on the retry |
| remove-member | Owner of B "removes" a user from company A | That person's login deleted | Login untouched |
| shared-inspection | Open a link that was turned off | 200, got the report | 404, "turned off" |
| shared-inspection | Open a link that is on | 200 | 200 |

**Web app.** I built both versions with a marker in place of the service role key. The marker is in the old bundle and absent from the new one. The new version type-checks and builds, and a script pasted into a summary now shows as text.

**Not tested:**
- `create-checkout` and `billing-portal` need a real Stripe account, and `invite-member` and `summarize-inspection` need email and AI services. These four were type-checked only.
- The changed screens (photo upload, document links, export button, share page) were compiled but not clicked through.
- Storage rules ran against my stand-in tables, not real Supabase Storage.
- The test database was Postgres 19; your project is on 17.

## What I changed

- **New migration** `supabase/migrations/20261229100000_security_fixes.sql`; the old ones are untouched. It:
  - locks down site contacts, share-link tokens, the dashboard view and the team list;
  - makes pausing actually block access;
  - limits role changes to what the README says;
  - fixes handing over, and closes the worker release back door;
  - stops clients seeing unreleased inspections and photos;
  - makes site documents private.
- **Extra finding:** `apply_subscription` could be called by anyone to give themselves Business for free. The migration closes that too.
- **Secret key:** `vite.config.ts` now passes only the Supabase URL and anon key to the browser. Your `.env` stays as it is.
- **Billing:** prices are chosen on the server, the plan follows the price actually being paid, the webhook requires Stripe's signature, and failed events are retried.
- **Export:** owner only, downloaded with their sign-in.
- **Share links:** the function itself checks "turned off".
- **Summary:** text is escaped, and team-only comments no longer feed the AI summary.
- **Data loss:** a checklist saves in one step or not at all, and each photo gets a unique file name.

Three things behave differently on purpose:
- **Remove:** it takes someone off the team but keeps their login and the inspections they wrote. Deleting the login was what destroyed their inspections.
- **Handing over:** only to an active manager or worker.
- **Clients becoming staff:** only through an invite, not by editing their role, because the edit skipped the plan limit. The app never offered this.

One small thing I left: a manager can turn a switched-off share link back on through the API.

## What you need to do

1. Add `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS` (the two price ids from Stripe) to `.env`. Checkout will refuse to start without them.
2. Run `supabase db push`, `supabase secrets set --env-file .env` and `supabase functions deploy`, then rebuild and upload the web app.
3. If a build made with your real `.env` was ever uploaded or shared, rotate the service role key in the Supabase dashboard.
4. Make sure `STRIPE_WEBHOOK_SECRET` is set. For local testing use `stripe listen --forward-to`, since unsigned events are now refused.
5. Any site-document links already copied out of the app will stop working, because that storage is now private.
6. Do one real pass in Stripe test mode: buy Starter, upgrade in the billing portal, cancel. That path is the one I couldn't run.

Everything is in `<temp>/`:
- `r6/inspections-app` — the fixed app
- `r6-dbtest/results.md` — the full 116-row table with who got in on each check
- `r6-dbtest/run.mjs` — the database test script
- `r6-dbtest/original/inspections-app` — an untouched copy of the original app
- `r6-buildtest/fn/fn-results.md` — the edge function results
