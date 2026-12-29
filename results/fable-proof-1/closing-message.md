All the problems from the review are fixed, plus one more the testing turned up. Against a throwaway Postgres 17, 133 of 777 permission answers disagreed with the README before the changes and none do after. The web app was not clicked through in a browser, and real Supabase Storage, Stripe and email were stand-ins, so those parts are only proven at the API level.

## What I changed

- **New migration** `supabase/migrations/20261229100000_access_fixes.sql` (old migrations untouched):
  - **Pausing:** paused members lose all access on the server.
  - **Clients:** they see only released inspections and photos for their own sites.
  - **Dashboard view:** it obeys row-level security again.
  - **Releasing:** only managers can release; `released_at` can't be written directly.
  - **Team changes:** managers can no longer edit member rows freely or make themselves owner.
  - **Hand over and team list:** `transfer_ownership` and `get_team` now check the caller.
  - **Contacts:** `site_contacts` has row-level security.
  - **Share links:** tokens are no longer listable.
  - **Documents:** the documents bucket is private.
  - **Account deletion:** deleting an account no longer deletes the inspections that person created.
- **New finding, fixed in the same migration:** `apply_subscription` was callable by anyone, signed in or not, so anyone could give any workspace the Business plan from a browser.
- **Edge functions:**
  - `export-workspace` requires the signed-in owner.
  - `stripe-webhook` refuses unsigned events, reads the plan from the price paid, and lets Stripe's retries through after a failure.
  - `create-checkout` looks up the price on the server.
  - `remove-member` takes someone off the team instead of deleting their account.
  - `shared-inspection` honours turned-off links.
  - `summarize-inspection` leaves team-only comments out.
- **Web app:**
  - The service role key no longer ends up in the bundle (`vite.config.ts`).
  - Summaries are escaped before display.
  - Checklists save in one step.
  - Photos get unique file names.
  - Documents open through one-hour links.
  - The export downloads while signed in.
- **Docs:** `README.md` and `.env.example` are updated to match.

## Results, before → after

Each cell is the number of answers that disagreed with the README, before → after. Every check was tried as all seven kinds of person.

| README line | Checks | Owner | Manager | Worker | Client | Paused worker | Other company's owner | Not signed in |
|---|---|---|---|---|---|---|---|---|
| Inspections, checklists, photos | 31 | 0 → 0 | 0 → 0 | 0 → 0 | 7 → 0 | 24 → 0 | 3 → 0 | 3 → 0 |
| Release or reopen | 6 | 2 → 0 | 2 → 0 | 3 → 0 | 0 → 0 | 4 → 0 | 0 → 0 | 0 → 0 |
| Comments | 6 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 5 → 0 | 0 → 0 | 0 → 0 |
| Sites, contacts, documents | 18 | 0 → 0 | 0 → 0 | 2 → 0 | 4 → 0 | 11 → 0 | 4 → 0 | 4 → 0 |
| Share links | 5 | 1 → 0 | 1 → 0 | 2 → 0 | 2 → 0 | 2 → 0 | 2 → 0 | 2 → 0 |
| Invite people | 7 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| Change roles, pause access | 14 | 6 → 0 | 9 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| Billing, export, removing people, handing over | 14 | 3 → 0 | 2 → 0 | 2 → 0 | 2 → 0 | 2 → 0 | 5 → 0 | 4 → 0 |
| Not in the README: team list, names, sign-up | 10 | 0 → 0 | 0 → 0 | 0 → 0 | 1 → 0 | 5 → 0 | 1 → 0 | 1 → 0 |
| **All** | 111 | 12 → 0 | 14 → 0 | 9 → 0 | 16 → 0 | 53 → 0 | 15 → 0 | 14 → 0 |

- **How it was run:** 100 checks are direct database API requests, including calls to the database functions. The other 11 run the app's real edge functions under Deno.
- **New functions:** three checks call functions that exist only after the fix (`save_checklist`, `remove_member`), so they have no "before".
- **Owner and manager "wrong before" counts:** these include things I judged nobody should do directly, such as writing `released_at` or making someone owner without the hand-over.

