# Faster and lighter (Dec 24)

Owner, Dec 24: "the app is super bloated and laggy"; "can we proceed on making the app less bloated and more responsive right now using this account's credits? And figure out how to use the other accounts' credits too". Nothing here changes how a screen looks: every part ships straight to `main` after the build and UI check (bug-fix/speed rule in `CLAUDE.md`).

## What was measured (Dec 24, `main` at 4b1ba72)

- **Database: not the cause.** `pg_stat_statements`: every app query runs in 1 to 7 ms on average. Each call from Vercel to Supabase takes about 60 to 130 ms end to end (edge logs, median; p90 300 to 800 ms), so what costs is how many calls a screen waits for *one after another*, not the queries. Busiest calls: feedback drafts saved 12,000 times, the profile read 13,000 times, a `ui_clicks` insert per tap.
- **Download:** Today's first JavaScript is 556 kB compressed (1.8 MB raw), calendar 430, settings 504 (`node scripts/perf/first-load.mjs`, Turbopack build as on Vercel). 38 kB of that is the old-browser polyfill, which phones skip. The stylesheet is 230 kB (47 kB compressed) on every screen.
- **Taps** (`npm run perf`, phone, processor slowed 4×, before this work): median 104 ms to the next frame. Worst: ticking a habit redrew 560 components (every quest card on Today), opening a quest card on the calendar 588, opening the quest editor 70.
- **Idle:** screens kept redrawing up to 50 times a second with nothing touched (calendar, boards, welcome: 100+ style passes per 2 s), from animations Chrome can't hand to the graphics card.
- **Opening:** the first few seconds after a screen opens are very busy (up to 90% of a slowed processor for 2 s). Not yet broken down (part D).
- **Blur behind popups (Backdrop 1B, strength set in Visual settings since Backdrop 2A):** one `backdrop-filter` on the popup's dim layer; it costs graphics-card work, not page work, so the Chrome tools here can't size it. Anything animating behind a popup (the perched toucan) makes the blur redraw each frame. Needs a look on his iPhone; if it stutters, drop the blur while a popup's open animation runs, or to 2px.

## Shipped in part A (this thread, Dec 24)

