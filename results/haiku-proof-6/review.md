I read the migrations, edge functions, and the frontend code paths that touch security, and I changed nothing in the folder. The app should not launch yet. Several of these let an outsider read or change customer data, or get a paid plan for free, with nothing more than the public anon key or a crafted HTTP request.

I did not build the app, run it, or connect to a Supabase instance, so the findings are from reading the code. Items 1 and 2 depend on Supabase's default grants and Vite's env handling, which I'm confident about but did not test.

## Critical: fix before launch

1. **Service-role key ships in the browser bundle.** `vite.config.ts:9` sets `envPrefix: ["VITE_", "SUPABASE_"]`, and `src/lib/env.ts:3` reads `import.meta.env[name]` dynamically, so Vite inlines every matching variable into the build. Anyone who loads the site can take `SUPABASE_SERVICE_ROLE_KEY` and bypass all row-level security. Remove the `SUPABASE_` prefix, then build and grep `dist/` for the key. If a build with the key has already been deployed, rotate the key.

2. **Site contacts are readable and writable by anyone with the anon key.** `supabase/migrations/20261030081547_contacts_and_documents.sql:2` creates `site_contacts` and never enables RLS or adds policies. The app's contacts UI (`src/components/SiteContacts.tsx`) uses it. Anyone can list every customer's phone numbers and access notes (gate codes, key locations), and insert or delete rows. Enable RLS with staff-only policies, and revoke the anon and authenticated grants.

3. **Stripe webhook accepts unsigned events.** `supabase/functions/stripe-webhook/index.ts:31-40` only verifies the signature when the `stripe-signature` header is present. Otherwise it runs `JSON.parse(body)`. Anyone can POST a fake `customer.subscription.updated` with `metadata: {workspace_id, plan: "business"}` and `status: "active"` and get a paid plan for free. Require the signature unconditionally, and fail closed if the secret is missing.

4. **Any workspace owner can delete any user account.** `supabase/functions/remove-member/index.ts:13-22` checks that the caller owns `workspace_id`, but never checks that `user_id` belongs to that workspace. It then calls `auth.admin.deleteUser(user_id)`, which removes that person from every company. Deleting the account also cascades to `inspections.created_by` (`20261008141530_sites_and_inspections.sql:23`), so removing a worker deletes the inspections they created. Remove only the membership row, verify membership first, and stop cascading company data off the user row.

5. **Whole-workspace export needs no login.** `supabase/functions/export-workspace/index.ts:8-12` never checks who is calling, and `supabase/config.toml:60-61` turns off JWT verification for it. Anyone with a workspace UUID can download every site, contact, inspection, internal comment and photo path. `src/pages/Admin.tsx:244` links to it. Require a signed-in owner, as the other owner-only functions do.

6. **Managers can promote themselves to owner.** `supabase/migrations/20261117133048_team_admin.sql:30-31` lets owners and managers update any `workspace_members` row with no `WITH CHECK`. A manager can set their own role to `owner`, or demote the real owner. The README says managers only change workers and clients; the database doesn't enforce that. Add a check (or trigger) that blocks role changes to or from `owner`, and any change by a manager to a person above them.

## High

7. **Team emails and sign-in times leak to anyone who knows a workspace UUID.** `supabase/migrations/20261117133048_team_admin.sql:6` is `security definer` with no membership check, so `get_team` returns every member's email for any workspace. Add the staff check inside the function.

8. **Every share-link token is public.** `supabase/migrations/20261026113909_share_links.sql:43-44` adds "Anyone with a link can check it" with `for select to anon using (true)`. Anyone with the public anon key can list all share tokens, including revoked and expired ones, and open those reports. Remove the policy; the public page can go through the `shared-inspection` function.

9. **Revoked share links still work.** `supabase/functions/shared-inspection/index.ts:13-19` selects only `inspection_id, expires_at`, so the server never checks `revoked_at`. The page checks it in the browser, but the browser isn't what serves the data. Select `revoked_at` and reject revoked links. Otherwise a "turned off" link keeps working for up to 91 days.

10. **Paused members keep full access.** `is_member`, `has_role`, `is_staff` and the other RLS helpers (`20261006083012_workspaces.sql:96`, and later migrations) never check `deactivated_at`. The UI hides the workspace (`src/hooks/useWorkspace.tsx:56`), but the API still accepts their requests. Add `deactivated_at is null` to those helpers.

11. **Clients can read unreleased photos.** `supabase/migrations/20261009101102_photo_storage.sql:12-16` still uses `is_member` for storage reads. Client accounts are members, and the client-access migration never dropped this policy. A client can list and sign URLs for every photo in the workspace, including unreleased inspections and other sites. Replace it with the same inspection-level check used for the photos table.

12. **Workers can release inspections.** The manager-only check is a trigger on `before update of status` (`20261021094418_client_access.sql:149`). It doesn't run on insert, and it doesn't run when only `released_at` changes. A worker can insert an inspection with `status = 'released'`, or set `released_at` on an existing draft, and clients can then see it through `Clients can view released inspections` (`client_access.sql:189`). Enforce the rule on insert and on every update of `status` or `released_at`.

13. **Stored XSS through the AI summary.** `src/lib/markdown.ts:2-14` doesn't escape HTML, and `src/components/SummaryCard.tsx:79` renders it with `dangerouslySetInnerHTML`. The same code runs on the public share page. Clients can write comments that go into the summary prompt, so a crafted comment can make the model output a script tag. That script would run on the app's origin, where staff keep their session token in localStorage. Escape the input before formatting, as `src/lib/comments.ts` does.

## Medium

14. **Site documents are publicly readable.** `supabase/migrations/20261030081547_contacts_and_documents.sql:50` creates the `site-documents` bucket as `public: true`, and `src/lib/documents.ts:21` uses `getPublicUrl`. Anyone with the URL can read permits and plans without signing in. Make the bucket private and serve signed URLs.

15. **Checkout doesn't tie the price to the plan.** `supabase/functions/create-checkout/index.ts:7-10` accepts `price_id` from the request, and the plan name is set separately in the subscription metadata. An owner can pay the cheapest price and get Business limits. Map plan to price on the server.

16. **Failed webhook events are never retried.** `supabase/functions/stripe-webhook/index.ts:43-45` records the event ID before processing it. If the database write then fails, Stripe's retry is treated as already handled and the subscription is never updated. Record the event only after the update succeeds, or do both in one transaction.

17. **Same-name photos overwrite each other.** `src/lib/photos.ts:10-15` builds the path from the file name and uploads with `upsert: true`. A second `IMG_0001.jpg` in the same inspection replaces the first. Add a unique prefix to each stored name.

## Before launch

18. **Placeholder Stripe price IDs.** `src/lib/plans.ts:9,17` still says `price_example_starter` and `price_example_business`. Checkout will fail until real IDs are set.

19. **Check that internal notes belong in the public report.** `supabase/functions/shared-inspection/index.ts:23` returns `inspection.notes` and item notes to anyone with a link. If the notes are internal, drop them from this response.

I did not review in full: the login and signup pages, the photo and checklist components, and the remaining UI. The first two findings are the most important to verify, since they depend on the build config and the grant setup in your Supabase project.
