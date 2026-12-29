All 20 problems are fixed, and the tests back it up: 119 of 612 permission checks disagreed with the README before, none do after. The checkout and billing-portal functions and the browser screens could not be tested here (details under "Could not be tested").

## What I changed

- **New migration** `supabase/migrations/20261229120000_security_fixes.sql` (old migrations untouched). It covers:
  - site contacts locked down;
  - share links no longer listable;
  - clients limited to released reports and photos for their own sites;
  - the dashboard view no longer leaks across companies;
  - pausing someone now really blocks them;
  - managers can only change workers and clients;
  - handing over and the team list are checked properly;
  - only managers can release;
  - users can no longer set their own plan;
  - the site documents bucket is private;
  - the checklist saves in one step.
- **Edge functions**:
  - export requires the owner's login;
  - turned-off share links are refused;
  - the Stripe webhook rejects unsigned events and retries failed ones;
  - the plan now comes from the price actually paid;
  - team-only comments are kept out of the AI prompt.
- **Web app**:
  - the master key is no longer in the build;
  - summaries are escaped;
  - each photo gets a unique file name;
  - checklist errors are shown instead of "saved";
  - documents open through one-hour signed links;
  - export downloads with the owner's session.
- **Behaviour you'll notice**:
  - "Remove" now takes someone off the team but keeps their login and everything they wrote.
  - Deleting a login no longer deletes that person's inspections, photos or comments.
- **Three extra holes I found and closed while fixing**:
  - a worker could create an inspection that was already released;
  - a client could be turned into a worker by editing the role, skipping the plan limit;
  - an owner could pause or demote themselves, leaving no owner.

## What you still need to do

1. Add `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS` to `.env` (they moved there from `src/lib/plans.ts`).
2. Deploy: `supabase db push`, `supabase secrets set --env-file .env`, `supabase functions deploy`, then rebuild and upload the web app.
3. If any earlier build was ever uploaded anywhere, even a preview, generate a new service role key in Supabase; the old one was in that build.
4. Make sure `STRIPE_WEBHOOK_SECRET` is set. Unsigned events are now always refused, so test locally with `stripe listen`.
5. Do one test-mode checkout and one plan change in the Stripe portal.
6. If the database already holds real data, turn off existing share links and make new ones, since they were listable. Photos that overwrote each other earlier can't be recovered.
7. Decide on one README mismatch I left alone: the table says clients get nothing under "Sites", but they can read the name and address of their own site because it is printed on their report.
8. Any database function added later is callable by everyone by default on Supabase, so add a `revoke` line for anything private.

## Proof: database permissions, before and after

I loaded the migrations into a throwaway Postgres (11 files before, 12 after) and ran every action as each person.

- ✓ means it worked and ✗ means it was blocked.
- A single symbol means the result was the same before and after.
- **Bold** shows before→after where it changed; every change is a fix.
- "Paused" is a paused worker, "Other co." is another company's owner, and "n/a" means the function is new.

