> Copied Dec 1, 2026 from the "Feedback backlog" tab of the owner's Claude Doc "Tiny quests dev plan" (old account; the doc itself is not reachable from a new account). Note ids are `journal_entries.id` prefixes (kind = feedback). The links to claude.ai review pages only open for the old account: see `pending-reviews.md`. Source of truth for live state is the database (`plan_status` column, migration 0104).

# Feedback backlog

Nov 30, 2026 · @Nathan Kessel

Every in-app note not yet marked shipped, checked against the app's code on Nov 30: 582 notes. 250 still need building (72 fixes, 130 design, 48 to talk through first), 28 are built on review branches waiting for you, and 304 are already built, duplicates or no longer apply. Each note keeps its 8-character id so the dev runs can find it. Fixes go live without asking; design items come to you with a code first.

## First: the walkthrough

- 541eb830 (Fix): when you tap Snooze, its bubbles run past the screen edge. The snooze choices will cover the other options instead.
- The Back button you asked for (0a7213f1) and more snooze lengths (85212313) were built on Nov 26 but are still waiting on their [design review](https://claude.ai/artifact/42VGUpLvrdkuD1xmu3kBMe), which is why you don't see Previous step. The overflow fix goes on top of that build.

## Built, waiting on your review

These notes are built on review branches that were never merged, so you don't see them in the app yet.

| Review page | Notes | What's built |
| --- | --- | --- |
| [anti-habits](https://claude.ai/artifact/6Kj96QUQ8jJmN8dEmkAJbd) | 3d5ccb0e, b07ee9eb, 57384f3c, 2388f419 | Edit the habits listed in Streaks; Log without saying 'slip'; anti-habits shown like habits; Adding a tracked event should show the options; Easy way to add an anti-habit in the past without complicating UI |
| [board-title](https://claude.ai/artifact/XLhf1KJqhPEHko5p7JQ2Mt) | cd4d2a5f, ad8add7b | Quest map should follow board order; allow editing a board; Edit the board title in place |
| [boards-gear](https://claude.ai/artifact/C3yRek3ErQH56Lc4nknjZk) | 1e961275 | Quieter indent for roller's 'N more'; settings gear top right of boards |
| cleaning-xp (no review page yet) | ce1eda24 | Cleaning a space should pay XP instantly |
| complete-earlier-more (no review page yet) | 7b01e745 | 'Complete Quest' button opens Completed in past / Complete Now; Ctrl+Enter shortcut |
| [faces-feel](https://claude.ai/artifact/DgobEgqytFM6qsSuC2bZeJ) | 37acc106 | One welcome per day; after 2.5h (adjustable) toucan greets in mist 'What brings you here today?' with bigger chat |
| [insights-nov21](https://claude.ai/artifact/7Sch9V9M66dRvFXRsFDmqD) | c63a6861, 5cf0051d | Wheel of Time sleep editing: move Done to an intuitive spot; Insights chart as its own full-width section beneath check-in |
| [insights-xp-totals](https://claude.ai/artifact/9HVsz3JnVoqz5VGQ4HhJiM) | a82f71a1 | Chart pinch zoom easy; XP totals/averages hidden by default |
| [journal-see-all](https://claude.ai/artifact/KbsjNSTguLwqpZYRcgCtMw) | 61806de0 | See past journal entries; 'See all' link after submitting |
| [language-window](https://claude.ai/artifact/2RJaybfEsaYxSEWrfjeYkg) | 34a34b07, d6ad55e1, c084cb95 | Saved phrases hidden behind a button; long-press/right-click a suggested phrase to edit or add; Learn button in the bottom-right corner; Learning sheet: native characters, word-by-word, minimizable sheet, past sheets, keeps translating when minimized |
| listening-list (no review page yet) | 57f4201a | Put the listen list where evening routine is in settings; evening settings under welcome settings |
| [settings-nov26](https://claude.ai/artifact/E5gCT9f6dADt7z4ZrfC4Bb) | 8bce3027, 0dc0e616, 2220252c | Change 'items to sort' to 'items to import'; Remove Toucan settings link from the cage; tap on cage when bird is free opens settings; Toucan settings explainer should say whether he just gives wisdom or fully guides |
| [sleep-faces-in-card](https://claude.ai/artifact/4839VYsugPvBA7fGpZf6kr) | 72002f7e | Sleep smileys in same container as sleep check-in |
| [subquest-details](https://claude.ai/artifact/VNLeBHaRZaCd9fJ4eFbQMi) | d3f5c104, 4eb6549b | Easy drag-reorder of sub-quests; turn sub-quest into quest; avatars, calendar option; Sub-quests more like quests: time estimate, stat assignment, scheduling |
| [tour-back](https://claude.ai/artifact/42VGUpLvrdkuD1xmu3kBMe) | 85212313, 0a7213f1 | Another snooze length option for the tutorial; Back button in tutorial; reopen the tutorial any time from Settings |
| [walkthrough-intro](https://claude.ai/artifact/DvE9WizxsbcEBAhBVQFsjY) | af13ecc0, c6ba4030 | Toucan intro should say 'I am the Great Toucan Spirit'; Feedback button on the tutorial screen for existing users; reword the toucan intro |

## Calendar

71 to do: 18 fixes, 45 design, 8 to talk through first.

| Note | Sent | Type | What you asked |
| --- | --- | --- | --- |
| b392c8e7 | 11-02 | Fix | Add Jiu Jitsu to things to plan soon; schedule martial arts within 45 days |
| a5f87cf1 | 11-05 | Fix | Rescheduling an item from Today did not land at the right place on the calendar |
| ab98fdda | 11-05 | Fix | Colour of the time bar on the left should fit the visual context better |
| 10532420 | 11-05 | Fix | Changing a quest's length while placing it should resize the live preview immediately |
| 72f2a513 | 11-06 | Fix | Ask whether to complete the quest when the avatar button is clicked |
| 7d96814c | 11-06 | Fix | Swiping left/right in the calendar should move left/right |
| d555eb05 | 11-06 | Fix | Clicking a date at the top is slow and laggy |
| 77368693 | 11-16 | Fix | Snoozing a quest in Today somehow went to the calendar view |
| 92b2a5e2 | 11-16 | Fix | Remove the templates button from the quest editor for now |
| 20c0648b | 11-16 | Fix | Slow the reddening further; only start after 2 reschedules |
| 3ae0dcb6 | 11-16 | Fix | Rename the save button to 'Save to calendar' |
| cdfda496 | 11-16 | Fix | Save button at bottom right when editing daily events |
| 93b843eb | 11-16 | Fix | Show full names (clean up, breakfast prep) by widening the daily events settings |
| a1de48ac | 11-16 | Fix | Change the create-menu texts for New quest, check-in and journal |
| 726649a1 | 11-17 | Fix | Gold engage quest button at the top of the quest editor |
| bcb8b196 | 11-19 | Fix | Calendar auto-scrolls when dragging an event into the navbar, proportional to depth |
| 84dd9130 | 11-19 | Fix | Show 'completed' time at the top of a completed quest card instead of the time range |
| d0856174 | 11-19 | Fix | Dragging a quest to the calendar should show the whole quest card on the pointer |
| 5ec031b1 | 11-05 | Design | Auto-schedule should show a tentative outline with Confirm / Change (drag to another slot) |
| 013bd426 | 11-05 | Design | Scheduler list: right-click menu, drag to reorder, Today vs Additional filter, sort, due-soon range |
| f9e1b187 | 11-05 | Design | Press and drag on the calendar to draw a custom time box for a quest |
| 3e14a8c0 | 11-05 | Design | Undo and redo buttons and shortcuts on the calendar editor |
| fef19c2b | 11-05 | Design | Replace 'paint pictures for 3' with a dropdown: tick items or paint for all |
| 8ce43826 | 11-05 | Design | Let me change calendar colours (active and past) and toggle past-calendar colour difference |
| 46bf8df7 | 11-05 | Design | Map visual setting: full avatar vs green checkmark over avatar when complete |
| daf28a8c | 11-05 | Design | Option to update the Google event title/description when changing it in the app |
| 68e84514 | 11-05 | Design | Daily essentials (lunch) must never be completely covered over |
| 3e7e0b78 | 11-05 | Design | Daily essentials behave like events once accepted, with an easy 'on Google Calendar' toggle; 3 UX options |
| 13c5ba6a | 11-05 | Design | Repeating calendar events and travel time on events, via context menu and editors |
| 7fa96e3f | 11-05 | Design | Fine-tune checkmark look on calendar quests (outside colour, transparency) |
| a9e54037 | 11-05 | Design | Large calendar boxes: choose where icon and info sit (3 layouts) |
| cf05e5cb | 11-05 | Design | Reddening of rescheduled items should reveal a flame pattern as it deepens |
| 63d47529 | 11-06 | Design | Make the reddening rate and fire background editable in calendar view settings |
| e645fb8f | 11-06 | Design | A calendar view showing icon and checkmark together (cal2 screenshot) with XP/coins; brainstorm layouts |
| ad63f254 | 11-06 | Design | Clicking a quest shows a nice card preview (steps clickable) before the editor |
| dd97bdf5 | 11-16 | Design | Edit button on calendar events, 'make into quest' near top; alternative highlight styling ideas |
| 5955ecdf | 11-16 | Design | Month view shows quest list per day, toggle to add calendar events, popup for long lists |
| 1435a8ba | 11-16 | Design | Calendar header rework: month label, Weekly/Monthly Review buttons, calendars popout, days dropdown, Today button |
| 674ea887 | 11-16 | Design | Replace the time-density gold scroller with +1 hour buttons on the line by 7am/night, animated |
| baa66865 | 11-16 | Design | Drag image into feedback box; stop quest titles being cut off on calendar; green check on Complete in menu; board selector sort |
| 1ecfbf74 | 11-16 | Design | Drag daily essentials/habits; 'Add a different quest here' in right-click |
| d2caf0ac | 11-16 | Design | A dragged daily task becomes an appointment; merge its two edit buttons into one editor |
| f7f0f274 | 11-16 | Design | Turn a single day's daily task into a quest; reuse sleep tracker time picker |
| 9599ee19 | 11-16 | Design | Simpler picker for how long each daily event takes |
| aafd005c | 11-16 | Design | Edit buttons on hover for daily events and an up-caret to close the section |
| 5156ffbe | 11-16 | Design | Develop the check-in from the + button, including adding own metrics |
| 0a5864c5 | 11-17 | Design | Quest cards across the app should show a progress bar when there is progress |
| a5128f6d | 11-17 | Design | Dates keep a fixed width on resize (more/fewer dates); feedback needs an importance meter |
| e039f3fd | 11-17 | Design | Engage in a quest (focus mode) from the calendar |
| 8e3c7caa | 11-19 | Design | Undo button always visible and date-range options stay visible while scrolling |
| 2c8c9f6c | 11-19 | Design | After failing a quest show a wise quote, then try again (copy or new) or continue |
| be1deaa7 | 11-19 | Design | Complete items from the scheduler list, now or in the past |
| c01b371d | 11-19 | Design | View settings in the scheduler list for card look and size, with icons for urgency/due/time/XP |
| dba1433d | 11-19 | Design | Share calendar events/quests with emails and party friends with XP split |
| 682be93f | 11-19 | Design | Hiding an event left a phantom border; ask before hiding |
| 19ec2a17 | 11-19 | Design | Downgrade an event to a tentative-showing event (dashed border) with settings |
| 90f13ad0 | 11-19 | Design | Clicking a date shows quests queued for that date with add buttons and drag into calendar |
| 805f5e4b | 11-19 | Design | Animations when things are deleted, added, edited, completed on the calendar |
| 6959849c | 11-20 | Design | Show the fail reason by the X mark; solid vs faded avatar border option; draft designs |
| 6ab27c2c | 11-20 | Design | X mark needs more iterations: no double border, show some of the avatar |
| e16f1f7a | 11-20 | Design | Hide event in context menu (prioritize), give others room, animate transitions, 'invite friends to this quest', menu settings button |
| d7baf0f5 | 11-20 | Design | Option to skip an event, shown as a dash on the icon |
| a9240c31 | 11-21 | Design | Adding another time block for a quest: stay on same view, quest card follows the mouse with slot outline |
| dea78da5 | 10-18 | Talk first | Nudge me to make calendar time for people and things I want to do |
| e1de1b28 | 11-05 | Talk first | Make it more intuitive how to keep scrolling past the lazy load |
| fd583428 | 11-05 | Talk first | Popups are harsh to the eye; have 3 UX bots iterate (smaller, transitions) |
| 853161eb | 11-05 | Talk first | Don't take up an extra line for this; there's plenty of space |
| 2373cc69 | 11-16 | Talk first | Mockups for new ways to distinguish today's date |
| 53307470 | 11-17 | Talk first | Allow saying the reason after clicking a debrief button |
| 29e08a17 | 11-17 | Talk first | The XP celebration needs to be more spectacular |
| 4401e65a | 11-19 | Talk first | My keep-in-touch list people disappeared; what happened? |

Probably built already, to confirm: 8417716f Make quests more visual on the calendar, like an attached mockup; 2b6d36d1 Daily staple activities on the calendar should be clickable; 59474700 Scheduler/reschedule tool shows unwanted calendars; let me choose which (top priority); a3fe0686 Today's scheduler/calendar sheet: movable, calendar colours same as calendar, choose calendars; 8efe5c58 Left/right buttons beside the date bar to step by the view increment; a45ff05d Celebration popup should have an X in the upper right; 6220bb20 Celebration bottom: Reward / Continue your Journey buttons instead of a close pill.

## Today

36 to do: 11 fixes, 17 design, 8 to talk through first.

| Note | Sent | Type | What you asked |
| --- | --- | --- | --- |
| 4fd53b69 | 10-21 | Fix | Level meter hover: drop boss icon, make the bubble readable/opaque |
| c3aacf3c | 10-22 | Fix | Green checkmark by the quest title in the editor once an edit is saved |
| 7a2c038c | 10-22 | Fix | No back button on the New quest screen |
| 9d0b3c7c | 10-22 | Fix | Image upload order: photo library, take photo, files, then Drive |
| ce243f63 | 10-22 | Fix | Caret at bottom of character stats tray to close it |
| 03e3ac5a | 10-27 | Fix | Allow editing quests in Tomorrow's Quests list |
| 4c53ac63 | 11-04 | Fix | Check-in button loaded 3 times |
| ca1aa414 | 11-04 | Fix | Due soon custom field: no up/down arrows; more hover highlight on day options |
| 6134c212 | 11-16 | Fix | Fix feedback screenshot tool: output differs, and let user keep typing while it is taken |
| 4951cebb | 11-16 | Fix | Gear and + icons symmetrical, one shared set app-wide |
| 2a2e4926 | 11-16 | Fix | Habit 'snooze until tomorrow' becomes 'Snooze' with 1hr/tomorrow/custom choice |
| b818e38b | 11-02 | Design | Auto-scheduler button on Today header (hover/long-press) and 'plan my day' in calendar |
| 65e7dd39 | 11-04 | Design | Hide past emotional check-in by default; button to expand graph and log check-in |
| 3c1d887a | 11-05 | Design | Bounty List banner with purse icon, +50 then +100 coins per press |
| 0519a404 | 11-05 | Design | Due soon button snoozable/hidable/editable via right-click |
| 74b32130 | 11-05 | Design | Keep completed quest cards on Today until user moves to Victories |
| d7e26713 | 11-05 | Design | Tapping a completed quest in Victories shows its quest card |
| 246a73d9 | 11-12 | Design | Schedule Due soon items in the calendar |
| 4b56a4ef | 11-12 | Design | Feedback button on every screen; edit completion time on victory card |
| 22647c99 | 11-16 | Design | Smaller, more manageable toucan chat interface |
| 21d3b675 | 11-16 | Design | Habit checkmark slam animation like quest celebration, bigger XP celebration |
| 445fffe5 | 11-16 | Design | Animation when closing feedback window without submitting |
| b996d72a | 11-18 | Design | Walkthrough 'skip this step' should sit behind the snooze button |
| 8ec22ac2 | 11-19 | Design | Calendar tab static on Today near quests, movable by user; fix screenshot tool |
| a782937f | 11-21 | Design | Mark a habit/sub-habit done in the past |
| e8f873d6 | 11-24 | Design | Sub-habits get importance % so habit progress bar fills proportionally |
| f531f6f0 | 11-25 | Design | Show more quest description on cards; button for full description on preview |
| 79866d06 | 11-25 | Design | Expanding quest sequences slides upward smoothly with parallax |
| 3e5c4280 | 11-02 | Talk first | Today's Quests + button off-center; show on hover/expanded, opaque; better QA standards |
| e902173f | 11-02 | Talk first | Today screen scrolls laggy on laptop, advise on speeding up |
| 9bc0034b | 11-02 | Talk first | Put habits in Today's agenda; brainstorm with developer first |
| 65f67400 | 11-04 | Talk first | Whole screen refreshed unexpectedly |
| a6ce847c | 11-17 | Talk first | Question: should context menu preferences sync across devices (he thinks yes) |
| 5bebf13b | 11-20 | Talk first | Penalty for failing a habit, especially a key calling habit |
| b55781e2 | 11-21 | Talk first | 'more celebration pls' |
| e31e1daa | 11-25 | Talk first | 'Super bug' when checking vitamins sub-habit |

Probably built already, to confirm: d65442e6 Remove the swords icon from the character avatar, restore earlier look; 94922f55 Top quest card: smaller 2-line description, better-placed reschedule seal, tighter layout; 742cc4cd Remove gear for Today visual settings, keep in main settings; 18a22b59 Bug: deleting a calendar item closed calendar view and collapsed a Today section.

## Quest editor

35 to do: 15 fixes, 17 design, 3 to talk through first.

| Note | Sent | Type | What you asked |
| --- | --- | --- | --- |
| 9de4f815 | 10-20 | Fix | Remove 'Already doing it' in quest editor; template link at top beside sub-board; submit button misplaced |
| 9d5333d8 | 11-02 | Fix | Errands board indicator off-centre; screenshot tool broken and laggy |
| d3b493ad | 11-03 | Fix | Quest templates should be gone |
| cc13337b | 11-04 | Fix | Change 'No board' text to 'Category' |
| 1dbf8020 | 11-04 | Fix | Remove Save and complete quest from view settings; only a Save settings button |
| 18c30fb8 | 11-05 | Fix | Due date picker doesn't work (on a board page) |
| ef27a8c4 | 11-05 | Fix | XP pill expansion too laggy |
| a4edd52f | 11-16 | Fix | Why is sub-habit 'give coins' option a moon emoji? |
| e7e8e831 | 11-16 | Fix | Tapping the pressed due-date button again cancels the due date |
| c33ba657 | 11-16 | Fix | Coin also shown in the preview pill |
| 2b485392 | 11-16 | Fix | Make remaining % to give to stats more visible |
| 1260fe81 | 11-17 | Fix | Progress bar should show when value is not 0 |
| ffe09fd2 | 11-17 | Fix | +/- 5 buttons either side of the progress bar |
| 009ebc4f | 11-17 | Fix | Remove the boxes around progress bar and percent meter |
| fa9ab302 | 11-17 | Fix | Left/right arrow keys change horizontal sliders by 5 |
| 4f73ad97 | 10-21 | Design | Feedback box small by default; remove 'already doing it'; board chooser collapsed; tags input under it |
| 14591b7c | 10-27 | Design | Focus mode: on-theme look, Done says Complete, one timer fed by subtask timers |
| 56ff7ffa | 10-27 | Design | Focus-mode timer should be calmer, less going on |
| 23c8f984 | 11-02 | Design | Remove templates (move care tasks to a follow-up of dad time), pills for More, quieter Today pill, globe/lock privacy |
| da4781d7 | 11-02 | Design | Sequence popup resizable/minimizable/movable; peek previews above first task |
| 10706bf6 | 11-04 | Design | Editable metrics (rename, recolour, icons, add), clearer gear, context-menu wording/order |
| aa3d70b5 | 11-04 | Design | Blinking cursor in XP box; highlight not blue (brainstorm options) |
| 055fa52c | 11-05 | Design | Show when the quest was made in no extra space |
| 473f8c9a | 11-16 | Design | Alternative styling for +/-5 XP buttons, editable XP number, refine XP pill icon |
| 8489d605 | 11-16 | Design | Board options should appear next to the click, not far below |
| e7cc39a0 | 11-16 | Design | Colour wheel picker with transparency and gradient |
| eddeacd1 | 11-16 | Design | No card context menu on editor buttons; editable priority names via right click |
| cb1ba54a | 11-17 | Design | Quest card preview when picking colour; colour for calendar card only or both |
| d276cb4c | 11-19 | Design | Truncate the description so the rest of the card fits; scroll, resize, or text size |
| 04606fa6 | 11-19 | Design | Mirror the board's next quest toggle is weird: remove or make intuitive |
| a164ba67 | 11-20 | Design | Option to mark a quest tentative with special display |
| 61e9f9bc | 11-25 | Design | Clickable links in the description |
| 33c04dab | 11-04 | Talk first | Audit with 2 agents so no editor control is missing from the view settings |
| 03ed4cda | 11-04 | Talk first | Replace 'See quest in board' with a board-icon popup that has See quest in board; brainstorm ideas first |
| 208f3278 | 11-16 | Talk first | Make a 'Relationships' board over Family, Friendships, partner; talk through All Quests / life wheel |

Probably built already, to confirm: 9fcc2a3d Compact, elegant sub-task percentage view with no show/hide button; 5a88008d Big editor layout pass: template button, condensed screen choice, scheduling, XP subtle, feedback XP rules, submit position; 30383e7d Editor box never this small on tablet; visual errors; missing options; c08e1bcc Replace paint box with a 'no portrait' checkbox; 38658618 Victories Today item shows a preview card before the editor; 493faba7 Sub-task slide-out tray looks more on-theme; 144413d9 Bug: completing a step exited focus mode; progress bar unclear; 59bb6fb2 Quest progress bar didn't rise after completing a 45% sub-task; 74e013dd Steps shown out of order; 3c2b4f31 Energy boost bar not aligned with the others; cbbe1368 X should take the user out of editing mode; d45388f7 Stats section should show under its button; 105145b3 Drop the word 'priority' beside primary; 91dd7f8f Stats section not showing; test the editor and view settings with 3 agents; 85bac508 Minimize a quest creation dialog to return later.

## Insights

24 to do: 2 fixes, 14 design, 8 to talk through first.

| Note | Sent | Type | What you asked |
| --- | --- | --- | --- |
| 6fb5abb2 | 11-05 | Fix | Can't edit an entry in a tracked event's log |
| 71eb6764 | 11-21 | Fix | Reverse the wheel direction; free spinning that doesn't change the count |
| a9190f51 | 10-19 | Design | Tap achievement tokens in Insights to see more about them |
| 84b29947 | 10-23 | Design | Turn the Wheel of Time forward for more wins, e.g. a time-of-day limit kept |
| 905700e4 | 10-23 | Design | Merge check-in with the tracking histogram; add-entry button; condensed filters |
| f3cca214 | 11-09 | Design | Show why a low-mood day was low: notes on the chart |
| 565812ea | 11-13 | Design | Make zooming into the life wheel easier for logging |
| 69b440c9 | 11-19 | Design | Chart overhaul: raincloud weather, events/quests as icons by time of day, previews, day add button |
| 9568d0ea | 11-19 | Design | Don't let check-in remove tracked event types; use an event editor with archive |
| cba9d4c4 | 11-19 | Design | Quick-log icons need refinement |
| 0d38fe60 | 11-20 | Design | Swipe left on the sleep check-in to snooze (icon only; 1hr, tomorrow, custom) |
| a5b90b87 | 11-20 | Design | Edit check-in factors and reorder them |
| d4da4cfd | 11-20 | Design | Sleep and regular check-ins as separate buttons, each giving XP, right-click settings |
| 7582dd84 | 11-24 | Design | Option to see past feedback from Insights |
| 0540ea84 | 11-24 | Design | Metric line styles: solid/dashed/dotted, smart by gap length, end at last check-in |
| bf5f6e92 | 11-30 | Design | Sleep check-in (faces, notes) all behind one button in one section |
| 5d3924d1 | 10-25 | Talk first | Check-in section in the same visual language as the rest of the app |
| 5f4021b3 | 11-19 | Talk first | Improve button transition animations on Insights |
| ff84a102 | 11-20 | Talk first | Set an exact time for an event |
| 23fec0e0 | 11-24 | Talk first | Sleep check-in day selector should allow any day |
| 93ee7129 | 11-24 | Talk first | Insights is cluttered; long-term cleanup pass |
| 849ea8c4 | 11-30 | Talk first | Workshop the check-in screen: quick one-tap log for a tracked event |
| 020925e8 | 11-30 | Talk first | Add the drop icon for a tracked event like the leaf |
| 3bc4571c | 11-30 | Talk first | Make it clear whether a tracked event is on or off; rework |

Probably built already, to confirm: 54b68f9e First daily check-in popup returns until closed by hand; a9e80702 Graph only shows after pressing a button.

## Welcome screen

14 to do: 6 fixes, 6 design, 2 to talk through first.

| Note | Sent | Type | What you asked |
| --- | --- | --- | --- |
| 40f3b755 | 11-04 | Fix | Time shouldn't say 'type'; tap to edit directly when entering a time |
| dc90d1c6 | 11-04 | Fix | Drop fine-tune time buttons since the picker is more sensitive now |
| b18b17e8 | 11-06 | Fix | Add wise-line variations about quests that make you wiser/better/thriving |
| 14b894f7 | 11-09 | Fix | Reordering quests here should be smoother |
| d65d2563 | 11-12 | Fix | Visual bug when clicking the journal button |
| b5a50abf | 11-12 | Fix | Don't truncate the viewing pane here |
| 8b08e46d | 11-01 | Design | Option to use smiley-face check-in for emotional check-in fields, toggled by tapping field name |
| a1ba1cb1 | 11-02 | Design | Welcome editing view's upper part takes too much space; condense |
| fc75841d | 11-04 | Design | Fade in through the mist the first time the welcome screen appears |
| 164d52f0 | 11-09 | Design | Welcome text field more rounded, elegant, on-theme |
| 29018ed3 | 11-12 | Design | Merge language learn/practice buttons; habits shows only selected; titled Due soon; collapsible Check in / Habits / Plan the day groups |
| 53dce271 | 11-12 | Design | XP gained set by scroll wheel: up adds, down subtracts |
| d91dcff1 | 10-31 | Talk first | 'Wtf is this?' about an element on welcome screen (unclear) |
| 7847a7a6 | 11-09 | Talk first | Lots of visual bugs with this welcome menu (no detail) |

Probably built already, to confirm: cb22d80e Folded sleep check-in should preview everything submitted (times, factors, quality); f7f8033e Keyboard covers the 'what would make it better' field for wise saying; dccfd8d5 Factors for today saved in place with 'saved' confirmation; closed button shows chosen factors and days; 36ce1800 Allow a custom response here (toucan question); 175480e7 Make the sleep time field and section beautiful and simple; 13022f3e Minimized morning welcome icon should move when dragged.

## App-wide

9 to do: 2 fixes, 4 design, 3 to talk through first.

| Note | Sent | Type | What you asked |
| --- | --- | --- | --- |
| 4b6f0437 | 10-22 | Fix | Main menu icon stays visible while scrolling |
| 1f4e5680 | 11-05 | Fix | Allow copy and paste in text fields |
| 8fc2b960 | 10-20 | Design | Make the FAB nicer looking |
| c144a913 | 11-05 | Design | Clicking the XP bar offers a final boss preview and link to the boss screen |
| e3379723 | 11-05 | Design | Drag and resize basically any popup |
| 9864f4d8 | 11-05 | Design | Welcome guide for new questers with XP/coin inflation warning |
| 9627d7e5 | 10-27 | Talk first | Streamline settings menu UI so options are readable |
| 03a38caa | 11-12 | Talk first | Be more proactive about feedback so repeats aren't needed; remove mist |
| d8f914be | 11-24 | Talk first | Duet/chat control should cover every interaction in the app |

Probably built already, to confirm: c9e9d651 Too much lag in mobile interactions (feedback etc); 9583f523 Long quest context menu sits as low as possible so Edit is easy to click, may overlap navbar; 4272b065 Context menu not fully visible on phone; 11275375 Gear icons misshapen: fix them.

## Toucan and walkthrough

9 to do: 3 fixes, 1 design, 5 to talk through first.

| Note | Sent | Type | What you asked |
| --- | --- | --- | --- |
| ef54c919 | 10-20 | Fix | Cycle through toucan phrases more before repeating 'this perch will do nicely' |
| 12658275 | 11-02 | Fix | Toucan should know about the auto-scheduler |
| 984ceb3e | 11-04 | Fix | Dragging the toucan into settings/other screen; a bird dragged into a zone should not return |
| 70fc1d19 | 10-23 | Design | Cooler loading animations (toucan flying) chosen in Settings; prefetch frequent pages |
| 4fc885fd | 10-22 | Talk first | Toucan interface still broken |
| f4a2f951 | 10-22 | Talk first | Surface the most important tasks in Today's Quests; toucan suggests adding; brainstorm; keyboard movement; more XP per paragraph over 3 |
| 05a2411d | 11-05 | Talk first | Multiple improvement iterations on the toucan chat screen |
| 3746ef9c | 11-05 | Talk first | Toucan chat list needs edit, reorder, etc. |
| 7dd7c890 | 11-26 | Talk first | Make every tutorial screen's text editable on my account |

Probably built already, to confirm: 2ef845da Toucan advice bubble is cut off at the top; 33fb2b51 Feedback animations: drop shooting star; toucan one delivers a letter to the Great Toucan Spirit who powers up; b900863f Feedback button on toucan chat; settings icon is a sun not a gear; minimize button; talk button more obvious; cded1cb6 Toucan visual settings under their own subheading in Settings; af4647d3 Chevron under toucan, prettier; gear and x top-right of his menu; toucan settings as popup; tap toucan advances phrase; 07f1e90d Move toucan respond field lower/centered, swap its colors, bubble color setting; 66ed9816 Fix React #441 error on a toucan quick-log; screenshot tool not working.

## Celebration

9 to do: 2 fixes, 5 design, 2 to talk through first.

| Note | Sent | Type | What you asked |
| --- | --- | --- | --- |
| 2f8aac19 | 11-05 | Fix | More XP celebration when raising XP after partial progress |
| 5a2bfda4 | 11-06 | Fix | Quest card opened from celebration shows XP/coin payout expanded |
| 9144f5cb | 11-05 | Design | On completing: complete all sub-quests, partial XP, or complete and leave sub-quests |
| 3471d889 | 11-05 | Design | Celebration screen should also celebrate the stats that gained XP |
| 0b7bfc5f | 11-16 | Design | Celebration settings panel draggable/resizable so animation is visible |
| f8e7f00a | 11-16 | Design | Celebration: XP edit not persisting on refresh, show total coins, animated subtract then Earned panel, party-share toggle |
| 0caf8ef9 | 11-25 | Design | All checkboxes in the app should be circles (tiny habits) |
| 9151d379 | 11-16 | Talk first | Completing from Today flashed the boards screen before celebration |
| fc9b29e6 | 11-17 | Talk first | Triumphant trumpet fanfare and march theme sound on celebration |

Probably built already, to confirm: 002a81dc Move FAB settings out of celebrations; welcome card options show card content; f6ddaa1d Bit more animation on XP bar after sparks; show XP and coin values for quest completed.

## Settings

8 to do: 2 fixes, 2 design, 4 to talk through first.

| Note | Sent | Type | What you asked |
| --- | --- | --- | --- |
| a2fe99ea | 10-22 | Fix | Feedback button vanished opening settings; avatar shows wrong level when XP > threshold |
| 0bd0922b | 11-16 | Fix | Portrait: background on by default; reword tips, moods, 'power totems', sample characters |
| 5592bb06 | 11-06 | Design | Remove Quill loading animation, add 3 more; choose among 5 designs before building |
| 0821e933 | 11-16 | Design | Wise-words list scrolls properly; per-line menu (only me/everyone/delete) |
| 00dd1eda | 10-20 | Talk first | Settings button icon looks like a sun, not settings |
| 1468aaef | 10-27 | Talk first | Make this task display better (no detail) |
| 892fd02c | 11-01 | Talk first | 'display issues' on desktop settings (no detail) |
| 98a2c58f | 11-09 | Talk first | Brainstorm what shows in character preview at top of settings and a character settings screen |

Probably built already, to confirm: 8efe02e1 Settings sections not re-orderable when open; no resize on blank click; preview buttons look like buttons; adjustable effect timing; 98ab5559 Caged bird shows chosen bird; minimize icon; next-update button right of XP bar reading 'deploys: next update'; 8faa9968 Settings buttons shouldn't depress while scrolling; d9865e08 Settings section titles wrap to 4 lines; make them display well.

## Habits

8 to do: 4 fixes, 3 design, 1 to talk through first.

| Note | Sent | Type | What you asked |
| --- | --- | --- | --- |
| 7613396b | 11-02 | Fix | Quest-card title on one line; time-estimate icon simplified, by the XP in the corner |
| 7f59826a | 11-16 | Fix | Remove the black box around sub-habit editing |
| 0a8cd604 | 11-16 | Fix | Centre the + in the add sub-habit circle |
| d83fe222 | 11-16 | Fix | Remove 'reset to auto' on the coins section |
| 1cb21909 | 10-22 | Design | More encouraging progress views in the habits header; fix keyboard/resize visual bugs |
| 1c3090cf | 10-27 | Design | Partly complete an evening rite with a percentage slider, partial XP, still checked |
| 637820fc | 11-20 | Design | Add XP to character stats from the habit editor |
| d1ec226a | 11-24 | Talk first | A penalty for missing a habit day, starting with one family-call habit |

Probably built already, to confirm: ff0f0648 Submit check-in only after data entered; habits icon a seedling by default; 139daa35 Per-area optional date predictor, off by default; 028d7f64 Why don't the cleaning habit's sub-habits show in the habit editor?

## Boards

7 to do: 2 fixes, 4 design, 1 to talk through first.

| Note | Sent | Type | What you asked |
| --- | --- | --- | --- |
| ddab7c91 | 11-12 | Fix | Remove the Quests section from the dreams area |
| 07d0466e | 11-16 | Fix | Bug: quest scroll resizes after loading |
| 7e69d695 | 11-02 | Design | Clickable hyperlinks in course quests and sub-tasks |
| 9f1680cc | 11-16 | Design | New quest briefly shows boardless; feedback card: type at top, deploy time at bottom |
| d5db1161 | 11-16 | Design | Expanded quest card: only one sub-quest shows, no dashed line, no Edit sub-quests button, no 0% bars |
| 275e4b93 | 11-16 | Design | Sub-quests can have their own avatars |
| bc235e32 | 10-20 | Talk first | Change the 'showing up' XP wording |

Probably built already, to confirm: ec0bf41a Don't show mist items on the boards screen; e5caea46 Board open/close animation is jumpy; 817c77ff Don't show how much XP is up ahead.

## Portraits

6 to do: 1 fix, 5 design.

| Note | Sent | Type | What you asked |
| --- | --- | --- | --- |
| d48991bd | 11-16 | Fix | 'No portrait' button next to the 'Paint portrait' button |
| c5555948 | 11-04 | Design | Upload an image; choose to turn it into a portrait or use it as the final portrait |
| 5c693b5d | 11-05 | Design | User chooses how many portraits (1-3) to generate and pick from |
| a6a71354 | 11-16 | Design | Portrait painting UI looks like habit editing; come up with better UX |
| b824edd3 | 11-19 | Design | Click the current avatar in the picker to see a closeup |
| 301a844e | 11-25 | Design | Option to use an emoji as the quest avatar with any background colour |

## Party

4 to do: 3 design, 1 to talk through first.

| Note | Sent | Type | What you asked |
| --- | --- | --- | --- |
| 80ac8b67 | 11-05 | Design | Split XP percentages with teammates on any quest |
| 6d473d8d | 11-05 | Design | Invite a friend to any quest/part/board; choose whether to share each victory |
| 9126c62d | 11-12 | Design | Feedback field on each party invite |
| 13b4b2d4 | 11-09 | Talk first | Email one party member: log real progress by a deadline or lose the champion title |

## Quest cards

4 to do: 1 fix, 1 design, 2 to talk through first.

| Note | Sent | Type | What you asked |
| --- | --- | --- | --- |
| a46ad99b | 11-04 | Fix | Feedback 'when it ships' needs an 'Immediately' option (not default) and design-language styling |
| c903fa6c | 11-12 | Design | Clarify editing auto-advance progress bar vs actually making progress |
| 94f82c6d | 11-04 | Talk first | Align quest/mini-quest avatars; agents brainstorm card balance and habits in the day plan |
| e5e9931c | 11-04 | Talk first | Blank-circle default avatar; real portraits for items created from Claude chat |

Probably built already, to confirm: 0348cf01 Postponed marker shouldn't make card taller; 3b78e06b Context menu button opens menu, not subtask drawer; e65e43b6 Easy way to edit quests in a sequence that aren't first; 6fa054aa Rename 'Schedule on calendar' to auto-schedule.

## Evening routine

2 to do: 1 fix, 1 design.

| Note | Sent | Type | What you asked |
| --- | --- | --- | --- |
| 601486ee | 11-04 | Fix | No strikethrough on done items, a checkmark is enough |
| ebb671ef | 11-05 | Design | Button by Celebrate today's wins to make an XP celebration screen |

Probably built already, to confirm: d7f16914 Mini-quests button should look different from evening ritual button; c5de37c6 Right-click evening routine button: hide (with time options) or edit visuals.

## Inventory

2 to do: 1 fix, 1 design.

| Note | Sent | Type | What you asked |
| --- | --- | --- | --- |
| 458a4997 | 10-21 | Fix | Inventory avatars as circles outside the inventory (rounded squares only in pockets) |
| 82de622f | 11-16 | Design | Set XP, coin and time estimate per packing/bring list item directly |

Probably built already, to confirm: 88fc3e28 Inventory page back button is off colour; 36e5dd19 Today page shouldn't scroll behind the inventory; 7f3455e0 Backpack icon 5% smaller, more photorealistic, badge overlapping it; 354b070f Close the suitcase by clicking its top bar; d90dff83 Add things to my bag too; another bag to fill; 73b6bcdf Packing list expands as far as dragged, no max size.

## Feedback tool

1 to do: 1 design.

| Note | Sent | Type | What you asked |
| --- | --- | --- | --- |
| 85ac6c8a | 11-05 | Design | Screenshot a draggable area of the screen |

Probably built already, to confirm: 74697ba5 Feedback submitted animation 25% faster; b3a20a12 Feedback button disappears when a feedback box is open on mobile; a6e1eb12 Feedback submitted animation lags on mobile; make lighter; animation settings changeable in settings; e6d0158c Feedback button opens a new box when no draft; quest creator box too small; 17774683 Feedback controls above any context menus; 8bc13722 Esc on the feedback-confirmed box closes only that, not the screen behind; eb0f2695 Layout flickers through several sizes after submit; do a full UI audit.

## Import and journal

Nothing left to build. Probably built already, to confirm: c115c133 Board picker should jump to the quest's current board; 91d52f03 Option to hide app feedback in journal; a priorities journal prompt.
