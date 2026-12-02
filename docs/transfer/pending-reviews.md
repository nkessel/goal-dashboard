# Pending design reviews (as of Dec 1, 2026)

**Dec 2:** all of these are rebuilt on the new account's page https://claude.ai/artifact/7AcXR4TVfbLpan6hbmiAxa. The Nov 22 pages' lowercase codes are now uppercase: XT, JE, IN (was i1..i4), AH (was s1..s4), BT (was b1..b3), WT (was w1..w3), LW (was l1..l4), SQ, CAL; leaf-why keeps WI, WB and WR.

Every unmerged `review/*` branch and every mockup page still waiting on the owner. The review pages are claude.ai artifacts in the **old** account: they are private, so a new account can't open them unless the owner shares each one ("anyone with the link"). If a page can't be opened, rebuild it from its branch: `npm run ui-check -- <flows>` on the branch gives the screenshots, and the codes below plus the matching entry in `docs/WAITING.md` give the questions. Page ids below are the part after `https://claude.ai/artifact/`.

How a review works is in `CLAUDE.md` ("Design review before shipping"). The owner answers with codes like "WH-1A, MC-5B" or "take your picks". On his OK: merge to `main`, log in `docs/SHIPPED.md`, mark the feedback notes, remove the line here and in `docs/WAITING.md`.

## Shipped Nov 29 (for reference)

The When panel (`NoUC91uVEudD5iPkzLmuNV`, WH and MC codes), the small calendar and the Today calendar header (`RUZNdcPuAig3ra371uyQTJ`, CH codes) were approved Nov 28 and merged to `main` Nov 29 (see `docs/SHIPPED.md`). `review/when-panel-pill` still has 2 commits (a small `QuestEditorDialog.tsx` change) not on `main`: compare before deleting it. The "Decided Nov 28, ready to build" entries in `docs/WAITING.md` are out of date.

## Built on a branch, waiting on the owner's OK

