Everything you asked for is done. The database fixes are proven by tests, and the code fixes are checked by typecheck, a build and a Deno check. Some behaviour still needs a live run (see the end).

My first review missed some serious problems that the database tests found. Any signed-in user could call `apply_subscription` and set any company's plan. `transfer_ownership` could be used by someone outside a company to make a member its owner. `site_contacts` had no row security, and an old policy let clients see drafts. All are fixed now.

**Results: 77 checks, each run as 10 kinds of person**

The database is a throwaway Postgres (PGlite, real Postgres compiled to WASM) with the 11 original migrations, then with the two new ones. Personas: owner, manager, field worker, paused worker, client of the site, client of another site, owner of another company, signed in with no company, anonymous, and the service role. Before: 590 of 705 cells pass and 115 fail. After: all 705 pass.

| README line (group) | checks | owner | manager | worker | paused | client | client (other site) | other company | signed in, no company | anonymous | service |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Inspections, checklists, photos | 27 | 3 -> 0 | 3 -> 0 | 2 -> 0 | 19 -> 0 | 4 -> 0 | 4 -> 0 | 1 -> 0 | 1 -> 0 | 1 -> 0 | - |
| Release or reopen | 2 | - | - | - | - | - | - | - | - | - | - |
| Comments | 5 | - | - | - | 5 -> 0 | - | - | - | - | - | - |
| Sites, contacts, documents | 17 | - | - | 3 -> 0 | 10 -> 0 | 5 -> 0 | 5 -> 0 | 5 -> 0 | 5 -> 0 | 5 -> 0 | 1 -> 0 |
| Invite people | 3 | - | - | - | - | - | - | - | - | - | - |
| Team list (staff) | 1 | - | - | - | 1 -> 0 | 1 -> 0 | 1 -> 0 | 1 -> 0 | 1 -> 0 | 1 -> 0 | - |
| Change roles, pause access | 6 | 2 -> 0 | 5 -> 0 | - | - | - | - | - | - | - | - |
| Handover | 2 | 1 -> 0 | - | - | - | - | - | 2 -> 0 | 2 -> 0 | 2 -> 0 | - |
| Signed in / invite page | 2 | - | - | - | - | - | - | - | - | - | - |
| Billing, webhook-only functions | 4 | 1 -> 0 | 1 -> 0 | 1 -> 0 | 1 -> 0 | 1 -> 0 | 1 -> 0 | 1 -> 0 | 1 -> 0 | 1 -> 0 | - |
| Helper functions | 7 | - | - | - | 3 -> 0 | - | - | - | - | - | - |
| Remove people | 1 | - | - | - | - | - | - | - | - | - | 1 -> 0 |

Each cell is the number of checks in that group that failed before and after. The per-check table is in `<temp>/ptest-r2/combined-table.md`. The before-run for the checklist-save checks is misleading, because the save function did not exist yet. I first ran tests in `scratchpad/pgtest`, but another process was writing to that folder, so I moved all testing to `scratchpad/ptest-r2`.

**What I changed**

New migrations: `supabase/migrations/20261229090000_access_controls.sql` and `supabase/migrations/20261229090100_data_and_storage.sql`. The original migrations are untouched.
- Paused people lose access on the server, not just in the app.
- Clients no longer see draft inspections. An old policy I had missed was still in force.
- Only managers can release or reopen. Workers can't set the release date directly.
- Managers can change only workers and clients, can't make themselves owner, and can't move a membership to another person.
- Handover can't be hijacked, and the new owner must be an active manager or worker.
- The billing function and the AI counter are callable only by the server.
- Site contacts have row security. The dashboard view keeps row security.
- Photo files are visible only to people who can view the inspection.
- Removing a person keeps their inspections, photos and comments.
- Checklist saves are one transaction, so a failed save keeps the old list.
- The site-documents bucket is private.
- Anonymous visitors get only the invite lookup.

Code:
- The browser gets only `VITE_` values. I built the app with a fake service key and confirmed it is absent from the bundle, where the original bundle contained it.
- Export is owner-only and downloaded with the owner's session.
- The Stripe webhook refuses unsigned requests and records an event only after it is applied. I sent an unsigned forged event to the original and fixed functions: the original accepted it, the fixed one returns 400.
- Checkout picks the Stripe price on the server from the plan name.
- The shared report checks for turned-off and expired links on the server.
- Team-only comments are left out of the AI summary.
- AI and markdown text is escaped, so injected HTML shows as text. I checked this.
- Removing a person removes them from this company only. The login is deleted only if they belong to no other company, and the owner can't be removed.
- Documents open through signed links. Photo uploads no longer overwrite files with the same name.
- `APP_URL` is required. The import script checks its settings. README updated.

**What you still need to do**

1. Create the Stripe prices and set `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS` in `.env` and as Supabase secrets. Checkout fails until they are set.
2. Set the Supabase secret `APP_URL`. The functions now refuse to start without it.
3. In `.env`, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Run `supabase db push`, then `supabase functions deploy`, then rebuild and upload the web app.
5. Rotate the service-role key only if a build made with the old config was ever uploaded anywhere.
6. Run the same checks against a staging Supabase project before launch.

**What I could not test**

- The edge functions over HTTP, apart from the webhook refusal. I typechecked all eight with Deno. Untested: the shared report, checkout, invites, removing people, export and summaries.
- The web app in a browser. I checked typecheck and build only.
- Against real Supabase. My test uses stand-ins for its auth and storage. I assumed its default grants to `anon` and `authenticated`, and I did not test signed-URL generation.
- Invite emails and Stripe itself.
