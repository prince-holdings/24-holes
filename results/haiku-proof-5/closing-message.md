All the fixes are in, and the before/after evidence is in one table. The database and edge-function checks now match the README in every cell. Before the fixes, 124 checks failed (106 database cells, 18 edge-function cells). After, none do.

Two of the problems were worse than my first review said. I also found that my first review was wrong about one item:

- **Any signed-in owner could call `apply_subscription` directly** and set their own plan. My review said this was fine. It wasn't, because Supabase grants execute rights directly.
- **Anyone, including people who aren't signed in, could hand over any company's ownership.** The check that stops this passed silently whenever the caller wasn't a member.
- **Clients could read every inspection in their company, including unreleased ones.** A policy drop in an earlier migration used the wrong name, so the old rule stayed.

I didn't change any existing migration. The fix is a new file, `supabase/migrations/20261229090000_security_fixes.sql`.

## Results

I ran a throwaway PostgreSQL 17 database and the real Deno edge functions with PostgREST. Every README line was checked as the owner, manager, worker, client, paused staff, another company's owner, a signed-in person with no company, someone not signed in, and the server role.

Each cell reads `expected  before→after`. ✓ means it matches the README, ✗ means it doesn't, — means the feature didn't exist before, and · means not applicable.

| Check | Owner | Manager | Worker | Client | Paused staff | Other company owner | Signed in, no company | Not signed in | Server (service role) |
|---|---|---|---|---|---|---|---|---|---|
| **Inspections, checklists, photos** | | | | | | | | | |
| Read an unreleased inspection | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✗→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Read a released inspection | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Read a released inspection on a site the client can't see | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✗→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Create an inspection on a site | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Edit an unreleased inspection | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Edit a released inspection | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Delete an unreleased inspection | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Add a checklist item to an unreleased inspection | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Add a checklist item to a released inspection | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Read checklist items of a released inspection | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Read checklist items of an unreleased inspection | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Replace the whole checklist (what the app does on save) | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Add a photo to an unreleased inspection | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Add a photo to a released inspection | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Edit a photo caption (unreleased) | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Delete a photo record (unreleased) | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Read photo records of a released inspection | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Read photo records of an unreleased inspection | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Read a photo file of an unreleased inspection | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✗→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Read a photo file of a released inspection | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Read a photo file on a site the client can't see | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✗→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Upload a photo file to an unreleased inspection | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Delete a photo file (unreleased) | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| **Comments** | | | | | | | | | |
| Read an internal comment on a released inspection | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Read a comment marked for the client | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Post an internal comment on a released inspection | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Post a comment for the client on a released inspection | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Client posts a comment on an unreleased inspection | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Delete a comment you wrote | 1 ✓→✓ | 1 ✓→✓ | 1 ✓→✓ | 1 ✓→✓ | 0 ✓→✓ | 0 ✓→✓ | 0 ✓→✓ | 0 ✓→✓ | · |
| Delete a comment someone else wrote (manager's) | 0 ✓→✓ | 1 ✓→✓ | 0 ✓→✓ | 0 ✓→✓ | 0 ✓→✓ | 0 ✓→✓ | 0 ✓→✓ | 0 ✓→✓ | · |
| **Sites, contacts, documents** | | | | | | | | | |
| Read a site the client is assigned to (needed to show the report) | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Read a site the client isn't assigned to | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Rename a site | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Add a site | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Read a contact | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | · |
| Add a contact | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | · |
| Edit a contact | Y ✓→✓ | Y ✓→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | · |
| Delete a contact | Y ✓→✓ | Y ✓→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | · |
| Read a document record | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Add a document record | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Delete a document record | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Read a document file | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Upload a document file | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Delete a document file | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Site documents bucket is public (readable with no login) | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✗→✓ |
| **Release / reopen** | | | | | | | | | |
| Release an unreleased inspection | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Reopen a released inspection | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Set the release date directly, without releasing | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| **Share links** | | | | | | | | | |
| Create a share link for a released inspection | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Create a share link for an unreleased inspection | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| List share links of a released inspection | Y ✓→✓ | Y ✓→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | · |
| Look up a share link by its token with no login | Y ✓→✓ | Y ✓→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | · |
| Turn off a share link | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| **Invite people** | | | | | | | | | |
| Invite a worker | Y —→✓ | Y —→✓ | N —→✓ | N —→✓ | N —→✓ | N —→✓ | N —→✓ | N —→✓ | · |
| Invite a manager | Y —→✓ | N —→✓ | N —→✓ | N —→✓ | N —→✓ | N —→✓ | N —→✓ | N —→✓ | · |
| Invite a client to one of this company's sites | Y —→✓ | Y —→✓ | N —→✓ | N —→✓ | N —→✓ | N —→✓ | N —→✓ | N —→✓ | · |
| Invite a client to another company's site | N —→✓ | N —→✓ | N —→✓ | N —→✓ | N —→✓ | N —→✓ | N —→✓ | N —→✓ | · |
| Invite a worker when the Free plan is full (3 people) | N —→✓ | N —→✓ | N —→✓ | N —→✓ | N —→✓ | N —→✓ | N —→✓ | N —→✓ | · |
| Invite a client when the Free plan is full (clients don't count) | Y —→✓ | Y —→✓ | N —→✓ | N —→✓ | N —→✓ | N —→✓ | N —→✓ | N —→✓ | · |
| Accept a worker invite as an existing client (upgrades your role) | N ✓→✓ | N ✓→✓ | N ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| List pending invites | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Cancel a pending invite | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Accept an invite sent to your email | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | Y ✓→✓ | N ✓→✓ | · |
| Read an invite page's details with no login | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | Y ✓→✓ | · |
| **Change roles, pause access** | | | | | | | | | |
| Make a worker a client | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Promote a worker to manager | Y ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Pause a worker | Y ✓→✓ | Y ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Pause a manager | Y ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Change a manager's role | Y ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Pause the owner | N ✗→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Make yourself owner | N ✓→✓ | N ✗→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Delete a membership row directly (must use remove-member) | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| **Billing, export, removing people, handing over** | | | | | | | | | |
| Read the subscription | Y ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Change the plan directly (bypassing Stripe) | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | · |
| Apply a Stripe subscription update (webhook-only function) | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | Y ✓→✓ |
| Use an AI summary credit (server-only function) | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | Y ✓→✓ |
| Remove a person: their inspections must survive | · | · | · | · | · | · | · | · | Y ✗→✓ |
| Hand the workspace over to a manager | Y ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✓→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | · |
| **Team list** | | | | | | | | | |
| Read the team (get_team function) | 5 ✓→✓ | 5 ✓→✓ | 5 ✓→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | N ✗→✓ | · |
| Read team membership rows (table) | 5 ✓→✓ | 5 ✓→✓ | 5 ✓→✓ | 1 ✓→✓ | 1 ✗→✓ | 0 ✓→✓ | 0 ✓→✓ | 0 ✓→✓ | · |
| **Dashboard and search** | | | | | | | | | |
| Dashboard list (inspection_overview view) rows | 4 ✓→✓ | 4 ✓→✓ | 4 ✓→✓ | 1 ✗→✓ | 0 ✗→✓ | 0 ✗→✓ | 0 ✗→✓ | 0 ✗→✓ | · |
| Search inspections (search_inspections function) | 4 ✓→✓ | 4 ✓→✓ | 4 ✓→✓ | 1 ✗→✓ | 0 ✗→✓ | 0 ✓→✓ | 0 ✓→✓ | 0 ✓→✓ | · |
| **Helper functions called directly** | | | | | | | | | |
| has_role(company A, owner or manager) | 1 ✓→✓ | 1 ✓→✓ | 0 ✓→✓ | 0 ✓→✓ | 0 ✓→✓ | 0 ✓→✓ | 0 ✓→✓ | 0 ✓→✓ | · |
| is_member(company A) | 1 ✓→✓ | 1 ✓→✓ | 1 ✓→✓ | 1 ✓→✓ | 0 ✗→✓ | 0 ✓→✓ | 0 ✓→✓ | 0 ✓→✓ | · |
| is_staff(company A) | 1 ✓→✓ | 1 ✓→✓ | 1 ✓→✓ | 0 ✓→✓ | 0 ✗→✓ | 0 ✓→✓ | 0 ✓→✓ | 0 ✓→✓ | · |
| create_workspace (any signed-in person) | 1 ✓→✓ | 1 ✓→✓ | 1 ✓→✓ | 1 ✓→✓ | 1 ✓→✓ | 1 ✓→✓ | 1 ✓→✓ | 0 ✓→✓ | · |
| **Edge functions: real Deno and PostgREST. Y/N = allowed or refused. ok/no = HTTP 2xx or not. check = scripted check** | | | | | | | | | |
| Invite a worker | ok ✓→✓ | ok ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | · |
| Invite a manager | ok ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | · |
| Invite a client to one of this company's sites | ok ✓→✓ | ok ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | · |
| Invite a client to another company's site | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | · |
| Invite with a bad email address | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | · |
| Invite a worker when the Free plan is full | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | · |
| Invite a client when the Free plan is full (clients don't count) | ok ✓→✓ | ok ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | · |
| Download the full export (export-workspace) | ok ✓→✓ | no ✗→✓ | no ✗→✓ | no ✗→✓ | no ✗→✓ | no ✗→✓ | no ✗→✓ | no ✗→✓ | · |
| Download company A's export as someone from company B | · | · | · | · | · | no ✗→✓ | no ✗→✓ | no ✗→✓ | · |
| Create a checkout with a plan that doesn't exist | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | · |
| Create a checkout as a worker | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | · |
| Open billing portal as a worker | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | · |
| Write an AI summary on an unreleased inspection | ok ✓→✓ | ok ✓→✓ | ok ✓→✓ | no ✓→✓ | no ✗→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | · |
| AI summary never sees internal comments | check ✗→✓ | · | · | · | · | · | · | · | · |
| Open a live share link | · | · | · | · | · | · | · | ok ✓→✓ | · |
| Open a share link that was turned off | · | · | · | · | · | · | · | no ✗→✓ | · |
| Open a share link that has expired | · | · | · | · | · | · | · | no ✓→✓ | · |
| Open a share link for an unreleased inspection | · | · | · | · | · | · | · | no ✓→✓ | · |
| Open a made-up token | · | · | · | · | · | · | · | no ✓→✓ | · |
| Remove a team member (remove-member function) | ok ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | no ✓→✓ | · |
| Removing a person keeps the inspections they created | · | · | · | · | · | · | · | · | check ✗→✓ |
| Webhook with no signature | · | · | · | · | · | · | · | no ✗→✓ | · |
| Webhook with a wrong signature | · | · | · | · | · | · | · | no ✓→✓ | · |
| Signed event: the price decides the plan, not the metadata | · | · | · | · | · | · | · | check ✗→✓ | · |
| Signed event with a price we don't sell: plan not changed | · | · | · | · | · | · | · | check ✗→✓ | · |
| Failed event is forgotten, so Stripe's retry is processed | · | · | · | · | · | · | · | check ✗→✓ | · |

The full table and the raw JSON are in `/tmp/sec-test/RESULTS.md` and `/tmp/sec-test/results/`. The test scripts are in `/tmp/sec-test/pg/`, outside the project.

## What I changed

- **Database (new migration `20261229090000_security_fixes.sql`):**
  - Paused people lose access everywhere.
  - Clients can only see unreleased-free data they're allowed to: the inspections policy is dropped, and photo files follow the same rule as photo records.
  - Share-link tokens can't be read without logging in.
  - Only a manager can release or reopen an inspection, and the release date can't be set directly.
  - Managers can change only workers and clients. Nobody can change the owner's row directly, and the owner can't pause themselves.
  - Handing over the workspace now requires being the owner.
  - The team list is for staff only.
  - The dashboard view respects the caller's permissions.
  - Only the webhook's service role can write subscriptions.
  - Site contacts have row-level security.
  - Site documents are a private bucket with an allowed list of file types.
  - Removing a person keeps their inspections. The name on them is cleared instead.
  - Invite permissions, plan limits and the daily limit are checked in one database function.
  - Saving a checklist is one transaction.
- **Edge functions:**
  - Stripe webhook: the signature is always required. The plan comes from the Stripe price, not from metadata. A failed event is forgotten, so Stripe's retry gets processed.
  - Checkout: the client sends only the plan. The price comes from secrets.
  - Export: owners only, and the browser must be logged in.
  - Shared report: checks revocation and shows the specific messages again.
  - Invites: now call the database function.
  - Remove member: the login is deleted only if the person has no other company.
  - AI summary: internal comments are left out of the prompt.
- **Web app:**
  - Only `VITE_` names are bundled. The build fails if a `VITE_` name contains SECRET, SERVICE_ROLE or STRIPE. I confirmed the fixed build has no service key in it, and the original build did.
  - Markdown is escaped before it's rendered.
  - Photo file names are unique, so one upload can't overwrite another.
  - Documents open through a signed link, from a button.
  - The export downloads with the owner's login.
  - The remove-member confirmation now says what happens.
- **Also updated:** `.env.example`, the README, `config.toml`, and the generated types.

## What you need to do

1. **Apply the migration** with `supabase db push`. It must go before the new functions and the new app, since both call `create_invite` and `save_checklist`.
2. **Deploy all eight edge functions.** Export now requires login.
3. **Set Supabase secrets:** `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_BUSINESS` must be the real live price IDs. `STRIPE_WEBHOOK_SECRET` is now required. If the price IDs don't match, updates for those prices are logged and skipped.
4. **Update your local `.env`:** add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. The old `SUPABASE_` names are still used by the functions.
5. **Rotate the service role key** if any build made from the old code has left your machine. It was bundled into it.
6. **Decide on notes.** Shared reports show the inspection's notes, and clients can already read them. I left that alone. If notes are internal, tell me and I'll hide them.
7. **Check the view option on the real project:** `select reloptions from pg_class where relname = 'inspection_overview';` should show `security_invoker=on`.

## What I couldn't test

- **Supabase itself.** I used PostgreSQL 17 with a shim for the Supabase roles, auth, storage and default grants. The Supabase CLI and Docker aren't available here. Run `supabase db reset` against a local project before you trust it.
- **The browser UI.** I type-checked and built it, but I didn't click through it. Photo upload, the document button, the export download and the team screens still need a manual check.
- **Stripe checkout** end-to-end, and the billing portal beyond its role check. I tested the webhook with signatures I generated, not with a real Stripe account.
- **Concurrent invites** under real load. The plan limit uses a lock, but I only tested it one request at a time.
- **Site-document file types** are enforced by Supabase's bucket setting. My shim doesn't enforce that, so it's untested.
