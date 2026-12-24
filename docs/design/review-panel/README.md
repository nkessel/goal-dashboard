# Review page pick-and-send panel

Owner, Dec 6: "format all mockups so that I can choose and submit all mockup choices directly from the mock? item by item, with room for additional comments".

To add it to a review or mockup artifact:
1. `declare_capabilities` with `{ "db": {} }` (declare first, then publish).
2. Publish `review-panel.js` and `review-panel.css` beside `index.html`.
3. Before `</body>`:
   ```html
   <link rel="stylesheet" href="review-panel.css">
   <div class="sendbar" role="region" aria-label="Send your answers" hidden>
     <span class="sum"><span class="count">Nothing picked yet</span><span class="saved" aria-live="polite">Saved</span></span>
     <button type="button" class="send-btn">Send all</button>
   </div>
   <script src="review-panel.js"></script>
   ```
4. Each question is `<div class="ask" id="xx-1">` with its options as bold codes (`<b>XX-1A</b>`), or plain "A … B …" letters; "My pick is <b>XX-1A</b>" or "(my pick)" marks Claude's pick. An ask's state comes from its `.st` badge (see "What's picked" below).

Sends land in collection `submissions` (`status: "new"`, `items: [{code, pick, note, section}]`); drafts in `drafts/current`. Read with `db_query`, then `db_write` merge `status: "read"`.

## Word names (owner, Dec 6)

Each mockup shows as one word and each option as its full code ("Fullscreen 2A"). The panel relabels on load: a section's word comes from `data-word` on its `<section class="review">` (or the `WORDS` map in `review-panel.js`). Decisions keep their old number when the section has one prefix and no letter-suffixed ids; otherwise they are numbered in page order. Plain "A … B …" options get the full code written in. Sends carry `code` (the word code) and `was` (the old id).

## What's picked and what needs him (owner, Dec 24)

His words: "the review page needs to be clearer. I don't know which have been picked and which need to be picked." So every decision opens with one state line in words, and the page puts what needs him first:

- **Needs your pick** / **Needs your OK** (orange): `.st-q`, "Not built yet", "Not built (question)". "Built" or "Your note · built" reads "Built · needs your OK" and is listed by section under "Built, waiting on your OK to go live".
- **You picked …** (green, with ✓): `.st-picked`, "You said OK", "Decided". The panel adds where it is: live, built (not live yet) or not built yet, from `window.REVIEW_WHERE` (`{ sectionId: "live" | "branch" | "none" }`; a section with built or picked badges defaults to branch).
- **My pick, built without your OK** (gold) and **Your note, I owe an answer** (plain): only from `window.REVIEW_STATUS`.
- **Done** (grey): Done, Answered, Redrawn, "see …".
- Anything he has sent from the page counts as answered at once ("You sent Welcome 1A · Dec 7"), and a pick not sent yet reads "Picked … · press Send all".
- Correct a stale badge with `window.REVIEW_STATUS = { askId: [state, words] }` (state `need | note | picked | mine | done`) in a `<script>` before `review-panel.js`. **When he answers, update this map (or the `.st` badge) in the same publish.**

The panel builds a "Needs your pick" box at the top (it replaces `nav.index` if the page has one, or goes after `.card.summary`), with a gold "Only what needs me" switch, puts a state line under each section's title, and moves sections that need a pick first, then the ones waiting on his OK, then the answered ones. Answered asks fold their pick buttons behind "Change my answer".

## Yes/no questions (owner, Dec 24)

His words: "can you update the rules so yes/no decisions don't get the same notations as different design options?" An ask with no lettered options is a yes/no question: the panel hides its orange code, gives it Yes / No buttons and a plain "Yes or no?" line, and lists it in the top box by its own words under "Yes or no". Lettered codes are only for choices between different designs. Never ask yes/no about a design he has already picked ("OK to go live?", "Good as built?"): build it and ship it.
