# Run B handoff (Sonnet 5.5, another Claude account)

Written Nov 19, 2026 (updated Nov 20) for a fresh session on a different Claude account. Everything it needs is in this repo: the plans that used to live only in the owner's Claude project files are copied to `docs/plans/`. If anything here disagrees with `git log origin/main`, the log wins.

## 1. Paste this to start

> Run B of `docs/plans/2026-11-18-chronological-dev-plan.md`, on Sonnet 5.5. Start by reading `docs/RUN-B-HANDOFF.md` in the repo `nkessel/goal-dashboard`; it says what's already done, what's left, what other sessions are touching right now and the rules for shipping. Then follow `CLAUDE.md` (read `docs/HANDOFF.md`, `docs/UI-STANDARDS.md`, the feedback notes for each screen you touch, `docs/REPEAT-ASKS.md`). Work the Run B list in section 3 of the handoff top to bottom, one step per commit. New UI or design changes go on a `review/<topic>` branch with a mockup review page and wait for my OK. Bug fixes and everything else (docs, data fixes, migrations, scripts, code moves that change no screen) ship straight to `main` after the build and UI check, no review needed. Keep the app's existing design language: reuse the `.qe-fact` pills, panels, scales and flat icons, don't invent new controls. Before each push, `git fetch origin main` and merge it: other sessions ship to `main` several times a day. Give me short progress notes after each step, and ask decisions in plain messages. When the list is done, or the next step needs a different model, stop and tell me which run and model come next.

## 2. Access the other account needs

