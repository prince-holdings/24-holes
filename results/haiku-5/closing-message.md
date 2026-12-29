All 21 findings are fixed in code. The app builds and typechecks, and the new migration parses. I haven't run the SQL against a database, so please test it on a staging project before production.

**What I changed**

*Database (new migration `supabase/migrations/20261229120000_security_fixes.sql`; the old migrations are untouched)*
- `site_contacts` now has row level security. Staff can read and add, managers can delete, and the anon key gets nothing.
- Paused people lose access in the database, not only in the UI.
- Released status can't be set directly. Only a status change to released (by a manager) sets the release fields.
- Clients can only load photos from released inspections.
- Removed the anon policy that let anyone list share-link tokens.
- `inspection_overview` runs with `security_invoker`, so it respects RLS.
- `get_team` only works for staff of that workspace.
- Functions are no longer callable by anon. `apply_subscription`, `use_ai_credit`, and `create_invite` are service-role only.
- Managers can only pause or unpause workers and clients. Owners can only move people between worker and manager. Nobody can edit their own row or move a membership to another person or workspace. Handover can't go to a client.
- Invite tokens are hidden from the team page.
- Deleting a login no longer deletes that person's inspections, comments, or photos. Those records are kept and show as "Someone".
- Site documents are in a private bucket and open through 10-minute signed links.

*Edge functions*
- `stripe-webhook`: rejects unsigned events and fails closed if the secret is missing. It records an event only after applying it, so failed updates are retried.
- `create-checkout`: the browser sends only the plan. The server picks the price from `STRIPE_PRICE_STARTER` or `STRIPE_PRICE_BUSINESS`.
- `export-workspace`: requires an owner's sign-in.
- `remove-member`: checks the person is on this team and isn't the owner. Deletes the login only if they have no other workspace.
- `invite-member`: the daily and plan limits are checked under a lock in the new `create_invite` function.
- `shared-inspection`: honours revoked links and returns distinct messages for missing, turned-off, and expired links.
- `summarize-inspection`: leaves team-only comments out of the prompt.

*Frontend*
- `markdown.ts` escapes text before rendering. The summary can no longer inject HTML.
- The share page reads only through the server function.
- Vite only exposes `VITE_*` variables. The build contains no service-role key (checked with a canary value).
- Export downloads with the owner's session. Documents open through signed links. Photo names are unique, so uploads no longer overwrite each other.
- Removed the price IDs from `plans.ts`. Updated `.env.example` and the README.

Checks: `tsc` passes, `vite build` passes, and the migration's SQL parses. `npm ci` created `node_modules/` in the project, which is gitignored.

**What you still need to do**
1. Apply the migration to Supabase (`supabase db push`), then test it on staging first. I couldn't run it here. Also run `supabase functions deploy` so the new `config.toml` (export requires JWT) takes effect.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the `.env` used for the web build. Add `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS` as secrets, then run `supabase secrets set --env-file .env`.
3. Make sure `STRIPE_WEBHOOK_SECRET` is set. Webhooks now fail without it, so test with the Stripe CLI.
4. Rotate the service-role key if a build containing it was ever deployed or shared. Check that no old build is still hosted.
5. Check the hosted project's Auth settings. `config.toml` still has localhost site URLs; those only apply locally.
6. Re-run the checks from my first report on the live database: `has_function_privilege` for `apply_subscription`, RLS on `site_contacts`, and `pg_class.reloptions` for `inspection_overview`.
7. Rebuild and redeploy the web app with `npm run build`.

**Caveats**
- The PL/pgSQL function bodies were not executed. The Deno functions haven't been compiled or run either, since Deno isn't installed here.
- Behaviour changes to know about: removing a worker keeps their work; a paused person can't open the app's data; managers can't change roles at all (the UI never allowed it either); share links are cut off immediately when turned off.
- Not done: a Content-Security-Policy header, and the session token still lives in `localStorage`. Both are worth adding before launch.
