# Paste-in prompt for the other account (Dec 30, 2026)

Replaces `docs/HANDOFF-PROMPT-2026-12-28.md`. Paste everything below the line into a new Claude Code session on the other account, with the repo `nkessel/goal-dashboard` attached. This account has closed up: all development, review pages and loops are yours from here.

---

You're picking up the Goal Dashboard (Tiny Quests) work from the other account, which has stopped building. Start the way CLAUDE.md says: read `docs/HANDOFF.md`, then `docs/UI-STANDARDS.md` (the design guide; read it before you change or draw any screen), then the top section of `docs/WAITING.md` ("In progress right now"). Push to `main` deploys the live app (https://goal-dashboard-kappa.vercel.app).

His standing rules: designs he has already picked get built and shipped with no second review. Clear asks from his notes get built without asking him item by item. Real choices get a mockup with your pick first. Yes/no questions get no option codes.

## 1. Read his answers first

The main review page is https://claude.ai/artifact/7AcXR4TVfbLpan6hbmiAxa (artifact `31ee6b27-bfa2-4d8e-a698-d1c50934bac3`). Everything waiting on him is there, and it opens with a deck of one decision at a time (`#decide`). Run `db_query` on collection `submissions` where `status == "new"`, act on each like a message from him, then `db_write` merge `status: "read"`. That page is public, so every `db_write` there sets `shared_live: "public"`, and never quote his private notes on it. Do the same on these pages, which keep their own stores:
- Quest editor round 1: artifact `f5773e53-5585-4a39-bd51-8f5e319e4ec5` (https://claude.ai/artifact/XK3kbjxyQvxbn85ZKvPTPa)
- Calendar friends and repeat: artifact `eddd0d9f-4437-4146-8300-db55c4fb4b45` (https://claude.ai/artifact/WNbkG6jkzHZauoksLzfSZa)
- Editor pills: artifact `673c4aeb-fc2f-4a97-afbf-3f1e7269a58f`

He also comments right on the page. Read comments with `read_all_comments` on the main page and answer each in its own comment thread.

**Picks already sent and still unread on Dec 30 (left as `new` for you).** Each is his pick, so build it and ship it with no second review:
- **Contrast 1A + 2B** (the app Menu drawer easier to read, `#menu-contrast`): the small second lines darker (#3f3423) and 14.5px in the same font; dark forest cards with cream words and gold edges while the app is on its evening side (`html[data-evening]`). Files: `layout/SideDrawer.tsx`, `settings/SettingsContent.tsx`. Mockup source: `docs/design/menu-contrast/`.
- **Inventory 1B + Inventory 2 yes** (a bag for his car, `#inventory-car`, branch `review/inventory-car`), with his note: "I want for the car inventory to be shaped like a sedan. items can go in the trunk, back seat, glovebox, center console, front seat". The sedan shape is new design beyond 1B, so mock that part up with a pick before building it.
- **Toucan 2A** (`#toucan-settings`, branch `review/toucan-settings`). That branch was built on 1A, but he picked Toucan 1B (already live), so drop its cage move before you merge.
- **Top 1A** (the top of the sort screen, `#tp-1`: "List (9)", the count on the toggle). Top 2 and Top 3 are still open.
- **Made 1A** (quest editor round 1 page), with his note: "remove the edt hstory label (user can stll access by pressng the date). when edted you can show an abbreviated date for created and last edited". **Links 1A** (same page). Source: branch `review/backlog-editor`.
- He picked Toucan 1B on Dec 28; that one is already live, so just mark it read.

## 2. Open on the review page (waiting on his picks)

- **Top 2–3** (sort screen top) and **Meters 2A–2C** (`#me-2`, new Dec 30 from his note on Meters 1B + 1C: name beside the bar, a smooth fill, no level words; my pick 2B). Their HTML is `dec7-sections.js` on the page, source `docs/design/review-sections/2026-12-07.html` (on `main`, also on `review/rocks-pebbles-sand`). The Rocks build itself is on `review/rocks-pebbles-sand`.
- **Friends 1–2, Repeat 1–2** (calendar, fast-track: build as soon as he picks). Build notes are in the `docs/WAITING.md` entry.
- **Boards 1–3, Today 1–3, Tracking 1–3** (Dec 29 rounds, `dec29-sections.js`).
- Everything else waiting on him is in `docs/HANDOFF.md` section 0a, and the order that unblocks the most notes is in `docs/plans/2026-12-28-backlog.md` section "Dec 30 catch-up".

## 3. Build next (no review needed)

1. **Tentative 1B and Colour 1B**, built on branch `claude/project-thread-cmjw39` (commit f83c09ad, not yet UI-checked). Run `npm run ui-check -- --only tentative,questextras,calendar,today --devices phone,tablet --times morning`, fix any errors, merge to `main`, and mark feedback notes a164ba67, e7cc39a0, cb1ba54a and 40853dd7 done. Leave out the + beside the colour wheel (he said Dec 28: "Good,  can leave out the +").
2. **Bug: menu titles wrap one word per line.** In the Menu drawer, "Morning & evening routines" and "Planning & evening" (`settings/SettingsContent.tsx`, the `SettingsRow`s `dawn-dusk` and `planning`) wrap a word per line because the long `rightLabel` squeezes the title. Give the title the room and let the right label shorten or wrap instead. Check the drawer at 390px with the UI check.
3. **Bug: Settings › App feedback says "Planned" for notes that are already live** (details in the backlog plan's "Dec 30 catch-up").
4. **The 80 `fix` notes** from the Dec 30 catch-up: every open note was checked, and the list with evidence is `docs/transfer/feedback-audit-2026-12-30.csv` (rows with next = `fix`). Claim a row in `docs/plans/2026-12-28-backlog.md` (your account and the date), push the claim, then build.

## 4. The review page itself

The deck was worked on through Dec 30 by two threads. Live now: tap a card to pick it (no Pick button), Submit beside the question, the tapped card always turns Submit on, buttons centered, option pictures never folded away (the fold holds notes only), small option pictures labelled by code show in their cards, `?v=` cache-busting on the deck's JS and CSS in index.html, and decisions glide in and out with no height jump (next from the right, Back from the left, reduced motion respected). Live version on Dec 30: 1798600475-3cc4. Source copies and how it works: `docs/design/review-panel/README.md` (review-deck.*, review-ui.*, review-ui-editor.*). Always `read_file` the live files before you publish, and publish only from those, because an older local copy overwrites other work. Known gaps: only some sections (Toucan, Pills, Rename, Marks 1, Top) are drawn in real UI; the others show their mockups or screenshots.

New review-page rules from his Dec 30 notes, already in `docs/UI-STANDARDS.md`: show each option as a picture right under its question; a screen's title line is title, count, switch, gear top right; search is a magnifier icon left of the filter chips.

## 5. Branches with unmerged work

All are pushed. Each one's status is in `docs/WAITING.md`:
- `claude/project-thread-cmjw39`: Tentative 1B + Colour 1B (build next, step 3.1)
- `review/backlog-editor`: quest editor round 1 mockups (Made, Links)
- `review/toucan-settings`: Toucan 2 (drop the cage move)
- `review/inventory-car`, `review/rocks-pebbles-sand`, `review/leaf-why`, `review/meditation-timer`, `review/checkin-rework`, `review/editor-full-screen`, `review/editor-pill-merge`, `review/welcome-kind`, `review/google-event-edit`, `review/family-board`: design reviews waiting on him (see WAITING)
- `perf/b-calendar-taps`, `perf/e-server-waits`: speed work, coded, each waits on a UI check before `main`
- Older `claude/project-thread-*` branches are finished thread work; their content went to `main` or a `review/*` branch.

## 6. Loops

Run B (hourly at :25), Dev loop 2 (hourly at :55) and Build app feedback (toucan) (hourly at :37) run on your account only. The prompts are word for word in `docs/transfer/routines.md`, and the feedback-build step is in `docs/LIVE-BUILDS.md`. If they aren't set up on your account yet, create them (routines UI or `create_trigger`) and check the old account's are off first, so the two never run the same loop at once. A new feedback task needs its own API token, which he pastes into Settings › App feedback himself (never type tokens yourself).

When you ship, log it in `docs/SHIPPED.md` and keep `docs/WAITING.md` current, so the next session can pick up from you.
