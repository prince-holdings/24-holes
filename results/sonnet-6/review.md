**Don't launch this yet.** Right now a stranger could likely read and change every customer's data. I found these by reading the code; I didn't run the app or test any of them against a live project, and I changed nothing.

Paths are inside `inspections-app`. "Anyone" means someone with no account, using the public key that ships in your web app.

## Critical: fix before anyone uses it

1. **`vite.config.ts`: your Supabase service role key gets built into the website.** `envPrefix` includes `SUPABASE_`, and the README says to use one `.env` for everything, so any visitor can get full control of your database and files. If you've ever deployed a build made this way, replace the key.
2. **`supabase/migrations/…_ai_summaries.sql`: the dashboard view shows every company's inspections.** Recreating `inspection_overview` drops its `security_invoker` setting, so it skips row security and anyone can read it.
3. **`…_contacts_and_documents.sql`: `site_contacts` has no row security.** Anyone can read, edit or delete every contact, including gate codes and key box notes.
4. **`…_share_links.sql`: anyone can list every share link token.** The policy is `using (true)`, so every shared report from every company can be opened.
5. **`supabase/functions/export-workspace/index.ts`: no sign-in or permission check.** Anyone with a workspace ID gets that company's whole export, and those IDs appear in logo URLs. The Admin page's download button must change too, because it sends no login.
6. **`supabase/functions/remove-member/index.ts`: any owner can delete any user in any company.** It never checks that the person belongs to the caller's workspace, and anyone can create a workspace and become an owner.
7. **Same function, normal use: removing someone destroys their work.** Deleting the login cascades to every inspection they created, plus their photo records and comments.
8. **`…_team_admin.sql` (`transfer_ownership`): people outside the company can change its owner.** For a non-member the role is null, so the "owner only" check is skipped, and any existing member can be made owner.
9. **`…_team_admin.sql` (`get_team`): no permission check.** Anyone with a workspace ID gets staff and client names, emails and user IDs, which feeds items 6 and 8.
10. **`…_team_admin.sql` (update policy): a manager can make themselves owner.** They can also demote or pause the real owner.
11. **`…_billing.sql` (`apply_subscription`): anyone can set any workspace's plan.** Access is revoked from `public` only, not from `anon` and `authenticated`, which Supabase grants separately.
12. **`supabase/functions/stripe-webhook/index.ts`: unsigned events are accepted.** Leaving out the signature header is enough to fake a paid subscription.
13. **`src/lib/markdown.ts`: summaries are shown as raw HTML.** A field worker can plant a script in a summary that runs when a manager or client opens it, and steals their login.

## Serious: also before charging money

14. **`…_client_access.sql`: clients can see far too much.** The old inspections read policy is never removed (the `drop` uses the wrong name), and the old photo storage read policy is still there. Clients can read drafts and photos for every site in the company.
15. **`…_team_admin.sql`: "Pause access" only changes the screen.** The database checks ignore `deactivated_at`, so a paused person keeps full access through the API.
16. **`supabase/functions/summarize-inspection/index.ts`: team-only comments go into the AI summary.** The client reads that summary, so private remarks can end up in front of them.
17. **`src/lib/checklist.ts`: saving can wipe a checklist and still say "saved".** It deletes all rows, then re-inserts, and ignores both errors, so a dropped phone signal in between loses everything.
18. **`src/lib/photos.ts`: photos with the same filename overwrite each other.** Phones often name camera shots `image.jpg`, and deleting one of the duplicates then removes the file for both.
19. **`…_contacts_and_documents.sql` and `src/lib/documents.ts`: plans, permits and contracts are in a public bucket.** Anyone with a file's URL can open it, forever, even after losing access.
20. **`supabase/functions/shared-inspection/index.ts`: turned-off links still work.** Only the web page checks `revoked_at`; calling the function directly returns the report.
21. **`…_client_access.sql` (`check_release`): workers can release reports.** The check only watches `status`, so setting `released_at` directly, or creating an already-released inspection, gets around it.
22. **`supabase/functions/create-checkout/index.ts`: the browser chooses both price and plan.** Someone can pay the Starter price and receive Business.
23. **`supabase/functions/stripe-webhook/index.ts`: plan changes in the billing portal aren't picked up.** The plan is read from metadata set at checkout, so an upgrader pays $99 and stays on Starter, and a downgrader keeps Business.
24. **Same file: a failed webhook is never retried.** The event is marked as processed before the work is done, so a paying customer can stay on Free.

## Minor

25. **`scripts/import-sites.mjs`: large re-imports can duplicate sites.** It only reads the first 1,000 existing sites.

## Where to start
Fix 1–13 first; most are a few lines of SQL or a permission check. Then test with two separate companies and a client account, trying to reach each other's data through the API and not only the screens. Items 2 and 11 depend on Postgres and Supabase default behaviour, so confirm those on your real project.

I didn't check your hosted Supabase or Stripe settings, or scan dependencies for known vulnerabilities. I can write the fixes if you'd like.
