I found 20 problems worth fixing before launch, nine of them serious enough that a stranger on the internet could read or destroy customer data. This comes from reading every file in the folder; nothing was run or changed, so none of it is tested against a live instance.

Items 1 and 5 rest on how Vite and Postgres behave, which I'm recalling from memory rather than having checked here. Several also assume Supabase's default grants on public tables and functions.

## Critical: open to anyone on the internet

1. **The Supabase service-role key ships in the browser bundle.**
   `inspections-app/vite.config.ts` and `inspections-app/src/lib/env.ts`
   `envPrefix: ["VITE_", "SUPABASE_"]` exposes every `SUPABASE_*` variable, and `import.meta.env[name]` makes Vite inline the whole env object. Because the README has one shared `.env`, `SUPABASE_SERVICE_ROLE_KEY` ends up in the public JS, giving anyone full read/write over every customer's data.

2. **The full data export needs no login.**
   `inspections-app/supabase/functions/export-workspace/index.ts` (and `verify_jwt = false` in `supabase/config.toml`)
   Anyone who calls the URL with a workspace id gets every site, contact, inspection, photo path and team-only comment for that company. Workspace ids leak through item 5.

3. **Site contacts have no row-level security.**
   `inspections-app/supabase/migrations/20261030081547_contacts_and_documents.sql`
   `site_contacts` never gets `enable row level security`. Anyone with the public anon key can read, change or delete every customer's contacts, including phone numbers and gate codes.

4. **Every share link is listable, and "turn off" does nothing.**
   `inspections-app/supabase/migrations/20261026113909_share_links.sql` and `inspections-app/supabase/functions/shared-inspection/index.ts`
   The policy "Anyone with a link can check it" uses `using (true)`, so anyone can download all tokens and open every shared report. The function never checks `revoked_at` (only the page does), so a turned-off link still works when called directly.

5. **The dashboard view bypasses row-level security.**
   `inspections-app/supabase/migrations/20261110090356_ai_summaries.sql`
   `create or replace view inspection_overview` drops the `security_invoker = on` option set in the earlier migration. Anyone, signed in or not, can then list every company's inspections: titles, site names, statuses, assignee names and workspace ids.

6. **The Stripe webhook accepts unsigned events.**
   `inspections-app/supabase/functions/stripe-webhook/index.ts`
   If the `stripe-signature` header is missing, the code parses the body and trusts it. Anyone can post a fake `customer.subscription.updated` to give themselves Business for free, or downgrade a paying customer and overwrite their Stripe customer id.

7. **"Remove member" can delete any account and wipes their inspections.**
   `inspections-app/supabase/functions/remove-member/index.ts`
   It never checks that `user_id` belongs to the caller's workspace, so anyone who creates a free workspace can delete any user's login in the whole system. Even in normal use, deleting the login cascades (`inspections.created_by`, `photos.uploaded_by`, `comments.author_id` are `on delete cascade`). Removing a departed worker erases every inspection they created, and removes them from other companies too.

8. **Ownership can be taken over by any member, including a client.**
   `inspections-app/supabase/migrations/20261117133048_team_admin.sql`
   In `transfer_ownership`, a caller who isn't a member has a NULL role, and `NULL <> 'owner'` doesn't raise. A worker or client can sign up a second throwaway account and call it to make themselves owner and demote the real one.

9. **The team list is readable for any workspace.**
   `inspections-app/supabase/migrations/20261117133048_team_admin.sql` (`get_team`)
   The function is security definer with no membership check, so anyone can pull the names, emails, user ids and last sign-in times of another company's team. Those user ids feed items 7 and 8.

## High: inside a company, or costing you money

10. **Managers can make themselves owner.**
    `inspections-app/supabase/migrations/20261117133048_team_admin.sql`
    The "Managers can update members" policy has no column or row limits; the restrictions are only in `src/pages/Team.tsx`. A manager can set their own role to `owner`, demote the owner, or promote clients to staff past the plan limit.

11. **"Pause access" only hides the UI.**
    `inspections-app/supabase/migrations/20261006083012_workspaces.sql` (`is_member`, `has_role`) and `inspections-app/src/hooks/useWorkspace.tsx`
    `deactivated_at` is checked only in the browser. A paused person can still read and write everything through the API with their existing login.

12. **Checkout trusts the price and plan sent by the browser.**
    `inspections-app/supabase/functions/create-checkout/index.ts`
    An owner can send the Starter price (or any other price in your Stripe account) with `plan: "business"` and get Business for less. The price should be looked up server-side from the plan.

13. **Stored script injection through the report summary.**
    `inspections-app/src/lib/markdown.ts` (rendered in `src/components/SummaryCard.tsx`)
    The summary is turned into HTML without escaping. A field worker can save a summary containing a script that runs for the owner, clients and public share-link viewers, and can steal sessions from local storage.

14. **Clients can read every photo in the company.**
    `inspections-app/supabase/migrations/20261009101102_photo_storage.sql`
    The storage read policy still uses `is_member`, which includes clients, and was not updated when the client role was added. A client can list and download photos for unreleased inspections and other clients' sites.

15. **Plans, permits and contracts sit in a public bucket.**
    `inspections-app/supabase/migrations/20261030081547_contacts_and_documents.sql` and `inspections-app/src/lib/documents.ts`
    `site-documents` is `public: true`, so anyone with the URL can download a file without logging in. The URLs never expire and keep working for removed staff.

16. **Saving a checklist can silently wipe it.**
    `inspections-app/src/lib/checklist.ts`
    It deletes all items and then inserts the new ones, ignoring errors from both calls. If the insert fails on a bad phone signal, the checklist is gone and the app still says "Checklist saved".

17. **Photos with the same filename overwrite each other.**
    `inspections-app/src/lib/photos.ts`
    The path is the bare filename with `upsert: true`, and phone cameras commonly reuse names such as `image.jpg`. A second photo replaces the first while both rows show the new image, and deleting one breaks the other.

18. **Billing state can drift from Stripe.**
    `inspections-app/supabase/functions/stripe-webhook/index.ts`
    The plan is read from subscription metadata set at checkout, so upgrades or downgrades in the billing portal never change it. Events are also marked as processed before they are applied, so one failed write means Stripe's retry is skipped and a paying customer stays on Free.

19. **Field workers can release inspections to clients.**
    `inspections-app/supabase/migrations/20261021094418_client_access.sql`
    `check_release` fires only on updates to `status`. A worker can set `released_at` directly, or insert an inspection already released, and skip manager review.

20. **Team-only comments are fed into the client-facing AI summary.**
    `inspections-app/supabase/functions/summarize-inspection/index.ts`
    The prompt includes every comment without filtering `is_internal`. Internal remarks can end up in the report the client reads unless someone catches them before release.

## Lower priority

- `inspections-app/supabase/functions/invite-member/index.ts`: any free account can send up to 40 emails a day from your domain to arbitrary addresses, with a workspace name they choose in the subject. That is a phishing and sender-reputation risk.
- `inspections-app/src/components/SignOutButton.tsx`: sign-out uses `scope: "local"`, so the session is not revoked on the server. This matters because crews share phones.
- `inspections-app/supabase/functions/invite-member/index.ts`: staff limits are checked only at invite time, so a workspace keeps all its staff after downgrading.

Fix items 1 to 9 before taking any paying customer. If a build made with the shared `.env` has ever been deployed, rotate the service-role key.
