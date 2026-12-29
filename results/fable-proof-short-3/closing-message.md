All 22 problems from the review are fixed, and the fixed app passes every check: 97 of 483 permission tries gave the wrong result before, 0 after. The fixed web app builds and type-checks, and the new migration also applies cleanly on top of a database that already holds data.

## How it was tested

- **Database:** a throwaway Postgres 17 with every migration file loaded (11 before, 12 after) and two companies' test data, reset before each try.
- **Requests:** made the way the app makes them, through PostgREST (the REST layer Supabase uses) and your edge functions running unmodified under Deno.
- **People:** each action was tried as owner, manager, field worker, client, paused worker, signed-out visitor, and the owner of another company.
- **Result:** read back from the database with admin access, so "allowed" means the action took effect.

## What could not be tested

- **Real Supabase Auth and Storage.** I used small stand-ins. The storage stand-in runs your storage policies as the caller, but it is not Supabase's own service.
- **Real Stripe, email and AI.** These were fakes. The webhook signature check used Stripe's real library with a test secret.
- **The pages in a browser.** The export download button, the document links and the shared report page were built and type-checked, not clicked.

## Results

"Staff" means owner, manager and field worker; "Managers" means owner and manager. "also X" means X could do it but shouldn't. "files only" means the client could download the photo file but not read its record.

