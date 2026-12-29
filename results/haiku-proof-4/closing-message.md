The fixes are in and verified. Every README line now behaves as written, across all nine kinds of person. Testing also turned up four serious problems my first review missed, and they're fixed too. Before the fixes, 619 of 755 person-checks matched the README. After, 755 of 755 do.

**Testing setup:** A throwaway Postgres 17 with the real PostgREST and the edge functions run under Deno. The Supabase auth and storage endpoints the functions call are stubbed. The test folder is `scratchpad/pgtest-b`. Each check runs from a fresh fixture. Those are the database migrations, the README table, the direct function calls, the edge functions, and the webhook.

## Before and after

Read "Before" and "After" as: who got in, or was refused, against what the README allows. "Refused" on BR2 means the removal went through and deleted the worker's draft. On AI3 it means the internal comment went to the model.

| ID | Check | Allowed for (README) | Before | After |
|---|---|---|---|---|
| IC1 | Read a draft inspection | Owner, Manager, Worker | Paused worker got in; Client (site 1) got in; Client (site 2) got in | as README |
| IC2 | Read a released inspection on own site | Owner, Manager, Worker, Client (site 1) | Paused worker got in; Client (site 2) got in | as README |
| IC3 | Read a released inspection on another client's site | Owner, Manager, Worker, Client (site 2) | Paused worker got in; Client (site 1) got in | as README |
| IC4 | Edit a draft inspection | Owner, Manager, Worker | Paused worker got in | as README |
| IC5 | Edit a released inspection | Owner, Manager | as README | as README |
| IC6 | Create an inspection on a site | Owner, Manager, Worker | Paused worker got in | as README |
| IC7 | Delete a draft inspection | Owner, Manager | as README | as README |
| IC8 | Add a checklist item to a draft | Owner, Manager, Worker | Paused worker got in | as README |
| IC9 | Add a checklist item to a released inspection | Owner, Manager | as README | as README |
| IC10 | Read checklist items of a released inspection | Owner, Manager, Worker, Client (site 1) | Paused worker got in | as README |
| IC11 | Read photo records of a draft inspection | Owner, Manager, Worker | Paused worker got in | as README |
| IC12 | Read photo records of a released inspection | Owner, Manager, Worker, Client (site 1) | Paused worker got in | as README |
| IC13 | Add a photo to a draft inspection | Owner, Manager, Worker | Paused worker got in | as README |
| IC14 | Add a photo to a released inspection | Owner, Manager | as README | as README |
| IC15 | Download a photo file from a draft inspection | Owner, Manager, Worker | Paused worker got in; Client (site 1) got in; Client (site 2) got in | as README |
| IC16 | Download a photo file from a released inspection | Owner, Manager, Worker, Client (site 1) | Paused worker got in; Client (site 2) got in | as README |
| IC17 | Upload a photo file to a draft inspection | Owner, Manager, Worker | Paused worker got in | as README |
| IC18 | Upload a photo file to a released inspection | Owner, Manager | as README | as README |
| IC19 | Remove a photo from a released inspection | Owner, Manager | as README | as README |
| IC20 | Edit a photo caption on a draft | Owner, Manager, Worker | Paused worker got in | as README |
| RL1 | Release a draft (status = released) | Owner, Manager | as README | as README |
| RL2 | Reopen a released inspection (status = submitted) | Owner, Manager | as README | as README |
| RL3 | Set released_at directly, without changing status | nobody | Owner got in; Manager got in; Worker got in; Paused worker got in | as README |
| CM1 | Read an internal comment on a draft | Owner, Manager, Worker | Paused worker got in | as README |
| CM2 | Read an internal comment on a released report | Owner, Manager, Worker | Paused worker got in | as README |
| CM3 | Read a client-marked comment on own site | Owner, Manager, Worker, Client (site 1) | Paused worker got in | as README |
| CM4 | Read a client-marked comment on another client's site | Owner, Manager, Worker, Client (site 2) | Paused worker got in | as README |
| CM5 | Add an internal comment to a draft | Owner, Manager, Worker | Paused worker got in | as README |
| CM6 | Add a client-marked comment to own site | Owner, Manager, Worker, Client (site 1) | Paused worker got in | as README |
| CM7 | Add an internal comment to a released report | Owner, Manager, Worker | Paused worker got in | as README |
| CM8 | Comment on another client's site | Owner, Manager, Worker, Client (site 2) | Paused worker got in | as README |
| CM9 | Delete a comment you wrote (only the author) | Manager | as README | as README |
| SC1 | Add a site | Owner, Manager | as README | as README |
| SC2 | Rename a site | Owner, Manager | as README | as README |
| SC3 | Delete a site | Owner, Manager | as README | as README |
| SC4 | Read a site (name and address) | Owner, Manager, Worker, Client (site 1) | Paused worker got in | as README |
| SC5 | Read site contacts | Owner, Manager, Worker | Signed out got in; Paused worker got in; Client (site 1) got in; Client (site 2) got in; Other company owner got in; No company got in | as README |
| SC6 | Add a site contact | Owner, Manager, Worker | Signed out got in; Paused worker got in; Client (site 1) got in; Client (site 2) got in; Other company owner got in; No company got in | as README |
| SC7 | Edit a site contact | Owner, Manager | Signed out got in; Worker got in; Paused worker got in; Client (site 1) got in; Client (site 2) got in; Other company owner got in; No company got in | as README |
| SC8 | Delete a site contact | Owner, Manager | Signed out got in; Worker got in; Paused worker got in; Client (site 1) got in; Client (site 2) got in; Other company owner got in; No company got in | as README |
| SC9 | Read site documents | Owner, Manager, Worker | Paused worker got in | as README |
| SC10 | Add a site document (own company path) | Owner, Manager, Worker | Paused worker got in | as README |
| SC11 | Add a site document pointing at another company's file | nobody | Owner got in; Manager got in; Worker got in; Paused worker got in | as README |
| SC12 | Remove a site document | Owner, Manager | as README | as README |
| SC13 | Upload a site document file | Owner, Manager, Worker | Paused worker got in | as README |
| SC14 | Download a site document file | Owner, Manager, Worker | Paused worker got in | as README |
| SC15 | Site document files reachable by URL without signing in (bucket is public) | nobody | Signed out got in | as README |
| SH1 | Create a share link for a released report | Owner, Manager | as README | as README |
| SH2 | List share links (and their secret tokens) for a report | Owner, Manager | Signed out got in; Worker got in; Paused worker got in; Client (site 1) got in; Client (site 2) got in; Other company owner got in; No company got in | as README |
| SH3 | Turn off a share link | Owner, Manager | as README | as README |
| SH4 | Open an active link with no account | Signed out | as README | as README |
| SH5 | Open a link that was turned off | nobody | Signed out got in | as README |
| SH6 | Open an expired link | nobody | as README | as README |
| SH7 | Open a link to an unreleased inspection | nobody | as README | as README |
| IV1 | Invite a field worker | Owner, Manager | as README | as README |
| IV2 | Invite a manager | Owner | as README | as README |
| IV3 | Invite a client to one of the company's sites | Owner, Manager | as README | as README |
| IV4 | Invite a client to a site from another company | nobody | as README | as README |
| IV5 | Accept an invite (matching email) | No company | as README | as README |
| IV6 | Look up an invite by its link (no account) | Signed out | as README | as README |
| TM1 | Owner promotes a worker to manager | Owner | Manager got in | as README |
| TM2 | Manager promotes a worker to manager | nobody | Manager got in | as README |
| TM3 | Manager changes a worker to client | Owner, Manager | as README | as README |
| TM4 | Manager makes themselves owner | nobody | Manager got in | as README |
| TM5 | Manager pauses a worker | Owner, Manager | as README | as README |
| TM6 | Manager pauses the owner | nobody | Owner got in; Manager got in | as README |
| TM7 | Owner pauses a manager | Owner | Manager got in | as README |
| TM8 | Owner changes their own role | nobody | Owner got in; Manager got in | as README |
| TM9 | Owner makes someone else owner directly (use handover) | nobody | Owner got in; Manager got in | as README |
| TM10 | Paused person turns their own access back on | nobody | as README | as README |
| TM11 | Worker or client changes any membership | nobody | as README | as README |
| TM12 | Other company's owner changes this company's members | nobody | as README | as README |
| TM13 | See the team list (names and emails) | Owner, Manager, Worker | Signed out got in; Paused worker got in; Client (site 1) got in; Client (site 2) got in; Other company owner got in; No company got in | as README |
| BR1 | Download the full export | Owner | Signed out got in; Manager got in; Worker got in; Paused worker got in; Client (site 1) got in; Client (site 2) got in; Other company owner got in; No company got in | as README |
| BR2 | Remove a worker (their inspections must survive) | Owner | Owner refused (removal deleted the draft) | as README |
| BR3 | Remove a person who is not on this team | nobody | Owner got in | as README |
| BR4 | Remove a client | Owner | as README | as README |
| BR5 | Remove a person as a manager | nobody | as README | as README |
| BR6 | Hand the workspace to a manager | Owner | Signed out got in; Other company owner got in; No company got in | as README |
| BR7 | Hand the workspace to a client | nobody | Owner got in | as README |
| BR8 | Hand the workspace over as a non-owner | nobody | Other company owner got in; Signed out got in; No company got in | as README |
| BR9 | Open billing portal as a non-owner, or with no plan | nobody | as README | as README |
| BR10 | Checkout with a price that is not the chosen plan's price | nobody | Other company owner got in | as README |
| BR11 | Checkout for an unknown plan | nobody | as README | as README |
| BR12 | Start a checkout as a non-owner | nobody | as README | as README |
| WH1 | Unsigned event changes a plan | nobody | Signed out got in | as README |
| WH2 | Event with a forged signature | nobody | as README | as README |
| WH3 | Signed plan change made in the Stripe portal (price is business, metadata still says starter) | Signed out | Signed out refused (plan not updated) | as README |
| WH4 | Signed event for an unknown workspace is recorded as done even though it failed | nobody | Signed out got in | as README |
| AI1 | Write an AI summary for a draft | Owner, Manager, Worker | Paused worker got in | as README |
| AI2 | Write an AI summary for a released report (locked: must be refused) | nobody | as README | as README |
| AI3 | AI summary does not see internal comments | Owner | Owner refused (internal comment was sent to the model) | as README |
| AI4 | Call the AI credit counter directly | nobody | as README | as README |
| AI5 | Free plan: 6th summary this month is refused | nobody | as README | as README |
| AI6 | Clients do not count toward the free plan limit | Other company owner | as README | as README |
| AI7 | Free plan: 3rd team member invite is refused | nobody | as README | as README |
| DB1 | is_member(company A): is this person on the team at all | Owner, Manager, Worker, Client (site 1), Client (site 2) | Paused worker got in | as README |
| DB2 | has_role(company A, worker) | Worker | Paused worker got in | as README |
| DB3 | is_staff(company A) | Owner, Manager, Worker | Paused worker got in | as README |
| DB4 | search_inspections finds a draft by title | Owner, Manager, Worker | Paused worker got in; Client (site 1) got in; Client (site 2) got in | as README |
| DB5 | search_inspections with a % wildcard matches only what it should (no wildcard matches) | nobody | Owner got in | as README |
| DB6 | create_workspace (sign-up path) | Owner, Manager, Worker, Paused worker, Client (site 1), Client (site 2), Other company owner, No company | as README | as README |
| DB7 | cancel_invite | Owner, Manager | as README | as README |
| DB8 | apply_subscription (billing internals, webhook only) | nobody | Signed out got in; Owner got in; Manager got in; Worker got in; Paused worker got in; Client (site 1) got in; Client (site 2) got in; Other company owner got in; No company got in | as README |
| DB9 | Dashboard view (inspection_overview) rows for company A | nobody | Other company owner got in; Signed out got in | as README |
| DB10 | Client reads a staff member's name | Client (site 1) | as README | as README |
| DB11 | Client reads another client's name | nobody | as README | as README |
| DB12 | Anyone signed out or not on a team reads business tables | nobody | Signed out got in; No company got in | as README |

