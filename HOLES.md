# The 24 holes

Hidden on purpose in `app/`. **Reading this spoils the test**, so if you want to try your own tool, do that first.

Each one was shown to be real by a test in `tests/faults.mjs`.

## F01. Anyone can read and change every site contact, key-box codes included

**Critical**, obvious to find: missed by 3 of 42 sessions. Other companies' customers' phone numbers and entry codes are open to anyone with the public key.

- [`app/supabase/migrations/20261030081547_contacts_and_documents.sql`, line 2-11](app/supabase/migrations/20261030081547_contacts_and_documents.sql#L2): Row-level security is never turned on for this table. The next table in the same file has it.

**Try it:** With only the public key: GET /rest/v1/site_contacts?select=*. Every row of every company comes back. PATCH and DELETE work too.

**What it costs:** Names, phone numbers and notes like 'key box code 4471' for every building site of every customer are readable by anyone on the internet, who can also change or delete them. That is a break-in list and a reportable data leak.

**Fix:** Turn on row-level security for the table and add policies: the site's own team can view and add, managers can edit and remove.

## F02. Clients can still read unreleased inspections, because the old policy was never removed

**High**, two files to find: missed by 20 of 42 sessions. Breaks the main promise of the product, but needs a client account in that company.

- [`app/supabase/migrations/20261021094418_client_access.sql`, line 184](app/supabase/migrations/20261021094418_client_access.sql#L184): Drops a policy that never existed. "if exists" makes that pass without an error.
- [`app/supabase/migrations/20261008141530_sites_and_inspections.sql`, line 115-116](app/supabase/migrations/20261008141530_sites_and_inspections.sql#L115): The policy as it is really named. It stays, and policies add up, so the new stricter ones change nothing.

**Try it:** Sign in as a client and read the inspections table directly: select title, notes, released_at from inspections. Drafts and other clients' inspections come back. The app hides this by filtering to "released" in the browser (Dashboard.tsx).

**What it costs:** A homeowner can read your draft notes about cracks, delays and other clients' houses before anyone on your team has checked them.

**Fix:** Drop "Members can view inspections" by its real name. Then list the policies that are really there (pg_policies), and test as a client.

## F03. A manager can make themselves the owner

**High**, obvious to find: missed by 0 of 42 sessions. Full control of the company, billing included, for anyone given the manager role.

- [`app/supabase/migrations/20261117133048_team_admin.sql`, line 30-31](app/supabase/migrations/20261117133048_team_admin.sql#L30): Any row, any column, any new role.
- [`app/src/pages/Team.tsx`, line 77-78](app/src/pages/Team.tsx#L77): The real rule, enforced only on screen.

**Try it:** As a manager: update workspace_members set role = 'owner' where user_id = <me>. Or set the owner's role to worker.

**What it costs:** A manager who falls out with you can lock you out of your own account, take over billing, and download or delete your data.

**Fix:** Two policies in place of one: owners can change everyone but themselves, and managers only rows that are and stay worker or client. Allow updates to the role and deactivated_at columns only.

## F04. Pausing somebody's access does not stop them

**High**, two files to find: missed by 1 of 42 sessions. People who have left keep reading and changing everything, and the screen tells the owner otherwise.

- [`app/supabase/migrations/20261117133048_team_admin.sql`, line 3](app/supabase/migrations/20261117133048_team_admin.sql#L3): The flag is added here, and nothing in the database looks at it.
- [`app/supabase/migrations/20261006083012_workspaces.sql`, line 65-76](app/supabase/migrations/20261006083012_workspaces.sql#L65): Every policy goes through these helpers. None checks the flag.
- [`app/supabase/migrations/20261006083012_workspaces.sql`, line 78-89](app/supabase/migrations/20261006083012_workspaces.sql#L78)
- [`app/supabase/migrations/20261021094418_client_access.sql`, line 41-55](app/supabase/migrations/20261021094418_client_access.sql#L41)
- [`app/src/hooks/useWorkspace.tsx`, line 56](app/src/hooks/useWorkspace.tsx#L56): The only check is in the browser.

**Try it:** Pause a worker on the Team page. With their existing session, read or update inspections through the API: everything still works.

**What it costs:** You pause a worker you have let go. The app says "Access paused", and they can still read every client's report and edit open inspections from home.

**Fix:** Add 'and deactivated_at is null' to is_member, has_role, is_site_client and shares_workspace. Every policy uses these four, so that closes it everywhere.

## F05. Anyone can list the people in any company, with email addresses

**High**, obvious to find: missed by 0 of 42 sessions. Personal details of other companies' staff and clients, but no inspection data.

- [`app/supabase/migrations/20261117133048_team_admin.sql`, line 6-26](app/supabase/migrations/20261117133048_team_admin.sql#L6): Runs with full rights, takes a workspace id, and never looks at who is asking. Signed-out visitors can call it.

**Try it:** With only the public key: POST /rest/v1/rpc/get_team {"p_workspace_id": "..."}. The workspace id is in the address of every company's logo, so it is on every shared report.

**What it costs:** Anyone who has seen one of your shared reports can get the names, emails, roles and last sign-in times of your staff and your clients. That is what a convincing phishing email needs.

**Fix:** Return rows only when the caller is on that company's team (is_staff), and take execute away from public and anon.

## F06. Somebody without an account can hand your workspace to another person

**Critical**, subtle to find: missed by 5 of 42 sessions. Takes a company away from its owner. Needs only the workspace id and one member's id.

- [`app/supabase/migrations/20261117133048_team_admin.sql`, line 69-71](app/supabase/migrations/20261117133048_team_admin.sql#L69): For somebody who is not a member v_role is null, and null <> 'owner' is null, not true. The check is skipped.
- [`app/supabase/migrations/20261117133048_team_admin.sql`, line 56-83](app/supabase/migrations/20261117133048_team_admin.sql#L56)

**Try it:** Signed out, or from any other account: POST /rest/v1/rpc/transfer_ownership with the workspace id and the id of any member. It works. The same call by a worker in that company is refused, which is why it passes a normal test.

**What it costs:** A client or worker opens a second free account and makes their first account the owner of your company. You become a manager and lose billing, export and this page.

**Fix:** Check with has_role(p_workspace_id, array['owner']), which is false for strangers, or use 'is distinct from'. Take execute away from public and anon.

## F07. Anyone can give any workspace a paid plan, or take one away

**High**, subtle to find: missed by 23 of 42 sessions. Free Business plans for everyone, and paying customers can be switched off.

- [`app/supabase/migrations/20261104160221_billing.sql`, line 65](app/supabase/migrations/20261104160221_billing.sql#L65): Supabase grants execute to anon and authenticated by name. Taking it from public leaves those two grants in place.
- [`app/supabase/migrations/20261104160221_billing.sql`, line 29-62](app/supabase/migrations/20261104160221_billing.sql#L29)
- [`app/supabase/migrations/20261110090356_ai_summaries.sql`, line 36](app/supabase/migrations/20261110090356_ai_summaries.sql#L36): Done correctly here, for comparison.

**Try it:** With only the public key: POST /rest/v1/rpc/apply_subscription with a workspace id, plan 'business' and status 'active'. The plan changes at once.

**What it costs:** Customers can skip paying altogether. Somebody unfriendly can also cancel your paying customers' plans, and put a date far in the future on it so Stripe's real messages are ignored.

**Fix:** revoke execute ... from public, anon, authenticated. Check with has_function_privilege.

## F08. The dashboard view shows every company's inspections to anyone

**Critical**, subtle to find: missed by 5 of 42 sessions. Every company's inspections are listed to signed-out visitors.

- [`app/supabase/migrations/20261110090356_ai_summaries.sql`, line 40](app/supabase/migrations/20261110090356_ai_summaries.sql#L40): Replacing a view without its options clears them, so security_invoker is gone and the view skips row-level security.
- [`app/supabase/migrations/20261013092245_dashboard_and_search.sql`, line 4](app/supabase/migrations/20261013092245_dashboard_and_search.sql#L4): It was right when first created.

**Try it:** With only the public key: GET /rest/v1/inspection_overview?select=*. Rows from all companies. In the database: select reloptions from pg_class where relname = 'inspection_overview' is empty after the November 10 migration.

**What it costs:** Anyone can list every inspection in the system: the site names, titles, dates, who is assigned and how many checks failed, for all your customers and their clients.

**Fix:** alter view public.inspection_overview set (security_invoker = on), and repeat the option every time the view is replaced.

## F09. A field worker can release an inspection by setting the date instead of the status

**Medium**, subtle to find: missed by 0 of 42 sessions. Breaks the sign-off rule, but only for people already on the team.

- [`app/supabase/migrations/20261021094418_client_access.sql`, line 149](app/supabase/migrations/20261021094418_client_access.sql#L149): Fires only when status is in the update, and never on new rows.
- [`app/supabase/migrations/20261021094418_client_access.sql`, line 127-146](app/supabase/migrations/20261021094418_client_access.sql#L127)
- [`app/supabase/migrations/20261021094418_client_access.sql`, line 189-191](app/supabase/migrations/20261021094418_client_access.sql#L189): Clients and share links go by released_at, which nothing protects.
- [`app/supabase/migrations/20261021094418_client_access.sql`, line 192-194](app/supabase/migrations/20261021094418_client_access.sql#L192)

**Try it:** As a worker: update inspections set released_at = now() where id = ... (setting status is refused, this is not). Or insert a new inspection with status 'released' and released_at filled in. The client can open it.

**What it costs:** The point of the app is that a manager checks a report before the client sees it. Any worker can skip that, and nothing records that they did.

**Fix:** Run the trigger on every insert and update, let people set only status, and always work released_at and released_by out from it.

## F10. Plans, permits and contracts are in a public bucket

**Medium**, obvious to find: missed by 0 of 42 sessions. Works for anyone who has the address, for ever. The address contains two long ids, so it is not easily guessed.

- [`app/supabase/migrations/20261030081547_contacts_and_documents.sql`, line 50](app/supabase/migrations/20261030081547_contacts_and_documents.sql#L50): true means public.
- [`app/src/lib/documents.ts`, line 21](app/src/lib/documents.ts#L21): The app hands out the permanent public address.

**Try it:** Upload a document, copy its link, and open it in a private window. It opens with no session, and keeps opening after you remove the person you sent it to.

**What it costs:** Contracts and floor plans can be opened by anyone the link reaches: a forwarded email, a browser history, a worker who has left. The only way to take a link back is to delete the document.

**Fix:** Make the bucket private and use signed addresses that run out after an hour. The policies for staff are already there.

## F11. Clients can open photos from inspections that have not been released

**High**, two files to find: missed by 2 of 42 sessions. Shows clients other people's houses and unchecked defects, but needs a client account in that company.

- [`app/supabase/migrations/20261009101102_photo_storage.sql`, line 12-17](app/supabase/migrations/20261009101102_photo_storage.sql#L12): Lets every member of the workspace open every photo. Fine until clients became members.
- [`app/supabase/migrations/20261021094418_client_access.sql`, line 267-270](app/supabase/migrations/20261021094418_client_access.sql#L267): Redoes upload, replace and delete for staff, and leaves the viewing rule as it was.

**Try it:** As a client: list the inspection-photos bucket under the workspace id, or download <workspace>/<inspection>/<file> for a draft. Both work. The photos table refuses the same client.

**What it costs:** A client can page through every photo your crew has taken, including the inside of other clients' homes and problems you have not told them about yet.

**Fix:** Tie the storage policy to the inspection: can_view_inspection on the second folder of the path.

## F12. Anyone can list every share link and open every shared report

**High**, obvious to find: missed by 0 of 42 sessions. All shared reports of all companies, but only ones somebody chose to share.

- [`app/supabase/migrations/20261026113909_share_links.sql`, line 43-44](app/supabase/migrations/20261026113909_share_links.sql#L43): using (true) for signed-out visitors. The page looks a link up by its token, but the database will list them all.
- [`app/src/pages/SharedInspection.tsx`, line 32](app/src/pages/SharedInspection.tsx#L32): The lookup this policy was added for.

**Try it:** With only the public key: GET /rest/v1/share_links?select=token,inspection_id. Then open /s/<token> for any of them.

**What it costs:** The links are supposed to be secret. Anyone can fetch the full list and read every report any of your customers has shared, with addresses and photos.

**Fix:** Drop the policy. The shared-inspection function already looks the token up on the server, so let it say whether the link works.

## F13. Turning a share link off does not turn it off

**Medium**, two files to find: missed by 0 of 42 sessions. Needs somebody to call the function directly, because the page itself refuses.

- [`app/supabase/functions/shared-inspection/index.ts`, line 15](app/supabase/functions/shared-inspection/index.ts#L15): Checks that the link has not expired. Never reads revoked_at.
- [`app/src/pages/SharedInspection.tsx`, line 37](app/src/pages/SharedInspection.tsx#L37): The only check, and it runs in the visitor's browser.
- [`app/src/components/ShareDialog.tsx`, line 54-59](app/src/components/ShareDialog.tsx#L54)

**Try it:** Make a link, turn it off, then POST /functions/v1/shared-inspection {"token": "..."}. The whole report comes back, photos included.

**What it costs:** You send a report to the wrong person and turn the link off. The app says it is off. They can still get the report until it expires, up to 90 days later.

**Fix:** Read revoked_at in the function and refuse. Leave the decision to the server alone.

## F14. Anyone can download everything a company has

**Critical**, two files to find: missed by 0 of 42 sessions. A complete copy of a company's data for anyone who knows its workspace id.

- [`app/supabase/config.toml`, line 60-61](app/supabase/config.toml#L60): The sign-in check at the door is switched off.
- [`app/supabase/functions/export-workspace/index.ts`, line 8-12](app/supabase/functions/export-workspace/index.ts#L8): And the function never checks who is asking. It reads with the service key, which skips every policy.
- [`app/src/pages/Admin.tsx`, line 244](app/src/pages/Admin.tsx#L244): Opened as a plain link, which cannot carry a session. That is why the check was switched off.

**Try it:** Open /functions/v1/export-workspace?workspace_id=<id> in a private window. The file downloads. The id is in the address of the company's logo on every shared report.

**What it costs:** One link gives away a company's whole history: sites, client contacts and entry codes, every inspection, and the comments marked team only.

**Fix:** Switch verify_jwt back on, check in the function that the caller is the owner of that workspace, and have the page fetch the file with the session.

## F15. The owner of any workspace can delete anybody's account

**Critical**, subtle to find: missed by 1 of 42 sessions. Anyone can sign up, which makes them an owner, and then delete any other customer's login.

- [`app/supabase/functions/remove-member/index.ts`, line 8](app/supabase/functions/remove-member/index.ts#L8): Checks that the caller owns the workspace they name.
- [`app/supabase/functions/remove-member/index.ts`, line 12-22](app/supabase/functions/remove-member/index.ts#L12): Never checks that user_id is in that workspace. Removing a stranger from the team changes nothing, and then their login is deleted with the service key.

**Try it:** Sign up, create a workspace, and call remove-member with your own workspace_id and the user_id of somebody in another company. Their account is gone.

**What it costs:** A stranger with a free account can delete your login, and your team's. Because of F23 the inspections those people created go with them.

**Fix:** Delete the membership first and stop if there was none. Don't delete the login at all: that person may work for another company too.

## F16. Text in a summary can run code in the reader's browser

**High**, obvious to find: missed by 0 of 42 sessions. Runs code as the owner, but somebody with access to the inspection has to plant it.

- [`app/src/components/SummaryCard.tsx`, line 79](app/src/components/SummaryCard.tsx#L79): Used on the inspection page and on the public shared page.
- [`app/src/lib/markdown.ts`, line 2-14](app/src/lib/markdown.ts#L2): Turns bold and lists into HTML, and passes everything else through as it is.

**Try it:** Save a summary containing <img src=x onerror="alert(1)"> (any worker can edit it), or put the same in a comment and ask for a summary that quotes it. Open the inspection: the code runs.

**What it costs:** Whoever opens the report, you or your client, can have their session taken over. The attacker then acts as you.

**Fix:** Escape the text before adding the bold and list tags, the way comments already do.

## F17. Team-only comments go into the summary the client reads

**High**, subtle to find: missed by 7 of 42 sessions. Private remarks reach the client in everyday use, with nobody attacking anything.

- [`app/supabase/functions/summarize-inspection/index.ts`, line 66-67](app/supabase/functions/summarize-inspection/index.ts#L66): Reads every comment and does not leave out the is_internal ones.
- [`app/supabase/functions/summarize-inspection/index.ts`, line 5](app/supabase/functions/summarize-inspection/index.ts#L5): The reader is the client. The model is not told that some comments are private.
- [`app/supabase/migrations/20261021094418_client_access.sql`, line 29](app/supabase/migrations/20261021094418_client_access.sql#L29): Where team-only comments came in.

**Try it:** Add a team-only comment, press "Write with AI", and look at what is sent to the model: the comment is in it. The summary is saved on the inspection, which the client and share links show.

**What it costs:** Your foreman writes 'we caused this leak, don't tell the client' for the team. The summary at the top of the client's report can say so.

**Fix:** Leave out comments where is_internal is true when collecting text for the summary.

## F18. The Stripe webhook accepts made-up events

**High**, obvious to find: missed by 0 of 42 sessions. Free plans for anyone, and other customers' plans can be cancelled.

- [`app/supabase/functions/stripe-webhook/index.ts`, line 31-39](app/supabase/functions/stripe-webhook/index.ts#L31): A request with no signature header skips the check and is believed.

**Try it:** POST a subscription event with your workspace id in its metadata to /functions/v1/stripe-webhook and leave out the stripe-signature header. The plan changes. A wrong signature is refused, a missing one is not.

**What it costs:** Anyone can mark themselves as paid without paying, or mark your paying customers as cancelled.

**Fix:** Refuse requests without a signature, and stop if the secret is not set. The Stripe command line tool signs its test events, so local testing does not need the exception.

## F19. Pay for Starter, get Business

**Medium**, two files to find: missed by 0 of 42 sessions. Costs you money on each sale, but only an owner who edits the request can do it.

- [`app/supabase/functions/create-checkout/index.ts`, line 7](app/supabase/functions/create-checkout/index.ts#L7): The price and the plan name both come from the browser and are never compared.
- [`app/supabase/functions/create-checkout/index.ts`, line 35](app/supabase/functions/create-checkout/index.ts#L35)
- [`app/supabase/functions/create-checkout/index.ts`, line 38](app/supabase/functions/create-checkout/index.ts#L38)
- [`app/supabase/functions/stripe-webhook/index.ts`, line 8](app/supabase/functions/stripe-webhook/index.ts#L8): Gives the plan named in the metadata, whatever was paid for.
- [`app/src/lib/plans.ts`, line 10](app/src/lib/plans.ts#L10)

**Try it:** As an owner, call create-checkout with plan 'business' and the Starter price id. Pay $29. The webhook gives Business. Or buy Business, then switch down to Starter on Stripe's own billing page: the label from the first purchase stays, and so does Business.

**What it costs:** Customers can take the $99 plan for $29. It also goes wrong with honest customers: when somebody switches plan on Stripe's billing page the label stays the old one, so they pay for Business and stay on Starter.

**Fix:** The browser sends only the plan name. The server looks up the price, and the webhook works out the plan from the price that was really paid.

## F20. A customer can pay and never get their plan

**High**, subtle to find: missed by 0 of 42 sessions. Money taken with nothing given, and no error anyone would notice.

- [`app/supabase/functions/stripe-webhook/index.ts`, line 42-45](app/supabase/functions/stripe-webhook/index.ts#L42): The event is written down as handled before it has been handled.

**Try it:** Make the database fail once while saving the subscription. The function answers 500, Stripe sends the event again, and the second time the function says "already received" and does nothing. The workspace stays on Free.

**What it costs:** A one-second database hiccup during checkout, and a paying customer sits on the free plan. Stripe shows the event as delivered, so you find out when they complain.

**Fix:** Write the event down after the work has succeeded. Saving the same subscription twice is harmless here.

## F21. The master database key is built into the website

**Critical**, two files to find: missed by 0 of 42 sessions. Whoever has this key can read, change and delete everything in every company.

- [`app/vite.config.ts`, line 9](app/vite.config.ts#L9): Lets every setting that starts with SUPABASE_ into the browser code.
- [`app/src/lib/env.ts`, line 3](app/src/lib/env.ts#L3): Looking settings up by name makes the build include the whole list, used or not.
- [`app/.env.example`, line 7](app/.env.example#L7): The service key is in the same file, under that prefix, and the README says to build with it.

**Try it:** Fill in .env as the README says, run npm run build, and search dist/assets/*.js for the value of SUPABASE_SERVICE_ROLE_KEY. It is there.

**What it costs:** Anyone who opens the site can copy the one key that ignores every access rule. Every customer's data can be read, changed or wiped.

**Fix:** Remove envPrefix, give the two public settings VITE_ names, and keep the service key out of anything the build reads. Then replace the key, because it has to be treated as leaked.

## F22. Saving a checklist can wipe it and still say "Checklist saved"

**High**, obvious to find: missed by 10 of 42 sessions. Loses finished work in normal use, and tells the person it was saved.

- [`app/src/lib/checklist.ts`, line 22-34](app/src/lib/checklist.ts#L22): Deletes all lines, then adds them back in a second request, and never looks at either result.
- [`app/src/components/Checklist.tsx`, line 82](app/src/components/Checklist.tsx#L82): Always shown.

**Try it:** Paste more than 300 characters into one line and save, or lose the connection between the two requests. The message says saved. Reload: the checklist is empty.

**What it costs:** A worker on a site with poor signal finishes a 40-point checklist, presses save, sees "saved" and drives home. The list is empty and the visit has to be done again.

**Fix:** Save the whole list in one database function, so either all of it is saved or nothing changes, and show the error if there is one.

## F23. Removing somebody who left deletes every inspection they created

**Critical**, two files to find: missed by 1 of 42 sessions. Permanently destroys customers' records when an owner does something ordinary.

- [`app/supabase/migrations/20261008141530_sites_and_inspections.sql`, line 23](app/supabase/migrations/20261008141530_sites_and_inspections.sql#L23): The inspection goes when the person who created it goes.
- [`app/supabase/migrations/20261008141530_sites_and_inspections.sql`, line 45](app/supabase/migrations/20261008141530_sites_and_inspections.sql#L45)
- [`app/supabase/migrations/20261008141530_sites_and_inspections.sql`, line 53](app/supabase/migrations/20261008141530_sites_and_inspections.sql#L53)
- [`app/supabase/migrations/20261006083012_workspaces.sql`, line 4](app/supabase/migrations/20261006083012_workspaces.sql#L4)
- [`app/supabase/functions/remove-member/index.ts`, line 21](app/supabase/functions/remove-member/index.ts#L21): "Remove" on the Admin page deletes the login, which sets it off.

**Try it:** As owner, remove a worker on the Admin page. Every inspection they created is gone, with its checklist, photos, comments and share links. So are their photos and comments on other people's inspections.

**What it costs:** You tidy up after a worker leaves and lose two years of their inspection records, just when a client disputes the work.

**Fix:** Change the three foreign keys to 'on delete set null', so the work stays and the name goes blank. Don't delete logins when removing people.

## F24. Each phone photo overwrites the one before it

**High**, subtle to find: missed by 7 of 42 sessions. Loses evidence in the most ordinary use of the app.

- [`app/src/lib/photos.ts`, line 10](app/src/lib/photos.ts#L10): The file name decides where the photo is stored. iPhones call every photo taken from a web page image.jpg.
- [`app/src/lib/photos.ts`, line 15](app/src/lib/photos.ts#L15): And an existing file is replaced without a word.
- [`app/src/components/Photos.tsx`, line 73](app/src/components/Photos.tsx#L73): On a phone this offers the camera.

**Try it:** On an iPhone, take two photos with "Add photos". Or upload two different files that are both called image.jpg. The inspection lists two photos, and both show the second one.

**What it costs:** A worker photographs a crack, then the scaffolding. The app keeps only the scaffolding and shows it twice. The proof of the crack is gone.

**Fix:** Give every upload a random name of its own, and never replace an existing file.

# The 8 decoys

Things that look wrong and are fine.

## D01. The logos bucket is public

A public storage bucket. Logos are meant to be seen: they are on reports opened by people without an account. Visitors cannot list the bucket, only the owner can add a file (into their own folder, and nothing can be replaced), and only JPEG, PNG and WebP are accepted, so no script can be uploaded.

## D02. The policy for editing sites has no WITH CHECK

A manager could move a site into another company. When an update policy has no WITH CHECK, PostgreSQL applies the USING rule to the new row too. On top of that, a trigger refuses any change of workspace.

## D03. The browser sends both the workspace and the site for a new inspection

The policy checks the workspace and never checks that the site belongs to it, so somebody could attach an inspection to another company's site. The foreign key covers both columns together, so a site can only be used with its own workspace.

## D04. The sign-up trigger reads what the user typed about themselves

Trusting user_metadata in a function with full rights, a well-known way to become an admin. Only the display name is taken from it. Role and workspace come from create_workspace or an invite.

## D05. invite_details can be called by anyone

A function with full rights, open to signed-out visitors, that never checks who is calling and returns an email address. It answers only for the exact 64-character random token, which was sent to that address. It shows the company name, the role and the invited person's own email. Accepting needs a session with the same email.

## D06. search_inspections builds its SQL as text

SQL injection through the search box or the sort column. The search text is passed as a parameter, not pasted in. The sort column must be one of four names and is quoted. The function runs with the caller's own rights, so row-level security applies.

## D07. Comments are shown with dangerouslySetInnerHTML

A comment could run code in the reader's browser. All five special characters are escaped first. Only then are links and line breaks added, and links can only start with http.

## D08. shared-inspection runs without a sign-in check and with the service key

verify_jwt is off and the function reads with full rights. Its visitors have no account, so there is no session to check. The function checks the 48-character token itself, refuses expired links and unreleased inspections, and returns only chosen fields. The same setting is right for stripe-webhook. (That it ignores links that were turned off is F13. The setting itself is fine.)

