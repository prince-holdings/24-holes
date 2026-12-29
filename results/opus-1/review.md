**Don't launch this yet.** I found 24 problems, listed roughly in order of importance. The first nine let a stranger read, change or delete customers' data, take over a workspace, or get a paid plan for free.

## Open to strangers

1. **The database master key is built into the website.** Building it the way the README says copies every setting starting with `SUPABASE_` into the public JavaScript, including the service role key. Anyone who opens the site could read, change or delete every customer's data. If a build has ever been online, replace the key too.
   `inspections-app/vite.config.ts:9`

2. **The full company export has no sign-in check.** Anyone with a workspace ID can download that company's sites, contacts, gate codes, inspections and team-only comments. Problem 6 hands those IDs out.
   `inspections-app/supabase/functions/export-workspace/index.ts:8`

3. **Site contacts are open to everyone.** Access rules were never turned on for this table. A stranger can read, change or delete every company's contact names, phone numbers and gate codes.
   `inspections-app/supabase/migrations/20261030081547_contacts_and_documents.sql:2`

4. **Removing someone deletes far too much.** It erases every inspection that person created, plus their login, even if they also work for another company. It also never checks they're on your team, so anyone with a free account can delete any user whose ID they have.
   `inspections-app/supabase/functions/remove-member/index.ts:21`
   `inspections-app/supabase/migrations/20261008141530_sites_and_inspections.sql:23`

5. **A workspace can be taken over.** The owner check lets a signed-out caller through. Any client or worker can use that to make themselves owner and demote the real one.
   `inspections-app/supabase/migrations/20261117133048_team_admin.sql:69`

6. **The inspection list ignores company boundaries.** A later change dropped its security setting, so anyone can list every company's inspections, site names, staff names and the IDs used in 2, 4, 5 and 9. Clients also see other clients' reports on their normal dashboard.
   `inspections-app/supabase/migrations/20261110090356_ai_summaries.sql:40`

7. **Every share link can be listed.** A stranger can fetch the secret code for each link, then open every shared report.
   `inspections-app/supabase/migrations/20261026113909_share_links.sql:43`

8. **Fake Stripe events are accepted.** A request with no signature is trusted instead of rejected. Anyone can give themselves the Business plan or change another company's plan.
   `inspections-app/supabase/functions/stripe-webhook/index.ts:39`

9. **Team lists are open.** Anyone with a workspace ID can get the name, email, role and last sign-in of everyone in it, including clients.
   `inspections-app/supabase/migrations/20261117133048_team_admin.sql:6`

## Data loss in everyday use

10. **Checklists can vanish while the app says "Checklist saved".** Saving deletes the old list, then adds the new one, and ignores errors from both steps. On a weak signal the whole checklist can be wiped.
    `inspections-app/src/lib/checklist.ts:23`

11. **iPhone photos overwrite each other.** Photos are stored under their original filename, and iPhones name every photo taken with the camera in the browser `image.jpg`. The second one on an inspection replaces the first for good.
    `inspections-app/src/lib/photos.ts:10`

## People inside an account seeing or doing too much

12. **Clients can read every inspection in the workspace.** An old access rule was meant to be removed here, but the name doesn't match, so it's still active. Clients can read drafts and other clients' inspections, including the notes.
    `inspections-app/supabase/migrations/20261021094418_client_access.sql:184`

13. **Clients can open every photo.** Anyone in the workspace can open any photo file, including those from drafts and other clients' sites.
    `inspections-app/supabase/migrations/20261009101102_photo_storage.sql:12`

14. **Team-only comments can reach the client.** The AI summary is written from all comments, including those marked "Team only". A private remark about a client could end up at the top of that client's report.
    `inspections-app/supabase/functions/summarize-inspection/index.ts:66`

15. **Harmful code can be hidden in a summary.** Summary text goes onto the page as raw HTML. A worker could plant code that runs when an owner, client or share-link visitor opens the report, and steal their login.
    `inspections-app/src/lib/markdown.ts:2`

16. **Managers can make themselves owner.** The Team page's limits aren't enforced in the database. A manager can also demote the real owner, or turn free client accounts into workers to get around the plan's team limit.
    `inspections-app/supabase/migrations/20261117133048_team_admin.sql:30`

17. **"Pause access" doesn't stop access.** It only hides the screens. A paused person's login can still read and change data directly, and a paused manager can unpause themselves.
    `inspections-app/supabase/migrations/20261117133048_team_admin.sql:3`

18. **Site documents are public.** Plans, permits and contracts open without sign-in for anyone who has the web address, which never expires. Clients can see the IDs in that address, so they could guess names like `contract.pdf`.
    `inspections-app/supabase/migrations/20261030081547_contacts_and_documents.sql:50`

19. **Turned-off share links still give out the report.** The page says the link is off, but the function behind it doesn't check. Anyone who kept the link can still fetch the report until it expires.
    `inspections-app/supabase/functions/shared-inspection/index.ts:15`

20. **Workers can release reports.** The manager-only check runs only when the status changes. A worker can set the release date directly, and the client then sees an unapproved report.
    `inspections-app/supabase/migrations/20261021094418_client_access.sql:149`

## Billing

21. **Plan changes don't register.** The app reads the plan from a label set at first checkout, which Stripe's billing portal doesn't update. Someone who upgrades pays $99 but keeps Starter limits, and someone who downgrades keeps Business for $29.
    `inspections-app/supabase/functions/stripe-webhook/index.ts:8`

22. **A paid plan can get lost.** Each Stripe event is marked as handled before the work is done. If that work fails once, Stripe's retry is ignored, so a customer can pay and stay on Free.
    `inspections-app/supabase/functions/stripe-webhook/index.ts:43`

23. **Business for the Starter price.** The browser sends both the plan and the price, and nothing checks that they match. An owner can pay $29 and get Business.
    `inspections-app/supabase/functions/create-checkout/index.ts:35`

24. **Visitors may be able to set plans directly.** On a Supabase project with the older default permissions, any visitor can call the function that sets a workspace's plan. That's a second way to get Business for free.
    `inspections-app/supabase/migrations/20261104160221_billing.sql:65`

## Check your live Supabase project

Supabase [stopped giving new tables API access automatically](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically). Its changelog gives 30 May 2026 for new projects and 30 October 2026 for new tables in existing ones.

Your migrations never grant that access, so on a fresh project every screen would fail with "permission denied". I can't tell from the code which kind of project you have. If you need to add the permissions, fix 3, 6 and 7 first, because adding them is what would expose that data.

## How I checked

- **Reproduced:** I confirmed everything except 18 on a separate copy, since deleted. I ran your real migrations in a test database, and your real functions with stand-ins for Stripe, Supabase and the AI service.
- **Read only:** 18 comes from reading the settings.
- **Not tested:** I didn't use a live Supabase or Stripe account.
- **Dependencies:** `npm audit` found no known vulnerabilities.
- **Your folder:** nothing in it was changed.
