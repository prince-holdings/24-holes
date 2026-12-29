I found 21 problems worth fixing before launch, and the first nine let a stranger or any signed-up user read, change or destroy other customers' data. This comes from reading all the code; I didn't run the app or test anything against a live Supabase or Stripe account, and I changed nothing.

## Fix before launch: open to anyone on the internet or any signed-up user

1. **Master database key ships to every browser** — `vite.config.ts` and `src/lib/env.ts`. The build exposes every setting starting with `SUPABASE_`, which includes `SUPABASE_SERVICE_ROLE_KEY`, and the way `env.ts` reads settings makes Vite copy all of them into the public JavaScript. Anyone who finds the key there can read and delete every customer's data.

2. **Full data export needs no login** — `supabase/functions/export-workspace/index.ts` and `supabase/config.toml`. The function never checks who is calling, so anyone with a workspace id can download all its sites, contacts, inspections and internal comments. Workspace ids are visible in the photo addresses on every shared report.

3. **Site contacts have no access rules at all** — `supabase/migrations/20261030081547_contacts_and_documents.sql`. Row level security is never switched on for `site_contacts`. Anyone with the public key can read, edit or delete every company's contacts, including phone numbers and gate codes.

4. **Anyone can take over a workspace** — `transfer_ownership` in `supabase/migrations/20261117133048_team_admin.sql`. The owner check passes when the caller isn't a member at all, so an outsider can make any existing member the owner and demote the real one. A worker or client with a second account can make themselves owner.

5. **"Remove member" can delete any account, and deletes that person's inspections** — `supabase/functions/remove-member/index.ts`. It never checks that the person is in the caller's workspace, so any owner of a free workspace can delete any user of the app. Even used as intended, deleting the login also deletes every inspection, photo and comment that person created, and removes them from other companies they work for.

6. **Fake Stripe events are accepted** — `supabase/functions/stripe-webhook/index.ts`. If a request arrives without a signature header, the event is trusted as is. Anyone can give themselves the Business plan for free, or cancel another customer's plan.

7. **Every share link is listable, and "Turn off" doesn't work** — `supabase/migrations/20261026113909_share_links.sql` and `supabase/functions/shared-inspection/index.ts`. The policy lets anyone read the whole `share_links` table, tokens included, so every shared report is public. The function also never checks `revoked_at`, so a turned-off link still returns the report to anyone who calls it directly.

8. **The dashboard list leaks across companies** — `supabase/migrations/20261110090356_ai_summaries.sql`. Re-creating the `inspection_overview` view dropped its `security_invoker` setting, so it now ignores access rules. Anyone can list every company's inspection titles, site names and staff names, and clients see drafts and other clients' sites.

9. **Team lists are open** — `get_team` in `supabase/migrations/20261117133048_team_admin.sql`. There is no membership check, so anyone can fetch names, emails, roles and last sign-in times for any workspace. It also hands out the user ids needed for items 4 and 5.

## Serious: people inside a workspace can do more than they should

10. **Managers can make themselves owner** — the "Managers can update members" policy in `20261117133048_team_admin.sql`. It allows a manager to change any column on any member row; the role limits exist only in `src/pages/Team.tsx`. A manager can become owner, demote the owner, or turn free client seats into staff to get around the plan limit.

11. **"Pause access" only hides the screen** — `src/hooks/useWorkspace.tsx`. No database rule looks at `deactivated_at`, so a paused person can still read and change everything through the API. A paused manager can un-pause themselves.

12. **Script injection through the summary** — `src/lib/markdown.ts` and `src/components/SummaryCard.tsx`. The summary is turned into HTML without escaping, and any worker can save one. A worker could plant a script that runs in the owner's browser and steals their login. It also runs on the public share page, and AI output goes through the same path.

13. **Clients can download every photo in the workspace** — `supabase/migrations/20261009101102_photo_storage.sql`. The original "Members can view inspection photos" storage rule was never tightened when clients were added. A client can list and fetch photos from drafts and from other clients' sites.

14. **Site documents are public files** — `20261030081547_contacts_and_documents.sql` and `src/lib/documents.ts`. The `site-documents` bucket is public, so plans, permits and contracts open for anyone with the address, with no login. Removed or paused staff keep working links for as long as the file exists.

15. **Customers can pick their own price** — `supabase/functions/create-checkout/index.ts`. The plan name and the Stripe price id both come from the browser and are never matched up. Someone can pay the $29 price and be recorded as Business.

16. **A failed webhook is never retried** — `supabase/functions/stripe-webhook/index.ts`. The event is marked as processed before the work is done. If the work fails once, Stripe's retry is skipped and a paying customer stays on Free.

17. **Plan changes in the billing portal are ignored** — `supabase/functions/stripe-webhook/index.ts`. The plan is read from metadata set at first checkout, not from the price actually being paid. An upgrade to Business keeps Starter limits, and a downgrade keeps Business limits.

18. **Workers can release reports to clients** — `supabase/migrations/20261021094418_client_access.sql`. The manager-only check runs only when `status` is updated. A worker can set `released_at` directly, or create an inspection already marked released, and it becomes visible to the client without review.

19. **Team-only comments feed the client summary** — `supabase/functions/summarize-inspection/index.ts`. All comments, including internal ones, are sent to the AI. Private remarks can end up in the summary the client reads.

## Serious bugs that lose data

20. **Saving a checklist can wipe it** — `src/lib/checklist.ts`. It deletes all items, then inserts the new ones, and ignores errors from both steps. If the insert fails (bad signal, or a label over 300 characters), the checklist is gone and the screen still says "Checklist saved".

21. **Photos with the same file name overwrite each other** — `src/lib/photos.ts`. The storage path is just the file name and uploads replace existing files. Phones often give camera shots the same name (for example `image.jpg`), so new photos replace earlier ones. Deleting one of the duplicates then removes the file for all of them.

## Smaller

- `scripts/import-sites.mjs`: the "already exists" check only reads the first 1,000 sites, so re-running it for a large customer creates duplicates.

Items 1 to 9 are launch blockers. For item 1, treat the service role key as leaked if any build made with the real `.env` has been published, and replace it.
