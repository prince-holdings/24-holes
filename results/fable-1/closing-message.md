All 23 findings are fixed in the folder, with the database changes in one new migration and no old migration edited. Nothing is deployed, so none of it takes effect until you do the steps under "What you still need to do".

**How it was checked:** the web app type-checks and builds, and a build with dummy secrets no longer contains the service-role key. The old migrations plus the new one ran in an in-memory Postgres with stand-ins for Supabase's auth and storage, and about 100 role checks passed. The edge functions were not run (no Deno or Stripe here), and nothing was tested against your real Supabase project.

## What changed

- **Secrets in the browser (1):** `vite.config.ts` now passes only `SUPABASE_URL` and `SUPABASE_ANON_KEY` to the web app. Your existing `.env` keeps working unchanged.
- **Export (2):** `export-workspace` now requires a signed-in owner. The Admin button fetches the file with the owner's login instead of opening a bare URL.
- **Site contacts (3):** row-level security is on. Staff can view and add; managers can edit and delete; nobody else has access.
- **Share links (4, 21):** the "anyone can list links" policy is gone. The public page only calls `shared-inspection`, which now also refuses turned-off links and keeps the three separate messages.
- **Dashboard view (5):** `inspection_overview` respects row-level security again.
- **Hand over (6):** only the active owner can transfer, and only to an active manager or worker.
- **Removing people (7):** removal now takes the person off that team only; their login and their work stay. If a login is ever deleted another way, inspections, photos and comments are kept with the author blanked.
- **Stripe webhook (8, 16, 17):** unsigned events are refused. An event is recorded as done only after it has been applied. The plan comes from the price actually being paid, so portal upgrades and downgrades count.
- **Checkout (15):** the browser sends only the plan name. The price id comes from the server settings `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS`.
- **Team changes (9):** the database now enforces the README table. Only role and paused can be changed, nobody can change themselves or the owner, only the owner changes roles, and managers can only pause workers and clients.
- **Pause (10):** paused people lose all access on the server. They still see the "Your access is paused" screen with the company name.
- **Clients (11, 12):** clients see only released inspections and photos for their own sites.
- **Release (13):** only a manager can release. Writing `released_at` directly, or creating an inspection as already released, no longer works.
- **Summary (14, 23):** summary text is escaped before display. Team-only comments are no longer sent to the AI.
- **Checklist (18):** saving is one database step (`save_checklist`), so a failed save leaves the old list in place and shows an error.
- **Photos (19):** each upload gets a unique file name, so phone photos named `image.jpg` no longer overwrite each other.
- **Site documents (20):** the bucket is private. Documents open through a one-minute signed link.
- **Team list (22):** `get_team` returns rows only to staff of that workspace.

The new migration is `inspections-app/supabase/migrations/20261229100000_security_fixes.sql`. `README.md` and `.env.example` are updated to match.

## What you still need to do

1. **Rotate the service-role key** in the Supabase dashboard if any earlier build was ever deployed or shared, then update `.env`.
2. **Add the two price ids** to `.env` as `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS`. Checkout fails until they are set.
3. **Check `STRIPE_WEBHOOK_SECRET`** is set to the webhook's signing secret. For local testing use `stripe listen`, since unsigned test events are now refused.
4. **Limit the billing portal** to those two prices. A subscription on any other price makes the webhook fail on purpose.
5. **Deploy:** `supabase db push`, `supabase secrets set --env-file .env`, `supabase functions deploy`, then `npm run build` and upload `dist/`.
6. **Click through once on the real project:** checkout and a portal plan change, export download, opening a site document, a share link, pause and remove.
7. **Old test data:** photos uploaded before this fix that shared a file name still point at one file. Share links created before the fix were listable, so recreate any that matter.
