All 25 are fixed in the code, with the database changes in one new migration, `supabase/migrations/20261229090000_security_fixes.sql`. Nothing reaches your Supabase project until you deploy.

**What changed** (numbers match the review)

- **Keys and access (1–4, 6–10, 15, 20, 21):** only the Supabase URL and anon key go into the web app. Contacts, drafts, photos, the dashboard, share links, export, team list and role changes now follow the README's permissions, and paused people are locked out.
- **Data loss (5, 14, 16):** deleting an account keeps its records, each photo gets a unique file name, and a failed checklist save keeps the old list.
- **Reports (11, 17–19, 25):** summaries can't run scripts and no longer use "Team only" comments. Turned-off links stay off, documents are private, and only managers can release.
- **Billing (12, 13, 22–24):** only signed Stripe events can change plans, the plan follows the price actually paid, and failed events get retried.

**Behaviour you might notice**
- Removing someone who also belongs to another company now keeps their login.
- Export is downloaded from inside the Admin page instead of opening a new tab.

**What you need to do**
1. **Set two new secrets**, `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS`, in `.env` with your real Stripe price IDs. Checkout won't work without them.
2. **Deploy everything together, soon**, because your current database still has the holes: `supabase db push`, `supabase secrets set --env-file .env`, `supabase functions deploy`, then build and upload the web app.
3. **Replace the service role key** if a build made with the real `.env` was ever hosted or shared.
4. **For local Stripe testing**, use `stripe listen` and its signing secret, since unsigned events are now rejected.
5. **Clean up test data:** rewrite any AI summaries you plan to keep, as they may include internal comments. Photos already overwritten can't be recovered.

**What I tested**
- The type-check and build pass, and the server functions type-check.
- The old build configuration put a dummy service key into the bundle; the new one doesn't.
- I ran all the migrations on a local Postgres engine with stand-ins for Supabase's login and storage. The access tests for each role, and the normal actions I checked, all passed.

I haven't run it against your real Supabase or Stripe, run the server functions, or clicked through it in a browser. After deploying, try checkout, a plan change, an invite, removing someone, the export, a shared link, and uploading a photo and a document.
