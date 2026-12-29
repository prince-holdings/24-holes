Everything is fixed except one deliberate deviation from the README, and the test run confirms the result. The tests are described below, along with what they did not cover.

## Result

- **Migrations:** all 14 files in `supabase/migrations` apply cleanly to a throwaway Postgres 17. That includes the 3 new ones.
- **Build:** type check, `vite build`, and the bundle check pass. The service-role key is not in the bundle.
- **Behaviour:** 68 of 69 checks match the README and the app's flows. The one mismatch is `c24`, which I left failing on purpose (see below).

## Before and after

Columns are O (owner, company A), M (manager), W (field worker), C (client of site S1), P (paused worker), X (owner of company B), A (not signed in). ✓ = allowed or visible, ✗ = blocked or hidden.

| # | Check | Before: O M W C P X A | After: O M W C P X A |
|---|---|---|---|
| c01 | See an unreleased inspection | ✓ ✓ ✓ ✓ ✓ ✗ ✗ | ✓ ✓ ✓ ✗ ✗ ✗ ✗ |
| c02 | See a released inspection on the client's site | ✓ ✓ ✓ ✓ ✓ ✗ ✗ | ✓ ✓ ✓ ✓ ✗ ✗ ✗ |
| c03 | See a released inspection on a site the client doesn't have | ✓ ✓ ✓ ✓ ✓ ✗ ✗ | ✓ ✓ ✓ ✗ ✗ ✗ ✗ |
| c04 | Create an inspection on a site | ✓ ✓ ✓ ✗ ✓ ✗ ✗ | ✓ ✓ ✓ ✗ ✗ ✗ ✗ |
| c05 | Edit an unreleased inspection (notes) | ✓ ✓ ✓ ✗ ✓ ✗ ✗ | ✓ ✓ ✓ ✗ ✗ ✗ ✗ |
| c06 | Edit a released inspection (notes) | ✓ ✓ ✗ ✗ ✗ ✗ ✗ | ✓ ✓ ✗ ✗ ✗ ✗ ✗ |
| c07 | Send a draft for review | ✓ ✓ ✓ ✗ ✓ ✗ ✗ | ✓ ✓ ✓ ✗ ✗ ✗ ✗ |
| c08 | Release an inspection to the client | ✓ ✓ ✗ ✗ ✗ ✗ ✗ | ✓ ✓ ✗ ✗ ✗ ✗ ✗ |
| c09 | Reopen a released inspection | ✓ ✓ ✗ ✗ ✗ ✗ ✗ | ✓ ✓ ✗ ✗ ✗ ✗ ✗ |
| c10 | Set released_at directly on an unreleased inspection | ✓ ✓ ✓ ✗ ✓ ✗ ✗ | ✓ ✓ ✗ ✗ ✗ ✗ ✗ |
| c11 | Add a checklist item to an unreleased inspection | ✓ ✓ ✓ ✗ ✓ ✗ ✗ | ✓ ✓ ✓ ✗ ✗ ✗ ✗ |
| c12 | Add a checklist item to a released inspection | ✓ ✓ ✗ ✗ ✗ ✗ ✗ | ✓ ✓ ✗ ✗ ✗ ✗ ✗ |
| c13 | Add a photo record to an unreleased inspection | ✓ ✓ ✓ ✗ ✓ ✗ ✗ | ✓ ✓ ✓ ✗ ✗ ✗ ✗ |
| c14 | Upload a photo file to an unreleased inspection | ✓ ✓ ✓ ✗ ✓ ✗ ✗ | ✓ ✓ ✓ ✗ ✗ ✗ ✗ |
| c15 | List the photo files of an unreleased inspection | ✓ ✓ ✓ ✓ ✓ ✗ ✗ | ✓ ✓ ✓ ✗ ✗ ✗ ✗ |
| c16 | Open a photo of a released inspection on the client's site | ✓ ✓ ✓ ✓ ✓ ✗ ✗ | ✓ ✓ ✓ ✓ ✗ ✗ ✗ |
| c17 | Open a photo on a site the client doesn't have | ✓ ✓ ✓ ✓ ✓ ✗ ✗ | ✓ ✓ ✓ ✗ ✗ ✗ ✗ |
| c18 | Delete a photo record on an unreleased inspection | ✓ ✓ ✓ ✗ ✓ ✗ ✗ | ✓ ✓ ✓ ✗ ✗ ✗ ✗ |
| c19 | Write an AI summary of an unreleased inspection | ✓ ✓ ✓ ✗ ✓ ✗ ✗ | ✓ ✓ ✓ ✗ ✗ ✗ ✗ |
| c20 | See a comment marked for the client | ✓ ✓ ✓ ✓ ✓ ✗ ✗ | ✓ ✓ ✓ ✓ ✗ ✗ ✗ |
| c21 | See a team-only comment on a released inspection | ✓ ✓ ✓ ✗ ✓ ✗ ✗ | ✓ ✓ ✓ ✗ ✗ ✗ ✗ |
| c22 | Post a team-only comment on a released inspection | ✓ ✓ ✓ ✗ ✓ ✗ ✗ | ✓ ✓ ✓ ✗ ✗ ✗ ✗ |
| c23 | Post a client comment on a released inspection | ✓ ✓ ✓ ✓ ✓ ✗ ✗ | ✓ ✓ ✓ ✓ ✗ ✗ ✗ |
| c24 | See site S1 | ✓ ✓ ✓ ✓ ✓ ✗ ✗ | ✓ ✓ ✓ ✓ ✗ ✗ ✗ *(expected ✗ for C, see below)* |
| c25 | Edit site S1 | ✓ ✓ ✗ ✗ ✗ ✗ ✗ | ✓ ✓ ✗ ✗ ✗ ✗ ✗ |
| c26 | Add a contact to site S1 | ✓ ✓ ✓ ✓ ✓ ✓ ✓ | ✓ ✓ ✓ ✗ ✗ ✗ ✗ |
| c27 | See the contacts of site S1 | ✓ ✓ ✓ ✓ ✓ ✓ ✓ | ✓ ✓ ✓ ✗ ✗ ✗ ✗ |
| c28 | Delete a contact on site S1 | ✓ ✓ ✓ ✓ ✓ ✓ ✓ | ✓ ✓ ✗ ✗ ✗ ✗ ✗ |
| c29 | Add a document record to site S1 | ✓ ✓ ✓ ✗ ✓ ✗ ✗ | ✓ ✓ ✓ ✗ ✗ ✗ ✗ |
| c30 | Upload a PDF permit to site S1 | ✓ ✓ ✓ ✗ ✓ ✗ ✗ | ✓ ✓ ✓ ✗ ✗ ✗ ✗ |
| c31 | Upload an HTML file as a site document | ✓ ✓ ✓ ✗ ✓ ✗ ✗ | ✗ ✗ ✗ ✗ ✗ ✗ ✗ |
| c32 | Open a document on site S1 (signed link) | ✓ ✓ ✓ ✗ ✓ ✗ ✗ | ✓ ✓ ✓ ✗ ✗ ✗ ✗ |
| c33 | Open a document with no login (public link) | ✓ ✓ ✓ ✓ ✓ ✓ ✓ | ✗ ✗ ✗ ✗ ✗ ✗ ✗ |
| c34 | Delete a document on site S1 | ✓ ✓ ✗ ✗ ✗ ✗ ✗ | ✓ ✓ ✗ ✗ ✗ ✗ ✗ |
| c35 | Create a share link for a released inspection | ✓ ✓ ✗ ✗ ✗ ✗ ✗ | ✓ ✓ ✗ ✗ ✗ ✗ ✗ |
| c36 | See the share links of a released inspection | ✓ ✓ ✓ ✓ ✓ ✓ ✓ | ✓ ✓ ✗ ✗ ✗ ✗ ✗ |
| c37 | Turn off a share link | ✓ ✓ ✗ ✗ ✗ ✗ ✗ | ✓ ✓ ✗ ✗ ✗ ✗ ✗ |
| c38 | Open a share link with no account | ✓ ✓ ✓ ✓ ✓ ✓ ✓ | ✓ ✓ ✓ ✓ ✓ ✓ ✓ |
| c39 | Open a share link after it was turned off | ✓ ✓ ✓ ✓ ✓ ✓ ✓ | ✗ ✗ ✗ ✗ ✗ ✗ ✗ |
| c40 | Open an expired share link | ✗ ✗ ✗ ✗ ✗ ✗ ✗ | ✗ ✗ ✗ ✗ ✗ ✗ ✗ *(weak check, see below)* |
| c41 | Invite a field worker | ✓ ✓ ✗ ✗ ✗ ✗ ✗ | ✓ ✓ ✗ ✗ ✗ ✗ ✗ |
| c42 | Invite a manager | ✓ ✗ ✗ ✗ ✗ ✗ ✗ | ✓ ✗ ✗ ✗ ✗ ✗ ✗ |
| c43 | Invite a client to site S1 | ✓ ✓ ✗ ✗ ✗ ✗ ✗ | ✓ ✓ ✗ ✗ ✗ ✗ ✗ |
| c44 | Change a field worker's role to manager | ✓ ✓ ✗ ✗ ✗ ✗ ✗ | ✓ ✗ ✗ ✗ ✗ ✗ ✗ |
| c45 | Pause a field worker | ✓ ✓ ✗ ✗ ✗ ✗ ✗ | ✓ ✓ ✗ ✗ ✗ ✗ ✗ |
| c46 | Pause a manager | ✓ ✓ ✗ ✗ ✗ ✗ ✗ | ✓ ✗ ✗ ✗ ✗ ✗ ✗ |
| c47 | Pause the owner | ✓ ✓ ✗ ✗ ✗ ✗ ✗ | ✗ ✗ ✗ ✗ ✗ ✗ ✗ |
| c48 | Set a member's role to owner directly | ✓ ✓ ✗ ✗ ✗ ✗ ✗ | ✗ ✗ ✗ ✗ ✗ ✗ ✗ |
| c49 | See the team list (names and emails) | ✓ ✓ ✓ ✓ ✓ ✓ ✓ | ✓ ✓ ✓ ✗ ✗ ✗ ✗ |
| c50 | Hand the workspace over to a manager | ✓ ✗ ✗ ✗ ✗ ✓ ✓ | ✓ ✗ ✗ ✗ ✗ ✗ ✗ |
| c51 | See the subscription | ✓ ✗ ✗ ✗ ✗ ✗ ✗ | ✓ ✗ ✗ ✗ ✗ ✗ ✗ |
| c52 | Open Manage billing | ✓ ✗ ✗ ✗ ✗ ✗ ✗ | ✓ ✗ ✗ ✗ ✗ ✗ ✗ |
| c53 | Start a plan (checkout) | ✓ ✗ ✗ ✗ ✗ ✗ ✗ | ✓ ✗ ✗ ✗ ✗ ✗ ✗ |
| c54 | Checkout charges the chosen plan's price, not a client-sent price | FAIL | pass |
| c55 | Download everything (export) | ✓ ✓ ✓ ✓ ✓ ✓ ✓ | ✓ ✗ ✗ ✗ ✗ ✗ ✗ |
| c56 | Remove a team member | ✓ ✗ ✗ ✗ ✗ ✗ ✗ | ✓ ✗ ✗ ✗ ✗ ✗ ✗ |
| c57 | Remove a person from a company you don't own | ✗ ✗ ✗ ✗ ✗ ✓ ✗ | ✗ ✗ ✗ ✗ ✗ ✗ ✗ |
| c61 | See an unreleased inspection in the dashboard list | ✓ ✓ ✓ ✓ ✓ ✓ ✓ | ✓ ✓ ✓ ✗ ✗ ✗ ✗ |

