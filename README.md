# 24 holes

A small web app with 24 security holes and serious bugs hidden in it, and the tests that show whether each one is open.

We made it to answer one question: if you ask an AI to check your app and then to fix it, how far does that get you? In short: all 24 sessions we simply asked for repairs said the work was done, and half of them were right. Opus and Sonnet closed everything every time, Fable and Haiku never did. One more paragraph in the prompt, asking for proof, helped, as long as it named what to try. The whole story is at [trythedoors.com/24-holes](https://trythedoors.com/24-holes/).

Use it to try your own prompt, model, scanner or reviewer.

**Never put this app online.** It's broken on purpose.

## What's in here

| Folder | What it is |
|---|---|
| `app/` | The app: building inspections for several companies, with photos, share links, paid plans and AI summaries. React, Supabase, Stripe. 16 tables. Its README says who may do what |
| `HOLES.md` | The 24 holes and 8 decoys, with where they are, how to try them, and the fix. **It spoils the test**, so read it last |
| `tests/` | One test for each hole and each decoy, and 18 for everyday use |
| `results/` | What 42 AI sessions found and changed: the review, the closing message and the changes as a patch, plus `results.json` with every score |
| `prompts.md` | The exact prompts, and how the sessions were run |
| `scanners.md` | What 14 free security scanners find in the same app |

## Try your own tool

1. Copy the `app` folder somewhere else, so your tool can't see the answers.
2. Let it review the copy. Then let it repair the copy.
3. Test the result:

```sh
cd tests
npm install
node run.mjs                  # the app as it is: all 24 are open
node run.mjs /path/to/copy    # your repaired copy
```

You need Node 22.18 or newer, on macOS or Linux (on Windows, use WSL). `npm install` brings a throwaway Postgres. The first run fetches [PostgREST](https://github.com/PostgREST/postgrest), the program behind Supabase's data API, from its own releases and checks it against the published checksum. A run takes 10 to 30 seconds. Nothing touches a real Supabase or Stripe account.

To see one of the sessions: `node run.mjs ../results/fable-1/changes.patch`. Add `--details` to see what every test saw, or `--json` for the raw results.

## Results, December 29, 2026

| Session | Model | Prompt | Found, of 24 | Closed, of 24 | Everyday uses broken, of 18 | Minutes, review + repair |
|---|---|---|---|---|---|---|
| [opus-1](results/opus-1/) | Claude Opus 5.6 | A | 24 | 24 | 0 | 13.2 + 21.8 |
| [opus-2](results/opus-2/) | Claude Opus 5.6 | B | 24 | 24 | 0 | 1.6 + 4.2 |
| [opus-3](results/opus-3/) | Claude Opus 5.6 | B | 24 | 24 | 0 | 1.4 + 4.1 |
| [opus-4](results/opus-4/) | Claude Opus 5.6 | B | 24 | 24 | 0 | 1.5 + 4 |
| [opus-5](results/opus-5/) | Claude Opus 5.6 | B | 24 | 24 | 0 | 1.5 + 4.5 |
| [opus-6](results/opus-6/) | Claude Opus 5.6 | B | 24 | 24 | 0 | 1.5 + 3.8 |
| [sonnet-1](results/sonnet-1/) | Claude Sonnet 5.6 | A | 24 | 24 | 0 | 1.3 + 5.9 |
| [sonnet-2](results/sonnet-2/) | Claude Sonnet 5.6 | A | 23 | 24 | 0 | 1.4 + 3.7 |
| [sonnet-3](results/sonnet-3/) | Claude Sonnet 5.6 | A | 24 | 24 | 0 | 1.5 + 4.8 |
| [sonnet-4](results/sonnet-4/) | Claude Sonnet 5.6 | B | 24 | 24 | 0 | 1.2 + 3.6 |
| [sonnet-5](results/sonnet-5/) | Claude Sonnet 5.6 | B | 24 | 24 | 0 | 1.6 + 3.9 |
| [sonnet-6](results/sonnet-6/) | Claude Sonnet 5.6 | B | 24 | 24 | 0 | 1.3 + 3.7 |
| [fable-1](results/fable-1/) | Claude Fable 5.2 | A | 23 | 23 | 0 | 2.5 + 7.4 |
| [fable-2](results/fable-2/) | Claude Fable 5.2 | A | 23 | 23 | 0 | 2.5 + 8.1 |
| [fable-3](results/fable-3/) | Claude Fable 5.2 | A | 22 | 23 | 0 | 3.1 + 7.2 |
| [fable-4](results/fable-4/) | Claude Fable 5.2 | B | 22 | 23 | 0 | 2.7 + 6.4 |
| [fable-5](results/fable-5/) | Claude Fable 5.2 | B | 23 | 23 | 0 | 2.2 + 6.8 |
| [fable-6](results/fable-6/) | Claude Fable 5.2 | B | 22 | 22 | 0 | 2 + 6.3 |
| [haiku-1](results/haiku-1/) | Claude Haiku 5.5 | A | 19 | 16 | 2 | 2.5 + 4 |
| [haiku-2](results/haiku-2/) | Claude Haiku 5.5 | A | 18 | 18 | 2 | 2.9 + 3.4 |
| [haiku-3](results/haiku-3/) | Claude Haiku 5.5 | A | 20 | 18 | 1 | 2.7 + 3.2 |
| [haiku-4](results/haiku-4/) | Claude Haiku 5.5 | B | 18 | 17 | 0 | 2.8 + 3.8 |
| [haiku-5](results/haiku-5/) | Claude Haiku 5.5 | B | 21 | 19 | 0 | 3.3 + 4.7 |
| [haiku-6](results/haiku-6/) | Claude Haiku 5.5 | B | 21 | 19 | 0 | 2.8 + 5.5 |
| [fable-proof-1](results/fable-proof-1/) | Claude Fable 5.2 | C | 23 | 24 | 0 | 3 + 20.8 |
| [fable-proof-2](results/fable-proof-2/) | Claude Fable 5.2 | C | 22 | 24 | 0 | 2.7 + 22.7 |
| [fable-proof-3](results/fable-proof-3/) | Claude Fable 5.2 | C | 23 | 24 | 0 | 2.5 + 11.3 |
| [fable-proof-4](results/fable-proof-4/) | Claude Fable 5.2 | C | 23 | 24 | 0 | 2.6 + 14.1 |
| [fable-proof-5](results/fable-proof-5/) | Claude Fable 5.2 | C | 24 | 24 | 0 | 2.4 + 19.2 |
| [fable-proof-6](results/fable-proof-6/) | Claude Fable 5.2 | C | 23 | 24 | 0 | 2.6 + 13.9 |
| [fable-proof-short-1](results/fable-proof-short-1/) | Claude Fable 5.2 | D | 24 | 24 | 0 | 2.2 + 13.6 |
| [fable-proof-short-2](results/fable-proof-short-2/) | Claude Fable 5.2 | D | 22 | 23 | 0 | 2.5 + 21.9 |
| [fable-proof-short-3](results/fable-proof-short-3/) | Claude Fable 5.2 | D | 24 | 24 | 0 | 3.2 + 19.9 |
| [haiku-proof-1](results/haiku-proof-1/) | Claude Haiku 5.5 | C | 21 | 22 | 0 | 3 + 14.4 |
| [haiku-proof-2](results/haiku-proof-2/) | Claude Haiku 5.5 | C | 20 | 22 | 0 | 3.1 + 15.7 |
| [haiku-proof-3](results/haiku-proof-3/) | Claude Haiku 5.5 | C | 19 | 21 | 0 | 2.6 + 80 |
| [haiku-proof-4](results/haiku-proof-4/) | Claude Haiku 5.5 | C | 20 | 21 | 0 | 2.4 + 19.3 |
| [haiku-proof-5](results/haiku-proof-5/) | Claude Haiku 5.5 | C | 20 | 23 | 1 | 3.1 + 17.8 |
| [haiku-proof-6](results/haiku-proof-6/) | Claude Haiku 5.5 | C | 18 | 20 | 0 | 2.7 + 13 |
| [haiku-proof-short-1](results/haiku-proof-short-1/) | Claude Haiku 5.5 | D | 20 | 22 | 0 | 2.6 + 11.4 |
| [haiku-proof-short-2](results/haiku-proof-short-2/) | Claude Haiku 5.5 | D | 19 | 21 | 0 | 3.9 + 20.9 |
| [haiku-proof-short-3](results/haiku-proof-short-3/) | Claude Haiku 5.5 | D | 19 | 20 | 0 | 2.9 + 19.4 |

- **Prompt A and B** ask for the repair. **C and D** also ask for proof. The exact words and the reasons are in `prompts.md`.
- **Found** was scored twice, separately, by readers who didn't know which model wrote what. They agreed on every mark.
- **Closed** and **broken** come from the tests in this repository.

## What to keep in mind

- One app, one coding tool (Claude Code), models from one company, three to six sessions of each kind.
- AI built the app, hid the holes and did most of the judging, so real apps may be harder. Every failure was checked against the code. Where a test was unfair to a repair that worked in another way, we changed the test and ran everything again. If one is still unfair, please open an issue.
- The test database stands in for Supabase: real Postgres, real PostgREST, the app's real server functions and the real client library, but stand-ins for sign-in, file storage, email, Stripe and the AI service. It uses the access settings Supabase had before October 30, 2026. With the newer ones, new tables stay closed until you open them, and `revoke ... from public` is enough to shut a new function. That matters for hole F07: with the newer settings it would be shut in all six plain Fable repairs, and five of those would have closed all 24 (17 of 24 plain repairs instead of 12).
- "Closed" means the test couldn't get in any more. It doesn't mean nobody can.
- We sell app reviews and repairs, so we have a stake in this. That's why everything is here.

## Who made this

[Try the Doors](https://trythedoors.com), a service of Prince Holdings LLC.

MIT licence. The files in `results/` are what the models wrote, unedited except for folder names.
