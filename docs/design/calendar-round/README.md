# Calendar design round (Arch 4B, 5A), Dec 25

Owner, Dec 25: "you run the design rounds while Account 2 works on speed; per Arch 5A, go one screen at a time, starting with the calendar (most notes). Make mockups from the app's real components with full codes and your picks, and ask me one decision at a time."

**Review page:** https://claude.ai/artifact/KmtQPu1SVcGtmwxHuXWWaG (artifact `9808e673-d231-4a16-be8e-fa81e72eef05`, owned by account 1, declares `db`: his sends land in `submissions`, read them first). One decision per screen, word **Calendar**, ids `cal-N` (`#cal-1` links open that decision). Source here: `index.html` (the sheet) and `marks.html` (the calendar strip, real `.quest-card` markup from `CalendarTaskChip.tsx`, drawn with the app's own compiled CSS). The page also carries `app/*.css`, `media/*.woff2` (latin fonts) and `design/*` copied from a `next build` of `main`; rebuild those from `.next/static` when the look changes.

How the mockups are made: this container had no browser (no Playwright Chromium, downloads blocked), so the frames are the component's own markup and the app's compiled stylesheets, not screenshots. Check them on a phone before building.

## Decisions (one at a time, in this order)

| Code | Question | Notes | State |
|---|---|---|---|
| Calendar 1 | How a finished quest looks: A seal (now), B mark on the portrait (pick), C corner badge | 46bf8df7, 7fa96e3f, e645fb8f, 20981f11, 6ab27c2c, 6959849c, d7baf0f5 (replaces the Dec 2 CM-1..5 mockups, never answered) | asked Dec 25 |
| next | Portrait edge solid or faded (6959849c), today's date look (2373cc69), button highlight style (dd97bdf5), quest preview on tap (ad63f254), Google Calendar on/off when scheduling (3e7e0b78), gentler popups (fd583428), repeat and travel time (13c5ba6a), month view day list (5955ecdf) | | to draw |
| talk | Sharing events and inviting friends with an XP split (dba1433d, e16f1f7a part) | | ask him first |

## Built straight from his notes (his note is the pick, no question)

Comes with Calendar 1 whatever he picks: fail reason under the ✕ (6959849c), Skip with a dash (d7baf0f5), look and fine-tune in the gear › Display (46bf8df7, 7fa96e3f). Then, in this order: top bar per 1435a8ba (days dropdown, gold Today between it and zoom, month on the date bar, plan buttons renamed Weekly / Monthly Review by a setting, With Mom moved into the review, calendars popout opening downward with the Additional fold, master switch, own gear, no "Just my quests"); controls and undo stay in view while scrolling (8e3c7caa, 3e14a8c0 undo/redo + Ctrl+Z); +1 hour buttons past midnight in place of the gold zoom rail (674ea887, also its bug); hide in the event menu with a confirm and a restore list (682be93f, e16f1f7a); tentative look per event (19ec2a17); flames for rescheduled quests and their settings (cf05e5cb, 63d47529); tall-card layouts 1-3 as a setting (a9e54037); progress bar on calendar cards (0a5864c5); green ✓ on Complete in the menu (baa66865); Engage from the calendar (e039f3fd); extra time block placed on the same view (a9240c31, "very very important"); touch press-drag box (f9e1b187); live length preview (10532420); To schedule list: menu, filter and sort, Due soon, complete now or earlier, view settings (013bd426, 873c569d, 610e5a1f, be1deaa7, c01b371d); date tap shows queued quests (90f13ad0); daily essentials: one editor, single-day quest, sleep time picker, Add a different quest here (d2caf0ac, f7f0f274, 9599ee19, aafd005c, 1ecfbf74); calendar colours and past fade (8ce43826); title and description synced to Google (daf28a8c); animations for adds, edits and deletes (805f5e4b).

## Closed Dec 25 as built (code check), `plan_status = 'done'`

b35333c6, 8417716f, b02ec75b, bad17209, 592721ce, b818e38b, 8000dc25, f24ee100, a734ad73, bdbcdd51, 5bee709d, be1eafb7, a3fe0686, 2c8c9f6c. To reopen one: `update journal_entries set plan_status = 'design', auto_shipped_at = null where id::text like '<id>%';`