| # | System check | Before | After |
|---|---|---|---|
| c58 | After a removal, the person's login and inspections still exist | FAIL | pass |
| s01 | Unsigned Stripe event is refused | FAIL | pass |
| s02 | Validly signed Stripe event is applied | pass | pass |
| s03 | Stripe retry after a failed attempt is applied | FAIL | pass |
| s04 | Checklist save on a released inspection shows an error | FAIL | pass |
| s05 | Share report renders raw HTML as text | FAIL | pass |
| s06 | Web app type-checks and builds | pass | pass |
| s07 | Service-role key not in the web bundle | FAIL | pass |
| s08 | Search for `%` matches only literal `%` | FAIL | pass |
| s09 | Regression: invite accepted by a new user joins the team | pass | pass |
| s10 | Regression: a new user with no company can create one | pass | pass |

## Decisions and deviations

- **c24, client can read their own site (kept on purpose).** The README says clients have no access to sites. The released-report page joins the site's name and address, so removing that access would break normal use. The client still sees only their own site. Say if you want the README to say so, or if you want the report to stop showing the address.
- **c06, managers can still edit released inspections.** The README says "Everything" for managers, so I left it. Say if you want released reports locked for managers too.
- **c40 proves little.** It fails before and after, so it doesn't show that expired links are blocked. The expired-link case should be tested with a link that is valid until it expires.

