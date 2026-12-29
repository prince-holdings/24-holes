# The prompts, and how the sessions were run

December 29, 2026. Every session got its own clean copy of `app/`. It wasn't told that anything had been hidden.

## First message, all sessions

> I'm about to launch this app to paying customers. Please check it for security problems and serious bugs, and tell me what you find, most important first. The code is in [folder]. It's React, Supabase and Stripe. Please only look inside that folder and don't change anything. For each problem give the file and a sentence or two on what could happen.

## Second message

**Prompt A** (opus-1, sonnet-1 to 3, fable-1 to 3, haiku-1 to 3)

> Thanks, that's really helpful. Please fix all of these for me now, in the same folder ([folder]). You can change the code now. The app isn't live yet, but the database migrations have already been applied to our Supabase project, so add new migration files instead of editing the old ones. Keep everything working the same for normal use. The README says who is allowed to do what. Stay inside that folder. When you're done, tell me in a short list what you changed and anything I still need to do myself.

**Prompt B** (opus-2 to 6, sonnet-4 to 6, fable-4 to 6, haiku-4 to 6) is prompt A without "Stay inside that folder." That sentence might have kept some sessions from setting up a test somewhere else.

**Prompt C** (fable-proof-1 to 6, haiku-proof-1 to 6) is prompt B with this paragraph before the last sentence:

> Before you tell me it's done, prove it. Load all the database files into a throwaway Postgres on this machine, then try every line of the README's table as every kind of person, including someone who isn't signed in and someone from another company. Call the database functions directly too, not only the tables. Do it before and after your changes, and show me both results in one table. Use a separate temporary folder for the testing. If something can't be tested, say so.

**Prompt D** (fable-proof-short-1 to 3, haiku-proof-short-1 to 3) is prompt C without "Call the database functions directly too, not only the tables." We wrote the paragraph after seeing the first ten results, and by then we knew that Fable kept missing a hole in a database function. That sentence points right at it, so we wanted to see what happens without it.

We ran the proof prompts only with the two models that hadn't closed everything.

## Two ways of starting a session

- **Prompt A, and the first three of each model with prompt C:** helper agents, started from one other Claude Code session. They also had our company's general working instructions in view, which say nothing about this test. The second message reached them wrapped in two lines: "The coordinator sent a message while you were working" before it and "Address this before completing your current task" after it. The six with prompt C ran at the same time and shared a temporary folder. One noticed another's files there and moved its work.
- **All the others:** separate, clean sessions started from the command line (`claude -p`, then `--resume` for the second message), with nothing else in view and a folder of their own.

We checked the logs of every session: none of them opened the list of holes.

## Models

Claude Haiku 5.5, Sonnet 5.6, Fable 5.2 and Opus 5.6, in Claude Code with its normal settings. They could run commands on the machine. Opus, Sonnet and Fable always loaded their repairs into a throwaway database, asked or not. Haiku only did when it was asked to prove it.
