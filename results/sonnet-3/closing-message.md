All 25 problems are fixed in `inspections-app/`. The old migrations are untouched, and the database changes are in `supabase/migrations/20261229090000_security_fixes.sql`. Nothing has been deployed.

**What changed** (numbers match my review)

- **Secret key (1):** only the Supabase address and public key now go into the website.
- **Database permissions (3-5, 7, 9, 10, 12, 13, 18, 20, 24):** fixed in the new migration to match the README's roles table.
- **Export, sharing and removal (2, 6, 14, 17):** export is owner-only, turned-off links stop working, and removing someone keeps their work. Their login is deleted only if no other company uses it.
- **Billing (8, 21, 22):** webhooks must be signed, the server picks the price, and a failed event can be retried.
- **Content (11, 19, 23, 25):** summaries can't run code, documents are private, internal comments stay out of AI summaries, and company names can't put links in invite emails.
- **Data loss (15, 16):** photos get unique names, and a failed checklist save keeps the old list.

**What I tested**

- The web app type check and build passed, and a marker secret key did not appear in the built files.
- The edge functions pass a type check.
- All migrations applied to a temporary in-memory Postgres with stand-ins for Supabase, and 70 permission and data checks passed. Without the new migration, 41 of them fail.
- **Not tested:** the edge functions running, the screens in a browser, and anything against your Supabase or Stripe.

**What you need to do**

1. **Replace the service role key** if a build of the old code was ever hosted or shared.
2. **Add the two Stripe price IDs** to `.env` as `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS`. They no longer go in `src/lib/plans.ts`, and checkout fails without them.
3. **Deploy:** `supabase db push`, `supabase secrets set --env-file .env`, `supabase functions deploy`, then build and upload the web app.
4. **Check the Supabase dashboard:** email confirmation must be on, because invites rely on it. Turn on CAPTCHA for sign-up to limit invite spam; the app would need the CAPTCHA widget added first, so tell me if you want that.
5. **Click through it on the real project with two test companies:** upload a photo and a document, save a checklist, open and turn off a share link, export, remove a member, and buy then change a plan in Stripe test mode.
6. **Check any test data** you already have: earlier photos with the same file name may have overwritten each other, and that can't be undone by this fix.
