All 21 problems are fixed, plus one more the testing turned up, and the permission tests went from 135 wrong results to 0. The fixes are not deployed; that part is yours (list at the end).

## Proof

I loaded all the migration files into a throwaway Postgres 17 and tried 124 actions as 7 kinds of person (860 checks), once with the original 11 migrations and once with the new one added. Each cell below is the number of results that disagreed with the README, before → after.

| README row | Actions | Owner | Manager | Worker | Client | Paused worker | Other company | Not signed in |
|---|---|---|---|---|---|---|---|---|
| Inspections, checklists, photos | 40 | 0 → 0 | 0 → 0 | 0 → 0 | 7 → 0 | 29 → 0 | 3 → 0 | 3 → 0 |
| Release or reopen | 5 | 0 → 0 | 0 → 0 | 2 → 0 | 0 → 0 | 3 → 0 | 0 → 0 | 0 → 0 |
| Comments | 8 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 6 → 0 | 0 → 0 | 0 → 0 |
| Sites, contacts, documents | 19 | 0 → 0 | 0 → 0 | 2 → 0 | 5 → 0 | 11 → 0 | 5 → 0 | 5 → 0 |
| Share links | 11 | 1 → 0 | 1 → 0 | 2 → 0 | 2 → 0 | 2 → 0 | 2 → 0 | 2 → 0 |
| Invite people | 8 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| Change roles, pause access | 19 | 4 → 0 | 8 → 0 | 0 → 0 | 1 → 0 | 6 → 0 | 1 → 0 | 1 → 0 |
| Billing, export, removing, handing over | 14 | 3 → 0 | 2 → 0 | 2 → 0 | 2 → 0 | 3 → 0 | 5 → 0 | 4 → 0 |
| **Total** | 124 | 8 → 0 | 11 → 0 | 8 → 0 | 17 → 0 | 60 → 0 | 16 → 0 | 15 → 0 |

- **Normal use still works:** all 271 things the README says someone should be able to do still work after the fixes.
- **Functions called directly:** every database function was called as every person. Signed-out visitors could call 17 of them before; now only `invite_details`, which the invite page needs.
- **Existing data:** the new migration gives identical results on a database that already had data in it.
- **Server functions:** I ran the real function code under Deno against a stand-in Supabase API, 16 checks. Nine were wrong before and all pass now, including the forged Stripe event, export without login, a turned-off share link, and remove-member deleting a login.
- **Web app:** it type-checks and builds. With a fake key in `.env`, the old build contained the service-role key and the new one doesn't. The summary script-injection attack rendered as live HTML before and as plain text now.

The row-by-row table with every action and person is in `results.md`, in the test folder `<temp>/-test`.

**Not tested:**
- Nothing ran against real Supabase or real Stripe. Supabase's roles, default grants and storage tables are a stand-in I wrote; file access was tested as rules on the storage table, not through the storage service.
- Checkout price selection (problem 15) only type-checks, because it needs Stripe.
- The seven "(sim)" rows in `results.md` replay a server function's checks in SQL. Invite, checkout and billing-portal for the allowed roles were only tested that way; the Deno run covers the refusals.
- I didn't click through the changed screens in a browser: export download, opening documents, checklist save, photo upload.

## What I changed

- **New migration** `supabase/migrations/20261229170000_security_fixes.sql`; no old migration was edited. It covers:
  - access rules for site contacts, and the dashboard view no longer bypasses them
  - clients see only released reports and photos for their own sites
  - pausing blocks all access
  - role and pause changes follow the README, and hand-over is owner-only
  - the team list is staff-only
  - share-link tokens are private
  - only releasing can set the release stamp
  - the documents bucket is private
  - checklist saves are all-or-nothing
- **Extra problem found by the tests:** anyone could call `apply_subscription` and give any workspace the Business plan. Now only the server can.
- **Service key:** `vite.config.ts` exposes only the URL and anon key to the browser.
- **Server functions:**
  - export requires the owner
  - the webhook requires a Stripe signature, takes the plan from the price being paid, and lets failed events retry
  - checkout takes the price from the server
  - turned-off share links are refused
  - the AI summary gets only client-visible comments
- **Web app:**
  - summary text is escaped
  - each photo gets a unique file name
  - documents open through one-minute links
  - export downloads with the owner's session

## Behaviour that differs from before

- **Removing a member no longer deletes their login.** It takes them off the team and their sites; their inspections, photos and comments stay. Deleting a login in the Supabase dashboard also no longer wipes their work.
- **Role edits are narrower.** The owner can no longer create a second owner or turn a client into staff by editing the row. The app never offered either; they go through hand-over and invites.
- **Clients still see the name and address of their own site.** The README table says "No" for sites, but the report page needs it, so I kept it and added a line to the README.

## What you need to do

1. **Deploy:** `supabase db push`, `supabase functions deploy`, then rebuild and upload the web app.
2. **Set two new secrets:** `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS`, with your real Stripe price ids. They replace the ids in `src/lib/plans.ts`; checkout and the webhook fail without them.
3. **Check `STRIPE_WEBHOOK_SECRET` is set.** The webhook now refuses everything without it. For local testing use `stripe listen`, which signs events.
4. **Rotate the service-role key** if any build of the web app was ever deployed or shared, even a preview.
5. **Old document links stop working** once the bucket is private; that is intended. Photos already overwritten by a same-named upload can't be recovered.
6. **Click through once on staging:** export, opening a document, saving a checklist, uploading two photos, a real Stripe test checkout and a plan change in the portal.
