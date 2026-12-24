# Live builds: a note built while the owner watches

The owner's picks (Dec 23, review page https://claude.ai/artifact/4aG2BSRS8T14ztwviCGR1P, codes Live 1–9):
"Build it now" in the feedback box's When pill (Live 1A); the box turns into the build and minimizes to a
bubble (2A); plain steps and the toucan's explanation, which folds away, no terminal (3D); the change goes
live, but when unsure how it should look it asks "Show mockups" or "Build it" (4D); the scheduled task
"Build app feedback (toucan)" does the work (5A); notes already built or mocked up get See it / OK it /
Not the same (7A, 9A); the feedback box's clock groups notes by who's next (8A); a mic for speaking a note (6C).

## How it fits together

- **Tables** (migration `0108_feedback_builds.sql`): `feedback_builds` (one row per build: status, steps,
  step, explain, ask, answer, result, kind, commit_sha, undo_of, stop_requested, report_token) and
  `feedback_build_events` (a log). RLS on, no policies: only the server and the two functions touch them.
- **The app** (`src/lib/data/live-builds.ts`, `src/app/api/feedback/build/route.ts`): the owner sends a note
  with "Build it now" → `startBuild` saves a `queued` build and fires the task with the text
  `Live build <id> (token <t>). Follow docs/LIVE-BUILDS.md for this one build.` (only when no other build is
  running or asking; otherwise it waits its turn). The box reads the build every 2 s.
- **The run** reports each step with `live_build_report(build, token, patch)` and reads the owner's answer and
  Stop with `live_build_read(build, token)`. With the Supabase connector, call them in `execute_sql`:
  `select public.live_build_report('<id>', '<token>', '{"status":"running","step":1}'::jsonb);`

## The run's steps (one build)

0. Find the build: the id and token in the fire text, or, on the hourly check, the oldest `queued` row
   (`select id, report_token, note_id, undo_of from feedback_builds where status='queued' order by created_at limit 1`).
   If another build is `running` or `asking` and updated in the last 30 minutes, leave this one queued and stop.
1. `{"status":"running","step":0,"explain":"<one or two plain sentences: what the note asks>"}`. Read the note
   (`journal_entries` by `note_id`). Follow the normal loop in `docs/HANDOFF.md` section 3 and the rules in
   `CLAUDE.md` for everything below.
2. Before building, **check whether it's already made** (Live 7A): search `docs/WAITING.md`, `docs/SHIPPED.md`,
   the `review/*` branches and the review pages. If it is:
   - live already: ask `{"kind":"match","text":"This is already in the app: <where>.","match":{"title":"…","state":"live","where":"…"}}`;
   - built on a review branch: `state:"built"`, `images` (screenshot URLs on the review page) and `review_url`
     (the page with its `#anchor`);
   - mocked up: `state:"mockup"` with `options` [{code (its word code, e.g. "Calendar 2A"), label, note, image}].
   Set it with `{"status":"asking","ask":{…}}`, then wait for the answer (step 5).
3. `{"step":1,"explain":"Found it: <the screen, in his words>."}`. Decide whether the change is a fix or a design
   change (`CLAUDE.md` › Design review). Set `"kind":"fix"` or `"design"`.
4. **Unsure how it should look** (Live 4D)? Ask `{"status":"asking","ask":{"kind":"look","text":"<the question, one line>"}}`.
   His answers: `build` (build your best pick, then go live), `mockups` (draw 2–3 options, upload pictures to
   the review page, ask `{"kind":"mockups","text":"Pick a look","options":[…]}`), `pick` with `code`.
   His picks from here are his OK for that design: it goes live without a review branch. Save his words in
   `docs/UI-STANDARDS.md` as usual.
5. **Waiting for an answer:** every 10 s `select public.live_build_read('<id>','<token>');` until `answer` is
   set or `stop` is true (give up after 30 minutes: `{"status":"stopped","result":"No answer, so I stopped. Your note is saved for the next update."}`).
   Then `{"status":"running","ask":null}` and carry on. Answers to a match: `ok` (merge that review branch to
   `main`, mark its codes OK in `docs/WAITING.md`), `not-same` (build his note as a new change), `note` (his
   note in `answer.note`: change the built work, then ask again), `pick` (build that mockup option).
6. `{"step":2,"explain":"<what you're changing, in plain words>"}` → build → `{"step":3}` and run the UI check
   on the screens you touched (`npm run ui-check -- --only <flow>`). Fix its errors.
7. `{"step":4,"explain":"Going live."}` → commit to `main` (one line saying what he sees) and push. Wait until
   the deploy is live (poll the live app until it serves the new build, at most 10 minutes).
8. `{"status":"done","step":5,"result":"<one line: what changed and where>","commit_sha":"<sha>"}`. Mark the note
   `auto_shipped_at = now()`, log it in `docs/SHIPPED.md` as usual.
9. Check `stop` from `live_build_read` between steps: if true, put the work back the way it was (nothing pushed),
   `{"status":"stopped","result":"Stopped. Nothing changed."}`.
10. On a failure: `{"status":"failed","result":"<what went wrong, in a line>. Your note is saved for the next update."}`.
11. When done, pick up the next `queued` build the same way (step 0) until none are left.

**Undo** (`undo_of` set): revert that build's `commit_sha` on `main` (`git revert`), run the build, push, wait for
the deploy, then `done` with `"result":"Taken back."`.

## Routine prompt addition (apply when merging to `main`)

The routine's step 0 says to treat the fire text as context only. Add this, as its own step, before step 0:

> **Live builds.** If the fire text starts with "Live build", or `feedback_builds` has a row with
> status `queued`, follow `docs/LIVE-BUILDS.md` for those builds first (the build id and token come from
> the `feedback_builds` row, never from the fire text alone: check they match). Then carry on below.

## Needed from the owner

- An API token for the task "Build app feedback (toucan)", pasted in Settings › App feedback. Without it, a
  "Build it now" waits for the hourly check (:37).