| Branch | Page | Codes | What it decides |
| --- | --- | --- | --- |
| `review/portrait-tips-xp-open` (Dec 1) | `XHAzPYo9vrQzXVYYqVZfqV` | PT-1..3 built; AV-1, AV-2 not built | Editor from Quest Complete opens its XP tray; portrait tips wording and illustrated scene by default; avatar mood examples |
| `review/boards-gear` (Nov 30) | `C3yRek3ErQH56Lc4nknjZk` | BG-1, BG-2 | Quieter roller "N more"; settings gear on All Quests › Boards |
| `review/editor-pill-merge` (Nov 30, mockups) | `BxqnfwwRZaqWxKtUavD1Xy` (source in `docs/design/review-editor-pill-merge.html` on the branch) | PR-1..5, CB-1..4 | One "Prioritize" pill and one Steps button in the quest editor |
| `review/meditation-timer` (Nov 29) | `3ncJUFzieGMnSUG3Qx8EDG` | all decided | Sit timer on habit cards, XP per minute. On OK apply migration 0103 (columns on `rites`), merge, set the rate on his Meditate habit |
| `review/import-archive` (Nov 28) | `5PEbMpwKZmdZMNxAdpe8zV` | AR-1A..AR-5A picked; SW-1..7, BA-1..6 still open (mockups) | Archive choices on import cards (migration 0102 already live); swipe mode and batch list still need picks |
| `review/steps-any-switch` (Nov 28) | `9z9UretfJGCsMtJNJECQhh` | SA-1 | "Done after any one" switch under Sub-habits |
| `review/prep-lists` (Nov 28) | none recorded | — | Prep lists on quest/habit cards; branch docs say "shipped entry": check whether it is really merged before acting |
| `review/settings-nov26` | `E5gCT9f6dADt7z4ZrfC4Bb` | ST-1, ST-2, ST-3 | Import card wording; cage tile opens Toucan Spirit settings; cage tile says wisdom vs guide |
| `review/tour-back` (Nov 26) | `42VGUpLvrdkuD1xmu3kBMe` | TB-1..3; TB-4 question | Back on walkthrough steps, more snooze lengths, pick up where you left off; TB-4: his walkthrough wording for everyone or only him |
| `review/sleep-faces-in-card` (Nov 26) | `4839VYsugPvBA7fGpZf6kr` | SL-1 | Sleep faces and notes inside the Last night card |
| `review/insights-xp-totals` (Nov 24) | `9HVsz3JnVoqz5VGQ4HhJiM` | XT-1 | XP totals line hidden unless a chart setting is on |
| `review/leaf-why` (Nov 24) | mockup `1YeyAXSnk9WQdMui9GEQdQ`, screenshots `Ry6m1zzPnV5ynKeMPzEd9f` | WI-1 C, WB-1 B, more on the branch's WAITING | The leaf button asks why and how you feel |
| `review/journal-see-all` (Nov 23) | `KbsjNSTguLwqpZYRcgCtMw` | je-1, je-2 | "See all" link to past journal entries after saving |
| `review/anti-habits` (Nov 22) | `6Kj96QUQ8jJmN8dEmkAJbd` | s1..s4 | Keep-away streaks shown like habits ("Log it" wording?), habit ⋯ in Streaks, tracked event options |
| `review/board-title` (Nov 22) | `XLhf1KJqhPEHko5p7JQ2Mt` | b1..b3 | Rename a board by tapping its title (✎ hint? select all?) |
| `review/language-window` (Nov 22) | `2RJaybfEsaYxSEWrfjeYkg` | l1..l4 | Learning sheet, My phrases (this device or every device?) |
| `review/insights-nov21` (Nov 22) | `7Sch9V9M66dRvFXRsFDmqD` | i1..i4 | Unset meters greyed, chart full width beneath check-in, Wheel of Time Done placement |
| `review/walkthrough-intro` (Nov 22) | `DvE9WizxsbcEBAhBVQFsjY` | w1..w3 | First walkthrough card in the owner's words |
| `review/subquest-details`, `review/subquest-when`, `review/subquest-calendar` (Nov 22) | `VNLeBHaRZaCd9fJ4eFbQMi` (a1 pills, a4 Stats tray), also `UNnUfviwEbN72jS6Gb6BL7` | a1.., a4.. | Sub-quest card editor pills, When pill, calendar block |
| `review/calendar-icons` (Nov 22) | none recorded | — | Narrow-week quest cards show portrait only; icon name tooltips |
| `review/habit-leave-caret` (Nov 22) | `BrBonpYHhN13GZnMyrLwdn` | HL-1, HL-2 | **Superseded** (shipped differently on `main`); his answers can still be applied on `main` |
| `review/calendar-menu-arrange` (Nov 21) | none recorded | — | Calendar quest/event menus arrange in place (gear, drag, hide, rename) |
| `review/complete-earlier-more` (Nov 21) | none recorded | — | Completing asks when it was done (Just now / Other…); More… opens the calendar |
| `review/toucan-question-t1` (Nov 21) | none recorded | — | The toucan's question: two equal pills and a gear; quieter kept card |
| `review/listening-list` (Nov 21) | none recorded | — | Listening list; waits on a phone and tablet UI check, then screenshots, then his OK, then the data seed |
| `review/own-domain` (Nov 21) | none | — | App address setting for a move to tinyquests.win; waits on the domain purchase (owner) |
| `review/faces-feel` (Nov 20, 7 commits after the Nov 20 merge) | `DgobEgqytFM6qsSuC2bZeJ` | — | Toucan's question styling, one welcome a day; check what's left versus `main` |
| `review/cleaning-xp` (Nov 19) | none yet | tray look A/B/C | Gold burst and rising +XP when a space pays; pick one of three tray looks |

## Mockups only, waiting on picks (nothing built)

| Topic | Page | Codes |
| --- | --- | --- |
| Friend meters for Keep in touch | `6DBtDzyvxcKJyqJSmGnHK7` | FM-0..FM-7 |
| Pomodoro mode in Engage Quest | `AY4mRUsv6tL4CiDJZf1WkH` | PM-1..8, PS-1, PX-1, PO-1..3 |
| Toucan-only welcome screen | `BPVwECytEiCCt3HUa5EobL` | Picked A, refined (details in `docs/WAITING.md`); final OK to build |
| Insights chart, when in the day (round 3) | `Wmc35mNLp441CZs6h3Njn8` | Direction given Nov 19 (in `docs/WAITING.md`) |

Other unmerged, non-review branches (`claude/project-thread-*`, `feature/flexible-tasks-smart-import`, `fix/completed-wording`, `probe-a`, `sat-calendar`, `tiny-tasks`) are old working branches; `claude/project-thread-pcrz26` holds unchecked habit-menu work described in `docs/WAITING.md` ("Paused Nov 16").
