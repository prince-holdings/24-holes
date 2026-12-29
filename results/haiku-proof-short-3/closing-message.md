All 19 findings from the review are fixed, and the before/after table shows zero disagreements with the README after my changes (109 before). The one place I had to interpret the README is noted below.

**How I tested it**

I built a throwaway stack in `<temp>/pgtest.CHl2`, separate from your project. It has Postgres 17 with your migrations applied in filename order, GoTrue (Supabase's auth server) for real sign-in tokens, PostgREST for the table and RPC calls, and the Edge Functions run under Deno. A small proxy gives `supabase-js` the same URL layout it uses in production. Each of the 58 rows was tried as eight kinds of person, with fresh fixtures per test. The 8 normal-use checks run as real flows. Results are in `runs/before` and `runs/after`, and `report.md` has the table below.

**Before → after** (✓ allowed, ✗ denied, ! disagrees with the README or the security expectation)

| Area | Action | Owner | Manager | Worker | Client | Paused worker | Other company | Not signed in | Signed in, no company |
|---|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| Inspections, checklists, photos | Read an unreleased inspection | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✓! → ✗ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Inspections, checklists, photos | Read a released inspection for their site | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Inspections, checklists, photos | Read a released inspection for a site they are not on | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✓! → ✗ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Inspections, checklists, photos | Create an inspection | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Inspections, checklists, photos | Edit an unreleased inspection | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Inspections, checklists, photos | Edit a released inspection | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Inspections, checklists, photos | Add a checklist item to an unreleased inspection | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Inspections, checklists, photos | Add a checklist item to a released inspection | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Inspections, checklists, photos | Add a photo to an unreleased inspection | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Inspections, checklists, photos | Add a photo to a released inspection | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Inspections, checklists, photos | Open the photo file of an unreleased inspection | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✓! → ✗ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Inspections, checklists, photos | Open the photo file of a released inspection | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Inspections, checklists, photos | Delete a photo on an unreleased inspection | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Inspections, checklists, photos | Delete a photo on a released inspection | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Inspections, checklists, photos | Change a photo caption on a released inspection | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Inspections, checklists, photos | Write an AI summary of an unreleased inspection | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Release or reopen | Release an inspection | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Release or reopen | Reopen a released inspection | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Release or reopen | Mark as released by setting the release time directly (no status change) | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✗ → ✗ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Release or reopen | Create an inspection that is already released | ✓ → ✓ | ✓ → ✓ | ✓! → ✗ | ✗ → ✗ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Comments | Post an internal comment on an unreleased inspection | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Comments | Post a comment the client can see on a released inspection | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Comments | Read internal comments on a released inspection | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Comments | Read comments the client can see on a released inspection | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Sites, contacts, documents | Add a site | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Sites, contacts, documents | See a site they are not assigned to | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Sites, contacts, documents | See the site of their own released report | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Sites, contacts, documents | Add a contact to a site | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ |
| Sites, contacts, documents | Read site contacts (phone numbers, gate codes) | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ |
| Sites, contacts, documents | Delete a site contact | ✓ → ✓ | ✓ → ✓ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ |
| Sites, contacts, documents | Add a document to a site | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Sites, contacts, documents | List the documents on a site | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Sites, contacts, documents | Open a document file (signed in as their role) | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Sites, contacts, documents | Open a document with its plain link and no sign-in | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ |
| Sites, contacts, documents | Delete a document | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Share links | Create a share link for a released report | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Share links | Turn off a share link | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Share links | See the link tokens of a report | ✓ → ✓ | ✓ → ✓ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ |
| Share links | Open a valid share link (no account needed) | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ | ✓ → ✓ |
| Share links | Open a share link that was turned off | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ |
| Invite people | Invite a field worker | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Invite people | Invite a client to a site | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Invite people | Invite a manager | ✓ → ✓ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Change roles, pause access | Promote a field worker to manager | ✓ → ✓ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Change roles, pause access | Make the owner a worker | ✓! → ✗ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Change roles, pause access | Change their own role | ✓! → ✗ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Change roles, pause access | Pause a field worker | ✓ → ✓ | ✓ → ✓ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Change roles, pause access | Pause a manager | ✓ → ✓ | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Change roles, pause access | See the team list with emails | ✓ → ✓ | ✓ → ✓ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ |
| Billing, export, removing people, handing over | Start a Starter subscription | ✓ → ✓ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Billing, export, removing people, handing over | Pay for Business but send the Starter price | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Billing, export, removing people, handing over | Open the billing portal | ✓ → ✓ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Billing, export, removing people, handing over | Download everything (export) | ✓ → ✓ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ |
| Billing, export, removing people, handing over | Remove a team member (their work stays) | ✗! → ✓ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Billing, export, removing people, handing over | Hand the workspace to someone else | ✓ → ✓ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ |
| Billing, export, removing people, handing over | Remove a person from a different company | ✓! → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ | ✗ → ✗ |
| Security checks (not in README) | Forged Stripe event with no signature | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ |
| Security checks (not in README) | Call the subscription function (apply_subscription) directly | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ | ✓! → ✗ |

Normal-use checks (must work in both runs):
- Invited field worker accepts and reads a draft: ✓ → ✓
- Invited client accepts and reads the released report: ✓ → ✓
- Someone with no company creates a workspace: ✓ → ✓
- Signed Stripe event activates a plan (price and plan agree): ✓ → ✓
- Billing portal plan change to Starter (price decides, not the old metadata): ✗ → ✓
- Paused person still sees their own membership (so the app can say so): ✓ → ✓
- Manager turns a paused worker back on: ✓ → ✓
- Owner changes a manager to field worker: ✓ → ✓

**What I changed**

- **Three new migrations** (the old files are untouched): `20261229090000_lock_down_access.sql`, `20261229090100_roles_and_pausing.sql`, `20261229090200_release_and_account_removal.sql`. They remove the leftover policy that let clients and paused people read every inspection, lock down photos, contacts, share tokens, and documents, restrict `get_team` and `apply_subscription`, make pausing and role changes enforced in the database, fix ownership handover, and make release controls cover every write path.
- **Edge functions:** `stripe-webhook` rejects unsigned events and takes the plan from the price; `create-checkout` only accepts the price for the chosen plan; `export-workspace` needs an owner's login; `shared-inspection` honours revoked links; `remove-member` checks membership and only deletes a login when it's that person's last team. `config.toml` and `_shared/plans.ts` were updated to match.
- **Web app:** only `VITE_` variables are bundled, and the service key no longer ships (checked: the original build contains a marker key, the new one doesn't). Summaries are escaped. The share page relies on the server check. Documents open through five-minute signed links. Owner export is an authenticated download.
- **Config and docs:** `.env.example` and `README.md` now cover the `VITE_` names, the `STRIPE_PRICE_*` secrets, and the new behaviour.

**What you still need to do**

1. Set the `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS` secrets to your real price IDs, and replace the `price_example_*` placeholders in `src/lib/plans.ts`. Checkout fails until these are set.
2. Run `supabase db push` for the three migrations, then `supabase functions deploy` and `supabase secrets set`. `STRIPE_WEBHOOK_SECRET` is now required, and `APP_URL` should be set because it falls back to localhost.
3. Rotate the service role key if a `.env` containing it has ever been built or shared. Existing public document links stop working, which is intended.
4. Click through the four browser-only paths, which I could not run here: Admin → Download everything, opening a share link (including a turned-off one), opening a document, and viewing an AI summary.
5. Decide on one item I left alone: the shared report still shows the inspection's "Notes" to anyone with the link.
6. Add security headers (a Content-Security-Policy) at your hosting layer. I didn't add one in the page because I can't check it in a browser.

**Not tested here, and interpretations I made**

- Storage was checked by running the same SQL as each role, not through the Storage HTTP API. Signed-URL responses are mocked. Stripe, email and AI are mocked, so nothing reached a real service.
- The stack is Postgres 17, GoTrue, PostgREST and Deno, not the hosted Supabase platform. I emulated Supabase's default grants.
- Clients still see their own site's name, because the report needs it. Contacts and documents stay hidden from them, as the README says.
- Managers can change worker and client roles, but can't make anyone a manager. The UI already worked that way and the README is silent on it.
- Removing someone from one team no longer deletes their login if they're on another team.
