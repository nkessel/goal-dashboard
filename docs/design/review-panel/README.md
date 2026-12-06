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
4. Each question is `<div class="ask" id="xx-1">` with its options as bold codes (`<b>XX-1A</b>`), or plain "A … B …" letters; "My pick is <b>XX-1A</b>" or "(my pick)" marks Claude's pick. Asks whose status reads Done, Answered, On merge or You picked get no buttons.

Sends land in collection `submissions` (`status: "new"`, `items: [{code, pick, note, section}]`); drafts in `drafts/current`. Read with `db_query`, then `db_write` merge `status: "read"`.