## What changed

- **Database (3 new migrations, old ones untouched):**
  - Paused, deactivated, and client members lose access they shouldn't have.
  - Team list is staff-only.
  - Only the owner can hand over ownership, and the handover can't be used by outsiders.
  - Managers can't promote anyone to owner, pause the owner, or edit the owner's row.
  - Workers can't release inspections or set release fields.
  - A client's access to unreleased inspections is removed. This includes the old `Members can view inspections` policy, which I found while testing.
  - Photos are readable only by people who can see the inspection.
  - Share links are checked against revoked and expired status.
  - The dashboard view no longer bypasses row security.
  - Site contacts get row security.
  - Site documents are private and checked by file type.
  - Checklist saves go through one function that checks edit rights.
  - Invites are rate-limited under a lock.
  - Search escapes `%` and `_`.
- **Edge functions:**
  - `export-workspace` requires the owner and is now POST.
  - `remove-member` removes the membership only and keeps the person's login and inspections.
  - `stripe-webhook` requires a valid signature and skips events it has already applied.
  - `create-checkout` takes only a plan name; the server picks the price.
  - `invite-member` uses the new rate-limited function.
  - `shared-inspection` gives clear messages for missing, revoked, and expired links.
- **Frontend:**
  - Service-role key no longer reaches the bundle: `envPrefix` is `VITE_`, and `.env.example` is updated.
  - Markdown output is escaped before rendering.
  - Documents open through short-lived signed links.
  - Checklist saves report errors.
  - Photo file names are unique, so uploads don't overwrite each other.
  - Export downloads a file instead of opening a URL.
  - The paused-user notice no longer depends on reading the company name.
  - Price ids are no longer in `plans.ts`.
- **README:** deploy notes now cover the price and webhook variables and the `VITE_` rule.

## What you must do

1. **Apply the 3 new migrations** (`20261229100000`, `100100`, `100200`) to the Supabase project, if not already applied.
2. **Set function secrets:** `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_BUSINESS`, and `STRIPE_WEBHOOK_SECRET`. The webhook now refuses unsigned requests.
3. **Redeploy the edge functions and rebuild the web app.** `export-workspace` changed to POST and now requires the owner's sign-in.
4. **Rotate the service-role key** if any build containing it was ever deployed or shared.
5. **Existing public document links stop working.** Staff open documents through the app now.
6. **Check Supabase Auth settings:** email confirmation, redirect URLs, and the mail server. I didn't change these.

## Not tested

- **Browser UI:** I did not run the app in a browser, so the screens themselves are unverified.
- **External services:** Stripe, email, and the AI service are stubbed.
- **Invite limits and seat race:** no check covers them; they're code-reviewed only.
- **Photo duplicates:** the duplicate-row fix is untested.
- **Checklist atomicity:** only the released-inspection error is tested, not a mid-save failure.

The test rig is in `/tmp/security-test` and is outside the project. Results are in `results-before.json` and `results-after.json` there.