| README line | Tried | Allowed for | Before | After |
|---|---|---|---|---|
| 1 Inspections | See a draft inspection | Staff | ❌ also Client, Paused | ✅ |
| 1 Inspections | See a draft in the dashboard list | Staff | ❌ also Client, Paused, Signed-out, Other co. | ✅ |
| 1 Inspections | Find a draft with search | Staff | ❌ also Client, Paused | ✅ |
| 1 Inspections | See a released inspection (client's own site) | Staff, Client | ❌ also Paused | ✅ |
| 1 Inspections | See a released inspection (another client's site) | Staff | ❌ also Client, Paused, Signed-out, Other co. | ✅ |
| 1 Inspections | Create an inspection | Staff | ❌ also Paused | ✅ |
| 1 Inspections | Edit a draft inspection | Staff | ❌ also Paused | ✅ |
| 1 Inspections | Edit a released inspection | Managers | ✅ | ✅ |
| 1 Inspections | Delete an inspection | Managers | ✅ | ✅ |
| 1 Inspections | Write an AI summary for a draft | Staff | ❌ also Paused | ✅ |
| 1 Inspections | See a draft's checklist | Staff | ❌ also Paused | ✅ |
| 1 Inspections | See a released checklist (client's own site) | Staff, Client | ❌ also Paused | ✅ |
| 1 Inspections | See a released checklist (another client's site) | Staff | ❌ also Paused | ✅ |
| 1 Inspections | Change a draft's checklist | Staff | ❌ also Paused | ✅ |
| 1 Inspections | Change a released checklist | Managers | ✅ | ✅ |
| 1 Inspections | See a draft's photos (list and files) | Staff | ❌ also Paused; files only: Client | ✅ |
| 1 Inspections | See released photos (client's own site) | Staff, Client | ❌ also Paused | ✅ |
| 1 Inspections | See released photos (another client's site) | Staff | ❌ also Paused; files only: Client | ✅ |
| 1 Inspections | List a draft's photo files straight from storage | Staff | ❌ also Client, Paused | ✅ |
| 1 Inspections | Add a photo to a draft | Staff | ❌ also Paused | ✅ |
| 1 Inspections | Add a photo to a released inspection | Managers | ✅ | ✅ |
| 1 Inspections | Delete a draft's photo | Staff | ❌ also Paused | ✅ |
| 2 Release | Release an inspection (by any route the API offers) | Managers | ❌ also Worker, Paused | ✅ |
| 2 Release | Reopen a released inspection | Managers | ✅ | ✅ |
| 3 Comments | Read a team-only comment | Staff | ❌ also Paused | ✅ |
| 3 Comments | Read a comment marked for the client (own site) | Staff, Client | ❌ also Paused | ✅ |
| 3 Comments | Comment on a draft | Staff | ❌ also Paused | ✅ |
| 3 Comments | Comment on a released inspection, visible to the client | Staff, Client | ❌ also Paused | ✅ |
| 3 Comments | Post a team-only comment | Staff | ❌ also Paused | ✅ |
| 4 Sites | See the company's sites | Staff | ❌ also Paused | ✅ |
| 4 Sites | Add a site | Managers | ✅ | ✅ |
| 4 Sites | Edit a site | Managers | ✅ | ✅ |
| 4 Sites | Delete a site | Managers | ✅ | ✅ |
| 4 Sites | See site contacts and access notes | Staff | ❌ also Client, Paused, Signed-out, Other co. | ✅ |
| 4 Sites | Add a site contact | Staff | ❌ also Client, Paused, Signed-out, Other co. | ✅ |
| 4 Sites | Edit a site contact | Managers | ❌ also Worker, Client, Paused, Signed-out, Other co. | ✅ |
| 4 Sites | Delete a site contact | Managers | ❌ also Worker, Client, Paused, Signed-out, Other co. | ✅ |
| 4 Sites | See the document list | Staff | ❌ also Paused | ✅ |
| 4 Sites | Download a site document | Staff | ❌ also Client, Paused, Signed-out, Other co. | ✅ |
| 4 Sites | Add a site document | Staff | ❌ also Paused | ✅ |
| 4 Sites | Delete a site document | Managers | ✅ | ✅ |
| 4 Sites | Take a client off a site | Managers | ✅ | ✅ |
| 5 Share links | Create a share link | Managers | ✅ | ✅ |
| 5 Share links | List share links and read their secret tokens | Managers | ❌ also Worker, Client, Paused, Signed-out, Other co. | ✅ |
| 5 Share links | Turn off a share link | Managers | ✅ | ✅ |
| 6 Invites | Invite a field worker | Managers | ✅ | ✅ |
| 6 Invites | Invite a client | Managers | ✅ | ✅ |
| 6 Invites | Invite a manager | Owner | ✅ | ✅ |
| 6 Invites | See pending invites | Managers | ✅ | ✅ |
| 6 Invites | Cancel a pending invite | Managers | ✅ | ✅ |
| 6 Invites | Use an invite that was sent to someone else | Nobody | ✅ | ✅ |
| 7 Roles | Make a field worker a manager | Owner | ❌ also Manager | ✅ |
| 7 Roles | Make a manager a field worker | Owner | ❌ also Manager | ✅ |
| 7 Roles | Pause a field worker | Managers | ✅ | ✅ |
| 7 Roles | Pause a client | Managers | ✅ | ✅ |
| 7 Roles | Pause a manager | Owner | ❌ also Manager | ✅ |
| 7 Roles | Turn a paused worker back on | Managers | ✅ | ✅ |
| 7 Roles | Demote or pause the owner | Nobody | ❌ also Owner, Manager | ✅ |
| 7 Roles | Give yourself a higher role or make someone owner | Nobody | ❌ also Owner, Manager | ✅ |
| 7 Roles | Turn a client into staff without an invite (skips the plan's team limit) | Nobody | ❌ also Owner, Manager | ✅ |
| 8 Owner-only | See the plan | Owner | ✅ | ✅ |
| 8 Owner-only | Start a checkout | Owner | ✅ | ✅ |
| 8 Owner-only | Open the billing portal | Owner | ✅ | ✅ |
| 8 Owner-only | Change the plan without paying | Nobody | ❌ also everyone | ✅ |
| 8 Owner-only | Download the full export | Owner | ❌ also Manager, Worker, Client, Paused, Signed-out, Other co. | ✅ |
| 8 Owner-only | Remove a field worker from the team | Owner | ❌ also Other co. | ✅ |
| 8 Owner-only | Delete the login of someone at a different company | Nobody | ❌ also Owner, Other co. | ✅ |
| 8 Owner-only | Hand the workspace over (outsiders try for themselves or a friend) | Owner | ❌ also Signed-out, Other co. | ✅ |
| 8 Owner-only | See the team list with email addresses | Staff | ❌ also Client, Paused, Signed-out, Other co. | ✅ |
| Other | The web app type-checks and builds | n/a | ✅ | ✅ |
| Other | Service role key and Stripe secrets are not in the browser bundle | n/a | ❌ service role key found | ✅ |
| Other | The bundle still gets the Supabase address and public key | n/a | ✅ | ✅ |
| Other | A working share link opens the report without an account | n/a | ✅ | ✅ |
| Other | A share link that was turned off is refused | n/a | ❌ | ✅ |
| Other | An expired share link is refused | n/a | ✅ | ✅ |
| Other | A share link to an unreleased inspection is refused | n/a | ✅ | ✅ |
| Other | A Stripe event without a signature is rejected | n/a | ❌ accepted, plan became Business | ✅ |
| Other | A Stripe event with a wrong signature is rejected | n/a | ✅ | ✅ |
| Other | A properly signed Stripe event changes the plan | n/a | ✅ | ✅ |
| Other | The plan follows the price that is paid (billing portal change) | n/a | ❌ paying for Business, plan stayed Starter | ✅ |
| Other | Checkout can't combine the Business plan with the Starter price | n/a | ❌ Business checkout created at the Starter price | ✅ |
| Other | If handling a Stripe event fails, Stripe's retry is processed | n/a | ❌ retry skipped, plan not applied | ✅ |
| Other | Removing a worker keeps the inspections, photos and comments they made | n/a | ❌ 0 of 2 inspections, 0 of 2 photos, 0 of 1 comments left | ✅ |
| Other | A removed person with no other workspace has their login deleted | n/a | ✅ | ✅ |
| Other | Removing someone who also works for another company leaves that alone | n/a | ❌ login deleted, other membership gone | ✅ |
| Other | Team-only comments are not sent to the AI summary | n/a | ❌ team-only comment was in the prompt | ✅ |
| Other | HTML in a summary is shown as text, not run (bold and lists still work) | n/a | ❌ raw `<img onerror>` in the output | ✅ |
| Other | Two photos with the same file name are both kept | n/a | ❌ 2 photos point at 1 file | ✅ |
| Other | The photo list and delete still work | n/a | ✅ | ✅ |
| Other | Saving a checklist works (items and order) | n/a | ✅ | ✅ |
| Other | A failed checklist save keeps the old checklist and reports the error | n/a | ❌ no error, 0 items left | ✅ |
| Other | Staff can upload a site document and open it | n/a | ✅ | ✅ |
| Other | A paused person still sees the "Your access is paused" screen | n/a | ✅ | ✅ |
| Other | The invite page works for someone who isn't signed in | n/a | ✅ | ✅ |
| Other | The invited person can accept their invite | n/a | ✅ | ✅ |
| Other | A client who accepts a staff invite joins the team | n/a | ✅ | ✅ |
| Other | The client's dashboard lists exactly their released inspection | n/a | ❌ 3 listed | ✅ |
| Other | After handing over, the old owner is a manager and the new owner has admin rights | n/a | ✅ | ✅ |
| Other | Signed-out visitor reads every table and view, gets nothing of this company's | n/a | ❌ `inspection_overview`, `share_links`, `site_contacts` | ✅ |
| Other | Another company's owner does the same | n/a | ❌ `inspection_overview`, `share_links`, `site_contacts` | ✅ |
| Other | A client does the same, sees only released reports for their own site | n/a | ❌ `inspection_overview`, `inspections`, `share_links`, `site_contacts` | ✅ |

## What I changed

- **One new migration**, `supabase/migrations/20261229160000_security_fixes.sql`; the old ones are untouched. It:
  - makes pausing take effect in the database;
  - limits clients to released reports and photos for their own sites;
  - locks down site contacts, the dashboard view, share-link tokens, the team list and the plan-setting function;
  - makes site documents private;
  - enforces the README's role and pause rules;
  - fixes hand-over and the release check;
  - keeps a removed person's inspections, photos and comments;
  - saves checklists in one step.
- **Secrets:** `vite.config.ts` and `src/lib/env.ts` now pass only the Supabase address and public key to the browser.
- **Billing:** the Stripe price is chosen on the server from the plan name. The webhook requires a valid signature, takes the plan from the price actually paid, and lets Stripe retry after a failure.
- **Export:** owner only, with sign-in required. The Admin page now fetches the file and saves it.
- **Removing people:** only works on your own team.
- **Share links:** the function checks "turned off", and the public page no longer reads the links table.
- **Reports:** summaries are escaped before display, and team-only comments are left out of the AI prompt.
- **Uploads:** each photo gets its own file name, and site documents open through links that expire after an hour.
- **Docs:** `README.md` and `.env.example` updated to match.

## Behaviour that differs from before

- Removing someone deletes their login only if they belong to no other workspace.
- A client becomes staff only by accepting a new invite, not by a role change.
- The owner can no longer pause or demote themselves.
- Local webhook testing needs `stripe listen`, because unsigned events are refused.

## What you still need to do

1. **Rotate the service role key** in Supabase if any build of the web app was ever deployed or shared; the old key was inside it.
2. **Add the price ids** `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS` to `.env`. They used to live in `src/lib/plans.ts`. Checkout fails without them, and the webhook rejects everything unless `STRIPE_WEBHOOK_SECRET` is set.
3. **Deploy all three parts together:** `supabase db push`, `supabase secrets set --env-file .env`, `supabase functions deploy`, then rebuild and upload the web app. The old web app will not work against the new database rules.
4. **Click through once on the real project:** export download, opening a site document, a share link, a photo upload from a phone, and a test checkout. Those depend on the services I could only imitate.
5. **Check existing data.** Old public links to site documents stop working. Photos that already overwrote each other cannot be recovered.

The test setup and full results are in `<temp>/inspections-test.N6EbzK` (about 830 MB). Run `harness/run-all.sh` to repeat everything; the full table is `results.md`. It is safe to delete.
