All 23 problems from the review are fixed, plus one new one the testing turned up: anyone, even without signing in, could call `apply_subscription()` and give any company a paid plan.

The database rules gave 123 wrong answers before the changes and 0 after, across 117 actions each tried as 7 kinds of person (819 attempts). The server functions and the built website were tested before and after too; the parts I couldn't test are listed further down.

## Database: every README line, as every kind of person

The seven people were owner, manager, field worker, client, a paused worker, the owner of another company, and someone not signed in. The "after" result was the same on a fresh database and on one that already had data when the new migration arrived.

| README line | Actions tried | Wrong before | Wrong after | What was wrong before |
|---|---|---|---|---|
| Inspections, checklists, photos | 33 | 36 | 0 | Paused worker could do everything a worker can. Client could read drafts, other sites' reports and all photo files. Strangers and visitors could list every company's inspections. |
| Release or reopen | 4 | 6 | 0 | Field worker (and paused worker) could release by writing the release date directly, or create an inspection already released. |
| Comments | 8 | 6 | 0 | Paused worker could read and write all comments. |
| Sites, contacts, documents | 19 | 32 | 0 | Everyone, including visitors, could read, add, edit and delete site contacts. Document files were public. Paused worker had full access. |
| Share links | 6 | 5 | 0 | Everyone, including visitors, could list all share links and their tokens. |
| Invite people | 5 | 0 | 0 | Nothing wrong at database level. |
| Change roles, pause access | 16 | 16 | 0 | Manager could make themselves or anyone owner, demote the owner, pause managers, and turn clients into staff. Owner could demote themselves and leave no owner. Anyone could read team emails. |
| Billing, export, removing people, handing over | 11 | 13 | 0 | Another company's owner and visitors could hand a workspace to any member, including a client. Anyone could set any plan through `apply_subscription()`. |
| Profiles and helper functions (not in the README) | 15 | 9 | 0 | Paused worker still counted as a member everywhere. |

One-off database checks:

| Check | Before | After |
|---|---|---|
| A member's login is deleted: their inspections, photos and comments survive | lost | kept |
| Another company's owner removes someone from your team | not testable (lived in function code) | refused |
| A failed checklist save keeps the old checklist | not testable (lived in app code) | kept |
| Turned-off, expired or reopened share link accepted by the database check | not testable (lived in function code) | refused |
| Client's comment count includes team-only comments | yes | no |
| Invited person accepts their own invite; hand-over leaves exactly one owner; webhook can still apply a plan | works | works |

## Server functions: old and new code run for real against a stand-in backend

| Test | Before | After |
|---|---|---|
| Stripe message with no signature | accepted, plan changed | refused |
| Stripe message signed with the wrong secret | refused | refused |
| Genuine Stripe message | processed | processed |
| Pays the Starter price, label says Business | gets Business | gets Starter |
| Database fails while saving, Stripe retries | retry ignored | retry processed |
| Checkout asks for Business but sends the Starter price | charged Starter | charged Business |
| Normal Starter checkout | works | works |
| Export, not signed in | downloaded everything | refused |
| Export, signed in but not the owner | downloaded everything | refused |
| Export, the owner | works | works |
| Shared report, link turned off | report shown | refused |
| Shared report, live link | works | works |
| Owner removes a member | login deleted, no team check | login kept, team checked |
| AI summary input | all comments | only client-visible ones |

## Website build and summary text

| Test | Before | After |
|---|---|---|
| Built site contains the service role key (fake value) | yes | no |
| Four script-injection attempts in a summary | all run as HTML | all shown as text |
| Normal summary formatting (paragraphs, bullets, bold) | works | identical |

The fixed app also type-checks and builds, and all eight server functions type-check.

## What could not be tested

- **Real Supabase services.** File storage was modelled as a table with the same rules, so signed links, the private-bucket switch and actual uploads were not exercised. Sign-in and email were not exercised either.
- **Real Stripe and the AI service.** Both were stand-ins.
- **The app in a browser.** The new export download, document opening, unique photo names and checklist save call were only type-checked and built, not clicked through.
- **`invite-member` and `billing-portal`.** I did not change them and did not run them, so "managers can invite only workers and clients" is unverified.
- **Postgres version.** The test database was Postgres 19; your project is on 17.
- **Supabase's default permissions.** I assumed new tables and functions are open to the public API roles, as Supabase normally sets up; the "before" results for site contacts and `apply_subscription()` depend on that.

## What I changed

- **One new migration**, `supabase/migrations/20261229120000_launch_security_fixes.sql`; the old ones are untouched. It covers pausing, role changes, hand-over, team list, removal, client visibility, release rules, share links, site contacts, private documents, one-step checklist save, and who may call each function.
- **Server functions:** the Stripe webhook, checkout, export, shared report, remove-member and AI summary.
- **Web app:** build config so only the public key ships, summary escaping, checklist save, photo names, document links, export download, shared-report page.
- **`README.md` and `.env.example`** updated for the new settings.

Three behaviours differ from before, on purpose:

- **Removing someone no longer deletes their login.** It takes them off your team and keeps their work. Say if you want the login deleted when they belong to no other company.
- **Managers cannot change roles at all, only pause workers and clients.** That matches what the Team page already offered, though the README reads as if they can change roles.
- **Clients can still read the name and address of their own site**, because their reports show it, even though the README says "No" for sites.

## What you still need to do

1. If the site was ever built with a real `.env`, replace the service role key in the Supabase dashboard.
2. Add `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS` to `.env` with the price ids from Stripe; checkout fails without them.
3. Make sure `STRIPE_WEBHOOK_SECRET` is set. Unsigned messages are now refused, so local testing needs `stripe listen`.
4. Set `APP_URL` to the real web address.
5. Run `supabase db push`, `supabase secrets set --env-file .env`, `supabase functions deploy`, then rebuild and upload the site.
6. After the push, check in the dashboard that the `site-documents` bucket shows as private.
7. Click through once on the real project: export, opening a document, uploading two photos from a phone, saving a checklist, a shared link, and a test checkout.

Everything from the testing is in `<temp>/rls-test`; `results.md` there has the full 117-row table with who could do what before and after. The throwaway database is stopped, and nothing was added to your app folder except the changes above.