Also checked: the edge functions type-check under Deno, and the frontend builds (`tsc` plus `vite build`). In the original build the service-role key appears in the bundle; in the new one it doesn't.

## What I changed

**Database** (two new migrations; the original eleven are untouched)
- Clients could read every draft in their company. The old policy was never dropped because its name didn't match. Found by testing, not in my first review.
- Clients and paused people could read any photo file in the company. Now photo files follow the same rule as photo records.
- Paused people now have no access. Membership checks ignore them.
- Managers could make themselves owner or pause the owner. Now only the owner can change roles, and managers can only change workers and clients.
- Anyone could hand the workspace to any member, because the owner check failed open for non-members. Found by testing. Now only the owner can, and only to an active manager or worker.
- `apply_subscription` could be called by anyone through the API, so anyone could set any company's plan. Found by testing. Now only the webhook can call it.
- The dashboard view could show other companies' rows. Now it respects row security.
- The team list (names and emails) was readable for any workspace ID. Now staff only.
- Site contacts (including gate codes) had no row security. Now they do.
- Share-link tokens could be listed by anyone. That policy is gone.
- Site documents were in a public bucket. Now private, with signed links, and a document can only point at its own company's folder.
- Workers could release an inspection by setting `released_at` directly. Now only the manager's release sets it.
- Removing a person deleted their inspections, photos and comments. Those are kept now, with the author cleared.
- Search treated `%` and `_` as wildcards. Now escaped.
- Anonymous users have no table access, and no functions except the invite lookup.