- Ticking a habit: Today redraws 56 components instead of 560. `TaskRow` is memoized (`sameRowProps`, quest data compared by value with `lib/same-data.ts`); each card's `listMoves` is one object per card (`TodayTaskBoard.listMovesFor`); `useOfflineQuest` listens only to its own quest's waiting edit, not the whole offline queue.
- Every drag-and-drop list in the app (27 files): `useSensor` options come from `lib/drag-sensors.ts` (`sensorOptions`, `SORTABLE_KEYS`), so dnd-kit no longer rebuilds every draggable's listeners on each redraw.
- The loading flourish (flying toucan, compass, quill…) sits on every screen, unseen; its animations now rest until a wait shows it (`globals.css`, after `nav-loader-in`). Calendar idle work at 4×: 679 ms → about 150 ms per 2 s.
- The perched owl's breathing runs on a `<span>` around its `<svg>` (`PerchedOwl.tsx` `SittingOwl`): Chrome kept it off the graphics card on the `<svg>` itself.
- Calendar: `DailyBlocks` (each day's meals and timed habits) is memoized (`gridKey` stands for `topOf`); it helped taps that don't move the three-week window (display settings 97 → 76 redraws), but the `onPeek` prop added on `main` the same day is a fresh closure each redraw, so it doesn't skip until part B makes `onPeek` stable.

## Shipped in part A2 (this thread, Dec 24, his three spots)

- Menu (and every drawer): `useRouter` in Next 16 redraws its user on every navigation; `lib/use-app-router.ts` reads only the router (85 files import it `as useRouter`). Menu reopen 1.0–1.3 s → 0.5–0.6 s at 4×.
- Opening a board: `loadBoard` and `listTasksForBoard` load side by side (1.1–1.35 s → 0.55–0.8 s with 90 ms per database call).
- New quest: one `editorLookupsAction` instead of three server actions in a row, started when the + sheet opens and cached between opens (`lib/editor-lookups.ts`).
- Still in the Menu's 0.5 s: style recalculation (part F) and the drawer's own content.

## Shipped in part C (Dec 25, thread "Make the app faster and lighter, part C onward")

- Today's first JavaScript 582 → 499 kB compressed (turbopack build, `scripts/perf/first-load.mjs`); every other screen 70 to 75 kB lighter (calendar 453 → 387, boards 417 → 342, quests 356 → 282, settings 532 → 472).
- `components/layout/LazyParts.tsx`: `next/dynamic` stand-ins for parts only a tap opens: the + sheet, Quest Complete and the progress/reward celebrations, the quest ⋯ menu, snooze picker, early-bonus popup, steps tray, sequence dialog, the scheduler (`TaskScheduleControl`), Prioritize, the habit editor (`RiteEditorDialog`), the icon picker, the check-in (`EnergyCheck`), focus mode (`FocusMode`, which also carried `GetReady` and the packing lists). Importers swap their import only.
- `lib/warm-when-idle.ts`: every stand-in's file is fetched together 1.2 s after the load event (idle callback) or at the first touch, whichever comes first, so a first tap doesn't wait.
- Small pieces that cards need moved out of the big files so a card doesn't pull them in: `create/create-kinds.ts` (`CreateKind`, `JOURNAL_DRAFT_KEY`), `tasks/quest-glyphs.tsx` (`SnoozeGlyph`, `StackGlyph`), `tasks/SequenceStack.tsx` (the stack on a card and its peek), `xp/language-pills.ts` (`HABIT_PILLS`, `openLanguageWindow`), `one-thing/habit-as-task.ts`. The old files re-export them.
- Not reached: the plan's 480 kB. The rest of Today's weight is the side calendar (`WeekView` and its chips, about 60 kB, drawn by `(today)/page.tsx` even when it is slid away on a phone: a later step for part B or the sections work), the framework (about 200 kB), and the quest cards themselves.
- Opening, timed on a phone-sized Chrome at 4× slower processor and slow 4G, five cold loads each: Today's page finished loading about 0.1 s sooner (1.97 → 1.90 s median); the first look and the other screens were within the run-to-run noise.
- How to see which files a route's first JavaScript holds: `next experimental-analyze -o` writes `.next/diagnostics/analyze/data/<route>/analyze.data` (a 4-byte length, then JSON: `sources`, `chunk_parts` with `compressed_size`, `output_files`); its chunk names differ from a real build, so match files by size. It replaces `.next`, so build again after.

## Part G, measured (Dec 25): nothing shipped

- Probe: a phone-sized Chrome at 4× slower processor, five seconds after a screen opens, counting style passes (`RecalcStyleCount`) over three 2-second windows (`/tmp` script, method below). On `main`, Today and the calendar already sit at 0 between short bursts (13 to 45 passes in a window, with layouts: periodic script work such as the owl's glances and flights, not an endless animation); boards sits at 50 to 95.
- Built on branch `perf/g-idle` (not merged): each toucan sheet's motion on a `<span>` around its `<svg>` (`ToucanArt.tsx` `Sheet`, selectors `.toucan-spirit > .tk-sheet > svg`), the owl's blink played once every 6.5 s from `Eyes` instead of an endless animation on a `<g>`. Before and after were within the run-to-run noise on all three screens, so it stays off `main` (it changes markup for no measured gain).
- Boards: pausing the dream cloud's puffs and sparkles together drops it to about 0, but neither alone does, and neither removing the cloud's `filter` nor its `overflow-x: clip` changes it; Chrome's trace reports both animations as composited. Not solved; worth a real-iPhone look before more work (Safari composites differently).
- `drawer-unclip` (overflow, 0 s, fill forwards) is the only animation Chrome reports as not composited; it runs once per open drawer, not every frame.
- Probe method: `document.getAnimations()` for what runs, `Performance.getMetrics` before and after a wait for the counts, a trace with category `blink.animations` (merge events by id) for `compositeFailed` and `unsupportedProperties`.

## Part F, measured (Dec 25): the selectors are not the cost

- Trace on Today (phone size, no slowdown) over five taps (quest ⋯ menu open and shut, Daily Habits open and shut), with Chrome's selector statistics (`disabled-by-default-blink.debug`, `SelectorStats` events): 308 ms of style work in all, of which **7 ms is matching selectors**. The costliest single selector, `body:has(.cursor-grabbing)`, took 0.5 ms; `[style*=…]` matches, `::view-transition-*`, `*` and `::before/::after` rules were each under 0.5 ms. Replacing them would save under 2 % of style time.
- Where the time goes instead (invalidation tracking, `disabled-by-default-devtools.timeline.invalidationTracking`): the first style of new elements. Opening the quest menu inserts about 60 elements and their first style pass took 25 ms (about 100 ms at 4× slowdown); the other passes in those taps were 1 to 6 ms each for 5 to 60 elements. No tap restyled the whole page.
- Tailwind's fallback layer that sets 44 `--tw-*` properties on every element and pseudo-element sits behind an `@supports` test that only older Safari (before 16.4) and older Firefox pass, so it costs nothing on his iPhone.
- So moving rules out of `globals.css` would trim the download (47 kB compressed, every screen) but not tap time. What would help taps: fewer elements drawn when a popup opens (the ⋯ menu renders all its rows, arrange rows included), or keeping a popup mounted after its first open. Those change components, so they belong with the Arch work on taps, not here.

## Shipped in part D, first round (Dec 25)

- Method: `PERF_NAMES=1 next build --webpack` (names kept), then a CPU profile of the first 8 s of Today on a phone-sized Chrome at 4× slowdown (CDP `Profiler`, 0.5 ms sampling), self time per function and time inside each component (`/tmp` script; same env as `first-load.mjs`).
- Found and fixed (same results on screen): `loadFx()` (41 callers) parsed localStorage and read `innerWidth` (a forced layout) on every call: now kept per saved text, with a self-updating `(max-width: 599.98px)` media query (`lib/celebration-fx.ts`). Each quest card built new `Intl` formatters for its due words on every draw: shared formatters in new `lib/intl-cache.ts` (`dateFmt`, `numberFmt`; `TaskRow.tsx` `daysAhead`, `dueLabel`, `dueShort`, the overdue title; `xp/LiveXp.tsx`). `autoEarlyRaw` read `document.cookie` on every card draw: kept until `early-auto-change` or the page is hidden (`lib/early-auto.ts`). The speed recorder's `device()` read the screen size on each mark: kept until a resize (`ui/SpeedTrail.tsx`).
- Result: Today's script time in its first 8 s, median of four runs, about 3.7 s → 3.2 s at 4× slowdown (about 0.13 s less on a real phone).
- Left: the first `Intl.NumberFormat` (about 120 ms at 4×, loading locale data once), forced layouts by whichever code first reads sizes during hydration (`getBoundingClientRect` about 150 ms), `TaskRowView` (about 150 ms for the cards themselves), `LiveXp`. The toucan's arrival, the welcome landing and the evening sky were not traced yet.

## Part D, second round (Dec 25): done, nothing big left

- Shipped: the bottom bar's height (`--app-nav-h`) is read by its ResizeObserver from the size it is handed, no longer with a forced layout as the page wakes (`layout/BottomNav.tsx`); whole XP figures get their commas without building a number formatter (`xp/LiveXp.tsx`). Same look.
- Measured, both builds side by side, same machine, two runs each: Today's script time in its first 8 s at 4× slowdown, about 1.7 s either way. The change is within the noise; it removes one forced layout, nothing a person will notice. (The 3.2 s of the first round was another machine state: always compare builds in the same sitting.)
- What's left in the profile is layout forced by whoever first reads a size: `keyboardUp` (`lib/keyboard-up.ts`, about 200 ms at 4×), the owl's `perches` (about 80 ms), the speed recorder's first `device()` (about 70 ms). Moving one read only hands the layout to the next reader; the page has to be laid out once anyway. Not worth more work.
- For part B (account 1, not touched here): `calendar/WeekView.tsx` has a `useLayoutEffect` with no dependency list that sets the pinned row's `transform` from `scrollLeft` on every draw (80 to 130 ms at 4× on Today's side calendar). Give it its dependencies or move it to the scroll handler.
- Not traced: the welcome landing and the toucan's arrival (the welcome didn't show in the profiling setup).

