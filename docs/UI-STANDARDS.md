# UI standards: the app's design rulebook

**Every session, routine and mockup reads this before changing or drawing any screen.** It is the complete set of the owner's design principles, gathered on Dec 2 from every source: the project's threads, the in-app feedback notes (`journal_entries`, kind `feedback`), `CLAUDE.md`, `docs/HANDOFF.md` section 5 and `docs/REPEAT-ASKS.md`. The standards started Nov 22 (owner: "What do we need to get some standards for our UI elements that are high and consistent among all the elements on the app?"; STD-1 to STD-3 OK'd).

How to use it:
- Each rule says what to do and, where there is one, the one component to use. If a screen does it differently, move it onto the standard when you touch it.
- A new kind of element goes on the design-system page for his OK first (STD-4), then here.
- The UI check enforces the rules marked **[checked]** (`scripts/ui-check/audit.mjs`). A push that breaks one fails.
- Asks he has made 3+ times are in `docs/REPEAT-ASKS.md` (keyboard, QA, no 0%, inline over popups, drag not arrows, cards that don't grow, feedback box…). Work that touches one is done at higher effort.
- When he gives a new design principle, add it here in the same push, in its topic.

**The overall feel:** intuitive, beautiful, elegant, simple, enjoyable and pleasing. Form and function together, with balanced, symmetrical layouts and beautiful spacing. "Make not overwhelming the user a design priority (and also not hindering the user with too many button walls) — balance is key."

---

## 1. One design language

- **Reuse what exists; never reinvent the UI.** Before drawing or building a control, look in `src/components/ui/` and HANDOFF section 5: `SettingsGear` → `SettingsPopup`, the gold `role="switch"`, `LevelScales`, `DateField`, `TimeRangePick`, the drawers, `card-pop-in`, `Icons.tsx`. Use it, or say on the review page why it can't fit, with its own decision code (owner, Nov 28: "What do I need to do to get you to use a consistent design language throughout the app?").
- **Matching things match.** The habit editor follows the quest editor; import cards follow quest cards; sub-quests follow the quest layout; a sequence or list editor looks like a quest list; rites, timers and sessions follow quests.
- **View and display settings always sit behind the settings gear** (`ui/SettingsGear.tsx`): never a "View" button, an eye, or a menu of our own. One gear icon for the whole app.
- **XP amounts are set with the XP pill** (`tasks/editor/EditorXp.tsx`), never a new field or stepper. **Stats are assigned with `tasks/StatSplitEditor.tsx`** everywhere. **Times on the calendar are picked with `calendar/WhenPicker.tsx`.** **Scales use `ui/LevelScales.tsx`.** (Owner, Dec 7, on the sort card's meters: "give 3 redesigns for the horizontal importance/etc bar - more of a filled in bar instead of a line of icons": filled-bar options are `#rock-meters`, Meters 1A–1C. Dec 30: "let's keep iterating on meters 1B + 1C. I like the titles of the meters being separate from the meter like in 1B. I like the gradual slider for 1C, but dislike the words put to each level (no description needed)." So a meter's name sits beside its bar, the bar fills smoothly, and levels get no words. Meters 2A–2C, waiting on his pick.)
- **Every completion screen has the same three things:** Undo (takes it back, XP and coins out), edit the XP, and the "How do you feel?" faces (`FeltAsk`), modelled on `celebration/QuestComplete.tsx`.
- **One shared meter.** Cleaning chores, spaces, plants and Keep in touch friends share one drag meter and fill rule. Ask him before changing it whether the change is for all of them or one list.
- **Same word, same thing.** One name per concept across screens (the snooze icon, "Completed", "Category").

## 2. Look and theme

- **RPG / storybook:** parchment, gold, dark forest green, `font-display` serif headings, `--t-*` variables (8 palettes, `src/lib/palettes.ts`). New interactive elements get the matching custom cursor.
- **Nothing white, boxy, inorganic or out of context.** Nothing that looks like Windows: no grey title bars, no grip dots. Input fields are parchment, rounded and elegant, never dark or stark (owner, Oct 28: "as with anything in this entire app… Nothing should look inorganic or out of context").
- **No white sub-backgrounds and no dotted trays.** A dashed outline means draft or tentative only. Sub-quests don't get a dashed line.
- **Button backgrounds match their surface:** no off-colour patches behind buttons or back arrows. Sliders are gilded.
- **Highlights stay subtle:** a selected pill's gold or red is soft; hover brightens a little, never glares.
- **Icons:** flat, single-colour line icons in the surrounding ink or gold, from `Icons.tsx`. No colour emoji (📅 ✨ 🖼 📷 🎨) or coloured circles behind ✓/↻ in anything new or touched (owner, Nov 14: "why are you shipping colored icons still?"). Faces and scales use one ink colour.
- **Icons are symmetrical and standard:** the gear, the + centred in its circle. Snooze is a timer with a z everywhere, never a moon.
- **Pictured objects point the right way:** the toucan flies forward; an arrow is struck into its target, feathers at its tail.
- **Off-theme words and icons get replaced** with ones that fit the storybook (as the cheer and toast icons were).
- **The default avatar is a blank circle**, not letters or a random icon.
- **Checkboxes are circles everywhere:** the gilded `GoldCheck` (`xp/WelcomeArrange.tsx`), never a browser checkbox.
- **Calendar look:**
  - Events are quieter than quests.
  - Daily rituals and meals are dashed and quieter.
  - Tentative events have no colour and a dashed outline.
  - Card text scales to fit inside its card.
  - Daily events keep their size and can sit side by side.
- **Overdue reddening is gradual,** and starts only after 2 reschedules.
- **An evening option** with lower contrast and darker tones is part of the theme, not a different style.

## 3. Wording

- **Plain, user-friendly labels; no cute names.** Use the owner's exact words for options when he has given them.
- **A label says what the button does:** "Import as quest", "Delete item", "Save journal", "Snooze" (not "Not now"), "Completed" (not "defeated").
- **No ambiguous "Done"** where it could read as marking the chore or quest done.
- **Explain each option** in a short line, so the user can choose knowingly.
- **One line where it fits:** no needless line breaks; long names truncate cleanly with an ellipsis.
- **The Great Toucan Spirit** is a wise, compassionate guide: never "coach", never clinical terms.

## 4. Simple, never overwhelming

- **No walls of buttons.** Extra options go behind one "More" button, with full editing kept.
- **Prefer one integrated control over two.**
- **A few choices plus "Custom" or "Other"** that reveals the rest (snooze lengths, times, amounts).
- **Show things visually rather than in text:** the auto-scheduler shows the calendar slots; ratings show bars; progress shows a bar.
- **Guided steps are always skippable,** with a way to enter everything at once.
- **One place per subject in Settings** (owner, Dec 24, 2026: "the toucan settings need to be consolidated in one place in the settings"). Everything about one thing (the toucan, a screen) sits in its own Settings row, even when another row also shows it.
- **Fold the rarely needed.** Settings sections fold, closed by default. A collapsed section shows its current value.
- **Free-text fields open only when the user chooses to write their own.** Quizzes and pick-lists get a write-in option.
- **Pills shown by default are chosen behind the gear;** the rest sit behind one button.
- **Hide empty sections** (they can hide themselves).
- **The user can hide anything:** right-click or long-press → Hide, for a chosen time.
- **The user can answer back:** the app's requests (the toucan's promise, a suggestion) can be countered or changed, not just accepted.

## 5. Respect screen space

- **Compact by default:** 32px controls inside trays and panels, 44px only for primary actions, tight spacing, short labels.
- **Most space to the most used options;** the least used are condensed.
- **Show what's useful straight away** (upcoming chores) instead of folding it.
- **Cards don't grow for extras** (REPEAT-ASKS #8): extra facts sit in a tray or behind ✎, not in a taller card.
- **Controls appear on hover** (faint on touch screens): gears on headers show on hover and only while the section is open. No drag-handle icons.
- **Rating bars fill only to their level.** A card shows a progress bar once there is progress.
- **Filter chips stay on one line** (owner, Dec 7: "Pills Above the search bar are not displaying efficiently-- pls keep them on one line / propose efficient layout"; "But do see if we can make the type selector at the top take less vertical space on mobile as well"; "The upper part of the sort screen on mobile should be more efficiently layed out"). A row of chips doesn't wrap: it scrolls sideways, cut off at the right edge so it reads as more. Options for the sort screen's top: review page `#sort-top` (Top 1–3).
- **A list that scrolls sideways shows it** (owner, Dec 7, on Rocks 8: "one horizontal bar, cut off at the right so the user knows it's scrollable"): the row runs to the edge, the last item cut and faded, never ending on a clean edge.

## 6. Layout and placement

- **A screen's title line: title, its count, its switch, gear top right** (owner, Dec 30, on the sort screen: "the number can be in parenthesis after the title. then the switch, with the cog in the top right like it always is across the app"). A count goes in parentheses after the title, "Sort your imports (9)". Later the same day he moved the count onto the toggle: "in parenthesis by \"List\" toggle name." and "then the toggle could have more space for it to breathe" (mockup Top 1A, "List (9)"); the title line rule otherwise stands.
- **Search sits left of the filter chips, on the same line** (owner, Dec 30: "and the search bar should be to the left of the type selectors, not its own line"). Then (Dec 30): "the search should just be the icon." A magnifier alone, which slides open into the field when tapped.
- **Show each option as a picture beside its question** (owner, Dec 30, on a review question: "I can't see the options visually", and "I'd need to see it"). On review pages, every option in a question gets a small picture of itself right under the question, not only in a mockup higher up the page.
- **Larger screens: the opened item before the lists it sorts into** (owner, Dec 7, Rocks 8: "the rocks/pebbles etc be below the quest editor, in 3 columns"). On the sort screen's List view: To sort as one row on top, the opened card under it, Rocks, Pebbles and Sand in three columns below.
- **One surface, not nested cards.** A popup (the quest editor, the habit editor) is the card; what's inside sits flat on it. Never more than one framed box inside a popup, never a frame inside a frame (owner, Nov 22: "four nested cards here which is terrible UI/UX"). Pass `bare` to parts that draw their own frame (`WhenPicker bare`).
- **Controls sit right next to what they affect.** ✎ and buttons stay close to their text; a tray opens by the button that opened it (owner, Nov 19: "weird to have a button that reveals a section so far away from the button").
- **Balanced and symmetrical:** even spacing, centred icons, equal gutters on both sides.
- **Action rows:** secondary actions bottom left, the one primary action bottom right (the import card: trash and snooze left, the green ✓ / Import right). The primary save looks compelling; Complete is gold but not the first choice.
- **"Add all" sits at the top of a list; Confirm sits at its end.**

## 7. Pills and their drawers

- **Choice rows can be trimmed with their own gear** (owner, Dec 7: "Can we get a settings cog in the drop-down of the complete by section so that the user can customize what options show there? And for me, I can choose to save it for myself or for everyone when I save it, with the default being saved for just me."). Mockups `#complete-by-gear` (Choices 1–3). Saving for everyone is only on his account, Just me lit by default.
- **Pill → drawer, one way everywhere.** Tapping a `.qe-fact` pill opens a drawer that **slides down right under the pill's own row**, with its **point touching that pill** (`.pill-tray-box`, `--tray-x` at the pill's centre). No floating trays, no tray below all the other pills (owner, Nov 22: "No floating drawers far away from pills").
  - In a wrapping row of pills: `ui/PillTrays.tsx`.
  - In a single row (a sub-quest's card): the drawer right after the row, as `tasks/StepCardEditor.tsx` does.
  - A drawer may run wider than the row (the When calendar does), but its point still sits on its pill.
- **Pills show only when editing.** A list item shows its name and key facts; its pills appear after its ✎ (owner, Nov 22: "not an ever-present pill cluttering up the UI").
- **Tapping a selected pill again clears it.**
- **A drawer shows its parts stacked, never behind chips or tabs that switch which part shows** (owner, Dec 6, on the Steps button's chips: "this is a very different way of presenting different options than we've been using so far on the app"). A part that should fold away is a fold line that shows its value while shut (`ui/Fold.tsx`) or its own pill. A segmented control picks a value (Percent · Count), never a panel.
- **A new choice in a pill doesn't cost a new line** (owner, Dec 23, 2026, on the live-builds mockup Live 1A: "1a is ok, but does it really need to take up an additional line under the XP selector?"). In the feedback box, the When pill stays on the same row as the XP selector, whatever it says.
- **Live builds show plain steps and the toucan's words, not a terminal** (owner, Dec 23, 2026, on Live 3: "can we combine 3B+C?  no terminal but there's a hidable explanation from the toucan?"). Drawn as Live 3D. Its fold says "Hide the explanation" (owner, Dec 23: "should say explanation instead of toucan"). When a live build is unsure how something should look, it asks with two buttons, "Show mockups" and "Build it" (owner, Dec 23: "the options should be \"show mockups\" and \"build it\"").

## 8. Direct manipulation

- **Edit in place by tapping the title or text:** no separate edit buttons or edit mode where tapping will do; long-press on mobile. Any time can be typed by tapping it.
- **Editing text in place keeps its look:** `bare-input`, no background wash, no box, at most a thin gold underline (owner, Nov 5).
- **✎ edit buttons:** 24px, no border, the soft gold pencil (`#a88a3f`), beside the text it edits (never dropped below it); a light gold wash while open.
- **Settings in context:** a screen's gear turns on editing on that screen. Anything that isn't part of the screen sits in a panel above it. Every component gets a ✎ beside it and its hide button at its top-right. Reference: `xp/WelcomeArrange.tsx`, `tasks/EditorArrange.tsx`, `calendar/CalMenuArrange.tsx`. The same controls also stay listed in Settings.
- **Drag to reorder, never arrows** (REPEAT-ASKS #7). Every list drags by the item itself: cards, sub-items, menu rows, settings sections, the navbar. No grips, no ↑/↓. Use dnd-kit with a small distance or delay so taps still work. Text never selects while dragging. The one exception is the scheduling priority list.
- **The dragged thing stays under the finger,** and lists scroll at the edges while dragging.
- **Prefer sliders, drag bars and swipes over more icons.** Swipe left on an item reveals Snooze (icon only, beside the item). Swipe changes days. Charts pinch to zoom (REPEAT-ASKS #17). Calendars take drags to move and resize.
- **Tap a header to collapse or expand.** A bar that opens a tray is one big button; its chips (✎, gear) sit on it as siblings, never as the only target.
- **Long-press on mobile, right-click on desktop** open the item's menu or editing, never the browser's own menu. The edit controls appear on long-press, not always showing.
- **A first tap shows a preview card; a second opens the full editor** (calendar items).
- **Popups can be dragged and resized;** a long panel resizes by dragging its bottom edge instead of Show more / Show less.
- **Cards don't move on hover,** they only highlight. Buttons don't depress while the page scrolls.

## 9. Inline over pop-ups

- **No pop-up when inline would work** (REPEAT-ASKS #6). Choices that fit in a line or two open in place. Popups are for long content worth keeping open (the language sheet, the snooze picker's "Other…").
- **Every overlay has an ×** at its top right. Bubbles close with ×; "definitely not a box that isn't exitable". The toucan's × closes only the bubble (REPEAT-ASKS #4).
- **Snooze opens quick choices inline;** only "Other" opens a picker. Snooze also offers Archive and Delete.
- **Deleting confirms inline,** on the same line.
- **Exiting with unsaved edits asks Save or Discard.** Close turns into Save once something changed. Ctrl/⌘+Enter and Ctrl/⌘+S save any dialog; the quest editor autosaves.
- **Popups and drafts never forget their content.** A half-done check-in or note is kept and comes back.
- **No background scroll behind a popup** (the feedback box excepted).
- **The screen behind a popup darkens or blurs, set in Visual settings** (owner, Dec 23, 2026: "Let's also make the background a bit darker or obscured when we have pop-ups. It can be in the visual settings about what exactly the effect is and how intense."). Each effect can be mixed at its own strength (owner, Dec 23: "should be able to add any of these effects at varying intensity of each"). Options drawn as Backdrop 1 to 3 on the live-builds review page; not built yet.

## 10. Menus

- **Every ⋯ menu also opens on right-click and long-press,** and closes on outside clicks, except on the feedback box (`[data-feedback-root]`). Right-click menus are popup menus, not inline trays.
- **Menus are never cut off:** they stay fully on screen, may draw over the navbar, and long menus sit as low as they can.
- **Menus can be arranged:** menus with more than a few rows get the gear → drag, eye, rename arrangement (`CalMenuArrange`).
- **Delete sits at the bottom** of every item menu.
- **A hold or right-click on a small thing** (a quote, a chip) opens its own small menu next to it (`useLongPress`).

## 11. Progress, numbers and tone

- **No 0% anywhere [checked]:** no bar, number or "0% done" until there is progress; show what's there ("3 sub-quests") or nothing (owner, 4 times: "the 0% indicators are demotivating and need to stop"). A real setting that can be 0 (a share, see-through) is marked `data-allow-zero`.
- **Motivating, never shaming:** no "0/3" or fractions (REPEAT-ASKS #5); celebrate what's done and what's next (`lib/progress-words.ts`).
- **XP and coins show at once** after an action, before the server answers.
- **Sharing is a choice:** anything can be shared or invited, but victories are never shared automatically.

## 12. Stability and speed

- **No resizing, jumping, flashes or lag,** including when the keyboard opens or pages change. The page never resizes when the iPhone keyboard opens (REPEAT-ASKS #1).
- **Optimistic and immediate:** a new item appears at once (a blank circle stands in for a portrait not ready yet), and the server catches up behind it. The feedback box never lags or glitches (REPEAT-ASKS #14, #16).
- **No flash of the wrong state:** never show the old screen or the default view before the saved one; no data popping in after load (use a shaped loading stand-in).
- **Remember the user's place per device:** the calendar view, list view, last open screen and scroll stay where they were, including after an action.
- **Things stay open until the user closes them**, unless they are passing notes (below).
- **Light in use:** lightweight animations that run well on weak devices; always-running animations on an HTML element or a whole `<svg>`, never a shape inside one (HANDOFF section 5).
- **Taps change the screen at once; screens fill in by section** (owner, Dec 25, 2026, "Both", taking every pick on the architecture plan, `docs/plans/2026-12-25-architecture.md`): Arch 1A, a tap changes the screen the moment you tap and saves behind it; if a save fails, it goes back with a quiet "Couldn't save · Try again". Arch 2A, a screen's frame and section headers show at once, and each section shows a quiet stand-in of its exact final size, then fills in place with no jump.

## 13. Motion and feedback

- **Every change animates** (owner, Oct 31: "like all transitions in the entire app"). Things that appear slide or fade in (`.due-in`, `reveal`); things that leave fade out; nothing pops in or vanishes.
- **Everything that opens, slides,** opening and closing: `.drawer-body[data-open] > .drawer-inner`, `reveal`, `card-pop-in`.
- **Screen changes animate everywhere,** boards included ("All transitions need animations in this app").
- **Weighty, real motion:** inertia, mist, things that slam and settle. Smooth and purposeful, about 150 to 300 ms. Respect reduced-motion settings.
- **Changes show in real time:** a removed quest slides left and fades; a new one drops in from above.
- **Completion:** the check slams in from above; Undo lifts it back up at once. Celebrations come fast.
- **Passing notes leave on their own** after a natural reading time; a tap dismisses them early. Inputs confirm with a quiet "Saved".

### Animation and art direction (for later)

- **Reference for a future art pass, not a build now** (owner, Dec 15, 2026): "I'd like it to be saved (for later, for a model better at art) that I like the animation style of this video for the goal app I have https://youtube.com/shorts/cxBM6RZrndc?is=QhPSKQJB7D2JvLiM"

## 14. The feedback box

- **The feedback button shows on every screen,** above popups.
- **Opening feedback never changes anything else on screen**, and it never closes other menus or popups.

## 15. Decisions and process

- **"Brainstorm" means design options reported back for approval before anything is built.** Show options before building.
- **Mockups in context, on phone and tablet,** reusing the live app's components. Check every control on a review page against the live app before it goes out; a new pattern gets its own code.
- **Every decision has a code** (`SQ-1`, `TQ-2`) in an orange badge beside its marked spot, with an anchor, and its question written beside the spot. A box at the top lists the codes. Messages name the same codes with direct links (review page URL plus `#anchor`).
- **He sees codes as words and answers on the page** (owner, Dec 6): one word per mockup, numbered decisions, lettered options, the full code on every option ("Fullscreen 2A"), never a nested code. Every review or mockup page carries the pick-and-send panel (`docs/design/review-panel/`), which relabels the short codes on load; name codes to him by their word.
- **A yes/no question gets no option codes** (owner, Dec 24: "can you update the rules so yes/no decisions don't get the same notations as different design options?"): codes with lettered options ("Live 2A, 2B") are only for a choice between different designs. A plain yes/no is asked as one plain question in words, without A/B codes. The review panel draws it with Yes / No buttons and no orange code.
- **Don't ask again about designs he already picked** (owner, Dec 24: "I already approved all the designs, so you shouldn't be wasting my time here with this, unless there's something I didn't already approve. I already said we're trying to use credits, so delaying a build for a decision I already made is pretty bad."): once he has picked every decision for a design, build it and ship it to `main` after the UI check, with no "can it go live?" step. Ask only about what he hasn't picked.
- **Review sheets read at a glance, with little reading** (owner, Dec 14, 2026: "I'm wondering if we can make mockup review sheets even more clear-- I feel like I need to do a lot of reading to understand what I'm looking at and what the decision is". He picked all nine ideas below: 1 to 3 "Let's try them all, and keep ideating", 4 to 9 "All of them"). Every review sheet does all nine:
  1. **Question first:** each decision opens with one plain question, like "Which break screen do you want?", in big type.
  2. **Pictures, not paragraphs:** each option is a big screenshot with a short label like "6A: Calm" and one line under it.
  3. **Reasons tucked away:** Claude's pick shows as a small badge, and the why sits behind a "Why?" tap.
  4. **Show the spot:** each decision opens on the real app screen, with the part that changes circled.
  5. **One decision per screen:** swipe through them with a "2 of 4" counter, so nothing competes.
  6. **Before and after:** a toggle that flips between how it looks now and with the pick.
  7. **Summary up top:** one card that says "4 decisions, my picks are ready", with a single OK button.
  8. **Pick on the page:** tap the option you want, and the page writes the reply, like "Timer 2B", to send or paste (the pick-and-send panel, `docs/design/review-panel/`).
  9. **Plain names first:** headings say "Break screen" in words, with the code small in a corner.
  First sheet built this way: the couples practice cards page (Cards 1 to 3), Dec 14.
- Review sheets, more (owner, Dec 14, 2026, after seeing the first one):
  - "it should show both options at the same time if possible, and should have the examples show in the best place possible (so usually centered) for readability". So: options sit side by side, and Now and With my pick sit side by side, where the screen allows (stacked on a phone, still both on one screen). Examples are centered. This replaces the before/after toggle where both fit.
  - "pls make the options more clear at a glance". So: each option opens with a short bold label that says how it differs ("Buttons on the card" vs "A link to the deck"), the code small above it, the differing part outlined in the picture, and one short line under it.
  - "make the presentation a little more modern when we're not in the adventure game dev". So: a review sheet for anything outside the tiny quests game uses a modern, neutral look (clean sans, white cards, soft shadows). The adventure look stays for the game's own sheets and for mockups of game screens.
- **A review page shows what's picked and what still needs him** (owner, Dec 24, 2026: "the review page needs to be clearer. I don't know which have been picked and which need to be picked. I like that you are making the decisions more and more in context, so I can actually see and use it to decide"). Every decision opens with its state in words (Needs your pick, You picked … · live / built / not built, My pick built without your OK, Done), a box at the top lists what needs him, and those sections come first. Keep the decisions in context, on the screens they change. Built into the pick-and-send panel (`docs/design/review-panel/`); keep each page's states current when he answers.
- **Review decisions are compact and easy to decide** (owner, Dec 28, 2026, on the Toucan section: "the decsons are really confusng the way they are layed out", "forces me to scroll a ton", "let's make it easer for me to decide and understand the choices"). Then, on the first mockup: "Review 1 has the critical flaw of the screenshots of the options not displaying fully, making the options illegible", "Can you do with actual ui instead?", "Why not full screens next to one another?". So options on a review page are shown whole and legible at phone width, built in real UI (HTML in the app's own parts) rather than shrunk or cropped screenshots, as full screens next to each other where they fit (on a phone the next one peeks in and you swipe). He picked Review 1A (full screens next to each other), 2B (one decision at a time) and 3 yes (section notes behind "More about this"), and added "Let's have more clear info about the options using concise text by the option with the most relevant info for me". Built on the main review page Dec 28 (`docs/design/review-panel/README.md`, "One decision at a time"): every review page shows its open decisions this way, each option with a short label and one line right beside it. Then (Dec 28, comment on the deck): "allow me to choose by pressng the card at the top (do not force me to scroll all the way to the bottom)". Then "remove the button". So an option is picked by tapping its card at the top (a ✓ and a gold outline show the pick), with no separate Pick button. Picking doesn't move on by itself: "there should be a submt button before auto advancng to the next decision", and "submit button should be above the cards to the right of the queston". Submit sends the pick and opens the next decision. Dec 30: "lets make the back, next, and submit buttons more centered" (Back, count and Next sit together in the middle; the question and Submit are centered together). And "I don't want to have to click down into the abyss to be able to make an informed decision": option pictures always show where the decision is asked, never inside a fold; "More about this" holds notes only.
- **Each decision shows the note it comes from** (owner, Dec 28, 2026, comment on the quest editor round 1 page: "maybe say the feedbac here? to put in context"). Under a decision's title, quote his feedback notes that asked for it, word for word with their dates, in a small "Your note" box, so he sees why it is being asked. Done on https://claude.ai/artifact/XK3kbjxyQvxbn85ZKvPTPa; the main review page's deck should carry the same.
- **Tablet screenshots on a review page show at about half size** (`.pair.wide` with `--w:420px`, not the full 820px) (owner, Dec 6, on the Fullscreen tablet shot: "this is displaying way too large here").
- **Be the liaison:** ask decisions in plain messages, and never send him to another screen or thread to find what you mean.
- **Links go to goal-dashboard-kappa.vercel.app,** never tinyquest.win.
- **Read the screen's feedback notes first** (`docs/FEEDBACK-BY-SCREEN.md`). The owner shouldn't give the same note twice.
- **For bigger changes, run the three UX teams** (`.claude/agents/ux-team-*`) and fix what they agree on.
- **Quality:** the owner should never be the one who finds a layout bug. Test at real phone size with the UI check, and audit every screen it touches before calling something fixed.
- **Reports are brief, bulleted and grouped by topic.**
- **Personal content stays out of git** (the repo is public): private files go in the `attachments` table.

- Review deck, Dec 30: "after hitting submit, the transition between cards is very jumpy". Changing decisions keeps the deck's height, the old card slides out as the new one slides in (~240 ms), then the height eases to the new card; no scroll unless the deck's top is off screen.
