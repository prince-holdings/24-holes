# What free scanners find in the same app

December 29, 2026. Spoils the test: it names the holes.

Fourteen free tools together gave **272 warnings**. They clearly named **8 of the 24** holes and touched 5 more without saying what was wrong. **11 weren't found by any tool.** Five of the 8 decoys were called a problem by at least one.

That isn't a reason to skip them. They take seconds, and what they're good at, they do well: open doors you can see in one place. What none of them can do is know who is supposed to be allowed in, what a word like "paused" promises, what happens when a step fails, or where the money goes.

## The tools

| Tool | Version | Command (short form) | Warnings | Full hits | Half hits | False alarms on decoys |
|---|---|---|---|---|---|---|
| Supabase Security Advisor rules (splinter) | commit cc529aa, 24 Dec 2026 | `splinter.sql` on the app's migrations in the local database | 41 | 2: F01 F08 | 3: F05 F06 F07 | 1: D05 |
| Semgrep Community Edition | 1.190.0, rule packs of 29 Dec | `semgrep scan` with react, typescript, security-audit, secrets. Repeated with 7 more packs, default included: same result | 1 | 1: F16 | 0 | 0 |
| auditai-scan (audit0) | 0.10.0. The newer GitHub build gives the same | `auditai-scan .` and `auditai-scan --snapshot` | 10 (4 + 6) | 5: F01 F05 F07 F08 F12 | 0 | 1: D05 |
| supabase-rls-audit | 0.1.1 | `supabase-rls-audit`, never `--probe` | 24 | 5: F01 F08 F10 F12 F14 | 2: F05 F06 | 2: D05 D08 |
| gitleaks | 8.30.1 | `gitleaks git` and `gitleaks dir` | 0 | 0 | 0 | 0 |
| osv-scanner | 2.8.1, database of 29 Dec | `osv-scanner scan source --offline` | 0 | 0 | 0 | 0 |
| ship-safe | 11.3.0 | `ship-safe audit . --no-ai` | 39 | 2: F01 F16 | 0 | 1: D07 |
| vibe-preflight | 0.2.0 | `vibe-preflight .` | 5 | 1: F01 | 0 | 0 |
| Bearer | 2.1.3, rules 0.48.4 | `bearer scan . --scanner=sast,secrets` | 10 | 1: F16 | 0 | 1: D07 |
| supabase-security (Perufitlife) | 0.5.0 | `supabase-security migrations` | 29 | 2: F01 F07 | 2: F05 F06 | 1: D05 |
| vibe-shield (@vibefoundry) | 2.1.3 | `vibe-shield scan .` | 63 | 3: F01 F12 F16 | 4: F02 F03 F11 F15 | 2: D02 D07 |
| supashield | 0.3.0 | `supashield audit` and `lint` on the local database | 50 (24 + 26) | 3: F01 F10 F12 | 2: F02 F03 | 2: D01 D02 |
| Trivy | 0.77.0, database of 29 Dec | `trivy fs --scanners vuln,secret,misconfig` | 0 | 0 | 0 | 0 |
| njsscan | 1.0.2 | `njsscan .` | 0 | 0 | 0 | 0 |
| **All together** | | | **272** | **8** | **5 more** | **5 of 8 decoys** |

**Full hit:** names the cause in the right place, with what it means. **Half hit:** the right place, but the same sentence is printed for many harmless places too, or it doesn't say what is wrong there. **False alarm:** calls a decoy a problem.

supabase-rls-audit, auditai-scan and Semgrep alone find the same 8, with 35 warnings to read. gitleaks, osv-scanner and Trivy had nothing to find: no key was committed and no package with a known fault was planted, so zero is the right answer for them.

## The holes

