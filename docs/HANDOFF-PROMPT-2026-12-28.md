# Paste-in prompt for the other account (Dec 28, 2026)

Paste everything below the line into a new Claude Code session on the other account, with the repo `nkessel/goal-dashboard` attached.

---

You're picking up the Goal Dashboard (Tiny Quests) work from the other account. Start the way CLAUDE.md says: read `docs/HANDOFF.md`, then `docs/UI-STANDARDS.md`, then the top section of `docs/WAITING.md` ("In progress right now"). Push to `main` deploys the live app. The owner's standing rules: designs he has already picked ship without a second review; clear asks from his notes get built without asking item by item; real choices get a mockup with a pick first.

Before anything else, read his answers: on the main review page (artifact `31ee6b27-bfa2-4d8e-a698-d1c50934bac3`, https://claude.ai/artifact/7AcXR4TVfbLpan6hbmiAxa) run `db_query` on collection `submissions` where `status == "new"`, act on each like a message from him, then `db_write` merge `status: "read"`. Do the same on these pages, which keep their own stores:
- Quest editor round 1: artifact `f5773e53-5585-4a39-bd51-8f5e319e4ec5`
- Calendar friends and repeat: artifact `eddd0d9f-4437-4146-8300-db55c4fb4b45`
- Editor pills: artifact `673c4aeb-fc2f-4a97-afbf-3f1e7269a58f`

Where each thread left off (Dec 28 evening):

1. **The whole feedback backlog.** Read "Hand-off" at the top of `docs/plans/2026-12-28-backlog.md` on `main` first. The first job is on branch `claude/project-thread-cmjw39`: the code for Tentative 1B and Colour 1B. Run `npm run ui-check -- --only tentative,questextras,calendar,today --devices phone,tablet --times morning` and fix any errors. Then merge it to `main`, mark feedback notes a164ba67, e7cc39a0, cb1ba54a and 40853dd7 done, and update both review pages (the main one and the quest editor round 1 page). In Colour 1B, leave out the + beside the colour wheel (he said Dec 28: "Good,  can leave out the +"). Made 1 and Links 1 are still waiting on him. After that, take the first open row in the plan, write your account and the date in it, and push before you start. PR 11 is merged.
2. **Friends and repeating quests on the calendar.** These are on the fast track: build and ship as soon as he picks. The notes and build pointers are in `docs/WAITING.md` and `docs/HANDOFF.md` on `main`. The decisions are Friends 1–2 and Repeat 1–2. They are on their own page and in the main review page's deck.
3. **The review page deck** (the page opens with one decision at a time). His last ask isn't built yet: "the next screen should slide in instead of fading in". It's a clear ask, so build it with no mockup. The details are in the `docs/WAITING.md` entry "Make review page decisions compact" and in `docs/design/review-panel/README.md`. Always `read_file` the live `review-deck.js`/`.css` before you publish, because more than one session edits that page.
4. **Toucan settings.** He picked Toucan 1B (the cage tile now says "Toucan settings", and that's live). Toucan 2 is still open. Branch `review/toucan-settings` was built on 1A, so take out its cage move before you merge it.
5. Everything else that's waiting on him is listed in `docs/HANDOFF.md` section 0a and `docs/WAITING.md`, and the calendar design round is on https://claude.ai/artifact/KmtQPu1SVcGtmwxHuXWWaG.

6. **The scheduled loops move to this account** (he said "If you think it makes sense"). Set up this account's own copies of Run B (hourly at :25), Dev loop 2 (hourly at :55) and Build app feedback (toucan) (hourly at :37), with the same prompts, models and timing as before. The prompts are word for word in `docs/transfer/routines.md`, and the step the feedback builds add is in `docs/LIVE-BUILDS.md`. Use the Claude Code routines UI or `create_trigger`. The other account's loops stay paused, so check they're off before you turn these on, so the two accounts never run the same loop at once. The app fires the feedback build through an API token kept in Settings › App feedback. A new task needs its own token, which he pastes in himself (never type tokens yourself). Until he does, the hourly check picks up "Build now".

When you ship, log it in `docs/SHIPPED.md` and keep `docs/WAITING.md` current, so the next account can pick up from you.