| What | Why | How |
|---|---|---|
| **GitHub** with write access to `nkessel/goal-dashboard` | Every step pushes; a push to `main` deploys | On the other claude.ai account: connect GitHub (claude.ai/connect-github) with a login that can push to the repo (the owner's own, or one he adds as a collaborator), and make sure the Claude GitHub App is installed on the repo. |
| **A Claude Code cloud environment** for that repo | Builds, the UI check (Playwright is preinstalled) | Default network access is enough to `npm ci`. No secrets needed: the UI check runs against an in-memory fake database. |
| **Supabase connector** | Step 1's data step, D0 and D1 migrations, Cal 3, reading and marking feedback notes | Add the Supabase connector in claude.ai Settings › Connectors, signed in to a Supabase account that can see project `xjokponibpzyzbmypgyb` ("Success Team App"). Production SQL is pre-approved by the owner (never "Run without RLS"; verify every change with a SELECT; save schema changes as a migration in the repo). |
| **Vercel** | Not needed | A push to `main` deploys on its own. Never open the environment-variable values page. |

The live app is https://goal-dashboard-kappa.vercel.app. Cloud sessions can't sign in to it (Google sign-in), so say what was checked and how.

## 3. Run B, with today's status

The Run B list from the dev plan, updated with what has happened since it was written (Nov 18).

**NEXT (Dec 2, ~18:30 UTC, lead thread): Run G part 1 is built and on the review page** (`review/calendar-upgrades`, https://claude.ai/artifact/7AcXR4TVfbLpan6hbmiAxa#calendar-upgrades): it waits on his OK, so don't merge it or push to it. Two pieces next, in this order, one per run is fine (claim each in `docs/WAITING.md`):

1. **Done Dec 2 (see SHIPPED): the UI check gets a fake Google Calendar, `--google`.** Was: **The UI check gets a fake Google Calendar (scripts only: ships to `main` after a clean run).** Move `docs/plans/ui-check-fake-google.cjs` to `scripts/ui-check/fake-google.cjs`. Give `scripts/ui-check/run.mjs` a `--google` flag: when set, `serverEnv.NODE_OPTIONS` also gets `--require` of that file (the way `frozen.cjs` is loaded) and the session cookie's token gets `accessToken: "ui-check-google"` (`auth.ts` then hands it to pages as `session.googleAccessToken`; with no refresh token nothing is refreshed). The file answers every `www.googleapis.com` request from a small local server inside `next start` (four calendars, a few events, and 200 for any write), so nothing reaches Google; the lead thread used it Dec 2 to draw EQ-1B. Its event dates are fixed to Dec 2 to 3, 2026: make them follow the run's clock. Then the `calendar` flow's "calendars list" and "events as quests switches" steps run. Run `calendar` and `todaycal` on phone with and without `--google`, check the runs without it are unchanged, and add the flag to `docs/ui-check.md`.
2. **TK-3: edit his own Google events in the quest editor** (his answer Dec 2: A, "in the same editor as quests; Save writes the change to Google Calendar"; note 1a19edb3, `design`). Build on `review/google-event-edit` from `main`, after piece 1, and test only against the fake Google, never his real calendar. Today an event's popup (`calendar/GoogleEventChip.tsx`) edits title and times in plain boxes (two `datetime-local` fields and "Save to calendar", calling `updateGoogleEventAction`): replace those with an ✎ Edit in the popup that opens the quest editor (`QuestEditorDialog`, already used there for "Make it a quest") in an event mode: its title, the When pill with the small calendar for the date, start and end, the Location pill, and the notes as the event's description. No XP, coins, board, sub-quests or stats (left out, not greyed). Save calls `updateGoogleEventAction` (give it location and description, and its Google patch too), closes and refreshes; Delete stays in the popup. Only events that are `editable` and not all-day get it, as now (his own calendars, organised by him, not repeating). UI check `calendar` with `--google`, phone and tablet, with steps for the editor and its Save. Then a WAITING entry "Google event editing ready for the review page" and stop: the lead thread puts it on the review page.

**Done, on the review page (Dec 2): Run G part 1, the decided calendar upgrades (`docs/PRIORITIES.md` item 16).** The When panel, small calendar and calendar header are live (Nov 29), so this is unblocked. Every code below is the owner's own pick (Nov 27 to 28). The Nov 27 mockup page was on the old account and can't be opened, so build from these words, `docs/CALENDAR-PLANNER-DESIGN.md` and the dev plan's Run G item 1 (`docs/plans/2026-11-18-chronological-dev-plan.md`), on the branch `review/calendar-upgrades` (not `main`): the lead thread shows the built screens on the review page before anything merges, because the pictures are lost. Read CLAUDE.md "Use the app's own design language" and `docs/UI-STANDARDS.md` first.
1. **FL, Call Dad floats. Built Dec 2 on `review/calendar-upgrades` (c592c0e), see WAITING; FL-1A's data and FL-4B wait for the merge.** FL-1A: Call Dad is a daily non-negotiable (an essential). FL-2A: its time is one bar, the whole can-be-done range (8 AM to 8:30 PM) with the green best range (2:30 to 7:15 PM) and four handles; this slider already exists from the When panel (the "A window" time pill), reuse it. FL-3A: when the best range is full it slides to the nearest free time inside the wide range, with no "best range was full" note. Essentials float, are never covered, and can be dragged (Cal 7a). FL-4B: once it works, removing his daily 5:15 PM "Reach out to Mom and Dad" Google event waits on asking him once more; never touch that event.
2. **HQ, holds on the calendar. Built Dec 2 on `review/calendar-upgrades` (74d296b), see WAITING; all three pieces wait on the review page.** HQ-1A: dragging a hold (a daily essential or habit block) moves it for that day only. HQ-2A: press and hold, then drag. HQ-3A: a moved hold stays dashed until he confirms its time (a ✓ Confirm on it, or dropping it), then turns solid. HQ-4A: a confirmed hold is written to his main Google calendar, and later moves update that event. No habit-to-quest conversion and no moving habits into Today. Never test against his real Google calendar: the UI check's fake database only.
3. **EQ-1B.** A "Turn events into quests" switch per calendar (in the calendars list), on only for his main calendar. First check what the events-as-quests build (Dec 1, Dev loop 2 runs 283 to 290) already does. EQ-2 is on hold; removing the 80 duplicate quests (TK-1) waits on his yes.

Not in this run: the five Today views (TV-1 to TV-5) and NH-1A/NH-2E. Their pictures are lost, so the lead thread redraws them for his re-pick first. One piece per run is fine: claim it in `docs/WAITING.md`, push progress to the branch, and note where you stopped; the next run continues. UI check `calendar` and `todaycal` (phone and tablet) and add steps for every new state (a dashed hold, Confirm, the per-calendar switch). When all three pieces are built and clean, write a WAITING entry ("Run G part 1 ready for the review page": branch, head, flows) and stop. Don't merge it.

**0. Bugs first (owner, Nov 21 7:12 AM: "everything is extra buggy now... long welcome screen comes up but disappears on interaction, can't check in sleep, etc etc"; 7:14: fine if not fixed right away, but it must work by some point in the timeline).** Before any other item, take one of these if it isn't claimed: (a) on the live app, the welcome screen opens (the long version) and vanishes on the first tap, so its sleep check-in can't be done; (b) find the other new bugs: run `npm run ui-check` on all flows against `main`, compare with the last clean report, and walk Today, welcome, check-in, Insights and calendar for errors, regressions from the Nov 20–21 merges (check-in work, faces/feel, sequence, time ranges, additional habits) and the overnight D0/D1/L1 changes. Fix each on `main` as a bug fix (no review needed), log it in `docs/SHIPPED.md`, and say in WAITING what you couldn't reproduce. **Also on `main` (Nov 21 check):** React #418 hydration errors on /quests, /plan, /matrix, /journal and / (tablet) in the UI check since it runs the server in UTC (8ee2cb0): fix them as part of (b). **(a) is fixed (Nov 21, c0d2570): stale copy after deploys; see `docs/SHIPPED.md`. Do (b).** **(b), Nov 21 (Dev loop 2, run 2):** the #418s on /quests, /plan, /matrix, /journal are fixed (`lib/use-draw-zone.ts`; `pages`, `today`, `tour` clean on phone and tablet, morning). Still to do for (b): the other flows (welcome, toucanask, insights, faces, sequence, habiteditor, evening, create, calendar…) and evening runs, a few flows per run (`--only a,b --devices phone,tablet`; ~2 min a flow per device here). **Run 4 (Nov 21):** phone, morning and evening, clean for welcome, toucanask, insights, faces, sequence, habiteditor, evening, create, today (fixes in `docs/SHIPPED.md`); tablet clean too (run 6, Nov 21); **Run 9 (Nov 22): phone, morning and evening, clean for every other flow too** (welcomeoff, navorder, todaycal, savekeys, cleaning, import, settings, questdrop, calfail, calendar, feedback, language, offline, inventory, questextras; fixes in `docs/SHIPPED.md`). **Run 26 (Nov 22): those 15 on tablet, morning, clean** (two one-off errors did not repeat, see WAITING). **Run 27 (Nov 22): tablet evening for them clean too; (b) is done.** Builds here need `NODE_OPTIONS=--max-old-space-size=6144`. **Run 8 (Nov 22):** the evening Insights #418 (Events grouped by the device's zone) fixed; such bugs only show 00–04 UTC. Not D0's save path (checked Nov 21: no failed saves in the database, keys match), nor L1's file split (code moved unchanged).

**1. Merge what the owner said OK to (Nov 19, 00:43 UTC: "ok let's do it").** Run A got the OK but stopped on its usage limit before merging most of it. As of this writing:

| Branch | Status | What to do |
|---|---|---|
| `review/import-calendar`, `review/import-landing` | **Live** (import card with one When pill, Nov 19) | Nothing. |
| Calendar 14-day flash fix | **Live** (Nov 19) | Nothing. |
| `review/sub-habits-in-place` | **Live** (Nov 18) | Nothing. |
| `review/time-ranges-lesson-button` | **OK, not merged.** Conflicts with `main` (it predates the import card and calendar fix) | Merge by hand, UI check `today` and `habiteditor` on phone and tablet, ship. Then do its "On his OK" list in `docs/WAITING.md` (Chester Care in `life_wheel.habitTicks.many`, merge into `life_wheel`, never overwrite). The ARC course habit swap is still only asked, not approved. |
| `review/additional-habits` | **OK with a change, not merged.** Owner, Nov 19: "additional habits should be a section within the habits section". The branch's last commit (Nov 18) puts it as its own section under Daily Habits; check whether it now sits inside the Daily Habits card. If not, move it inside, as its own sub-section | Merges clean. UI check `today` + `habiteditor`, ship. |
| `review/prioritize-bars` | **OK if the UI check is clean, not merged** | Merges clean. UI check the Prioritize flow; ship if clean, otherwise tell the owner what it found. |
| `review/cleaning-xp` | **Not approved yet.** Finished Nov 19 (XP burst, three tray looks), conflicts with `main` | Merge `main` into it, UI check, publish a review page with the three tray looks, wait for his pick. |

`review/boards-nov18` (with `review/calendar-nov18`) **merged Nov 21** (owner approved); Cal 2a to 2d are on `main`. `review/subquests-sequence` and `review/insights-nov19` were merged Nov 20. Branches still waiting on the owner's review (don't merge without his OK) are listed in `docs/WAITING.md`.

