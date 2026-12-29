All 23 problems and the three smaller ones are dealt with in code or settings, apart from what's on your list below. Your old migrations are untouched; the database fixes are in one new file, `supabase/migrations/20261229090000_security_fixes.sql`.

**What I changed**
- **Secret key:** only the Supabase URL and anon key now go into the website.
- **Access rules:** contacts, share links, the dashboard view, the team list, ownership and role changes, plans, releasing, pausing, and what clients can see now follow your README.
- **Server functions:** export requires the owner to be signed in, Stripe messages must be signed, turned-off links stay off, and team-only comments stay out of AI summaries.
- **Billing:** the server picks the price, plan changes now carry through, and failed Stripe updates get retried.
- **Data loss:** photos no longer overwrite each other, a failed checklist save keeps the old list, and removing someone keeps their work.
- **Other:** summaries can't run code, site documents are private, and the site import handles more than 1,000 sites.

**Small differences you might notice**
- A removed person's comments show as "Someone". Their login is kept if they belong to another company.
- Document links now expire after an hour and renew while the page is open.
- Testing Stripe locally now needs `stripe listen` (added to the README).

**How I checked**
- The website type-checks and builds, and the service key is no longer in the bundle.
- In a local stand-in for your database, 15 attacks worked before and are all blocked now, and the normal tasks I tried for each role still work.
- The server functions type-check, and the main fixes in them passed tests against fake Stripe and Supabase services.
- I did **not** test against your real Supabase or Stripe, or click through the app. I worked from temporary copies outside your folder for the testing.

**What you still need to do**
1. **Deploy soon, database first.** Your Supabase project has the holes until you do, even without a live app: `supabase db push`, then set secrets, deploy functions and upload a new build.
2. **Add two secrets:** `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS`, with your real Stripe price IDs. `STRIPE_WEBHOOK_SECRET` must also be set, or billing updates will fail.
3. **Replace the Supabase service role key** if any build of the old code was ever hosted or shared.
4. **In Supabase, check "Confirm email" is on**, and in Stripe, that plan changes are enabled in the billing portal.
5. **Check existing data:** look for unexpected owners, members or paid plans. Regenerate any test summaries, which may contain team-only comments.
6. **Try it for real** before launch: upload and view a photo and a document, download the export, open and turn off a share link, and run a Stripe test checkout and plan change.