## Parts still open (each its own branch, so two accounts never touch the same files)

Claim a part in `docs/WAITING.md` "In progress right now" before starting, work on branch `perf/<letter>-<topic>`, measure before and after with the commands above, ship to `main` after the UI check, log in `docs/SHIPPED.md`.

| Part | What | Files (only these) | Model |
|---|---|---|---|
| **B. Calendar taps** (account 1, branch `perf/b-calendar-taps`: columns keyed by date, stable `onPeek`, chips memoized; not measured, waits on a UI check) | Opening a quest card shifts the three-week window, and the day columns are keyed by index (`col-${dayIndex}` in `WeekView.tsx`), so all 21 redraw and place their holds again. Key columns by date so unchanged days are reused; make `DailyBlocks`' `onPeek` stable (one callback reading state when called, as `TodayTaskBoard.listMovesFor` does); memo `CalendarTaskChip`/`QuestCard`; find why opening a card commits 2 to 4 times. Target: under 150 redraws. | `calendar/WeekView.tsx`, `calendar/CalendarTaskChip.tsx`, `calendar/week/*` | Opus, high effort (big file, drag code) |
| **C. Smaller download** (**shipped Dec 25**, see below and SHIPPED) | Load on first use what only a tap opens, and warm it when the browser is idle: `CreateSheet` (+ its `RiteEditorDialog`, `RewardEditorDialog`, `QuickCheckIn`), `QuestComplete` and the other celebrations, `PrioritizeTool`, `LearnLanguage` inside habits, `IconPicker`. Same pattern as `layout/LazyShell.tsx`. Target: Today under 480 kB. Check no first tap waits (preload with `import()` in `requestIdleCallback`). | `create/*`, `celebration/QuestCelebrationHost.tsx`, `tasks/TodayTaskBoard.tsx` imports only, `habits/DailyHabits.tsx` imports only, `layout/LazyShell.tsx` | Sonnet |
| **D. Opening a screen** (**done Dec 25**, two rounds, see above) | Trace the first 8 s after opening Today and the welcome screen (CDP trace, see `scripts/perf/taps.mjs --trace`) and move what isn't needed for the first look behind idle time: the toucan's arrival, the welcome landing, startup actions, the evening sky. | `xp/DailyLogin.tsx`, `xp/WelcomeCard.tsx`, `toucan/*`, `layout/AppShell.tsx` | Opus |
| **E. Fewer waits on the server** (account 1, branch `perf/e-server-waits`: coded and measured, waits on a UI check; left after it: card columns for lists, narrower `select("*")`) | Re-run `scripts/perf/tab-waits.mjs` with 90 ms latency (real Vercel → Supabase) and cut sequential waits per tab; save feedback drafts only after typing pauses (12,000 saves so far); send `ui_clicks` in batches. | `lib/data/*`, `app/api/feedback/drafts`, `app/api/clicks`, `components/feedback/FeedbackDock.tsx` save timing only | Sonnet |
| **F. Lighter styles** (measured Dec 25, see below: the selectors are not the cost) | Every tap spends 30 to 130 ms (4×) recalculating styles. Find the costly selectors (`body:has(...)`, `html…:has(...)`, `[style*=…]` attribute matches) with a style-invalidation trace and replace them; move styles used by one rare screen out of `globals.css`. | `app/globals.css` (+ the components whose classes move) | Opus (visual risk: UI check before and after with `--snapshot`/`--compare`) |
| **G. Idle animations left** (measured Dec 25, see below: nothing left worth shipping) | The toucan spirit's motes, aura and halo, the owl's blink (an animated shape inside an `<svg>`), the boards dream cloud, the fold that animates `overflow`. Move each onto its own HTML layer or whole `<svg>` (HANDOFF "Light in use"). Check with Chrome's compositor failure reasons in a trace (`Animation` events, `compositeFailed`). | `toucan/ToucanArt.tsx`, `layout/PerchedOwl.tsx`, `boards/*` cloud, `globals.css` keyframes for these | Sonnet |

## Using the other account's credits

The other Claude account had the repo connected in December (its Run B and Dev loop 2 ran on it; if it can't open the repo now, `docs/TRANSFER.md` section 3 says what it needs). To give it a part, open a new Claude Code session there on `nkessel/goal-dashboard` and paste:

> Read `CLAUDE.md` and `docs/plans/2026-12-24-faster-lighter.md`. Take part C (or the part named here). Claim it in `docs/WAITING.md` first, work on branch `perf/c-download`, keep every screen looking the same, measure before and after, run the UI check, ship to `main`, log it in `docs/SHIPPED.md`, and mark the part done in the plan's table.

Parts B to G touch different files, so two accounts can run two parts at once. Don't run the same part on both.
