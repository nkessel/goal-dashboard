# Architecture plan: fast, steady, easy to change (Dec 25)

Owner, Dec 25: "Do as much high level architecture planning as you can to solve the issues and make it great." This plan sits beside `docs/plans/2026-12-24-faster-lighter.md` (parts B to G, two of them in progress now) and does not touch its files until its parts land. It is planning only: nothing here is built yet.

**Decided (owner, Dec 25, "Both"): Arch 1A, 2A, 3A, 4B and 5A, and yes to closing the "probably built" notes after a code check** (section 5; the closed list is section 7). Steps H to R can be built now; the Arch picks themselves are built by the speed thread. Everything ships straight to `main` under the speed and bug-fix rule, unless it says "design review".

---

## 1. The short version

The database is fast (1 to 7 ms a query). The app feels slow because of how it is put together:

1. **Every tap goes the long way round.** A tick, a drag or an edit calls the server, the server redraws the whole screen (Today runs about 25 loaders again), sends it all back, and React compares 500+ components. Only then does the change show.
2. **Screens wait for their slowest part.** Today waits for all its loaders before anything appears.
3. **The same things are loaded over and over.** No request de-duplication anywhere; the profile (with a 24 kB settings blob) is read by the shell and again by the page, on every screen and every refresh.
4. **Settings live in three places** (the database, the phone's local storage, cookies) with sync helpers between them, which causes flashes on load and settings that "vanish".
5. **Very large files and no tests** make every change risky, so bugs reach the owner.
6. **The feedback backlog is a design backlog.** 285 open notes are waiting on a design, 43 are probably built but unconfirmed, 36 are built on review branches.

The fix is a change of shape, done in steps: **taps change the screen at once and save behind it; screens appear section by section; each thing is loaded once; settings have one home; big files are split and covered by fast tests; design notes are worked through in rounds, screen by screen.**

---

## 2. What I found (Dec 25, `main` at ed23ac2)

| # | Finding | Evidence | What it costs him |
|---|---|---|---|
| F1 | Taps wait for a full-screen server redraw | 121 `revalidatePath("/")` and 24 whole-app `revalidatePath("/", "layout")` in `src/app/actions/*`; 125 `router.refresh()` calls in components; only 2 files use `useOptimistic`. Some taps both revalidate and call `router.refresh()`, so the screen is fetched twice; others refresh only the screen they are on, so other tabs show old data until a reload. | The "lag after I tap", things settling late, sections jumping when the fresh screen lands. |
| F2 | Today waits for everything | `src/app/(today)/page.tsx`: one `Promise.all` of ~25 loaders (quests, habits, rites, journal 150 rows, boards, check-ins, boss, plan sessions…) before anything draws. Only the side calendar streams. | Slow open of the main screen, and every refresh of it after a tap. |
| F3 | No de-duplication | No React `cache()` in `src/lib/data`; `getProfileById` has 143 call sites and runs in `AppShell` and in the page on every render; 120 `select("*")` (tasks has 79 columns). | Extra round trips (60 to 130 ms each from Vercel), larger payloads to the phone. |
| F4 | Server actions queue | Next runs one server action at a time per tab; some taps chain two (e.g. `TaskRow`: move to board, then set placement). | Each chained action is another full wait. |
| F5 | Settings in three places | 359 `localStorage` uses, 34 custom window events, 32 `storage` listeners, sync components in the shell (`OwnWordsSync`, `WelcomeLayoutSync`, `MenuLayoutSync`, `SettingsDefaultsSeed`), `profiles.life_wheel` 24 kB with 34 keys, and a trigger that logs dropped keys. | Flash of the wrong layout on load; a setting changed on the iPhone not showing on the laptop; "settings vanish". |
| F6 | Very large files | `QuestEditorDialog` 2,012 lines, `WeekView` 1,916, `FeedbackDock` 1,538, `TaskRow` 1,466, `DailyHabits` 1,388, `globals.css` 3,709 lines on every screen. | Slower, riskier edits for every model; style changes leak between screens. |
| F7 | No fast safety net | 0 unit tests. The UI check is the only net and takes 10 to 15 minutes, so it is run on some flows, not all. 516 commits in the last month. | Logic bugs (streaks, due dates, XP) and display bugs found by him (Repeat ask 2). |
| F8 | No real-phone numbers | Cloud sessions can't sign in or reach the live site; every speed number so far is a laptop with a slowed processor and a fake database. | We can't tell which screen is slowest on his iPhone, or whether a fix helped there. |
| F9 | The feedback pipeline is stuck at design | `plan_status`: 285 `design`, 43 `check`, 36 `review`, 2 `talk`. By screen: calendar 76, quest editor 48, Insights 42, Today 38, settings 33, universal 26, welcome 24, boards 24. | His notes wait weeks; he repeats them (REPEAT-ASKS). |

---

## 3. The shape we move toward

### 3.1 Taps: change the screen first, save behind it

- Each list on a screen (Today's quests, Daily Habits, a board, the calendar's chips) keeps its rows in a small client store, seeded from the server's first draw.
- A tap updates the store at once (`useOptimistic` + `useTransition`, the pattern in Next 16's own guide `01-app/02-guides/interactive-apps.md`). The server action saves and **returns the changed rows** (and XP/coins), which replace the guess.
- If the save fails, the row goes back and a quiet note says so with "Try again". The offline queue (`lib/offline.ts`, `useOfflineQuest`) becomes the one path every save goes through, so offline and online behave the same.
- Server actions stop redrawing the screen they came from. They mark the *other* screens stale by name (`revalidatePath` per tab, never `"/", "layout"`), so other tabs are fresh when opened. `router.refresh()` is kept only where a whole screen really changes (e.g. finishing the evening ritual).
- Celebrations, XP bar and coins read from the same store, so they move with the tap.

### 3.2 Screens: appear section by section

- The page draws its frame (header, XP bar, section headers) at once; each section is its own server component in `<Suspense>`, with a stand-in of **exactly its final height** (no jumps; HANDOFF "Stability"), as `TabStandIn` does for whole tabs.
- Order of arrival follows what he looks at first: Today's Quests and Daily Habits, then Due soon, then the rest (victories, chapter, boss, plan nudges, imports).
- Fast sections (under ~50 ms) stay together, so the screen doesn't flicker in pieces.

### 3.3 Data: load once, load less

- `lib/data/viewer.ts`: `getViewer()` wrapped in React `cache()`: session, profile (narrow columns), level cap, settings. The shell and every page use it, so a render reads the profile once.
- Every loader used by more than one section goes through `cache()` (open quests, rites, boards).
- List loaders select only what cards draw (a `TASK_CARD_COLUMNS` list); the editor loads the full row when it opens.
- Later, optional: Next's `cacheComponents` with `'use cache: private'` and `updateTag` for per-user reads. It changes how every page is built (everything uncached must sit in Suspense), so only after 3.2 is done everywhere, and only if the numbers still call for it.

### 3.4 Settings: one home

- One hook, `useSetting(key, default)`, and one server reader. The database (`life_wheel` through `writeExtra`) is the truth; local storage is only a cache for offline and first paint.
- The server reads the settings that change the first look (layout, palette, menu order) and draws with them, so nothing flashes.
- One by one, the 359 local-storage uses move onto it (each settings area is a small, separate step). Device-only things (window positions, last tab) stay local, marked as such.
- Later: split `life_wheel` into a `settings` table (key, value, device or account) so writes never fight over one 24 kB blob.

### 3.5 Code: one feature per folder, small files

- Big components split by the parts he already sees: `QuestEditorDialog` into its pills (`editor/*` already started), `WeekView` after part B lands, `TaskRow` into card / menu / progress, `FeedbackDock` into box / capture / drafts.
- `globals.css` split into layers: tokens and themes, shared parts (pills, drawers, folds), and per-screen files imported by the screen that uses them (overlaps part F; part F goes first).
- `src/components/ui/` becomes the one design kit; `docs/UI-STANDARDS.md` names each part (already the rule; this makes it physical).
- Every split is checked with the UI check's `--snapshot` / `--compare` so screens look the same.

### 3.6 Safety net: fast tests, then the slow check

- Vitest for pure logic in `src/lib` (due windows, streaks, repeats, XP and level math, progress words, offline queue). Seconds to run, on every push.
- A 2 to 3 minute "smoke" mode of the UI check (one phone pass of the main flows) on every push; the full 10 to 15 minute check before design merges and nightly.
- New logic gets a test in the same push (add to HANDOFF section 3 once Vitest is in).

### 3.7 Real-phone speed numbers

- The app records, from his own phone, how long each screen takes to appear and each tap takes to answer (web-vitals INP, LCP; screen name only, no content), batched like `ui_clicks` (part E), into a small table. A weekly line in `docs/WAITING.md` shows the slowest screens and taps. See Arch 3.

### 3.8 Feedback: rounds by screen

- Close the 43 `check` notes first: confirm each in the code, mark `done` with the commit, or move back to `design`.
- Group the 285 `design` notes by screen into rounds, biggest first: calendar (76), quest editor (48), Insights (42), Today (38), settings (33). One review page section per round, each decision coded, with his repeat asks for that screen first.
- He picks on the page; the build runs straight after (his Dec 24 rule).
- A note that is a plain bug inside a design note is split out and fixed at once.

---

## 4. Steps, in order

Letters continue the faster-lighter plan (B to G are there). Claim a step in `docs/WAITING.md` before starting; branch `arch/<letter>-<topic>`; measure before and after (`npm run perf`, `scripts/perf/tab-waits.mjs --latency 90`); UI check; log in `docs/SHIPPED.md`.

| Step | What | Files | Waits for | Model, effort |
|---|---|---|---|---|
| **H. Real-phone numbers** (shipped Dec 25, see SHIPPED) | 3.7: web-vitals per screen and tap, batched, one table (migration), a query in `docs/ui-check.md`. Ships first, so every later step is measured on his iPhone. | `app/api/vitals`, `layout/ShellChrome.tsx` (one line), new migration | nothing (Arch 3A picked) | Sonnet, medium |
| **I. Load once** | 3.3: `getViewer()` with `cache()`; `cache()` on shared loaders; card columns for lists. | `lib/data/viewer.ts` (new), `lib/data/profiles.ts`, `layout/AppShell.tsx`, pages' imports | Part E (same files): do it as part of E, or right after | Sonnet, high |
| **J. One refresh, not two** | Audit every action: drop the self-redraw where the client already updates, drop `router.refresh()` where the action revalidates, replace `"/", "layout"` with named tabs. A table of every action and what it marks stale goes in the PR. | `app/actions/*`, the 125 `router.refresh()` callers | I | Opus, high (stale-screen risk) |
| **K. Today taps at once** (shipped Dec 25 in two parts: habit and quest ticks, then snooze, Move…, Archive/Delete, Next step and drag order on Today save quietly; see SHIPPED) | 3.1 for Today's Quests, Due soon and Daily Habits: client store, actions return rows, quiet undo on failure, XP bar from the store. | `tasks/TodayTaskBoard.tsx`, `tasks/TaskRow.tsx`, `habits/DailyHabits.tsx`, `lib/offline.ts`, quest/habit actions | Part C (touches the same imports), J | Opus, high |
| **L. Today by section** (shipped Dec 25, see SHIPPED) | 3.2 for Today: page splits into section components in Suspense, exact-height stand-ins. | `app/(today)/page.tsx`, `components/today/*` | K | Opus, high |
| **M. Same for the other tabs** (quiet saves shipped Dec 25 for boards, the matrix and Insights, see SHIPPED; calendar waits on part B; the stand-ins by section, L, not done for them) | K and L for boards, calendar (after part B), Insights, matrix. One tab per run. | per tab | L | Opus for calendar, Sonnet for the rest |
| **N. One settings home** | 3.4: `useSetting`, server-read first-look settings, move areas over one at a time, then the sync helpers go. | `lib/settings/*` (new), `settings/*Sync.tsx`, callers per area | I | Opus for the hook and first area, Sonnet for the rest |
| **O. Fast tests** | 3.6: Vitest, tests for `lib` logic, the UI check smoke mode, HANDOFF line. | `vitest.config.ts`, `src/lib/**/*.test.ts`, `scripts/ui-check/run.mjs` | nothing (can start now, touches no app code) | Sonnet, medium; Haiku for adding tests to a pattern |
| **P. Split big files** | 3.5, one file per run, snapshot/compare each. | the five files above, `globals.css` after part F | B (for `WeekView`), F (for CSS), K (for `TaskRow`) | Sonnet, high |
| **Q. Close checked notes** (first pass done Dec 25, section 7) | 3.8 first half: the 43 `check` notes; 32 left that need his phone or a screenshot. | database only | nothing (can start now) | Sonnet, medium |
| **R. Design rounds** | 3.8 second half: one screen per round, mockups on the review page, coded. Design review. | review page, `review/*` branches | nothing (Arch 4B, 5A picked) | Opus, high |

**Can start today without touching the files in flight (parts B and C):** H, O, Q, and R's first round.

---

## 5. Decisions for the owner

**Answered Dec 25:** he replied "Both" to "Arch: OK, closing the 43, or both?", so every pick below stands (1A, 2A, 3A, 4B, 5A) and the note check was done (section 7).

**Arch 1. How a tap changes the screen**
- **Arch 1A:** the screen changes the moment you tap, and saves behind it; if a save fails, it goes back with a quiet "Couldn't save · Try again". **My pick:** this is what makes the app feel instant everywhere, offline included.
- **Arch 1B:** keep waiting for the server, only make the wait shorter (steps I and J alone). Safer, but taps will still lag on a slow connection.

**Arch 2. What a screen shows while its sections load**
- **Arch 2A:** the frame and section headers show at once; each section shows a quiet stand-in of its exact size, then fills in place (no jumps). **My pick:** the screen opens sooner and nothing moves when it fills.
- **Arch 2B:** the whole screen waits and appears at once, as now. Steadier, but slower to open.

**Arch 3. Measuring speed on your iPhone**
- **Arch 3A:** the app records its own load and tap times (screen names and milliseconds only, nothing you wrote), so each fix is checked on your phone. **My pick:** free, private, and it's the only way to see your iPhone's real numbers from here.
- **Arch 3B:** Vercel Speed Insights, which you'd switch on in Vercel (may cost on a paid plan).
- **Arch 3C:** no measuring on the phone; keep the laptop tests.

**Arch 4. Order of work**
- **Arch 4A:** speed and structure first (H to P), design rounds after.
- **Arch 4B:** both at once: this account on speed and structure, your other account on closing checked notes and design rounds. **My pick:** the 285 waiting notes are the bigger part of "make it great", and they touch different files.

**Arch 5. How the design notes are worked through**
- **Arch 5A:** one round per screen, biggest first (calendar, quest editor, Insights, Today, settings), your repeat asks first inside each. **My pick:** you review one screen at a time, and each screen gets designed as a whole instead of note by note.
- **Arch 5B:** repeat asks first across all screens, then oldest notes first.

A yes/no question, separate from the codes: should the 43 notes marked "probably built" be closed by a session checking the code, with a list for you of what was closed (you can reopen any)? **Yes (Dec 25).**

---

## 6. What this plan doesn't settle

- Real iPhone behaviour (keyboard panning, the blur behind popups, Safari memory) still needs his phone; step H gives numbers, not looks.
- Whether `cacheComponents` is worth the switch: decided after M with real numbers.
- Splitting `life_wheel` into a table: after N, if writes still collide.

---

## 7. The "probably built" notes, checked Dec 25

He said yes to closing the notes marked `check` that the code shows are built. Each one below was checked in the code on `main` (ed23ac2). Closed notes have `plan_status = 'done'` and `auto_shipped_at` set; duplicates have `plan_status = 'duplicate'`. All 11 were `check` with `auto_shipped_at` empty before. **To reopen one:** `update journal_entries set plan_status = 'check', auto_shipped_at = null where id::text like '<id>%';`

**Closed as built (8):**
- 74e013dd, "The steps here are shown out of order": steps load by their own order and stay in it, done or not (`lib/data/steps.ts`, `tasks/StepsTray.tsx`).
- 3b78e06b, "the context menu button should open the menu, not the subtask drawer": the ⋯ opens the quest menu, stops the tap reaching the card, and has a finger-sized target (`tasks/TaskRow.tsx`).
- 36e5dd19, "I shouldn't be able to scroll through the today page while in the inventory": the inventory opens as a popup that locks the page under it (`layout/RouteModal.tsx`).
- 54b68f9e, "If I leave the site before answering the first check in popup of the day, it should come back until I close it manually": it comes back on each visit until you check in or close it (`xp/DailyLogin.tsx`).
- c115c133, "When I click on the boards, it should automatically jump to the board that it's on": the import's board list puts the quest's board first, and the board picker scrolls to it (`imports/triage/Boards.tsx`, `tasks/BoardPicker.tsx`).
- cded1cb6, "The visual settings of the toucan should be under its own subheading here": Settings › Toucan Spirit › "His look" (`settings/SettingsContent.tsx`).
- 66ed9816, the React #441 error logging "Adderall 11am": fixed Nov 5 (`docs/HIGH-EFFORT.md`). Its "screenshot's not working" part stays open in 6134c212 and 9d5333d8.
- a038910b, "the wrong calendars are showing here": the same ask as 59474700 (choose which calendars show), which is done.

**Marked duplicate, the open twin carries it (3):**
- 0e26f780 (backpack icon smaller and nicer) → 7f3455e0, `design`.
- 0196c4eb (make the portrait screen clearer) → a6a71354, `design`.
- 4bbe505a (one welcome screen a day) → 37acc106, `review`.

**Left as `check` (32):** the code can't settle them without his phone, a screenshot, or a steps-to-repeat: 2ef845da, a5f1b32d, bc235e32, 88fc3e28, 8faa9968, 30383e7d, e1cf91d0, 493faba7, 59bb6fb2, 9627d7e5, eb0f2695, f7f8033e, 0348cf01, 9d5333d8, cbbe1368, d7f16914, 984ceb3e, 4c53ac63, ef27a8c4, 73b6bcdf, ddab7c91, d65d2563, b5a50abf, 07d0466e, 6134c212, 9151d379, d9865e08, e31e1daa, 18a22b59. The three lag notes (c9e9d651, a6e1eb12, e902173f) are covered by the faster-lighter plan and this one; close them once step H shows his phone's numbers are good.