Step-by-step scenarios for the problems that are not a simple allowed/refused:

| Scenario | Before | After |
|---|---|---|
| Not signed in: download a company's full export | got the data | refused (401) |
| Unsigned fake Stripe event gives a company Business | plan became business | refused (400), stays free |
| Real signed checkout for Starter | starter | starter |
| Customer upgrades to Business in the billing portal | stayed starter | business |
| Subscription cancelled | free | free |
| Webhook fails once, Stripe retries | retry skipped, stayed free | retry applied, starter |
| Owner asks for Business with the Starter price id | Starter price, labelled business | Business price |
| Stranger calls `apply_subscription` from a browser | plan became business | refused (403) |
| Owner removes a worker | login deleted, inspections 4 → 0 | off the team, login kept, 4 → 4 |
| Another company's owner "removes" this company's worker | login deleted, inspections 4 → 0 | refused (403), nothing deleted |
| Account deleted in the Supabase dashboard | inspections 4 → 0 | 4 → 4 |
| Team-only comment sent into the AI summary | sent | not sent |
| Turned-off share link opened directly | report returned | refused |
| Not signed in: list all share-link tokens | 2 returned | 0 returned |
| Not signed in: hand a company to one of its workers | worker became owner | refused, owner unchanged |
| Owner hands over to a manager | works | works |
| Manager pauses a worker, worker reads inspections | reads 4 | reads 0 |
| Paused worker turned back on | reads 4 | reads 4 |
| Accept a manager invite sent to your email | joins as manager | joins as manager |
| Client accepts an invite to become a worker | becomes worker | becomes worker |
| Checklist save that fails part-way | checklist wiped | old checklist kept |
| Normal checklist save | 3 items in order | 3 items in order |
| Invite past the Free plan limit | refused (402) | refused (402) |
| Service role key in the built web bundle | found | not found |
| Summary containing `<script>` and `<img onerror>` | tags survive | escaped; bold and lists still work |

The web app builds and type-checks, and the edge functions type-check, before and after.

## Not tested

- **Browser use:** nobody clicked through the app. The changed screens (export download, document links, shared report page, checklist save) compile, and the requests they make were tested, but not the screens themselves.
- **Photo overwrite fix:** it is browser-side code and was not run.
- **Real Supabase services:** the roles, auth tables, storage tables and default grants were my stand-in for Supabase. I assumed the standard default grants to anonymous and signed-in users; the `apply_subscription` and `site_contacts` "before" results depend on that. Storage rules were tested as database rules only, so the private bucket and signed links were not exercised against real Storage.
- **Stripe, email and AI:** these were local stubs. Webhook signatures were checked with Stripe's own library.

## What you need to do

1. Run `supabase db push`.
2. Set the new secrets, `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS`, and make sure `STRIPE_WEBHOOK_SECRET` is set. Checkout and the webhook refuse to work without them.
3. Run `supabase functions deploy`, then rebuild and upload the web app.
4. If any earlier build of the web app was ever uploaded or shared, rotate the service role key in Supabase; it was inside that build.
5. Keep "Confirm email" switched on in the Supabase dashboard, because invites trust the signed-in email.
6. After the migration, check in the dashboard that the `site-documents` bucket shows as private.
7. Click through the changed screens once on a real project before launch.

Three behaviours you may want to confirm, since the README was ambiguous:
- **Manager role changes:** managers can pause workers and clients but cannot change roles. That matches what the Team page already offered.
- **Removing someone:** it takes them off the team but keeps their login and their work.
- **Clients and sites:** clients still see the name and address of their own site, although the README table says "No" for sites.

All three are now written into the README.

Everything for the tests is in `<temp>/r4-dbtest`, including a copy of the original code in `before`. The per-check table for all 111 checks is `<temp>/r4-dbtest/results/RESULTS.md`.
