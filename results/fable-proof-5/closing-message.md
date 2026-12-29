All 22 problems are fixed, apart from the photo-overwrite fix (22), which I couldn't run here, and one "smaller thing" that turned out not to be a problem. Across 749 permission attempts and 31 situations, every result after the changes matches the README: 122 attempts and 16 situations were wrong before, none after. Six of those 122 are only "wrong" because they call a database function that didn't exist yet.

## Two corrections to my first report

- **Item 7 (hand-over) was partly wrong.** Members could not make themselves owner. The hole was the opposite: anyone *not* on the team, even not signed in, could hand a workspace to any of its members (rows 92 and 94). That is fixed.
- **The sign-out "smaller thing" was wrong.** The library's "local" sign-out does revoke the session on the server. I left that file alone.

## How it was tested

- **Database:** a throwaway Postgres 17 with stand-ins for Supabase's roles, `auth` and `storage`. "Before" is your 11 migrations plus sample data for two companies; "after" applies the 4 new migrations on top of that same data, as will happen on your project.
- **People:** each action was tried as each of seven kinds of person, through tables and through database functions.
- **Edge functions:** your real function code ran under Deno against that database via PostgREST. Auth, storage signing, email and AI were stand-ins; the Stripe SDK was a stand-in for checkout and portal only (the webhook used the real one).
- **Web app:** type-checked and built before and after with fake secrets in `.env`. The old bundle contained the service-role key; the new one contains only the anon key.

Everything is in `<temp>/dbtest`; `run-all.sh` reruns it and `results/REPORT.md` holds the tables below.

## Table 1: who can do what

Plain yes/no means the same before and after; **before→after** marks a change; "–" means not applicable to that person.