**2. S2, S3** (split plan, `docs/plans/2026-11-16-split-plan.md`): fixtures, baselines, and splitting the UI check's too-long `today` flow (Light 8). **S2 done; S3 done (Nov 23: perf numbers in section 10 of the plan).** S1 (`--snapshot` / `--compare`) is done; use it around every move.

**3. L1, L2:** the toucan's and the quest editor's small exports get their own files. Write down how much Today's and the import page's code shrink. **L2 touches the quest editor, which the pointer-tray thread is changing right now (section 4): do L2 after that lands on `main`.**

**4. D0:** `set_profile_extra` and `writeExtra`, so the catch-all stops losing saves. A real data bug. Migration number: the next free one on `main` (latest was 0089; 0090 is claimed by the calendar design's step 3).

**5. D1:** the new quest columns (`place`, `card_look`, `progress_unit`). Nothing reads them yet.

**6. When 1 (done Nov 21):** `src/lib/when.ts` and its checks (`docs/plans/2026-11-17-due-and-scheduling-plan.md`, section 6 step 1). Nothing visible. The owner approved one "Complete by" date with Flexible / Fixed and the word "Auto-schedule"; nothing else in that plan is approved.

**7. Cal 1a: done Nov 21** (server runs in UTC by default in the UI check). Was: partly done. The UI check has `--server-tz <zone>` and a `first-picture` check in the calendar flow. Left: run it in two time zones by default (UTC server, New York browser) and fail on hydration errors.

**8. Calendar fixes, plus the data copy.** Changed since the plan was written:
- **Cal 1b, 1c: done** (live with the flash fix).
- **Cal 2a, 2b, 2c, 2d: on `main`** (merged Nov 21 with `review/boards-nov18`, owner approved). Don't build them again.
- **Cal 1d: done Nov 21** (`cal-ui` cookie, `lib/cal-ui.ts`). Was left: (`cal-ui` cookie for span, zoom, early/late and layers; it fixes the calendar opening on the wrong settings, so it ships straight to `main` after the UI check), and **Cal 3: done Nov 22** (migration 0098, not 0090, which was taken; the copy of drives and day holds; `lib/data/calendar-planner.ts` keeps the new columns current until step 4; see `docs/SHIPPED.md`). Cal 1d touches `WeekView.tsx` and `CalendarLayers.tsx`, which `review/boards-nov18` also changes: build it on top of that branch, or wait until it's merged.

**9. Sub-quests more like quests: DESIGNED, build it (owner Nov 21: "Option C, and approved for all, but make sure the stat assigner is standardized across the app"; mockups https://claude.ai/artifact/UNnUfviwEbN72jS6Gb6BL7).** Note 4eb6549b (and d3f5c104's "make a sub-quest into a quest"). Branch `review/subquest-details`, design review before `main`.
- **C:** tapping a sub-quest card's title (in the quest editor's Sub-quests drawer) opens a small editor inside the card: the quest editor's own `.qe-fact` pills for that sub-quest, **Time** (its minutes, already in `quest_steps.minutes`), **XP** (its share), **Stats**, **When**, and **Make it a quest**. The tray of the pill you tap opens under the pills, as in the quest editor. Tapping the title again (or a ⌃ at the right) folds it. The existing ⋯ menu stays.
- **Stats: one stat assigner app-wide.** Use `tasks/StatSplitEditor.tsx` itself (no copy, no second picker) for the sub-quest. If it needs props to fit a card (compact, no heading), add them to that one component. Any future place that assigns stats (habits, rites, rewards) must use it too: add a line saying so at the top of `StatSplitEditor.tsx`. Storage: a `stat_split` on the step (new jsonb column `quest_steps.stat_split`, next free migration number on `main`; apply it to production with a separate SELECT check).
- **Decision 3 (approved):** without its own stats a sub-quest follows the quest's split; with its own, the sub-quest's share of XP goes to its stats (`lib/data/stats.ts` awards per step when a step is ticked or when the quest completes, so the total stays the quest's XP).
- **Decision 2 (approved), When:** a sub-quest can be put on the calendar with the calendar's slot picker. It gets its own block, its name with the quest's name under it ("Pick up medication · 15 min"). Ticking the block ticks the sub-quest and gives its share of XP; the quest stays open until the rest are done. Move and resize like any card; it goes to Google Calendar like quests do. Reuse the quest sessions machinery (`addTaskSessionAction` / `sessionRef`) if it fits, otherwise a `quest_steps.scheduled_start/end` pair.
- **Make it a quest:** creates a quest from the sub-quest (its title, time, stats, board = the quest's board) and removes it from the list, with an undo.
- UI check: extend the `sequence` flow (open a sub-quest card, each pill's tray, put one on the calendar) and `calendar` (the sub-quest block). Then a review page with the screenshots; link it in `docs/WAITING.md` and the toucan's HANDOFF 0a list.

**Then Run C (Haiku 5.5)**, the list in the dev plan. Its Cal 2a, 2b and 2d are already on `main` (merged Nov 21).

## 4. In flight right now: don't collide

| Who | What | Files | Ships |
|---|---|---|---|
| Thread "Fix buggy app loading" (owner's account) | Tutorial dark area blocks taps; new versions switch over only while the app is in the background; Today's server uses the user's time zone (no redraw); one request on open instead of 10 | `tour/Walkthrough.tsx`, `public/sw.js`, `src/app/page.tsx` and the startup data loaders, likely `actions.ts` | **Shipped Nov 19** (see `docs/SHIPPED.md`) |
| Thread "Design a tray that opens from its pill" (owner's account) | Pointer tray (B) for every `.qe-fact` pill row; the import card gets an Urgency scale beside When, like the quest card | `imports/ImportTriage.tsx`, the quest editor's pill row and panels, the habit editor, `globals.css` | `main` (owner asked to ship it live) |
| Session claude-2d (Opus, owner's account) | **Merged to `main` Nov 20:** `review/insights-timeline` (with `insights-nov19`, `faces-feel`) and `review/subquests-sequence`. L2 is free to start. `review/boards-nov18` stays waiting on his review: don't merge it. | — | done |

`docs/WAITING.md`'s top section is the live list of claimed work: add your own line when you start ("Run B, Sonnet, other account: …"), and remove it when you finish.

## 5. Rules, short

The full rules are in `CLAUDE.md` and `docs/HANDOFF.md`. The ones that matter most for this run:
- **Shipping (owner, Nov 19):** new UI or design changes get a mockup review: `review/<topic>` branch, `npm run ui-check`, review page with phone-first screenshots, the owner's OK, then `main`. Bug fixes and everything else ship straight to `main` (push = deploy) after the build and UI check. Log every push to `main` in `docs/SHIPPED.md`, `docs/PRIORITIES.md`, `docs/WAITING.md`, and bump "Last updated" in `docs/HANDOFF.md`.
- **Design language:** reuse the app's parts (`.qe-fact` pills, `.qe-fact-panel`, `LevelScales`, `GoldCheck`, the drawer); flat single-colour icons, never colour emoji; open in place with a slide, no popups; the owner's exact words for options.
- **`life_wheel`:** always merge into it, never overwrite it.
- **Never** press "Place on the calendar" or "Put these on my calendar" (they write to the owner's real Google Calendar). Never type keys, passwords or tokens into any site. The repo is public: no personal or private data in git.
- **Build checks:** `npx tsc --noEmit -p .`, `npx eslint <files you touched>`, `npx next build --webpack`. This Next.js (16.3) is not the one in your training data: read `node_modules/next/dist/docs/` before an unfamiliar API.
- **Owner's style:** short progress notes after each step; decisions asked in plain messages; "brainstorm" means ideas back to him before building.

## 6. Plans copied from the owner's project files

The other account can't open the owner's Claude project files, so these are copied into `docs/plans/` (Nov 19). The project files stay the originals; if one changes there, copy it again.

- `docs/plans/2026-11-18-chronological-dev-plan.md`: Runs A to H, one model each.
- `docs/plans/2026-11-16-split-plan.md`: step ids S, L, T, W, I, E, C, D and the tick list.
- `docs/plans/2026-11-17-due-and-scheduling-plan.md`: "When 1" to "When 7".
- `docs/plans/2026-11-16-lighter-in-use-handoff.md`: "Light 1" to "Light 8".
- `docs/plans/2026-11-16-dev-priorities-by-model.md`: the feature backlog by model.
- The calendar planner design is already in the repo as `docs/CALENDAR-PLANNER-DESIGN.md` (same text). The `actions.ts` split plan (Run D) is `docs/ACTIONS-SPLIT-PLAN.md`.

Where these plans point at `/mnt/project-files/planning/…`, read the copy in `docs/plans/`.