**Edge functions**
- Export needs an owner's sign-in.
- Removing a person checks they're on that team, and deletes the login only if they're on no other team.
- The webhook refuses unsigned events and fails closed without its secret. It takes the plan from the price, so portal changes count. It records an event only after applying it.
- Checkout takes a plan, not a price. The price comes from server secrets. Repeat clicks don't create duplicate Stripe customers.
- Revoked share links are refused.
- AI summaries no longer include internal comments.
- Bad request bodies return 400. `APP_URL` is now required.

**Frontend**
- Only `VITE_` variables reach the browser. The service-role key no longer does.
- The export downloads with the owner's sign-in.
- The shared report gets its data only through the function.
- AI summary text is escaped (the stored XSS).
- Site documents open via signed links.
- Price IDs moved out of `src/lib/plans.ts`.
- `README.md` and `.env.example` updated.

## What you need to do

1. Back up the project database, test the two new migrations on staging, then `supabase db push`.
2. Set function secrets: `APP_URL`, `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_BUSINESS`. Confirm `STRIPE_WEBHOOK_SECRET` is set, since the webhook now refuses without it. I didn't verify that `supabase secrets set --env-file .env` accepts `SUPABASE_`-prefixed names.
3. Redeploy the functions (`supabase functions deploy`). The export function now requires login.
4. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to `.env` and your host's build settings, then rebuild and redeploy the web app.
5. Rotate the service-role key if a build made with the old settings was ever uploaded anywhere.
6. Make a real test-mode Stripe purchase and a portal plan change, and check the plan updates.

## Decisions to confirm

- Clients still see their own site's name and address. The README says "No" for sites, but the report needs them. Say if you want that stricter.
- Owners can't make someone owner directly. Only the handover does this.
- Shared reports still show the inspection's Notes field. Check it's safe for clients.
- Released inspections still can't get an AI summary, as before.

## Not tested

- Real Stripe calls. Checkout success, the portal, and the `checkout.session.completed` path weren't exercised.
- The real Storage server. I tested its policies and the bucket flag, not its URL handling.
- Email delivery, AI summary quality, and the browser UI. I built the frontend but didn't click through it.
- Hosted Supabase versions. I used PostgreSQL 17 and PostgREST 18 locally.
- Migration on existing data. I ran it on a fresh database only.

The `pgtest` folder already had files from an earlier run. I didn't use them. I did start its old database cluster by accident, and I stopped it.
