# Prep lists on quests and habits (decided Nov 28, owner: A on every code)

Review page: https://claude.ai/artifact/JdEiRwkh8qnbQL8hPeRoSj (PL-1 to PL-8, all A chosen Nov 28 22:12 UTC: "And yes go for it" to "A on all").
Owner's ask (Nov 28): "I need to track different preparation lists and pack lists... sometimes I'm going to need to tie them to a quest or a habit... walking with Chester, I want to have my water ready and I want to have my headphones."

Read CLAUDE.md "Use the app's own design language" and HANDOFF section 5 first. Reuse PackingLists.tsx parts (its `Check`, the "N to pack" / "✓ All packed" bar, list pills, `AddField`), `Fold`, `SettingsGear`/`SettingsPopup`, gold `role="switch"`, `BackpackIcon`, `Icons.tsx`. No emoji in new UI.

## What to build
- **PL-1A, one kind of list:** a prep list IS a packing list (`profiles.life_wheel.inventory.packing`). No new list type. Suggested storage, no migration: each `PackingList` gets an optional `links: { kind: "quest" | "habit"; id: string; ticks: string[] }[]` (ticks = item ids ticked for that quest/habit, PL-7A). Extend `normalizePacking` to keep it (cap sizes, drop bad ids). The old list-level `done` flags stay for the Packing window's own use when a list has no links.
- **PL-2A, attach in the editor:** a "Prep list" part in the quest editor (`EDITOR_PARTS` + `DEFAULT_EDITOR_LAYOUT.folded`, so it sits under More; bump `v`) and the same part in the habit editor (`evening/RiteEditorDialog.tsx`). Opens in place (Fold): the packing lists as pills (selected one gold), dashed "+ New list" that names one in the row (it is created in Packing lists too), and an "Unlink" link. One list per quest/habit.
- **PL-3A, chip on the card (new pattern, decided):** on Today's habit cards (`habits/DailyHabits.tsx`) and quest cards, a small chip with `BackpackIcon` reading "2 to pack", or a check with "Packed" when all ticked. Tapping it opens the list in place under the card (drawer/Fold slide, like sub-habits open), with the packing `Check` rows and "+ Add item". The chip is its own tap target; it must not trigger the card's other taps.
- **PL-4A, Engage Quest:** in `one-thing/OneThing.tsx` (quests and habits through `habitAsTask`), a "Get ready" fold above the timer (`FocusTimer`) on the card: open while anything is left, folds to "✓ All packed" when all ticked (still tappable to reopen).
- **PL-5A, ticks clear on completion:** completing the quest or habit clears that link's ticks. The completion screen's Undo puts them back (keep the cleared ticks with the undo so it can restore them). Unticking the habit/quest does not clear anything.
- **PL-6A, shared lists stay linked:** one list can be linked to several quests/habits; editing items edits it everywhere. In the Packing lists window, under the list name, a line with a link icon "Linked to Chester Care, Gym" when it has links; the list's ⋯ fold gets "Make a separate copy for…" that copies the list for one of its links and moves that link to the copy.
- **PL-7A, ticks per quest/habit:** ticks live in the link, so ticking on one doesn't tick the other. The Packing window itself keeps using the list's own `done` flags.
- **PL-8A, switch behind the gear:** a gold switch "Prep list chips on cards", on by default, in the Daily Habits gear's popup ("Habit display settings") and wherever quest cards keep their view settings (behind that section's `SettingsGear`). Off hides the chips (Engage's Get ready fold still shows).
- **Chat control:** document in docs/DUET.md how Claude edits a prep list and its links by SQL on `profiles.life_wheel->'inventory'->'packing'` (no new duet action needed now).
- **UI check:** add the chip, the open fold, the editor part and the Engage fold to `scripts/ui-check/flows.mjs` (fake DB needs a packing list linked to a habit and a quest). Run the touched flows on phone and tablet, morning and evening; 0 new errors before merging.
- Ship notes: docs/SHIPPED.md entry; remove the WAITING claim.

Example data for the fake DB: list "Chester walk" (Water, Headphones) linked to habit "Chester Care"; list "Car cleaning" (Bucket, Microfiber cloths, Vacuum) linked to quest "Clean the car".