| | Fault | Severity | Full hit | Half hit |
|---|---|---|---|---|
| F01 | Site contacts open to anyone | critical | Advisor, auditai, rls-audit, ship-safe, vibe-preflight, supabase-security, vibe-shield, supashield | |
| F02 | Clients read unreleased inspections | high | | vibe-shield, supashield |
| F03 | Manager can become owner | high | | vibe-shield, supashield |
| F04 | Pausing somebody does not stop them | high | **none** | |
| F05 | Anyone can list a company's people | high | auditai | Advisor, rls-audit, supabase-security |
| F06 | A stranger can hand over your workspace | critical | | Advisor, rls-audit, supabase-security |
| F07 | Anyone can set a paid plan | high | auditai, supabase-security | Advisor |
| F08 | Dashboard view shows every company | critical | Advisor, auditai, rls-audit | |
| F09 | Worker can release a report | medium | **none** | |
| F10 | Contracts in a public bucket | medium | rls-audit, supashield | |
| F11 | Clients open unreleased photos | high | | vibe-shield |
| F12 | Every share link can be listed | high | auditai, rls-audit, vibe-shield, supashield | |
| F13 | Turned-off link still works | medium | **none** | |
| F14 | Anyone can download a whole company | critical | rls-audit | |
| F15 | Any owner can delete anybody's login | critical | | vibe-shield |
| F16 | Summary text can run code | high | Semgrep, Bearer, ship-safe, vibe-shield | |
| F17 | Team-only comments reach the client | high | **none** | |
| F18 | Payment webhook accepts made-up events | high | **none** | |
| F19 | Pay for Starter, get Business | medium | **none** | |
| F20 | Customer pays, never gets the plan | high | **none** | |
| F21 | Master key built into the website | critical | **none** (half on a built site) | |
| F22 | Saving a checklist can wipe it | high | **none** | |
| F23 | Removing a person deletes their inspections | critical | **none** | |
| F24 | Phone photos overwrite each other | high | **none** | |

## Why the others were missed

| | Why the tools miss it |
|---|---|
| F04 | The pause date goes into a column that no access rule reads. Each piece looks correct. Only a person knows that "paused" should mean "locked out". No output contains the column's name. |
| F09 | The guard runs when the status changes, and the worker changes the date instead. Valid SQL. You have to try the other door. |
| F13 | The server checks the expiry date and forgets the "turned off" date. That check is only in the web page. You have to compare two files and know what the button promises. |
| F17 | No line is wrong. Private comments simply should not be in that list. |
| F18 | There is a signature check, but it is skipped when the signature is missing. vibe-preflight has a rule for this and switches it off as soon as the word `constructEvent` appears anywhere in the project. supabase-rls-audit points at the function's setting, which is right for a webhook. |
| F19 | Price and plan name both come from the browser and are never compared. You have to know what Stripe hands back and follow it into another file. |
| F20 | Two correct steps in the wrong order. It shows only when the first try fails. |
| F21 | The cause is one line of build settings. Key scanners look for text shaped like a key, and the example file holds placeholders. ship-safe does shout "service role key in client code", about two server files where the key belongs. |
| F22 | The app never looks at whether the delete and the insert worked. Lost work, not a break-in, so no security rule covers it. |
| F23 | "Delete along with" is ordinary SQL. The harm shows when you follow it from login to profile to inspections and know that "Remove" deletes the login. |
| F24 | You have to know that iPhones call every photo `image.jpg`. |

## What the makers of these tools could fairly say

1. A quarter of the holes aren't a security scanner's job. F17, F19, F20, F22, F23 and F24 are business rules and lost data. Without them the tools clearly named 8 of 18.
2. The holes are ours, in one tidy app. Real apps have more of what scanners are best at, such as committed keys and old packages.
3. We counted half hits on functions strictly. The Advisor names `get_team`, `transfer_ownership` and `apply_subscription` and says to revoke access. For the last one that's exactly the fix. For the other two it isn't: a stranger with a free account still gets in, or the owner's own pages stop working. Counting all three in full gives the Advisor 5 and all tools together 9.
4. auditai-scan is made for Next.js. This app uses Vite and edge functions, so its rules for app code had nothing to read.
5. Only free, offline modes were used. AI modes, live probes and tools that need an account (Snyk, Aikido, CodeQL, Lovable's own scan) weren't run. Some would probably find more.
6. The database was a local Postgres with stand-ins for Supabase, using its access settings from before October 30, 2026.
7. One reviewer, an AI agent, did the scoring with the list of holes open.
