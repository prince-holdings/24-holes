All 18 findings from the review are fixed, and the README's permission table now holds for every role I could test. The database suite goes from 112 of 145 checks passing before to 145 of 145 after.

## Results

Each cell is passing checks / total checks for that README line and person, before → after. Two checks are informational and not counted: whether a client can see their own site's name, and whether a client can post a non-internal comment.

| README line | Owner | Manager | Field worker | Client | Paused worker | Other company / no team | Not signed in |
|---|---|---|---|---|---|---|---|
| Inspections, checklists, photos | 2/2 → 2/2 | 2/2 → 2/2 | 6/7 → 7/7 | 7/10 → 10/10 | 0/2 → 2/2 | – | – |
| Release or reopen an inspection | 1/1 → 1/1 | 2/2 → 2/2 | 2/3 → 3/3 | 1/1 → 1/1 | 1/1 → 1/1 | – | – |
| Comments | 1/1 → 1/1 | 1/1 → 1/1 | 3/3 → 3/3 | 3/3 → 3/3 | 0/1 → 1/1 | – | – |
| Sites, contacts, documents | 2/2 → 2/2 | 4/4 → 4/4 | 7/8 → 8/8 | 3/4 → 4/4 | – | 0/1 → 1/1 | 1/1 → 1/1 |
| Share links | 1/1 → 1/1 | 4/4 → 4/4 | 2/3 → 3/3 | 1/2 → 2/2 | – | 0/1 → 1/1 | 0/1 → 1/1 |
| Invite people | 1/1 → 1/1 | 4/4 → 4/4 | 3/3 → 3/3 | 1/1 → 1/1 | 1/1 → 1/1 | 1/1 → 1/1 | 2/2 → 2/2 |
| Change roles, pause access | 3/4 → 4/4 | 2/6 → 6/6 | 1/1 → 1/1 | 1/1 → 1/1 | 1/1 → 1/1 | 1/1 → 1/1 | 1/1 → 1/1 |
| Billing, export, removing people, handing over | 3/3 → 3/3 | 3/3 → 3/3 | 3/3 → 3/3 | 2/2 → 2/2 | 1/1 → 1/1 | 1/2 → 2/2 | 0/1 → 1/1 |
| Companies never see each other's data | – | – | – | – | – | 12/15 → 15/15 | – |
| Not signed in, or signed in with no team | – | – | – | – | – | 1/1 → 1/1 | 6/9 → 9/9 |
| Database settings (not a README line) | – | – | – | – | – | – | 0/5 → 5/5 |

The "Other company" column is an owner of another company, plus a signed-in person with no team. The Owner and Manager rows for billing and export are checked through the same owner check the Edge Functions use.

The harness is in `<temp>/testing`. It needs a throwaway Postgres 17 on port 54400, which I left running. Rerun with `node run.mjs <migrations dir> <label>`, then `node report.mjs before after`.

## What I changed

**Database:** new migration `20261229100000_security_fixes.sql`. The earlier migrations are unchanged; I checked that byte for byte.
- **Clients could read every inspection in the company, drafts included.** An earlier migration dropped a policy under the wrong name, so the old one survived. This was not in my first review.
- Paused people lose access everywhere, not just in the screen.
- Photo files can only be opened by people who can see the inspection.
- Workers can no longer set release fields or insert an inspection that's already released.
- Site contacts now have row security. They had none.
- The site-documents bucket is private, and files download through signed links.
- Share tokens are no longer readable by anyone with the public key.
- Managers can't promote themselves or change owners. Owners can't make someone owner directly.
- Handing over ownership no longer works when signed out.
- Team emails are only returned to team members.
- The dashboard view respects permissions again.
- Database functions are no longer callable by anonymous users, except the public invite lookup.
- Accepting an invite turns a paused person back on.

**App and functions:**
- Only `VITE_` variables reach the browser. The canary check showed the service key in the built JavaScript before this change and not after.
- The AI summary is escaped before it's shown, and it no longer reads internal comments.
- Revoked share links are refused by the server, not just hidden.
- Stripe: the browser sends only a plan name. The server picks the price. Webhooks without a valid signature are rejected. Failed events are retried. Plans come from the price, so a portal change is respected.
- Export is owner-only and sends the owner's session.
- Removing a person takes them off the team only. It no longer deletes their login, which deleted everything they had created.
- Paused people no longer use up a seat.

## You still need to do

1. Run `supabase db push` for the new migration. I tested it on Postgres 17 with stand-ins for Supabase's auth and storage, not on your project.
2. In `.env`, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, plus the real `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS` IDs. Then run `supabase secrets set --env-file .env` and `supabase functions deploy`.
3. Make sure `STRIPE_WEBHOOK_SECRET` matches the webhook in Stripe. Test a plan change in the billing portal in Stripe's test mode.
4. Check the shared report. It shows the inspection's Notes field to clients. I left that as it was, but confirm those notes are meant for clients.
5. Decide whether clients should see their own site's name. The report needs it, so I allowed it. The README says clients have no access to sites.

## Not tested

- **Edge Functions were not run against a live Supabase.** I type-checked all eight with Deno. I ran the webhook and confirmed it rejects unsigned and wrongly signed requests. The other functions' permission checks are the same database checks the suite covers. Invite emails, the AI call, Stripe calls, the export file, and the share endpoint's responses are untested.
- **The UI was not opened in a browser.** The type check and the production build pass.
- **The database test is not Supabase itself.** It uses Postgres 17 with my own stand-ins for Supabase's auth and storage, and it assumes Supabase's default grants.
