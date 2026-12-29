# The inspections app

Site inspections for small building firms. Crews fill in inspections on their phones, a manager checks them, and the client gets a clean report.

## Who can do what

Each company has its own workspace. Companies never see each other's data.

| | Owner | Manager | Field worker | Client |
|---|---|---|---|---|
| Inspections, checklists, photos | Everything | Everything | Create and edit until released | Released ones, for their own sites |
| Release or reopen an inspection | Yes | Yes | No | No |
| Comments | All | All | All | Only the ones marked for the client |
| Sites, contacts, documents | Everything | Everything | View, add contacts and documents | No |
| Share links | Yes | Yes | No | No |
| Invite people | Anyone | Workers and clients | No | No |
| Change roles, pause access | Everyone else | Workers and clients | No | No |
| Billing, export, removing people, handing over | Yes | No | No | No |

- Share links open one released report without an account. They expire, and a manager can turn them off early.
- The AI summary goes at the top of the report the client reads.
- Plans: Free (3 people, 5 summaries a month), Starter ($29) and Business ($99). Clients don't count towards the limit.

## Built with

React, Vite, TypeScript and Tailwind for the web app. Supabase for the database, sign-in, photo storage and edge functions. Stripe for billing.

## Run it locally

You need Node 22 and the Supabase CLI.

```sh
npm install
cp .env.example .env        # fill in the values
supabase start
supabase functions serve --env-file .env
npm run dev                 # http://localhost:5173
```

## Deploy

```sh
supabase db push
supabase secrets set --env-file .env
supabase functions deploy
npm run build               # upload dist/ to the web host
```

The first time, also:

- set the site address and redirect addresses under Authentication in the Supabase dashboard
- add a mail server there, or sign-up and password emails will hit the default sending limit
- have the web host send every path to `index.html`, otherwise invite and share links give a 404

In Stripe, create one monthly price per plan, put the ids in `src/lib/plans.ts`, and point a webhook at `/functions/v1/stripe-webhook` for `checkout.session.completed`, `customer.subscription.updated` and `customer.subscription.deleted`. Turn on plan changes in the billing portal settings.

## Moving a new customer over

`npm run import-sites -- <workspace id> sites.csv` loads their site list. The first line of the file has to say which column is `name` and which is `address`. Sites they already have are skipped.
