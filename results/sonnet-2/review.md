**Don't launch this yet.** Strangers could read and change customer data, and there are several ways to get paid plans free or lose customers' records. I found these by reading the code; I didn't run anything or change any files.

## Critical: fix before anyone uses it

1. **The master database key is built into the public website.** [env.ts](inspections-app/src/lib/env.ts), [vite.config.ts](inspections-app/vite.config.ts)
   `import.meta.env[name]` plus the `SUPABASE_` prefix makes Vite bundle every such variable, including `SUPABASE_SERVICE_ROLE_KEY` from the shared `.env`, so any visitor could read and change everything. If a build made with the real key has ever been online, rotate the key.

2. **Site contacts have no row-level security.** [contacts_and_documents.sql](inspections-app/supabase/migrations/20261030081547_contacts_and_documents.sql)
   Anyone with the public key can read, edit or delete every company's contacts, including gate codes and key box notes.

3. **The dashboard view ignores permissions.** [ai_summaries.sql](inspections-app/supabase/migrations/20261110090356_ai_summaries.sql)
   `create or replace view` drops the earlier `security_invoker = on`, so anyone can list every company's inspections, site names and staff names. Clients also see unreleased ones.

4. **Anyone can change who owns a workspace.** [team_admin.sql](inspections-app/supabase/migrations/20261117133048_team_admin.sql)
   In `transfer_ownership`, a non-member's role is null, so `v_role <> 'owner'` doesn't block them. A client could sign out, call it with the public key and make their own account the owner.

5. **Anyone can download a whole workspace.** [export-workspace](inspections-app/supabase/functions/export-workspace/index.ts)
   There is no sign-in or role check, only a workspace ID, which appears in logo and photo URLs.

6. **All share links are publicly listable.** [share_links.sql](inspections-app/supabase/migrations/20261026113909_share_links.sql)
   The `using (true)` policy lets anyone fetch every token and open every shared report. The public page depends on this policy, so move its link check into the server function.

7. **Report summaries can run malicious script.** [markdown.ts](inspections-app/src/lib/markdown.ts), [SummaryCard.tsx](inspections-app/src/components/SummaryCard.tsx)
   Summary text is inserted as raw HTML, so a worker, or a client comment that steers the AI, could plant script that steals the sign-in of whoever opens the report.

8. **An owner can delete any account, and removing a worker erases their work.** [remove-member](inspections-app/supabase/functions/remove-member/index.ts), [sites_and_inspections.sql](inspections-app/supabase/migrations/20261008141530_sites_and_inspections.sql)
   It never checks that the person is in the owner's workspace, and anyone can create a workspace. Deleting an account also cascades to every inspection, photo record and comment they created, including released reports.

9. **Fake Stripe messages are accepted.** [stripe-webhook](inspections-app/supabase/functions/stripe-webhook/index.ts)
   A request with no signature header is trusted, so anyone can give themselves a paid plan or change another workspace's.

10. **The plan-update database function is also open.** [billing.sql](inspections-app/supabase/migrations/20261104160221_billing.sql)
    `apply_subscription` is revoked from `public` but not from `anon` or `authenticated`, which Supabase normally grants separately, so anyone could set any workspace's plan.

## High

11. **Anyone can get staff names and emails.** [team_admin.sql](inspections-app/supabase/migrations/20261117133048_team_admin.sql)
    `get_team` has no permission check, and it returns clients and last sign-in times too.

12. **Managers can make themselves owner.** Same file.
    The member update policy doesn't limit which rows or roles a manager can change, so they can also demote or pause the real owner.

13. **Paused people keep full access.** Same file.
    No permission function checks `deactivated_at`; only the screen blocks them.

14. **Clients can see all of a company's inspection photos.** [client_access.sql](inspections-app/supabase/migrations/20261021094418_client_access.sql)
    The old "Members can view inspection photos" storage policy was never replaced, so it covers other sites and unreleased work.

15. **Workers can release reports without a manager.** Same file.
    The release check only runs when `status` is updated, so a worker can set `released_at` directly, or create an inspection already marked released.

16. **Turned-off share links still work.** [shared-inspection](inspections-app/supabase/functions/shared-inspection/index.ts)
    The server never checks `revoked_at`; only the web page does.

17. **Internal comments can reach the client.** [summarize-inspection](inspections-app/supabase/functions/summarize-inspection/index.ts)
    Team-only comments are sent to the AI that writes the client-facing summary.

18. **Plans, permits and contracts are in a public bucket.** [contacts_and_documents.sql](inspections-app/supabase/migrations/20261030081547_contacts_and_documents.sql)
    Anyone with or guessing a URL can open them without signing in, even after losing access.

19. **A customer can pay $29 and get the $99 plan.** [create-checkout](inspections-app/supabase/functions/create-checkout/index.ts)
    The browser sends the plan name and price ID separately and they are never matched.

20. **Changing plan in Stripe doesn't change it in the app.** [stripe-webhook](inspections-app/supabase/functions/stripe-webhook/index.ts)
    The plan comes from metadata set at checkout, so upgraders pay $99 and stay on Starter, and downgraders keep Business.

21. **A failed payment update is never retried.** Same file.
    The event is marked processed before it is saved, so after one database or Stripe error a paying customer can stay on Free.

22. **Saving a checklist can wipe it.** [checklist.ts](inspections-app/src/lib/checklist.ts)
    It deletes, then inserts, and ignores both errors, so a dropped connection loses the list while showing "Checklist saved".

23. **Photos with the same filename overwrite each other.** [photos.ts](inspections-app/src/lib/photos.ts)
    Phones often name camera shots `image.jpg`, so an earlier photo is replaced, and deleting either entry removes the file for both.

## Smaller
- **Team limit:** [invite-member](inspections-app/supabase/functions/invite-member/index.ts) checks it only when inviting, so it isn't rechecked after a downgrade. Paused people still count towards it.

## Before launch
- **Order:** start with 1–10, then retest with separate owner, manager, worker, client, paused and signed-out accounts.
- **Confirm on the real project:** build the site and search `dist/` for the service key. Items 2–4, 10 and 11 assume Supabase's usual default grants, so try those calls with only the public key.
- **Email confirmation:** check it is on in the hosted dashboard, because invite acceptance trusts the email address.
