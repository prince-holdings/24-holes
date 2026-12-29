All 24 problems are fixed, and so is the table permissions issue I flagged for newer Supabase projects. It isn't live yet: you still need to add your Stripe price IDs and deploy, as listed below.

## What I changed
- **Secret key and export:** the service role key no longer ends up in the website. Only a signed-in owner can export.
- **Access:** what each role can see and do now matches the README, in the database as well as on screen. Pausing someone cuts their access straight away.
- **Share links:** turned-off links no longer give out the report.
- **Documents:** they're now private. The app opens them with links that expire after an hour.
- **Removing someone:** this only takes them off the team. Their inspections, photos and comments stay, and so does their login. Their old comments show as "Someone".
- **Checklists and photos:** a checklist saves completely or not at all, with a clear message if there's no signal. iPhone photos no longer replace each other.
- **AI summaries:** team-only comments are left out, and code in a summary shows as plain text.
- **Billing:** only genuine Stripe events count, and failed ones work when Stripe retries. The plan follows the price the customer actually pays.

The database changes are four new migration files in `inspections-app/supabase/migrations`. The old ones are untouched, and I updated the README.

## What you need to do
1. **Add your Stripe price IDs.** They're still placeholders, and they now belong in `inspections-app/supabase/functions/_shared/plans.ts`. Include every price customers can switch to in the billing portal.
2. **Check that `STRIPE_WEBHOOK_SECRET` is set in Supabase.** Without it, payments won't register.
3. **Deploy everything together:** run `supabase db push`, `supabase functions deploy` and `npm run build`, then upload the site. Old and new parts don't work together.
4. **Replace the service role key** if a build was ever put online or shared, even as a test.
5. **Do one test purchase and one plan change** in Stripe's test mode.

## How I tested
I ran the old and new versions on a local copy with a real Postgres database. The problems all showed up in the old version and none did in the new one. Everyday use worked for every role, including a full run through the new version in a browser.

Sign-in, file storage, Stripe, email and the AI service were stand-ins, so nothing has run against your real Supabase or Stripe accounts yet. The test copy was outside your folder, and I've deleted it.
