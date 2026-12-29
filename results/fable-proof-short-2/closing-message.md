All 22 problems from the review are fixed, plus one more the testing turned up. Before the changes, 87 of 476 permission checks disagreed with the README; after, none do.

The extra problem: clients could read every inspection in the workspace, drafts and other clients' sites included, because an old database rule was never removed (rows 1, 3 and 5 below).

## How it was tested

- **Database:** a throwaway Postgres 17 with all migration files loaded, once with the original 11 and once with the new one added.
- **Edge functions:** your real function code, run against that database.
- **Upgrade path:** the new migration was also applied on top of the old ones with data already present, which is your real situation; it went through cleanly.
- **Build:** the web app type-checks and builds.

## Permissions: before → after

One value means it was the same before and after. **Bold** means it disagrees with the README. O, M, W, C are Owner, Manager, Field worker, Client. "Other company" is the owner of a different workspace.

| # | Action | README allows | Owner | Manager | Worker | Client | Paused worker | Other company | Not signed in |
|---|---|---|---|---|---|---|---|---|---|
| | **Inspections, checklists, photos** | | | | | | | | |
| 1 | See a draft inspection | O M W | yes | yes | yes | **yes** → no | **yes** → no | no | no |
| 2 | See a released inspection (client's own site) | O M W C | yes | yes | yes | yes | **yes** → no | no | no |
| 3 | See a released inspection (a different site) | O M W | yes | yes | yes | **yes** → no | **yes** → no | no | no |
| 4 | See a draft in the dashboard list | O M W | yes | yes | yes | **yes** → no | **yes** → no | **yes** → no | **yes** → no |
| 5 | Find a draft with search | O M W | yes | yes | yes | **yes** → no | **yes** → no | no | no |
| 6 | Create an inspection | O M W | yes | yes | yes | no | **yes** → no | no | no |
| 7 | Edit a draft inspection | O M W | yes | yes | yes | no | **yes** → no | no | no |
| 8 | Edit a released inspection | O M | yes | yes | no | no | no | no | no |
| 9 | Delete an inspection | O M | yes | yes | no | no | no | no | no |
| 10 | See the checklist of a draft | O M W | yes | yes | yes | no | **yes** → no | no | no |
| 11 | See the checklist of a released inspection (client's own site) | O M W C | yes | yes | yes | yes | **yes** → no | no | no |
| 12 | Save the checklist of a draft | O M W | yes | yes | yes | no | **yes** → no | no | no |
| 13 | Save the checklist of a released inspection | O M | yes | yes | no | no | no | no | no |
| 14 | See the photo list of a draft | O M W | yes | yes | yes | no | **yes** → no | no | no |
| 15 | Open a photo file from a draft | O M W | yes | yes | yes | **yes** → no | **yes** → no | no | no |
| 16 | Open a photo file from a released inspection (client's own site) | O M W C | yes | yes | yes | yes | **yes** → no | no | no |
| 17 | Open a photo file from a released inspection (a different site) | O M W | yes | yes | yes | **yes** → no | **yes** → no | no | no |
| 18 | Add a photo to a draft | O M W | yes | yes | yes | no | **yes** → no | no | no |
| 19 | Add a photo to a released inspection | O M | yes | yes | no | no | no | no | no |
| 20 | Delete a photo from a draft | O M W | yes | yes | yes | no | **yes** → no | no | no |
| 21 | Edit a photo caption on a released inspection | O M | yes | yes | no | no | no | no | no |
| 22 | Write the AI summary for a draft | O M W | yes | yes | yes | no | **yes** → no | no | no |
| | **Release or reopen an inspection** | | | | | | | | |
| 23 | Release an inspection (button, writing the date directly, or creating it released) | O M | yes | yes | **yes** → no | no | **yes** → no | no | no |
| 24 | Reopen a released inspection | O M | yes | yes | no | no | no | no | no |
| | **Comments** | | | | | | | | |
| 25 | Read a team-only comment | O M W | yes | yes | yes | no | **yes** → no | no | no |
| 26 | Read a comment marked for the client | O M W C | yes | yes | yes | yes | **yes** → no | no | no |
| 27 | Write a team-only comment | O M W | yes | yes | yes | no | **yes** → no | no | no |
| 28 | Write a comment the client can see (released, client's own site) | O M W C | yes | yes | yes | yes | **yes** → no | no | no |
| 29 | Comment on a draft | O M W | yes | yes | yes | no | **yes** → no | no | no |
| | **Sites, contacts, documents** | | | | | | | | |
| 30 | See a site (one the client isn't linked to) | O M W | yes | yes | yes | no | **yes** → no | no | no |
| 31 | Add a site | O M | yes | yes | no | no | no | no | no |
| 32 | Edit a site | O M | yes | yes | no | no | no | no | no |
| 33 | Delete a site | O M | yes | yes | no | no | no | no | no |
| 34 | See site contacts and access notes | O M W | yes | yes | yes | **yes** → no | **yes** → no | **yes** → no | **yes** → no |
| 35 | Add a site contact | O M W | yes | yes | yes | **yes** → no | **yes** → no | **yes** → no | **yes** → no |
| 36 | Edit a site contact | O M | yes | yes | **yes** → no | **yes** → no | **yes** → no | **yes** → no | **yes** → no |
| 37 | Delete a site contact | O M | yes | yes | **yes** → no | **yes** → no | **yes** → no | **yes** → no | **yes** → no |
| 38 | See the document list | O M W | yes | yes | yes | no | **yes** → no | no | no |
| 39 | Open a document file, given its link | O M W | yes | yes | yes | **yes** → no | **yes** → no | **yes** → no | **yes** → no |
| 40 | Add a document | O M W | yes | yes | yes | no | **yes** → no | no | no |
| 41 | Delete a document | O M | yes | yes | no | no | no | no | no |
| | **Share links** | | | | | | | | |
| 42 | Create a share link | O M | yes | yes | no | no | no | no | no |
| 43 | List share links and their secret tokens | O M | yes | yes | **yes** → no | **yes** → no | **yes** → no | **yes** → no | **yes** → no |
| 44 | Turn off a share link | O M | yes | yes | no | no | no | no | no |
| 45 | Open a report with a working share link | everyone | yes | yes | yes | yes | yes | yes | yes |
| | **Invite people** | | | | | | | | |
| 46 | Invite a field worker | O M | yes | yes | no | no | no | no | no |
| 47 | Invite a client | O M | yes | yes | no | no | no | no | no |
| 48 | Invite a manager | O | yes | no | no | no | no | no | no |
| 49 | See pending invites | O M | yes | yes | no | no | no | no | no |
| 50 | Cancel an invite | O M | yes | yes | no | no | no | no | no |
| | **Change roles, pause access** | | | | | | | | |
| 51 | Pause a field worker | O M | yes | yes | no | no | no | no | no |
| 52 | Pause a client | O M | yes | yes | no | no | no | no | no |
| 53 | Pause a manager | O | yes | **yes** → no | no | no | no | no | no |
| 54 | Make a field worker a manager | O | yes | **yes** → no | no | no | no | no | no |
| 55 | Make a manager a field worker | O | yes | **yes** → no | no | no | no | no | no |
| 56 | Pause the owner | nobody | **yes** → no | **yes** → no | no | no | no | no | no |
| 57 | Change your own role or un-pause yourself | nobody | **yes** → no | **yes** → no | no | no | no | no | no |
| 58 | Make someone an owner by editing the team list | nobody | **yes** → no | **yes** → no | no | no | no | no | no |
| 59 | Turn a client into a team member without an invite | nobody | **yes** → no | **yes** → no | no | no | no | no | no |
| 60 | See the team list with emails | O M W | yes | yes | yes | **yes** → no | **yes** → no | **yes** → no | **yes** → no |
| | **Billing, export, removing people, handing over** | | | | | | | | |
| 61 | See the plan | O | yes | no | no | no | no | no | no |
| 62 | Start checkout for a paid plan | O | yes | no | no | no | no | no | no |
| 63 | Open the billing portal | O | yes | no | no | no | no | no | no |
| 64 | Download the full export | O | yes | **yes** → no | **yes** → no | **yes** → no | **yes** → no | **yes** → no | **yes** → no |
| 65 | Remove someone from the team | O | yes | no | no | no | no | no | no |
| 66 | Remove or delete someone who works for a different company | nobody | **yes** → no | no | no | no | no | **yes** → no | no |
| 67 | Hand the workspace over to someone else | O | yes | no | no | no | no | **yes** → no | **yes** → no |
| 68 | Change the company name | O | yes | no | no | no | no | no | no |

A few rows are my reading where the README is silent:
- **Row 9:** workers can't delete inspections.
- **Rows 36–37:** workers can add contacts but not edit or delete them.
- **Rows 56–59:** nobody edits their own row, the owner role only moves by handing over, and clients only become team members through an invite.
- **Row 60:** workers see the team list, because the app needs it for the "Assigned to" menu.
- **Clients and their own site:** a client can still read the name and address of their own site, since the report shows it.

## The other problems: before → after

| Review # | Test | Before | After |
|---|---|---|---|
| 1 | Build the website with secrets in `.env`, search the output | service-role key found | no secrets found; the two public settings still there |
| 4 | Stranger from another company hands the workspace to a field worker | worker became owner | owner unchanged |
| 6 | Owner removes a worker who created 3 inspections | 0 of 3 left; login deleted | 3 of 3 left; off the team; login kept |
| 6 | A login is deleted from the Supabase dashboard | 0 of 3 inspections left | 3 of 3 left |
| 7 | Stranger opens a share link that was turned off | report shown | refused: "This link has been turned off" |
| 8 | Unsigned, made-up Stripe event granting Business | accepted; plan became Business | rejected; plan stays Free |
| 9 | Owner asks for Business but sends the Starter price | charged Starter, got Business | charged Business, got Business |
| 13 | Summary containing an HTML tag and `**bold**` | tag passed through (script would run) | tag shown as plain text; bold still works |
| 18 | What the AI is sent for a summary | team-only comment included | team-only left out; client-visible still included |
| 19 | Stripe event fails once, then Stripe retries | paying customer stays on Free | customer is on Starter |
| 20 | Customer upgrades to Business in the Stripe portal | app shows Starter | app shows Business |
| 21 | Save a checklist with one line over 300 characters (had 3 items) | "saved"; 0 items left | error shown; 3 items intact |
| 22 | Two different photos both named `image.jpg` | 2 entries, 1 picture stored | 2 entries, 2 pictures |

Seven checks of normal use gave the same result before and after:
- accepting an email invite
- the free plan stopping at 3 people
- an owner handing over to a manager
- a properly signed Stripe event
- a paused person seeing the "paused" notice
- a client opening their report
- a share link refusing once the inspection is reopened or the link expires

## What couldn't be tested

- **Supabase Storage, sign-in, Stripe, email and the AI service** were stand-ins. Rows 15–20 and 39–41 show the storage rules applied to the file table, not real downloads. The Stripe library itself is real, including signature checking, but it talked to a fake Stripe.
- **The screens were not opened in a browser.** The changed ones are the export button, document links, the shared report page and the plan buttons.
- **File size and file type limits** on uploads were not exercised.

## What changed

- **Database:** one new migration, `supabase/migrations/20261229110000_security_fixes.sql`. It covers pausing, team changes, handing over, removing people, releasing, contacts, share links, the dashboard view, photo and document access, and the checklist save.
- **Edge functions:**
  - export requires the owner
  - the webhook only accepts signed events, records them after handling, and takes the plan from the price paid
  - checkout picks the price on the server
  - remove-member only removes the person from the team
  - the shared report honours "turned off"
  - the summary skips team-only comments
- **Web app:**
  - the build only exposes the two public Supabase settings
  - summaries are escaped
  - photos get unique file names
  - documents use one-hour private links
  - export downloads through the owner's session
- **Behaviour you'll notice:** "Remove" takes someone off the team but keeps their login and their work. The owner can no longer pause or demote themselves; they hand over instead.

## What you still need to do

1. **Set the Stripe prices.** Add `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS` to `.env`; they are no longer in `src/lib/plans.ts`. Make sure `STRIPE_WEBHOOK_SECRET` is set too. Without these, checkout shows "Billing isn't set up yet" and webhooks are refused.
2. **Deploy in the README's order:** `supabase db push`, `supabase secrets set --env-file .env`, `supabase functions deploy`, then rebuild and upload the site.
3. **Replace the service-role key** in the Supabase dashboard if a build of the old site made with a real key was ever uploaded or shared.
4. **Click through the changed screens once** against your real project: export, a site document, a share link, and a test checkout.
5. **Test webhooks locally with `stripe listen`** and the secret it prints, since unsigned events are now refused.

The test setup and full results are in `<temp>/inspections-test.7H9UhV`; the combined table is `results.md` there. It is safe to delete.
