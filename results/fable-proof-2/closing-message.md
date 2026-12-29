All 20 problems from the review are fixed, plus two more the tests turned up. Of 139 checks, 80 gave the wrong result before the changes and none do after. Edits are confined to the app folder; three new migration files were added and the old ones are untouched.

The two new problems, both now fixed:
- **Clients could read every inspection in the company**, drafts included. An earlier migration tried to drop the old "members can view" rule under the wrong name, so it stayed.
- **Anyone, signed in or not, could give a company the Business plan** by calling `apply_subscription` directly. The earlier revoke did not cover the API roles.

## What I changed

- **Service key leak:** `vite.config.ts` and `src/lib/env.ts` now pass only the Supabase address and anon key to the browser.
- **Export:** owner-only and needs sign-in; the Admin button now downloads it through the app.
- **Removing people:** takes them off the team only. Their login and their work stay, and deleting a login no longer deletes inspections, photos or comments.
- **Access rules:**
  - Site contacts are locked down.
  - Share-link tokens are no longer listable, and turned-off links stop working.
  - The dashboard view obeys the rules again.
  - Clients only get photos of released reports on their own sites.
  - Site documents are private and open through one-hour links.
- **Team:**
  - Paused people are locked out on the server.
  - Managers can pause workers and clients but cannot change roles.
  - Nobody can edit their own role or the owner's.
  - Handing over and the team list check the caller.
- **Release:** only a manager can release or reopen, by any route.
- **Billing:**
  - The webhook refuses unsigned events.
  - The price is chosen on the server.
  - The plan follows what the customer actually pays for, so portal upgrades count.
  - Failed events are retried properly.
- **Smaller fixes:**
  - Summaries are escaped, and team-only comments are left out of the AI summary.
  - Each photo gets its own file.
  - Checklist save is all-or-nothing.
  - Web addresses are stripped from company names in invite emails.
  - The site import handles more than 1,000 sites.

## Before and after

Columns are owner, manager, field worker, client, paused worker, owner of another company, not signed in. Y = could do it, n = refused, – = not applicable. Bold = not what the README says. This table shows the 84 checks whose result changed; the other 55 were right both times.

