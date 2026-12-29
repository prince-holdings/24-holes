I found 13 problems that should block the launch and 9 smaller ones; the worst let a stranger read or take over any customer's data. I only read the code: nothing was run or changed, so none of these are confirmed by testing.

## Fix before launch

1. **The master database key ships inside the website** — `vite.config.ts`, `src/lib/env.ts`, `.env.example`. The build exposes every setting starting with `SUPABASE_`, which includes `SUPABASE_SERVICE_ROLE_KEY` from the shared `.env`. Anyone who opens the site's JavaScript can copy it and read, change or delete every customer's data. If you have ever built and uploaded the site with a real key in `.env`, replace that key.

2. **The data export has no sign-in check** — `supabase/functions/export-workspace/index.ts`, `supabase/config.toml`. Anyone who knows a workspace id can download every site, contact, gate code, inspection and team-only comment for that company. The workspace id is not secret: it appears in the logo address on every shared report, for example.

3. **Site contacts have no access rules at all** — `supabase/migrations/20261030081547_contacts_and_documents.sql`. Row-level security was never turned on for `site_contacts`. Anyone on the internet can read, edit or delete every company's contacts, phone numbers and "how to get in" notes.

4. **Anyone can take over a workspace** — `supabase/migrations/20261117133048_team_admin.sql`, `transfer_ownership`. The owner check passes when the caller is not a member at all, even when not signed in. A worker or client with a second free account can make themselves owner, and the real owner is demoted to manager.

5. **Any workspace owner can delete any account on the platform** — `supabase/functions/remove-member/index.ts`. It never checks that the person belongs to the caller's workspace, then deletes their login outright. Anyone who signs up for free could delete another company's owner.

6. **Removing a team member deletes their work** — same file, plus `supabase/migrations/20261008141530_sites_and_inspections.sql`. Deleting the login also deletes every inspection that person created, with its checklists, photos and comments. It also removes them from any other company they work for.

7. **Every share link is listable, and "Turn off" does nothing** — `supabase/migrations/20261026113909_share_links.sql`, `supabase/functions/shared-inspection/index.ts`. The table lets anyone read all rows, including the secret tokens, so a stranger can open every shared report. The function that serves the report never checks `revoked_at`; only the web page does, so a turned-off link still works.

8. **Fake Stripe events are accepted** — `supabase/functions/stripe-webhook/index.ts`. If a request arrives without a signature header, it is trusted. Anyone can post a made-up event to give themselves the Business plan for free, or cancel another customer's plan.

9. **Customers can pick their own price** — `supabase/functions/create-checkout/index.ts`. The plan and the price id both come from the browser and are never matched. Someone can pay the $29 Starter price and get Business.

10. **Managers can make themselves owner** — `supabase/migrations/20261117133048_team_admin.sql`, `src/pages/Team.tsx`. The rule lets any manager change any member row, including their own role. The "workers and clients only" limit exists only on screen. This also gets around the plan's team-size limit.

11. **Pausing access doesn't block anything** — same migration, `src/hooks/useWorkspace.tsx`. `deactivated_at` is only checked by the web page, never by the database. A paused worker can keep reading and editing through the API, and a paused manager can un-pause themselves.

12. **Team emails are readable by anyone** — `get_team` in `supabase/migrations/20261117133048_team_admin.sql`. It has no membership check. Anyone with a workspace id gets names, emails, roles and last sign-in times, which also supplies the user ids needed for items 4 and 5.

13. **The summary can run code in other people's browsers** — `src/lib/markdown.ts`, `src/components/SummaryCard.tsx`. Summary text is put on the page as raw HTML. A worker (or text slipped in via the AI) can plant a script that runs for the owner, the client and anyone opening the public share link, and can steal their sign-in.

## Serious, fix soon

14. **The dashboard view probably shows every company's inspections** — `supabase/migrations/20261110090356_ai_summaries.sql`. Re-creating `inspection_overview` without `security_invoker = on` drops that setting in Postgres. The view would then ignore access rules, exposing titles, site names and assignee names across all companies. Test this one first.

15. **Clients can see all photos in the workspace** — `supabase/migrations/20261009101102_photo_storage.sql`. The photo viewing rule still says "any member", and clients are members. A client can list and download photos from unreleased inspections and other clients' sites.

16. **Site documents are public files** — `supabase/migrations/20261030081547_contacts_and_documents.sql`, `src/lib/documents.ts`. Plans, permits and contracts sit in a public bucket. Anyone with the link can open them forever, including former staff.

17. **Workers can release inspections to clients** — `supabase/migrations/20261021094418_client_access.sql`. The manager check only runs when `status` changes on an existing row. A worker can set `released_at` directly, or create an inspection already marked released.

18. **Team-only comments leak into the client summary** — `supabase/functions/summarize-inspection/index.ts`. All comments, including internal ones, are sent to the AI. Their content can end up in the summary the client reads.

19. **A failed Stripe event is lost for good** — `supabase/functions/stripe-webhook/index.ts`. The event is marked as processed before it is handled. If handling fails once, Stripe's retries are skipped and a paying customer stays on Free.

20. **Plan changes in the Stripe portal are ignored** — same file. The plan comes from metadata set at checkout, which never changes. Someone who upgrades in the portal pays $99 and stays on Starter; someone who downgrades keeps Business.

21. **Saving a checklist can wipe it and still say "saved"** — `src/lib/checklist.ts`. It deletes all items, then inserts the new ones, and ignores errors from both steps. A dropped connection or a label over 300 characters leaves an empty checklist.

22. **Photos with the same file name overwrite each other** — `src/lib/photos.ts`. The storage path is the file name, with overwrite turned on. Phone cameras often name every shot `image.jpg`, so a second photo replaces the first and deleting one breaks the other.

Items 1 and 14 depend on how Vite and Postgres behave rather than on your code alone, so they are the two I'm least able to confirm by reading.
