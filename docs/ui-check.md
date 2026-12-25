# UI check

An automated walk through the app that looks for the layout bugs the owner used to find by screen-recording: things running off the screen, floating things sitting on buttons, text cut off, the keyboard hiding a field, screens that jump. **Run it before every push to `main` that changes what's on screen** (see `CLAUDE.md`).

```
npm run ui-check                                   # build + full walk, ~10–15 min
npm run ui-check -- --no-build                     # reuse the last ui-check build
npm run ui-check -- --no-build --only evening,today --devices phone --times evening
```

Devices: `phone` (390px) and `tablet` (820px) by default; `desktop` (1440×900, mouse, no touch) on request, e.g. `--devices phone,tablet,desktop` for anything that changes the calendar's close-ups or other wide-screen layouts. On a 2–4 GB machine the build needs `NODE_OPTIONS=--max-old-space-size=6144`.

A full run (all flows, phone and tablet, morning and evening) takes about three hours in a cloud container, and the report is only written at the end: for a full sweep, run one device and time per call (`--devices phone --times evening`) and copy each `report.md` before the next.

Then read `ui-check-out/report.md` (git-ignored). Every step has a screenshot in `ui-check-out/shots/`, with the problems boxed: red = error, orange = warning. A step whose page had to be scrolled to the bottom to show a problem gets a second `…-bottom.png`.

Exit code 1 means there are errors not in `scripts/ui-check/known-issues.json`.

## Before/after compare (for splits and anything that shouldn't change a screen)

```
npm run ui-check -- --snapshot ui-check-out/before                 # on main, before the change
# … make the change, rebuild …
npm run ui-check -- --compare ui-check-out/before                  # walks again, lists every step whose page differs
npm run ui-check -- --no-build --compare ui-check-out/before --only today,create   # just the flows you touched
```

- At every `check()` it saves the page as normalized HTML (`<step>.html.txt`, one element or text run per line) and a clean screenshot (`<step>.png`, no boxes) into the snapshot folder. `--compare` saves this run into `ui-check-out/snapshot-latest/` and adds a "Before/after compare" section to the top of `report.md`: each step that differs, how many lines, the first differing line with the elements around it, links to both screenshots and a `diff` command. Exit code 1 if any step differs or is missing.
- Both modes stop the clock: in the check, in `next start` (`frozen.cjs` via `NODE_OPTIONS`) and in the browser, `Date.now()` and `new Date()` always return `--clock` (default `2026-11-18T12:00:00Z`; the morning and evening zones follow it). Timers still run. `Math.random` is seeded. The fake database's rows get counted ids instead of random ones (`ids.mjs`). So the dates in the shots are that day, not today.
- What the normalizer drops, because it changes between two runs of the same code (`normalizeDom` in `snapshot.mjs`): scripts, styles and links; React's generated ids; server-action ids (they change when an action moves file); ids of rows the app makes itself (numbered by first appearance instead); build hashes in asset names; animation-driven inline styles (transform, opacity, transition, animation…); sub-pixel rounding in inline positions; anything inside an element with `data-clock` (put that on a live clock if one shows up as a difference).
- Take the "before" and "after" with the same flags (`--only`, `--devices`, `--times`), or steps show as missing.
- A difference means the screen changed: stop and find it. Never re-take the "before" to make a step pass.
- `ui-check-out/` is git-ignored and a run only clears its own `shots/` and reports, so a baseline saved inside it stays.

## Review screenshots (`--marks`), two checks at once

For a review page: `npm run ui-check -- --only <flows> --devices phone --times morning --snapshot <folder> --marks <marks.json> --clock 2026-12-02T13:00:00Z`. `marks.json` maps each decision code to what it is about: a CSS selector, or `text=Some words` (the smallest element whose own text has those words), e.g. `{ "BG-1": ".roller-more", "BG-2": "button[aria-label='Boards settings']" }`. Every step whose screen shows one of them saves `<step>.marks.json` beside its clean `<step>.png`: `{ "viewport": {…}, "boxes": { "BG-1": { "x", "y", "w", "h" } } }` in CSS px of the viewport (phone screenshots are 2×). The review page draws the orange outline and the code from those boxes, so the mark sits exactly on the thing.