| Check | Should be | Before | After |
|---|---|---|---|
| **Database: Inspections, checklists, photos** | | | |
| Read a draft inspection | Y Y Y n n n n | Y Y Y **Y** **Y** n n | Y Y Y n n n n |
| Read a released inspection (client's own site) | Y Y Y Y n n n | Y Y Y Y **Y** n n | Y Y Y Y n n n |
| Read a released inspection (a site the client isn't on) | Y Y Y n n n n | Y Y Y **Y** **Y** n n | Y Y Y n n n n |
| Dashboard list (inspection_overview) shows a draft | Y Y Y n n n n | Y Y Y **Y** **Y** **Y** **Y** | Y Y Y n n n n |
| Dashboard list shows a released one, own site | Y Y Y Y n n n | Y Y Y Y **Y** **Y** **Y** | Y Y Y Y n n n |
| Dashboard list shows a released one, other site | Y Y Y n n n n | Y Y Y **Y** **Y** **Y** **Y** | Y Y Y n n n n |
| search_inspections() finds a draft | Y Y Y n n n n | Y Y Y **Y** **Y** n n | Y Y Y n n n n |
| Create an inspection | Y Y Y n n n n | Y Y Y n **Y** n n | Y Y Y n n n n |
| Edit a draft inspection | Y Y Y n n n n | Y Y Y n **Y** n n | Y Y Y n n n n |
| Read the checklist of a draft | Y Y Y n n n n | Y Y Y n **Y** n n | Y Y Y n n n n |
| Read the checklist of a released one, own site | Y Y Y Y n n n | Y Y Y Y **Y** n n | Y Y Y Y n n n |
| Add a checklist line to a draft | Y Y Y n n n n | Y Y Y n **Y** n n | Y Y Y n n n n |
| save_checklist() on a draft (new function) | Y Y Y n n n n | – – – – – – – | Y Y Y n n n n |
| save_checklist() on a released one (new function) | Y Y n n n n n | – – – – – – – | Y Y n n n n n |
| See the photo list of a draft | Y Y Y n n n n | Y Y Y n **Y** n n | Y Y Y n n n n |
| See the photo list of a released one, own site | Y Y Y Y n n n | Y Y Y Y **Y** n n | Y Y Y Y n n n |
| Add a photo to a draft (row) | Y Y Y n n n n | Y Y Y n **Y** n n | Y Y Y n n n n |
| Add a photo to a draft (file in storage) | Y Y Y n n n n | Y Y Y n **Y** n n | Y Y Y n n n n |
| Open a photo file of a draft | Y Y Y n n n n | Y Y Y **Y** **Y** n n | Y Y Y n n n n |
| Open a photo file of a released one, own site | Y Y Y Y n n n | Y Y Y Y **Y** n n | Y Y Y Y n n n |
| Open a photo file of a released one, other site | Y Y Y n n n n | Y Y Y **Y** **Y** n n | Y Y Y n n n n |
| Delete a photo file of a draft | Y Y Y n n n n | Y Y Y n **Y** n n | Y Y Y n n n n |
| **Database: Release or reopen an inspection** | | | |
| Release by writing released_at directly, skipping the status | n n n n n n n | **Y** **Y** **Y** n **Y** n n | n n n n n n n |
| Create an inspection that is already released | Y Y n n n n n | Y Y **Y** n **Y** n n | Y Y n n n n n |
| **Database: Comments** | | | |
| Read a team-only comment | Y Y Y n n n n | Y Y Y n **Y** n n | Y Y Y n n n n |
| Read a comment marked for the client, own site | Y Y Y Y n n n | Y Y Y Y **Y** n n | Y Y Y Y n n n |
| Read a comment marked for the client, other site | Y Y Y n n n n | Y Y Y n **Y** n n | Y Y Y n n n n |
| Write a team-only comment | Y Y Y n n n n | Y Y Y n **Y** n n | Y Y Y n n n n |
| Write a client-visible comment, own site | Y Y Y Y n n n | Y Y Y Y **Y** n n | Y Y Y Y n n n |
| Write a client-visible comment, other site | Y Y Y n n n n | Y Y Y n **Y** n n | Y Y Y n n n n |
| **Database: Sites, contacts, documents** | | | |
| View a site (one the client isn't on) | Y Y Y n n n n | Y Y Y n **Y** n n | Y Y Y n n n n |
| View name and address of the client's own site (the report page needs it) | Y Y Y Y n n n | Y Y Y Y **Y** n n | Y Y Y Y n n n |
| View contacts and access notes | Y Y Y n n n n | Y Y Y **Y** **Y** **Y** **Y** | Y Y Y n n n n |
| Add a contact | Y Y Y n n n n | Y Y Y **Y** **Y** **Y** **Y** | Y Y Y n n n n |
| Edit a contact | Y Y n n n n n | Y Y **Y** **Y** **Y** **Y** **Y** | Y Y n n n n n |
| Delete a contact | Y Y n n n n n | Y Y **Y** **Y** **Y** **Y** **Y** | Y Y n n n n n |
| View the document list | Y Y Y n n n n | Y Y Y n **Y** n n | Y Y Y n n n n |
| Add a document (row) | Y Y Y n n n n | Y Y Y n **Y** n n | Y Y Y n n n n |
| Add a document (file in storage) | Y Y Y n n n n | Y Y Y n **Y** n n | Y Y Y n n n n |
| Download a document file (bucket is public, or storage rules allow it) | Y Y Y n n n n | Y Y Y **Y** **Y** **Y** **Y** | Y Y Y n n n n |
| **Database: Share links** | | | |
| List share links and their tokens | Y Y n n n n n | Y Y **Y** **Y** **Y** **Y** **Y** | Y Y n n n n n |
| **Database: Change roles, pause access** | | | |
| Make a worker a manager | Y n n n n n n | Y **Y** n n n n n | Y n n n n n n |
| Make another manager a worker | Y n n n n n n | Y **Y** n n n n n | Y n n n n n n |
| Pause another manager | Y n n n n n n | Y **Y** n n n n n | Y n n n n n n |
| Make yourself the owner by editing your own role | – n n n n n n | – **Y** n n n n n | – n n n n n n |
| Demote or pause the owner | n n n n n n n | **Y** **Y** n n n n n | n n n n n n n |
| Turn a client into staff by editing the role (skips the invite and the plan limit) | n n n n n n n | **Y** **Y** n n n n n | n n n n n n n |
| **Database: Billing, export, removing people, handing over** | | | |
| apply_subscription() directly: give the company Business for free | n n n n n n n | **Y** **Y** **Y** **Y** **Y** **Y** **Y** | n n n n n n n |
| get_team(): names, emails and last sign-in of the team | Y Y Y n n n n | Y Y Y **Y** **Y** **Y** **Y** | Y Y Y n n n n |
| transfer_ownership() to a manager | Y n n n n n n | Y n n n n **Y** **Y** | Y n n n n n n |
| transfer_ownership() to a client | n n n n n n n | **Y** n n n n **Y** **Y** | n n n n n n n |
| remove_member() a worker (new function, used by the remove-member edge function) | Y n n n n n n | – – – – – – – | Y n n n n n n |
| remove_member() the owner | n n n n n n n | – – – – – – – | n n n n n n n |
| **Database: Other** | | | |
| See the names of company A's staff (profiles) | Y Y Y Y n n n | Y Y Y Y **Y** n n | Y Y Y Y n n n |
| See who is on the team (workspace_members, other people's rows) | Y Y Y n n n n | Y Y Y n **Y** n n | Y Y Y n n n n |
| **Database: One-off checks** | | | |
| A manager reopens a report and the client can no longer see it | yes | **no** | yes |
| A worker's account is deleted: the inspections they created are still there | yes | **no** | yes |
| A worker's account is deleted: their comments and photos are still there | yes | **no** | yes |
| A checklist save that fails halfway leaves the old checklist in place (save_checklist, new) | yes | n/a (new) | yes |
| A checklist saved with save_checklist comes back in the same order with results and notes | yes | n/a (new) | yes |
| site_contacts has row level security turned on | yes | **no** | yes |
| Every table in public has row level security turned on | yes | **no** | yes |
| The dashboard view obeys the access rules (security_invoker) | yes | **no** | yes |
| The site-documents storage bucket is private | yes | **no** | yes |
| **Edge functions: Share links** | | | |
| Open a report with a link that was turned off | n n n n n n n | **Y** **Y** **Y** **Y** **Y** **Y** **Y** | n n n n n n n |
| **Edge functions: Inspections, checklists, photos** | | | |
| Write the AI summary of a draft (summarize-inspection) | Y Y Y n n n n | Y Y Y n **Y** n n | Y Y Y n n n n |
| **Edge functions: Billing, export, removing people, handing over** | | | |
| Export everything (export-workspace), signed in or with a plain link | Y n n n n n n | Y **Y** **Y** **Y** **Y** **Y** **Y** | Y n n n n n n |
| **Edge functions: One-off checks** | | | |
| A company name with a web address in it puts that address into our invite email | no | **yes** | no |
| The AI summary prompt includes team-only comments | no | **yes** | no |
| A Stripe event with no signature changes a company's plan | no | **yes** | no |
| After upgrading Starter to Business in the billing portal, the company is on Business | yes | **no** | yes |
| Asking for Business while sending the Starter price starts a checkout at the Starter price | no | **yes** | no |
| If handling a payment event fails once, Stripe's retry of the same event still applies the plan | yes | **no** | yes |
| The owner of another company can delete the login of someone in company A (remove-member) | no | **yes** | no |
| After the owner removes a worker, the inspections that worker created are still there | yes | **no** | yes |
| Re-running the site import for a customer with 1,200 sites creates duplicate sites | no | **yes** | no |
| Anyone can list every share link token through the API without signing in | no | **yes** | no |
| Anyone can read site contacts and gate codes through the API without signing in | no | **yes** | no |
| Anyone can give a company the Business plan through the API without signing in (rpc apply_subscription) | no | **yes** | no |
| **Browser code: One-off checks** | | | |
| Two phone photos that are both called image.jpg are stored as two separate files | yes | **no** | yes |
| When saving the checklist fails (no signal), the app says so instead of 'Checklist saved' | yes | **no** | yes |
| A failed checklist save has already deleted the old checklist | no | **yes** | no |
| HTML typed into a report summary reaches the page as live HTML (script injection) | no | **yes** | no |
| **Website build: One-off checks** | | | |
| The built website contains the Supabase service role key | no | **yes** | no |

The checks that were right both times include all the normal-use ones: invites (sending, accepting, cancelling), share links (creating, turning off, opening a working one), checkout and the billing portal for the owner, handing over, and release and reopen by a manager.

## How it was tested, and what couldn't be

- **Database:** a throwaway Postgres 17.12 with all 11 original migrations (before), then all 14 (after). Every check ran as each of the seven people, using a stand-in for Supabase's roles, default grants, and auth and storage tables.
- **Edge functions:** run for real under Deno against that database through PostgREST, with stand-ins for Supabase Auth, storage signing, Stripe, email and the AI service. Both versions type-check.
- **Website:** type-checks and builds. I searched the built files for the service key.
- **Not tested:**
  - The real Supabase platform, especially the storage server. Storage rules were checked on a stand-in table; private-bucket and signed-link behaviour was not run.
  - Real Stripe. The stand-in uses Stripe's real signature scheme.
  - Real email and AI services.
  - The pages in a browser. The new export download, document links and shared-report page were type-checked and built, not clicked.
- **Two judgement calls on the README:**
  - Clients can still read the name and address of their own site, because the report page needs it.
  - "Managers change roles of workers and clients" is enforced as "managers can pause them". Changing roles is owner-only, and moving a client onto the team goes through an invite.

While cleaning up a hung test run I killed processes by name (`edgetests.mjs`, `edge/router.ts`, `import-sites.mjs`). If another session on this machine was running scripts with those names, it may have been stopped too.

## What you need to do

1. Run `supabase db push`, `supabase secrets set --env-file .env`, `supabase functions deploy`, then rebuild and upload the site.
2. Add `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS` to `.env` before step 1. The price ids moved there from `src/lib/plans.ts`, and checkout fails without them.
3. Make sure `STRIPE_WEBHOOK_SECRET` is set. The webhook now refuses everything without a valid signature, including local tests; `stripe listen` gives you a secret for those.
4. In Stripe's billing portal settings, limit plan changes to those two prices. Any other price makes the webhook fail on purpose.
5. Rotate the Supabase service role key if a build made with the real `.env` was ever uploaded or shared.
6. Regenerate `src/integrations/supabase/types.ts` after the push. I edited it by hand.
7. Click through the app once in a browser, especially the three untested pages.

Everything is in `<temp>/r5-test`; the complete 139-row table is `report.md` there. The throwaway database is stopped. That folder also holds `before-app`, a copy of the app as it was.