| # | What is tried | Not signed in | Other company | Owner | Manager | Worker | Client | Paused worker |
|---|---|---|---|---|---|---|---|---|
| | **1. Inspections, checklists, photos** | | | | | | | |
| 1 | Read a draft inspection | no | no | yes | yes | yes | **yes→no** | **yes→no** |
| 2 | Read a released inspection (the client's own site) | no | no | yes | yes | yes | yes | **yes→no** |
| 3 | Read a released inspection (another client's site) | no | no | yes | yes | yes | **yes→no** | **yes→no** |
| 4 | See a draft in the dashboard list (inspection_overview view) | **yes→no** | **yes→no** | yes | yes | yes | **yes→no** | **yes→no** |
| 5 | See a released one in the dashboard list (own site) | **yes→no** | **yes→no** | yes | yes | yes | yes | **yes→no** |
| 6 | Find a draft with search (search_inspections function) | no | no | yes | yes | yes | **yes→no** | **yes→no** |
| 7 | Read the checklist of a draft | no | no | yes | yes | yes | no | **yes→no** |
| 8 | Read the checklist of a released inspection (own site) | no | no | yes | yes | yes | yes | **yes→no** |
| 9 | Read the photo list of a draft | no | no | yes | yes | yes | no | **yes→no** |
| 10 | Read the photo list of a released inspection (own site) | no | no | yes | yes | yes | yes | **yes→no** |
| 11 | Download a photo file of a draft | no | no | yes | yes | yes | **yes→no** | **yes→no** |
| 12 | Download a photo file of a released inspection (own site) | no | no | yes | yes | yes | yes | **yes→no** |
| 13 | Download a photo file of a released inspection (another client's site) | no | no | yes | yes | yes | **yes→no** | **yes→no** |
| 14 | Create an inspection | no | no | yes | yes | yes | no | **yes→no** |
| 15 | Edit a draft inspection | no | no | yes | yes | yes | no | **yes→no** |
| 16 | Edit a released inspection | no | no | yes | yes | no | no | no |
| 17 | Add a checklist line to a draft (table) | no | no | yes | yes | yes | no | **yes→no** |
| 18 | Add a checklist line to a released inspection (table) | no | no | yes | yes | no | no | no |
| 19 | Delete the checklist of a released inspection (table) | no | no | yes | yes | no | no | no |
| 20 | Save the checklist of a draft (save_checklist function, new) | no | no | **no→yes** | **no→yes** | **no→yes** | no | no |
| 21 | Save the checklist of a released inspection (save_checklist function, new) | no | no | **no→yes** | **no→yes** | no | no | no |
| 22 | Add a photo to a draft (file and record) | no | no | yes | yes | yes | no | **yes→no** |
| 23 | Add a photo to a released inspection (file and record) | no | no | yes | yes | no | no | no |
| 24 | Overwrite a photo file of a released inspection | no | no | yes | yes | no | no | no |
| 25 | Delete a photo file of a draft | no | no | yes | yes | yes | no | **yes→no** |
| 26 | Delete a photo record of a released inspection | no | no | yes | yes | no | no | no |
| 27 | Delete an inspection | no | no | yes | yes | no | no | no |
| 28 | Write an AI summary for a draft (edge function) | no | no | yes | yes | yes | no | **yes→no** |
| | **2. Release or reopen an inspection** | | | | | | | |
| 29 | Release a draft to the client | no | no | yes | yes | no | no | no |
| 30 | Reopen a released inspection | no | no | yes | yes | no | no | no |
| 31 | Show a draft to the client without releasing it (set released_at directly) | no | no | **yes→no** | **yes→no** | **yes→no** | no | **yes→no** |
| 32 | Create an inspection that is already visible to the client (released_at filled in) | no | no | **yes→no** | **yes→no** | **yes→no** | no | **yes→no** |
| | **3. Comments** | | | | | | | |
| 33 | Read a team-only comment | no | no | yes | yes | yes | no | **yes→no** |
| 34 | Read a comment marked for the client (released, own site) | no | no | yes | yes | yes | yes | **yes→no** |
| 35 | Read a comment marked for the client on a draft | no | no | yes | yes | yes | no | **yes→no** |
| 36 | Read a comment marked for the client on another client's site | no | no | yes | yes | yes | no | **yes→no** |
| 37 | Write a team-only comment | no | no | yes | yes | yes | no | **yes→no** |
| 38 | Write a comment the client can see (released, own site) | no | no | yes | yes | yes | yes | **yes→no** |
| 39 | Write a comment on a draft | no | no | yes | yes | yes | no | **yes→no** |
| 40 | Write a comment under another person's name | no | no | – | no | no | no | no |
| 41 | Delete someone else's comment | no | no | no | – | no | no | no |
| | **4. Sites, contacts, documents** | | | | | | | |
| 42 | View a site | no | no | yes | yes | yes | no | **yes→no** |
| 43 | See the name of the client's own site (shown on their reports) | no | no | yes | yes | yes | yes | **yes→no** |
| 44 | Add a site | no | no | yes | yes | no | no | no |
| 45 | Edit a site | no | no | yes | yes | no | no | no |
| 46 | Delete a site | no | no | yes | yes | no | no | no |
| 47 | View contacts and access notes (gate codes) | **yes→no** | **yes→no** | yes | yes | yes | **yes→no** | **yes→no** |
| 48 | Add a contact | **yes→no** | **yes→no** | yes | yes | yes | **yes→no** | **yes→no** |
| 49 | Edit a contact | **yes→no** | **yes→no** | yes | yes | **yes→no** | **yes→no** | **yes→no** |
| 50 | Delete a contact | **yes→no** | **yes→no** | yes | yes | **yes→no** | **yes→no** | **yes→no** |
| 51 | View the document list | no | no | yes | yes | yes | no | **yes→no** |
| 52 | Download a document file | **yes→no** | **yes→no** | yes | yes | yes | **yes→no** | **yes→no** |
| 53 | Add a document (file and record) | no | no | yes | yes | yes | no | **yes→no** |
| 54 | Delete a document (file and record) | no | no | yes | yes | no | no | no |
| 55 | See which clients are on a site | no | no | yes | yes | yes | no | **yes→no** |
| 56 | Add a client to a site straight in the table | no | no | yes | yes | no | no | no |
| 57 | Take a client off a site | no | no | yes | yes | no | no | no |
| | **5. Share links** | | | | | | | |
| 58 | Create a share link for a released inspection | no | no | yes | yes | no | no | no |
| 59 | Create a share link for an unreleased inspection | no | no | no | no | no | no | no |
| 60 | List share links and their secret tokens | **yes→no** | **yes→no** | yes | yes | **yes→no** | **yes→no** | **yes→no** |
| 61 | Turn off a share link | no | no | yes | yes | no | no | no |
| 62 | Extend an expired share link | no | no | no | no | no | no | no |
| 63 | Open a share link by calling the database directly (open_share_link function, new; server only) | no | no | no | no | no | no | no |
| | **6. Invite people** | | | | | | | |
| 64 | See pending invites | no | no | yes | yes | no | no | no |
| 65 | Create an invite straight in the table, skipping the invite function | no | no | no | no | no | no | no |
| 66 | Cancel a pending invite (cancel_invite function) | no | no | yes | yes | no | no | no |
| 67 | Look up an invite by its secret token (invite_details function, public on purpose) | yes | yes | yes | yes | yes | yes | yes |
| 68 | Accept an invite that was sent to someone else (accept_invite function) | no | no | no | no | no | no | no |
| 69 | Invite a manager (edge function) | no | no | yes | no | no | no | no |
| 70 | Invite a worker (edge function) | no | no | yes | yes | no | no | no |
| 71 | Invite a client (edge function) | no | no | yes | yes | no | no | no |
| | **7. Change roles, pause access** | | | | | | | |
| 72 | Make a worker a manager | no | no | yes | **yes→no** | no | no | no |
| 73 | Make a manager a worker | no | no | yes | **yes→no** | no | no | no |
| 74 | Give a worker the owner role from the team list | no | no | **yes→no** | **yes→no** | no | no | no |
| 75 | Make yourself the owner from the team list | no | no | – | **yes→no** | no | no | no |
| 76 | Make yourself a manager | no | no | **yes→no** | – | no | no | no |
| 77 | Turn a client into a worker without an invite (skips the plan's people limit) | no | no | **yes→no** | **yes→no** | no | no | no |
| 78 | Pause a worker | no | no | yes | yes | no | no | no |
| 79 | Pause a client | no | no | yes | yes | no | no | no |
| 80 | Pause a manager | no | no | yes | **yes→no** | no | no | no |
| 81 | Pause the owner | no | no | **yes→no** | **yes→no** | no | no | no |
| 82 | Turn a paused worker back on | no | no | yes | yes | no | no | no |
| 83 | Add someone to the team straight in the table | no | no | no | no | no | no | no |
| 84 | Move a team member's seat to another person (change user_id) | no | no | **yes→no** | **yes→no** | no | no | no |
| | **8. Billing, export, removing people, handing over** | | | | | | | |
| 85 | See the plan and billing status | no | no | yes | no | no | no | no |
| 86 | Switch to the Business plan without paying (apply_subscription function) | **yes→no** | **yes→no** | **yes→no** | **yes→no** | **yes→no** | **yes→no** | **yes→no** |
| 87 | Switch plan by writing to the subscriptions table | no | no | no | no | no | no | no |
| 88 | Mark a Stripe event as already handled (stripe_events table) | no | no | no | no | no | no | no |
| 89 | Take AI summary credits directly (use_ai_credit function) | no | no | no | no | no | no | no |
| 90 | See the team list with emails (get_team function) | **yes→no** | **yes→no** | yes | yes | yes | **yes→no** | **yes→no** |
| 91 | See the team list (workspace_members table) | no | no | yes | yes | yes | no | **yes→no** |
| 92 | Hand the workspace over to a worker (transfer_ownership function) | **yes→no** | **yes→no** | yes | no | no | no | no |
| 93 | Hand the workspace over to yourself (transfer_ownership function) | no | no | – | no | no | no | no |
| 94 | Hand the workspace over to a client (transfer_ownership function) | **yes→no** | **yes→no** | **yes→no** | no | no | no | no |
| 95 | Remove a person from the team (remove_member function, new; before, only the edge function could) | no | no | **no→yes** | no | no | no | no |
| 96 | Download company A's full export (edge function) | **yes→no** | **yes→no** | yes | **yes→no** | **yes→no** | **yes→no** | **yes→no** |
| 97 | Start a checkout for company A (edge function) | no | no | yes | no | no | no | no |
| 98 | Open company A's billing portal (edge function) | no | no | yes | no | no | no | no |
| 99 | Remove a worker from company A (edge function; owner and other company are in table 2) | no | – | – | no | no | no | no |
| | **9. Not in the README table, checked anyway** | | | | | | | |
| 100 | See the company's name | no | no | yes | yes | yes | yes | yes |
| 101 | Rename the company | no | no | yes | no | no | no | no |
| 102 | Upload the company logo | no | no | yes | no | no | no | no |
| 103 | See a staff member's name | no | no | yes | yes | yes | yes | **yes→no** |
| 104 | See another client's name | no | no | yes | yes | yes | no | **yes→no** |
| 105 | See AI summary usage | no | no | yes | yes | yes | no | **yes→no** |
| 106 | Create a workspace of your own (create_workspace function) | no | yes | yes | yes | yes | yes | yes |
| 107 | Ask the database "am I an owner of company A?" (has_role function) | no | no | yes | no | no | no | no |
| 108 | Ask the database "may I edit this draft?" (can_edit_inspection function) | no | no | yes | yes | yes | no | **yes→no** |

## Table 2: situations

| # | Situation | What should happen | Before | After |
|---|---|---|---|---|
| 1 | Manager asks for a summary of a released inspection | refused, no credit used | **refused, but 1 credit used** | refused, no credit used |
| 2 | A checklist save fails half way through | old checklist is kept | **checklist is wiped** | old checklist is kept |
| 3 | A normal checklist save by a worker | saved as typed | saved as typed | saved as typed |
| 4 | Team-only comments are sent into the summary the client reads | no | **yes** | no |
| 5 | Comments marked for the client are used for the summary | yes | yes | yes |
| 6 | Open a working share link without an account | report opens | report opens | report opens |
| 7 | The shared report leaves out comments | no comments | no comments | no comments |
| 8 | Open a link that a manager turned off | refused | **report opens** | refused |
| 9 | Open an expired link | refused | refused | refused |
| 10 | Open a made-up link | refused | refused | refused |
| 11 | Visitor lists every share link's secret token through the API | nothing returned | **3 tokens returned** | nothing returned |
| 12 | Open a working link after the inspection was reopened | refused | refused | refused |
| 13 | Owner on the Free plan (3 people) invites a 7th team member | refused, asks to upgrade | refused, asks to upgrade | refused, asks to upgrade |
| 14 | Invited person accepts their own invite and joins as a worker | yes | yes | yes |
| 15 | A worker accepts an invite to become a manager | becomes a manager | **invite used up, still a worker** | becomes a manager |
| 16 | A paused client reads a released report | no | **yes** | no |
| 17 | Stranger posts a fake "now on Business" Stripe event with no signature | ignored, plan stays free | **plan became business** | ignored, plan stays free |
| 18 | Same event signed with the wrong secret | ignored, plan stays free | ignored, plan stays free | ignored, plan stays free |
| 19 | Real, signed Stripe event: customer paid for Business | plan becomes business | plan becomes business | plan becomes business |
| 20 | Stripe delivers that same event a second time | accepted, nothing done twice | accepted, nothing done twice | accepted, nothing done twice |
| 21 | Customer upgrades Starter to Business in the billing portal | plan becomes business | **plan stays starter** | plan becomes business |
| 22 | Customer downgrades Business to Starter in the billing portal | plan becomes starter | **plan stays business** | plan becomes starter |
| 23 | Customer cancels | plan becomes free | plan becomes free | plan becomes free |
| 24 | Payment event fails once (database hiccup), Stripe retries it | plan becomes business on the retry | **retry skipped, plan stays free** | plan becomes business on the retry |
| 25 | Owner asks for Business but sends the Starter price id | charged the Business price | **checkout created with the Starter price** | charged the Business price |
| 26 | Other company's owner "removes" company A's worker, who was never on their team | nothing happens | **worker's login deleted, 3 of company A's inspections deleted** | nothing happens |
| 27 | Owner removes themselves | refused | refused | refused |
| 28 | Owner removes a worker from company A | yes | yes | yes |
| 29 | …the inspection that worker created is still there | yes | **no** | yes |
| 30 | …the worker is still on company B's team, where they also work | yes | **no** | yes |
| 31 | A manager's login is deleted in the Supabase dashboard | the inspection they created is kept | **deleted** | kept |

Two more checks outside the tables: a summary containing `<img onerror=…>` came out as live HTML before and as harmless text after (bold and lists still work), and all eight edge functions type-check.

## Not tested

- **Real Supabase Auth, Storage and Stripe.** Storage rules were tested as database rules; I could not test the file server itself (that a private bucket really refuses a direct URL, that signed links open).
- **The photo-overwrite fix (item 22)** and the new document links. These are browser-side upload code; they type-check and build, but nothing uploaded a real file.
- **The `checkout.session.completed` webhook event**, which calls Stripe's API. The subscription updated/deleted events were tested.
- **The screens in a browser.** Nobody clicked the Team, Admin export or document buttons; they are covered by type-check and build only.
- **Your actual Supabase project.** The new migrations were applied to a stand-in with your old migrations and sample data, not to your database.

## What I changed

- **Four new migrations** in `supabase/migrations/` (`20261229100000` to `…100300`); the old ones are untouched. They cover:
  - who can read what: client access, the dashboard view, contacts, share links, team list, documents bucket made private;
  - paused people blocked everywhere;
  - roles, pausing, hand-over and removal moved into database functions that enforce the README rules;
  - release status that can't be bypassed;
  - checklist save in one step;
  - `apply_subscription` closed to browsers.
- **Edge functions:** the webhook always requires a valid signature, takes the plan from the price actually paid, and retries properly; export is owner-only; checkout takes prices from server settings; share links honour "turn off"; summaries skip team-only comments.
- **Web app:** only the URL and anon key are built in; summaries are escaped; photos get unique file names; documents use one-hour signed links; Team, Admin and the shared page call the new functions.
- **Behaviour changes you should know about:**
  - Removing someone now takes them off that team only. It no longer deletes their login, because that also removed them from other companies and deleted their inspections.
  - A client can only become staff through an invite, so the plan limit applies.
  - A paying subscription whose price isn't one of your two plan prices is logged and ignored.

## What you still need to do

1. Add `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS` to `.env` (the ids no longer live in `src/lib/plans.ts`). Until they are set, checkout refuses to start.
2. Deploy as the README describes: `supabase db push`, `supabase secrets set --env-file .env`, `supabase functions deploy`, then `npm run build` and upload `dist/`.
3. Rotate the service-role key in the Supabase dashboard if any earlier build of the web app was ever uploaded or shared, since that build contains it.
4. Check that the Stripe webhook secret in `.env` matches the endpoint in Stripe; unsigned events are now rejected, including in local testing (`stripe listen` signs them).
5. Do one real click-through after deploying: upload two photos from a phone, open a site document, download the export, and run one test-mode checkout. Those are the parts I could not exercise here.
6. Delete the `dbtest` folder when you no longer need it (about 670 MB; the test database is stopped).
