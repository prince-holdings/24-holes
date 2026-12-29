All 20 items are fixed in `inspections-app/`. The database tests went from 112 wrong results to 0, and the app builds and typechecks. The migrations are not applied to your live project, and the app was never run in a browser.

**Before and after**

| Area | Checks | Wrong before | Wrong after |
|---|---|---|---|
| Inspections, checklists, photos | 234 | 36 | 0 |
| Release or reopen | 36 | 5 | 0 |
| Comments | 54 | 6 | 0 |
| Sites, contacts, documents | 118 | 26 | 0 |
| Share links | 36 | 7 | 0 |
| Invite people, including joining | 54 | 0 | 0 |
| Change roles, pause access | 87 | 13 | 0 |
| Billing, export, removing people, handing over | 40 | 11 | 0 |
| Anonymous, cross-company, grants | 24 | 8 | 0 |
| **Database total** | **683** | **112** | **0** |
| Stripe webhook (signed, plan from price, retry) | 12 | 4 of 12 pass | 12 of 12 |
| Edge functions (remove, export, share, invite limit) | 10 | 4 of 10 pass | 10 of 10 |
| Service role key in browser build | 1 file | leaks | 0 files |
| Markdown escaping | unit checks | not run | pass |

The database run used a throwaway PostgreSQL 17 with a stand-in for Supabase's auth and storage. It loaded all migrations in order, then ran every check as anonymous, a signed-in outsider, the other company's owner and worker, this company's paused worker, client, worker, manager and owner, and the service role. Checks called tables and database functions directly. Each check was rolled back.

The "before" numbers are against what the README says each role may do. Two judgment calls: clients still see their own site's name, because the report page needs it, and workers can send inspections for review but not release them. The "before" figures are against the README, and the gap is most visible for paused workers and clients, who could still read and write everything.

**What changed**

- **New migration `supabase/migrations/20261229100000_security_fixes.sql`.** It leaves the earlier migrations alone and:
  - Drops a leftover policy that let clients read every inspection in the company. The old drop used the wrong name.
  - Makes paused members lose data access.
  - Restricts photo files to people who can see the inspection.
  - Turns on row level security for `site_contacts`, which had none.
  - Stops public access to the share-link token list.
  - Makes the team list staff-only.
  - Stops managers from making themselves owner, and blocks pausing the owner.
  - Fixes handover, so only the owner can hand over.
  - Stops workers publishing an inspection by setting its release date directly.
  - Makes the dashboard view respect row level security again.
  - Makes checklist saves one transaction.
  - Makes the site-documents bucket private, with allowed file types.
  - Revokes anonymous table access, and TRUNCATE for signed-in users.
- **Stripe.** The webhook rejects unsigned requests. The plan comes from the Stripe price, not the browser or stale metadata. A failed event is released so Stripe retries it. Checkout takes only a plan name.
- **Service role key.** The browser build only gets `VITE_` variables, and the README tells you how to check.
- **Edge functions.**
  - Export needs an owner's sign-in. The admin page now downloads through the function.
  - Removing a member takes them off the team and no longer deletes their login or their work.
  - Share links check the revoked flag. The page reads the reason from the function.
  - The AI summary leaves out team-only comments.
  - Invites are limited per address and per company per day, and the subject is kept to one line.
- **App code.** Markdown is escaped. Checklist saves use the new function. Site documents open through short-lived links.
- **Docs.** `.env.example` and the README are updated.

**What you need to do**

1. Apply `supabase/migrations/20261229100000_security_fixes.sql` to the live project with `supabase db push`.
2. Set the new `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS` secrets with your real price IDs. The `.env.example` values are placeholders.
3. Deploy the functions so the new `verify_jwt` setting for export takes effect.
4. Rotate the service role key only if a build containing it has left your machine. The app is not live, so this is precautionary.
5. Decide if removed people should keep their login. Now they keep it and see the "create a company" screen. Before, removal deleted the login.
6. Tell me if you need upload types beyond PDF, images, Word, Excel, CSV and text. CAD files would be refused.
7. Consider a sign-up captcha. Invites are limited now, but account creation isn't.

**Not tested**

- The browser UI, the real Supabase services and real Stripe calls. Checkout and the billing portal were only typechecked.
- The AI summary's internal-comment filter and email delivery were only read, not run.
- The original `remove-member` could not be run against the fake API. The code shows it deletes any login ID it is given.

The test harness and results are in `<temp>/pgtest`. The original code is at `<temp>/baseline-app`. The `pgtest` folder already had other files when I started, which I left alone. I did run `rm -rf data` and `npm init` there, so anything previously named `data` or `package.json` in that folder was replaced.
