**Not ready to launch.** As written, an outsider can read or destroy every customer's data, and paid plans can be had for free. I read all the code but did not run it, so these findings come from reading, not from live exploits; nothing was changed.

All paths are under `inspections-app/`.

## Critical: anyone on the internet, or any signed-up user

1. **Master database key ships to every browser** — `vite.config.ts`, `src/lib/env.ts`. The `SUPABASE_` prefix exposes `SUPABASE_SERVICE_ROLE_KEY` to the web build, and the `import.meta.env[name]` lookup makes Vite embed the whole env object in the bundle. If you build with the shared `.env` the README describes, anyone can pull the key from the site's JavaScript and read or delete everything.

2. **Export has no login check** — `supabase/functions/export-workspace/index.ts`, `supabase/config.toml` (`verify_jwt = false`). Anyone who has a workspace id can download that company's sites, contacts, access notes, inspections and internal comments. Finding 6 hands out those ids.

3. **"Remove member" can delete any account in the system** — `supabase/functions/remove-member/index.ts`. It checks the caller owns *a* workspace, then deletes the login for whatever `user_id` was sent without checking membership. Anyone can sign up, create a workspace and delete other companies' users. Even in normal use, the delete cascades to every inspection that person created, with its photos and comments, and to their memberships in other workspaces.

4. **Ownership can be hijacked** — `supabase/migrations/20261117133048_team_admin.sql` (`transfer_ownership`). The check `v_role <> 'owner'` is skipped when the caller is not a member at all, because the role is NULL. An outsider, even one not signed in, can make any existing member the owner and demote the real one, so a worker or client with a second account can take over.

5. **Site contacts have no access rules at all** — `supabase/migrations/20261030081547_contacts_and_documents.sql`. Row-level security is never enabled on `site_contacts`. With standard Supabase grants, anyone holding the public key can read, edit or delete every company's contact names, phone numbers and site access notes.

6. **Dashboard view leaks every company's inspections** — `supabase/migrations/20261110090356_ai_summaries.sql`. The `create or replace view inspection_overview` drops the `security_invoker` setting from the earlier migration, so the view bypasses row-level security. Any user can list every workspace's inspection titles, site names, assignee names and workspace ids.

7. **All share links are listable, and "turn off" does nothing** — `supabase/migrations/20261026113909_share_links.sql`, `supabase/functions/shared-inspection/index.ts`. The policy "Anyone with a link can check it" uses `using (true)`, so anyone can read every token and open every shared report. The function never checks `revoked_at`; only the web page does, so a turned-off link still returns the report.

8. **Stripe webhook accepts unsigned requests** — `supabase/functions/stripe-webhook/index.ts`. If the `stripe-signature` header is missing, the body is trusted as-is. Anyone can post a fake `customer.subscription.updated` event and give any workspace the Business plan for free.

## High: wrong people get access, or money is lost

9. **Managers can make themselves owner, and "Pause access" is cosmetic** — `supabase/migrations/20261117133048_team_admin.sql`, `src/pages/Team.tsx`, `src/hooks/useWorkspace.tsx`.
   - The update policy lets a manager change any column on any member row, including their own role to `owner` or the owner's role to `worker`.
   - Changing a client to a worker the same way gets round the plan's staff limit.
   - `deactivated_at` is only checked in the React code, so a paused person keeps full access through the API.

10. **Customers can pay the Starter price for Business** — `supabase/functions/create-checkout/index.ts`, `supabase/functions/stripe-webhook/index.ts`. `plan` and `price_id` both come from the browser and are never matched, and the plan granted is read from metadata. Any price id in your Stripe account works. Plan changes in the billing portal also never update the metadata, so a downgrade keeps Business and an upgrade gives nothing.

11. **Clients can see unreleased inspections and all photos** — `supabase/migrations/20261021094418_client_access.sql`.
    - The migration drops "Members can view workspace inspections", but the real policy is named "Members can view inspections", so the old one survives. Clients can read every inspection's title, notes and summary, including drafts and other sites.
    - The old storage policy "Members can view inspection photos" also survives, so clients can fetch every photo in the workspace.

12. **Workers can release inspections themselves** — same file (`check_release` trigger and the insert/update policies). The trigger only fires when `status` is updated. A worker can set `released_at` directly, or insert an inspection already released, and it becomes visible to the client without manager review.

13. **Script injection through the summary** — `src/lib/markdown.ts`, `src/components/SummaryCard.tsx`. The summary is turned into HTML with no escaping. A worker editing it, or AI output steered by a client's comment, can run script in the owner's session or on the public share page and steal logins.

14. **Team-only comments are fed into the client-facing summary** — `supabase/functions/summarize-inspection/index.ts`. It sends all comments to the AI, including internal ones. Private remarks can end up in the report the client reads.

15. **Team list is open to anyone** — `supabase/migrations/20261117133048_team_admin.sql` (`get_team`). There is no membership check. Anyone with a workspace id gets names, emails, roles and last sign-in times, plus the user ids needed for findings 3 and 4.

16. **Site documents bucket is public** — `supabase/migrations/20261030081547_contacts_and_documents.sql`, `src/lib/documents.ts`. Plans, permits and contracts are served without login at a predictable `workspace/site/filename` address. Links keep working after someone leaves.

## Serious bugs

17. **A failed webhook is never retried properly** — `supabase/functions/stripe-webhook/index.ts`. The event is recorded as seen before it is processed. If processing fails once, Stripe's retry is skipped and a paying customer stays on Free.

18. **Saving a checklist can wipe it** — `src/lib/checklist.ts`. It deletes all items, then inserts the new ones, and ignores errors on both. On a dropped phone connection the checklist is gone and the screen still says saved.

19. **Photos with the same filename overwrite each other** — `src/lib/photos.ts`. The path is just the cleaned filename, uploaded with `upsert: true`. Two photos with the same name (some phone cameras give every shot the same name) replace each other, and deleting one row removes the file for both.

20. **Smaller issues.**
    - `supabase/functions/invite-member/index.ts`: the workspace name goes unfiltered into emails to arbitrary addresses, so your domain can be used for phishing, up to 40 a day per account.
    - `accept_invite` in `supabase/migrations/20261021094418_client_access.sql`: a manager invite accepted by an existing worker is marked accepted without changing their role.

Fix 1 to 8 before anyone pays. If a build made with the real `.env` has ever been deployed, rotate the service role key.