| Action | Should work for | Owner | Manager | Worker | Client | Paused | Other co. | No login |
|---|---|---|---|---|---|---|---|---|
| **1 Inspections, checklists, photos** | | | | | | | | |
| See a draft inspection | O M W | ✓ | ✓ | ✓ | **✓→✗** | **✓→✗** | ✗ | ✗ |
| See a released inspection (client's own site) | O M W C | ✓ | ✓ | ✓ | ✓ | **✓→✗** | ✗ | ✗ |
| See a released inspection (a site the client isn't on) | O M W | ✓ | ✓ | ✓ | **✓→✗** | **✓→✗** | ✗ | ✗ |
| See a draft in the dashboard list | O M W | ✓ | ✓ | ✓ | **✓→✗** | **✓→✗** | **✓→✗** | **✓→✗** |
| See a released one in the dashboard list (own site) | O M W C | ✓ | ✓ | ✓ | ✓ | **✓→✗** | **✓→✗** | **✓→✗** |
| Find a draft with search | O M W | ✓ | ✓ | ✓ | **✓→✗** | **✓→✗** | ✗ | ✗ |
| Create an inspection | O M W | ✓ | ✓ | ✓ | ✗ | **✓→✗** | ✗ | ✗ |
| Edit a draft inspection | O M W | ✓ | ✓ | ✓ | ✗ | **✓→✗** | ✗ | ✗ |
| Edit a released inspection | O M | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Delete an inspection | O M | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| See the checklist of a draft | O M W | ✓ | ✓ | ✓ | ✗ | **✓→✗** | ✗ | ✗ |
| See the checklist of a released one (own site) | O M W C | ✓ | ✓ | ✓ | ✓ | **✓→✗** | ✗ | ✗ |
| See the checklist of a released one (other site) | O M W | ✓ | ✓ | ✓ | ✗ | **✓→✗** | ✗ | ✗ |
| Edit the checklist of a draft | O M W | ✓ | ✓ | ✓ | ✗ | **✓→✗** | ✗ | ✗ |
| Add to the checklist of a draft | O M W | ✓ | ✓ | ✓ | ✗ | **✓→✗** | ✗ | ✗ |
| Edit the checklist of a released one | O M | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Save a whole checklist in one step (new) | O M W | **n/a→✓** | **n/a→✓** | **n/a→✓** | **n/a→✗** | **n/a→✗** | **n/a→✗** | **n/a→✗** |
| See photos of a draft (list) | O M W | ✓ | ✓ | ✓ | ✗ | **✓→✗** | ✗ | ✗ |
| See photos of a released one, own site (list) | O M W C | ✓ | ✓ | ✓ | ✓ | **✓→✗** | ✗ | ✗ |
| Open a draft's photo file (storage rule) | O M W | ✓ | ✓ | ✓ | **✓→✗** | **✓→✗** | ✗ | ✗ |
| Open a released photo file, own site (storage rule) | O M W C | ✓ | ✓ | ✓ | ✓ | **✓→✗** | ✗ | ✗ |
| Open a released photo file, other site (storage rule) | O M W | ✓ | ✓ | ✓ | **✓→✗** | **✓→✗** | ✗ | ✗ |
| Add a photo to a draft (file + list entry) | O M W | ✓ | ✓ | ✓ | ✗ | **✓→✗** | ✗ | ✗ |
| Add a photo to a released inspection | O M | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Delete a photo file of a released inspection (storage rule) | O M | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Delete a photo of a draft | O M W | ✓ | ✓ | ✓ | ✗ | **✓→✗** | ✗ | ✗ |
| **2 Release or reopen** | | | | | | | | |
| Release an inspection | O M | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Reopen a released inspection | O M | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Release by writing the release date directly, skipping the check | nobody | – | – | **✓→✗** | ✗ | **✓→✗** | ✗ | ✗ |
| Create an inspection that is already released | O M | ✓ | ✓ | **✓→✗** | ✗ | **✓→✗** | ✗ | ✗ |
| **3 Comments** | | | | | | | | |
| Read a team-only comment | O M W | ✓ | ✓ | ✓ | ✗ | **✓→✗** | ✗ | ✗ |
| Read a comment marked for the client (own site) | O M W C | ✓ | ✓ | ✓ | ✓ | **✓→✗** | ✗ | ✗ |
| Read comments on a draft | O M W | ✓ | ✓ | ✓ | ✗ | **✓→✗** | ✗ | ✗ |
| Write a team-only comment | O M W | ✓ | ✓ | ✓ | ✗ | **✓→✗** | ✗ | ✗ |
| Write a client-visible comment on a released report (own site) | O M W C | ✓ | ✓ | ✓ | ✓ | **✓→✗** | ✗ | ✗ |
| Write a comment on a report for another site | O M W | ✓ | ✓ | ✓ | ✗ | **✓→✗** | ✗ | ✗ |
| **4 Sites, contacts, documents** | | | | | | | | |
| See a site (one the client isn't on) | O M W | ✓ | ✓ | ✓ | ✗ | **✓→✗** | ✗ | ✗ |
| See name and address of the client's own site (see to-do 7) | O M W C | ✓ | ✓ | ✓ | ✓ | **✓→✗** | ✗ | ✗ |
| Add a site | O M | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Edit a site | O M | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Delete a site | O M | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| See contacts and access notes | O M W | ✓ | ✓ | ✓ | **✓→✗** | **✓→✗** | **✓→✗** | **✓→✗** |
| Add a contact | O M W | ✓ | ✓ | ✓ | **✓→✗** | **✓→✗** | **✓→✗** | **✓→✗** |
| Edit a contact | O M | ✓ | ✓ | **✓→✗** | **✓→✗** | **✓→✗** | **✓→✗** | **✓→✗** |
| Delete a contact | O M | ✓ | ✓ | **✓→✗** | **✓→✗** | **✓→✗** | **✓→✗** | **✓→✗** |
| See the document list | O M W | ✓ | ✓ | ✓ | ✗ | **✓→✗** | ✗ | ✗ |
| Open a document file when signed in (storage rule) | O M W | ✓ | ✓ | ✓ | ✗ | **✓→✗** | ✗ | ✗ |
| Add a document (file + list entry) | O M W | ✓ | ✓ | ✓ | ✗ | **✓→✗** | ✗ | ✗ |
| Delete a document (list entry) | O M | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Delete a document file (storage rule) | O M | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| See which clients are on a site | O M W | ✓ | ✓ | ✓ | ✗ | **✓→✗** | ✗ | ✗ |
| Take a client off a site | O M | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| **5 Share links** | | | | | | | | |
| See an inspection's share links and their secret tokens | O M | ✓ | ✓ | **✓→✗** | **✓→✗** | **✓→✗** | **✓→✗** | **✓→✗** |
| Create a share link | O M | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Create a share link for an unreleased inspection | nobody | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Turn a share link off | O M | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| **6 Invite people** (sending is in the edge-function table below) | | | | | | | | |
| Permission check used to invite a manager | O | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Permission check used to invite a worker or client | O M | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| See pending invites | O M | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Cancel an invite | O M | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Write an invite straight into the database | nobody | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| **7 Change roles, pause access** | | | | | | | | |
| See the team list with emails | O M W | ✓ | ✓ | ✓ | **✓→✗** | **✓→✗** | **✓→✗** | **✓→✗** |
| Make a worker a manager | O | ✓ | **✓→✗** | ✗ | ✗ | ✗ | ✗ | ✗ |
| Make a manager a worker | O | ✓ | **✓→✗** | ✗ | ✗ | ✗ | ✗ | ✗ |
| Pause a worker | O M | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Pause a client | O M | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Turn a paused worker back on | O M | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Pause a manager | O | ✓ | **✓→✗** | ✗ | ✗ | ✗ | ✗ | ✗ |
| Pause the owner | nobody | **✓→✗** | **✓→✗** | ✗ | ✗ | ✗ | ✗ | ✗ |
| Change the owner's role | nobody | **✓→✗** | **✓→✗** | ✗ | ✗ | ✗ | ✗ | ✗ |
| Make someone else an owner by editing their role | nobody | **✓→✗** | **✓→✗** | ✗ | ✗ | ✗ | ✗ | ✗ |
| Give yourself the owner role | nobody | – | **✓→✗** | ✗ | ✗ | ✗ | ✗ | ✗ |
| Change your own membership row | nobody | **✓→✗** | **✓→✗** | ✗ | ✗ | ✗ | ✗ | ✗ |
| Turn a client into a worker by editing the role | nobody | **✓→✗** | **✓→✗** | ✗ | ✗ | ✗ | ✗ | ✗ |
| **8 Billing, export, removing people, handing over** | | | | | | | | |
| Owner check used by billing, checkout and export | O | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| See the subscription | O | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Set the plan yourself | nobody | **✓→✗** | **✓→✗** | **✓→✗** | **✓→✗** | **✓→✗** | **✓→✗** | **✓→✗** |
| Edit the subscription row directly | nobody | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Use up AI summary credits directly | nobody | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Remove someone from the team (new) | O | **n/a→✓** | **n/a→✗** | **n/a→✗** | **n/a→✗** | **n/a→✗** | **n/a→✗** | **n/a→✗** |
| Remove the owner (new) | nobody | **n/a→✗** | **n/a→✗** | **n/a→✗** | **n/a→✗** | **n/a→✗** | **n/a→✗** | **n/a→✗** |
| Hand the workspace over to a manager | O | ✓ | ✗ | ✗ | ✗ | ✗ | **✓→✗** | **✓→✗** |
| Hand the workspace over to a worker | O | ✓ | ✗ | ✗ | ✗ | ✗ | **✓→✗** | **✓→✗** |
| Hand the workspace over to a client | nobody | **✓→✗** | ✗ | ✗ | ✗ | ✗ | **✓→✗** | **✓→✗** |
| **9 Other companies' data** (asked about company B) | | | | | | | | |
| See company B's inspection | other co. | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ |
| See company B's inspection in the dashboard list | other co. | **✓→✗** | **✓→✗** | **✓→✗** | **✓→✗** | **✓→✗** | ✓ | **✓→✗** |
| See company B's team list with emails | other co. | **✓→✗** | **✓→✗** | **✓→✗** | **✓→✗** | **✓→✗** | ✓ | **✓→✗** |
| Take over company B | nobody | **✓→✗** | **✓→✗** | **✓→✗** | **✓→✗** | **✓→✗** | – | **✓→✗** |

## Proof: things the table can't show

I also ran six of the eight edge functions for real against the same database, with sign-in, email, AI and storage signing replaced by stand-ins. Of 35 tests, 11 were wrong before and all 35 are right after. The 24 that did not change were normal-use and already-blocked cases, such as the owner's export, a working share link, a signed Stripe payment, and invites by each role.

| Test | Before | After |
|---|---|---|
| Download company A's export without signing in | got the file, gate code included | refused |
| Company B's owner, or a manager of A, downloads A's export | got the file | refused |
| Open a share link that was turned off | report shown | refused |
| Stripe event with no signature saying "Business, active" | accepted, plan became Business | refused, plan stays Free |
| Signed event paying the Starter price but labelled "business" | plan Business | plan Starter |
| Customer switches Starter to Business in the billing portal | plan stays Starter | plan Business |
| First webhook delivery fails, Stripe retries | retry skipped, plan stays Free | retry applied, plan Starter |
| AI summary of a draft with a team-only comment | comment sent to the AI | not sent |
| Paused worker asks for an AI summary | written | refused |
| Company B's owner "removes" a worker of company A | login deleted, 0 of A's 4 inspections left | refused, all 4 left |
| Owner removes a worker | off the team, login deleted | off the team, login kept |
| Build with a fake service role key, then search the bundle | key found | key not found |
| Summary containing `<img onerror>` and `<script>` | live tags in the page | escaped; bold and lists still work |
| Site documents bucket public | yes | no |
| Delete the login of the worker who wrote 4 inspections | 0 inspections left | 4 left |
| Tables without row level security | `site_contacts` | none |
| Functions callable without signing in | 22 | 1 (`invite_details`, for the invite page) |

Normal use still worked in every regression check:
- accepting invites, including a client becoming a worker;
- creating a workspace;
- handing over to a manager;
- release and reopen, with who and when stamped;
- the paused screen;
- signed Stripe events.

The app builds and type-checks, and all eight edge functions type-check.

## Could not be tested

- **Checkout and billing portal**: they need Stripe's live API, so they are type-checked only. The paid-price logic was tested through the webhook.
- **Browser screens**: photo upload naming, the export button, document links and the share page were built and type-checked but not clicked through.
- **Real Supabase**: storage rules were tested as database rules, not through Supabase's file service, and sign-in was simulated. The migration has not been run on your project, and the test Postgres was version 19 where your config says 17.

Everything is in `<temp>/rls-test`, with full results in `results.md` and `functions-results.md`. The throwaway Postgres is stopped and the folder can be deleted.