`--db-port N` (default 54329) and `--port N` (default 3199) let two checks run side by side, each in its own worktree (symlink `node_modules` from the main checkout).

If the build fails in `next/font` ("Cannot read properties of null (reading '1')": Google answered with font links next/font can't read), the check builds once more with Node's env proxy (`NODE_USE_ENV_PROXY`) switched the other way.

## Speed on the owner's phone (`speed_marks`, Arch 3A)

The app records its own load and tap times wherever it's used (`ui/SpeedTrail.tsx` → `/api/speed` → table `speed_marks`, migration 0109): `load` (ttfb, fcp, `ready` = taps work, `done` = every section in and still), `screen` (a tap on a link to another screen: `ms` until it first shows, `done_ms` until whole and still), `tap` (`ms` until the screen first changes, `server_ms` until the save answered, `done_ms` until both), `vital` (LCP, INP, CLS ×1000 where the browser gives them; iPhone Safari gives fewer). Paths and milliseconds only; the tap's name is the `ui_clicks` row within a second of `at`. `build` is the deployed commit, to compare before and after a change. Slowest taps and screens this week:

```sql
select m.kind, m.path, coalesce(c.label, m.name) what, count(*) n,
  percentile_cont(.5) within group (order by m.ms)::int first_ms,
  percentile_cont(.5) within group (order by m.done_ms)::int done_ms,
  percentile_cont(.9) within group (order by m.done_ms)::int done_p90
from speed_marks m
left join lateral (select label from ui_clicks c where c.owner_id = m.owner_id and c.at between m.at - interval '1 second' and m.at + interval '1 second' order by abs(extract(epoch from c.at - m.at)) limit 1) c on m.kind = 'tap'
where m.at > now() - interval '7 days' and m.device like 'ios%'
group by 1, 2, 3 having count(*) >= 3 order by done_ms desc nulls last limit 30;
```

The same numbers on the fake database, phone-sized, 4× slower processor, 90 ms per database call and 60 ms phone network: `node scripts/perf/feel.mjs --out before.json` (after a fake-database build), then `--diff before.json after.json`.

## Server time zone

`--server-tz <zone>` runs `next start` in that zone (default: UTC, as on Vercel, while the browser is in the morning or evening zone). It catches server/browser mismatches: the calendar flow's `first-picture` check fetches the server's HTML for day and week view and flags more day columns than show, or cards drawn before the browser takes over.

## Google Calendar (`--google`)

`--google` gives the run a fake Google Calendar: `next start` also loads `scripts/ui-check/fake-google.cjs` (through `NODE_OPTIONS=--require`, like `frozen.cjs`), which sends every `googleapis.com` request to a small local server, and the session carries a made-up access token (`ui-check-google`, no refresh token). The fake has four calendars (a main one, Family, Work, a read-only Holidays) and a few events today and tomorrow in the run's zone, and answers every write with 200, so nothing ever reaches Google. Use it for anything that shows or edits Google calendars or events (the calendars list, events as quests, holds written to Google, editing an event): e.g. `npm run ui-check -- --only calendar,todaycal --devices phone --google`. Without the flag the run has no Google at all, as before.

## How it works

- `scripts/ui-check/fake-db.mjs`: an in-memory stand-in for Supabase's REST API. It reads the tables' columns and defaults from `supabase/migrations/*.sql` and answers what supabase-js sends (selects with simple embeds, the filters the app uses, order/limit/range, single, count, insert/upsert/update/delete; rpc returns null). Anything it can't answer is listed under "Check limitations" in the report. Writes stay in memory; `POST /__reset` reseeds (each flow starts fresh).
- `scripts/ui-check/fixtures.mjs`: the test account's data (long titles, due dates, habits, import cards, a friend). Dates are relative to now. Add rows here when a screen needs data to show.
- The app is built with `next build --webpack` pointing at the fake database, started with `next start`, and signed in with a session cookie minted for the test account (`next-auth/jwt` `encode`, a throwaway secret). No real database, Google account or secret is involved.
- Morning and evening: the server and browser run in a time zone where it's about 8:30 or 20:45 right now (`Etc/GMT±N`), so the welcome screen's greeting and the evening routine show as they would then.
- Devices: phone 390×844 (touch), the same phone with a simulated iPhone keyboard (the visual viewport shrinks by 336px and fires its resize/scroll events, which is what the app listens to), tablet 820×1180.
- `scripts/ui-check/flows.mjs`: the walk. Each flow opens a screen, opens and closes its parts, types in fields, and calls `check()` at each state. **Add new screens and sections here.**
- `scripts/ui-check/audit.mjs`: the checks, run inside the page.

## What it flags

| Kind | Severity | Meaning |
|---|---|---|
| `page-scrolls-sideways` | error | The page is wider than the screen. |
| `off-screen-edge` | error | Text or a control past the left/right edge, or a floating popup/bubble past the top/bottom (and not inside something that scrolls). |
| `clipped` | error (control) / warn (text) | Partly cut off by a box with `overflow: hidden`. |
| `text-cut` | warn | Text wider than its box with no "…". |
| `floating-overlap` | error | Two separate floating layers (toucan, bubble, feedback button, + button, sheets) on top of each other where scrolling can't separate them. |
| `covered-by-bar` | error | A fixed or sticky bar/button sits on content even at the end of the scroll (it can never be reached). |
| `popup-behind` | error | A popup or menu drawn underneath the page around it (e.g. a menu inside a bar that the next section paints over). |
| `covered` | warn | Something positioned (the perched bird, a bubble) sits on a control or text. |
| `field-under-keyboard` | error | The field being typed in is behind the (simulated) keyboard or above the screen. |
| `under-keyboard` | warn | A control in a non-scrolling floating layer is behind the keyboard. |
| `moved-on-tap` | error / warn | What you tapped jumped (>6px) or bounced afterwards: the whole screen re-laid out. Steps that are meant to move pass `expectMove`. |
| `press-jump` | warn | A button placed by a stylesheet `transform` leaps when pressed (the global press `scale` shrinks its transform too). Inline transforms are exempt; prefer the `translate` property. |
| `layout-shift` | error (>0.08) / warn | The page jumped with no tap (late content pushing things down). |
| `not-restored` | warn | Opening and closing a section left the rest of the screen somewhere else. |
| `console-error`, `page-error`, `server-error` | error | Includes React hydration errors (#418) and 5xx responses. |
| `flow-crashed`, `page-hung` | error | A flow went over its time limit, or the page stopped answering afterwards; on `page-hung` the rest of that device and time is skipped (it used to hang the whole run). Re-run the flow alone (`--only <flow> --devices <d> --times <t>`) before calling it an app bug: in long full runs the headless browser sometimes stalls (Nov 28: `faces` on tablet, passed alone). |
| `step-skipped`, `tap-failed` (optional step) | info | The walk couldn't find something: update `flows.mjs` if the screen changed. |

## False alarms

Add an entry to `scripts/ui-check/known-issues.json`, with a reason:

```json
[{ "match": "welcome\\|covered\\|.*owl-perch", "why": "the snowy owl perches on cards on purpose" }]
```

`match` is a regular expression tested against `screen|kind|target|detail`. Keep the list short; fix real problems instead.

## What it can't see

- iOS Safari itself: the real keyboard's panning, the address bar resizing, rubber-band scrolling. Still check keyboard work on a real iPhone when it matters, and say so.
- The owner's real data (very long lists, real portraits, Google Calendar events).
- Server actions that call outside services (AI, Google, email) fail quietly here.
- Animation smoothness (it measures jumps, not frame rate).
