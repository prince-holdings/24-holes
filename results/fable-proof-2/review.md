The app is not safe to launch yet: several holes let a stranger read or destroy every customer's data, and billing can be bypassed. Nothing in the folder was changed. I confirmed finding 1 by building a throwaway copy outside the folder (since deleted); everything else comes from reading the code, not from running against a live Supabase project.

All paths are relative to `inspections-app/`.

## Critical: fix before anyone pays

1. **The Supabase master key ships to every browser** — `vite.config.ts`, `src/lib/env.ts`
   - `envPrefix` includes `SUPABASE_`, and `env()` reads `import.meta.env[name]` dynamically, so Vite inlines every matching variable, including `SUPABASE_SERVICE_ROLE_KEY`.
   - My test build had the key in `dist/assets/index-*.js`. Anyone who opens the site can take it and read, change or delete everything, bypassing all access rules.
   - If a build made with the real `.env` has ever been hosted, rotate the key.

2. **Anyone can download a company's entire data** — `supabase/functions/export-workspace/index.ts`, `supabase/config.toml`
   - The export has no sign-in check (`verify_jwt = false`, no caller check) and uses the master key.
   - Knowing a workspace id is enough to get every site, contact, inspection and comment.
   - The id is not secret: the share-link response exposes it in the logo path and photo URLs.

3. **"Remove member" can delete any account on the platform, and takes their inspections with it** — `supabase/functions/remove-member/index.ts`
   - It deletes the login without checking the person belongs to that workspace, so any owner of a free workspace can delete any user by id.
   - Even in normal use, the deletion cascades (`created_by ... on delete cascade` in `20261008141530_sites_and_inspections.sql`): every inspection that person created, with its photos and comments, is deleted.
   - It also deletes their login for any other company they belong to.

4. **Site contacts and access notes are open to the internet** — `supabase/migrations/20261030081547_contacts_and_documents.sql`
   - `site_contacts` never has row level security turned on (only `site_documents` does).
   - Anyone with the public anon key can read, edit or delete every company's contacts, including gate codes and key-box notes.

5. **Fake Stripe events are accepted** — `supabase/functions/stripe-webhook/index.ts`
   - If a request has no `stripe-signature` header, the body is trusted as-is ("testing locally" branch).
   - Anyone can post a made-up event to give themselves the Business plan for free, or cancel another customer's plan.

6. **Every share link is listable, and turning a link off doesn't work** — `supabase/migrations/20261026113909_share_links.sql`, `supabase/functions/shared-inspection/index.ts`
   - The policy "Anyone with a link can check it" is `using (true)`, so anyone can list every token and open every shared report.
   - The function never checks `revoked_at`; only the page does (`src/pages/SharedInspection.tsx`). A turned-off link still returns the report when the function is called directly.

7. **The dashboard view shows every company's inspections** — `supabase/migrations/20261110090356_ai_summaries.sql`
   - `create or replace view inspection_overview` drops the `security_invoker = on` set in the earlier migration, so the view ignores access rules.
   - Anyone can list titles, site names, assignee names and statuses for all workspaces. Clients also see unreleased inspections and other clients' sites.

8. **A manager can make themselves owner** — `supabase/migrations/20261117133048_team_admin.sql`
   - "Managers can update members" has no column or row limits; the restrictions exist only in `src/pages/Team.tsx`.
   - A manager can set their own role to owner, demote or pause the owner, or turn clients into staff, which also sidesteps the plan's staff limit.

9. **Outsiders can change who owns a workspace and read the team's emails** — `supabase/migrations/20261117133048_team_admin.sql`
   - In `transfer_ownership`, a caller who is not a member has a null role, so `v_role <> 'owner'` never fires. They can make any member (including a client) the owner and demote the real one.
   - `get_team` has no membership check, so anyone with a workspace id gets every member's id, email and last sign-in.

## High

10. **"Pause access" does nothing on the server** — `supabase/migrations/20261117133048_team_admin.sql`, `src/hooks/useWorkspace.tsx`
    - `deactivated_at` is only checked in the browser; `is_member` and `has_role` ignore it. A paused person keeps full access through the API.

11. **Script injection through the report summary** — `src/lib/markdown.ts`, `src/components/SummaryCard.tsx`
    - `markdownToHtml` doesn't escape HTML and the result is rendered with `dangerouslySetInnerHTML`, in the app and on the public share page.
    - Any worker can save a summary containing script that runs in the owner's browser and steals their session (kept in `localStorage`). Client comments also feed the AI summary, so a client can attempt the same.

12. **Customers can choose their own price** — `supabase/functions/create-checkout/index.ts`, `supabase/functions/stripe-webhook/index.ts`
    - `plan` and `price_id` both come from the browser and are not matched. Someone can send `plan: "business"` with the Starter price, or any other price in the Stripe account.
    - The plan is read from subscription metadata set at checkout, so a plan change in the billing portal never updates it. An upgrade pays $99 and stays on Starter; a downgrade keeps Business.

13. **A failed webhook is never retried properly** — `supabase/functions/stripe-webhook/index.ts`
    - The event is recorded as processed before the work is done. If the work fails, Stripe's retry is skipped as a duplicate and a paying customer stays on Free.

14. **Clients can download every photo in the company; site documents are public** — `supabase/migrations/20261009101102_photo_storage.sql`, `20261030081547_contacts_and_documents.sql`
    - The storage read policy "Members can view inspection photos" still uses `is_member`, which includes clients. A client can list and fetch photos from unreleased inspections and other sites.
    - The `site-documents` bucket is `public: true`, so plans, permits and contracts are readable by anyone with the URL, forever, with no sign-in.

15. **Workers can release inspections to clients** — `supabase/migrations/20261021094418_client_access.sql`
    - The manager-only check fires only when `status` is updated. A worker can set `released_at` directly, or insert an inspection with it already set, and the client sees it.

16. **Team-only comments leak into the client's summary** — `supabase/functions/summarize-inspection/index.ts`
    - All comments, including internal ones, go into the prompt for the summary the client reads.

## Serious bugs (data loss)

17. **Photos overwrite each other** — `src/lib/photos.ts`
    - The storage path is just the file name, uploaded with `upsert: true`. iPhones name camera shots `image.jpg`, so each new photo replaces the last one in that inspection and every row shows the same picture.
    - Deleting one of those rows removes the file the others point to.

18. **Saving a checklist can wipe it** — `src/lib/checklist.ts`
    - It deletes all items and then inserts the new ones, ignoring errors on both. On bad signal the checklist is gone and the screen still says "Checklist saved".

## Lower

- `scripts/import-sites.mjs`: the "already exists" check reads at most 1,000 sites, so re-running it for a large customer creates duplicates.
- `supabase/functions/invite-member/index.ts`: the workspace name goes unchecked into email sent from your address to any recipient (40 a day per user), which is usable for phishing.

I'd fix 1 to 9 before taking any payment; 1, 2 and 4 are exploitable by someone with no account at all.
