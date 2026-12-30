// Owner, Dec 28: the decisions were "really confusing the way they are laid out" and "forces me to scroll a ton".
// His picks on the Review mockup: Review 1A (each option as a whole screen, next to each other; on a phone the next one
// peeks in and you swipe), Review 2B (one decision at a time, Back / Next, "1 of N"), Review 3 yes (each section's notes
// fold behind "More about this"). And: "more clear info about the options using concise text by the option with the most
// relevant info for me". This script reads the decisions review-panel.js has marked and draws them that way at the top.
// Picks and notes made here press the same buttons in the sections below, so drafts and Send all work as before.
(function () {
  function live(o) { var a = o.ask; if (a) { var bs = a.querySelectorAll(".pick-opt"); for (var k = 0; k < bs.length; k++) if (bs[k].firstChild && bs[k].firstChild.nodeValue === o.name) return bs[k]; } return o.btn; }
  function on(o) { return live(o).getAttribute("aria-pressed") === "true"; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function clean(s) { return s.replace(/\s+/g, " ").replace(/^[\s:·,;.—-]+|[\s,;·—-]+$/g, "").trim(); }
  // "The first line inside Toucan Spirit, one quiet line, no tray (here; ...)" -> label + one short line.
  var PIC = /\s*\((?:here|drawn here|as drawn|as now|this mockup|(?:the )?(?:first|second|third|fourth|fifth|last|next)(?: two| five)? (?:picture|pictures|mockup|mockups)|last mockup|first five mockups)[^)]*\)/gi;
  function split(s) {
    s = clean(s.replace(PIC, "").replace(/\s+([,.;])/g, "$1").replace(/,?\s*or\s*$/i, "").replace(/\s*\(my pick\)/i, ""));
    var cut = s.search(/[:;.]\s|,\s|\s\(|\s—\s/), label, rest;
    if (cut >= 3 && cut <= 72) { label = s.slice(0, cut); rest = s.slice(cut + 1); }
    else if (s.length <= 72) { label = s; rest = ""; }
    else { var sp = s.lastIndexOf(" ", 64); label = s.slice(0, sp); rest = s.slice(sp); }
    rest = clean(rest).replace(/^\(|\)$/g, "");
    var first = rest.match(/^(.{0,160}?[.!?])(\s|$)/), line = first ? first[1] : rest.length > 160 ? rest.slice(0, rest.lastIndexOf(" ", 158)) + "…" : rest;
    label = clean(label); label = label.charAt(0).toUpperCase() + label.slice(1);
    return { label: label, line: clean(line).replace(/^[a-z]/, function (c) { return c.toUpperCase(); }) };
  }
  function figureFor(sec, short, word) {
    var f = null, figs = [].slice.call(sec.querySelectorAll("figure"));
    figs.forEach(function (fig) { if (!f && fig.querySelector('.mark[data-code="' + short + '"]')) f = fig; });
    if (!f && word) figs.forEach(function (fig) {
      if (f) return;
      var tags = [].slice.call(fig.querySelectorAll(".mark .tag")).map(function (t) { return t.textContent.trim(); });
      if (tags.indexOf(word) >= 0) f = fig;
    });
    if (!f && word) figs.forEach(function (fig) {
      var h = fig.querySelector(".sub, .ty-h, figcaption > span");
      if (!f && h && h.textContent.trim().indexOf(word) === 0) f = fig;
    });
    // A small option picture labelled by its code (".c", e.g. Top 1B and 1C drawn inside the question; Dec 30 fix).
    if (!f) figs.forEach(function (fig) {
      var c = fig.querySelector(":scope > .c"), t = c && c.textContent.trim();
      if (!f && t && ((word && t.indexOf(word) === 0) || t.indexOf(short) === 0)) f = fig;
    });
    return f;
  }
  // Mockups drawn in HTML carry CSS scoped to their section's id: copy those rules for the deck's copy.
  var scoped = {};
  function scope(id) {
    if (scoped[id]) return; scoped[id] = 1;
    var out = [], re = new RegExp("(?:section|\\.review)?#" + id + "(?![\\w-])", "g");
    [].forEach.call(document.styleSheets, function (sh) {
      var rules; try { rules = sh.cssRules; } catch (e) { return; }
      [].forEach.call(rules || [], function walk(r) {
        if (r.selectorText && re.test(r.selectorText)) { re.lastIndex = 0; out.push(r.cssText.replace(re, '[data-dk-sec="' + id + '"]')); }
        else if (r.cssRules && r.media) { var inner = []; [].forEach.call(r.cssRules, function (x) { if (x.selectorText && re.test(x.selectorText)) { re.lastIndex = 0; inner.push(x.cssText.replace(re, '[data-dk-sec="' + id + '"]')); } }); if (inner.length) out.push("@media " + r.media.mediaText + "{" + inner.join("") + "}"); }
        re.lastIndex = 0;
      });
    });
    if (out.length) { var st = document.createElement("style"); st.textContent = out.join("\n"); document.head.appendChild(st); }
  }
  function shot(fig, code, word) {
    if (!fig) return null;
    var sec = fig.closest("section"), w = el("div", "dk-shot");
    var frame = fig.querySelector(".frame") || fig;
    var img = frame.querySelector(":scope > img.img-after, :scope > img");
    if (img && !frame.querySelector(":scope > div:not(.fit)")) {
      var i = img.cloneNode(true); i.removeAttribute("hidden"); i.loading = "lazy"; w.appendChild(i);
      fig.querySelectorAll(".mark").forEach(function (m) {
        var c = m.getAttribute("data-code") || "", t = (m.querySelector(".tag") || {}).textContent || "";
        if (code && c.indexOf(code) !== 0 && t.trim() !== word) return;
        var o = el("span", "dk-mark"); o.setAttribute("style", m.getAttribute("style") || ""); w.appendChild(o);
      });
    } else {
      // A mockup drawn in HTML: borrow the real one while its decision is on screen (its own script keeps working),
      // and put it back in its section afterwards. Its section's CSS is copied for the deck (scope()).
      scope(sec.id);
      var holder = el("div", "dk-live shot " + sec.className); holder.setAttribute("data-dk-sec", sec.id);
      w.appendChild(holder); w.classList.add("is-live"); w._frame = frame; w._holder = holder; w._word = word;
    }
    var cap = fig.querySelector("figcaption > span"); if (cap) w.title = cap.textContent;
    return w;
  }
  var borrowed = [];
  function giveBack() { borrowed.forEach(function (b) { if (b.ph.parentNode) b.ph.parentNode.replaceChild(b.frame, b.ph); b.frame.style.zoom = ""; b.frame.querySelectorAll(".dk-hide").forEach(function (m) { m.classList.remove("dk-hide"); }); }); borrowed = []; }
  function borrow(root) {
    giveBack();
    root.querySelectorAll(".dk-shot.is-live").forEach(function (w) {
      var f = w._frame; if (!f || !f.parentNode || borrowed.some(function (b) { return b.frame === f; })) return;
      var ph = document.createComment("in the decision deck"); f.parentNode.replaceChild(ph, f);
      w._holder.appendChild(f); borrowed.push({ frame: f, ph: ph });
      f.querySelectorAll(".mark").forEach(function (m) { var t = ((m.querySelector(".tag") || {}).textContent || "").trim(); if (t !== w._word) m.classList.add("dk-hide"); });
    });
  }
  var refitting = false;
  function fit(root) {
    borrow(root);
    // The mockups size themselves to their frame on resize: tell them the frame moved.
    if (!refitting) { refitting = true; requestAnimationFrame(function () { dispatchEvent(new Event("resize")); refitting = false; }); }
  }
  function build() {
    var main = document.querySelector("main"); if (!main) return;
    var asks = [].slice.call(document.querySelectorAll(".ask[id]")).filter(function (a) { return a._st && a._st.s === "need"; });
    var order = [].slice.call(document.querySelectorAll("section.review")); // the panel has already put needs-you sections first
    asks.sort(function (a, b) { return order.indexOf(a.closest("section")) - order.indexOf(b.closest("section")) || 0; });
    var done = document.querySelectorAll(".ask[id]").length - asks.length;

    var box = el("section", "dk"); box.id = "decide"; box.setAttribute("aria-label", "Decisions that need you, one at a time");
    var bar = el("div", "dk-bar"), prev = el("button", "dk-prev", "Back"), count = el("span", "dk-count"), next = el("button", "dk-next", "Next");
    prev.type = next.type = "button"; bar.append(prev, count, next);
    var stage = el("div", "dk-stage"); box.append(bar, stage);
    var foot = el("p", "dk-foot", done + " already decided: they're in the sections below.");
    box.append(foot);
    var anchor = document.querySelector("nav.rv-status");
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor); else main.insertBefore(box, main.firstChild);

    var slides = asks.map(function (ask, idx) {
      var sec = ask.closest("section"), code = ask._code || ask.id, short = ask.id.toUpperCase();
      var p = ask.querySelector(".ask-body p"), txt = p ? p.textContent : "";
      var btns = [].slice.call(ask.querySelectorAll(".pick-opt"));
      var opts = btns.map(function (b) { return { name: b.firstChild.nodeValue, btn: b, ask: ask, mine: !!b.querySelector(".mine") }; });
      var yn = opts.length === 2 && opts[0].name === "Yes";
      var why = (txt.match(/My pick is\s+[A-Z][a-z]+ \d+[A-Z]?\s*[:,.]\s*(.+)$/) || [])[1] || "";
      var esc = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); };
      var body = txt.replace(/My pick is[\s\S]*$/, "");
      var q = yn ? clean(body) : clean(body.split(new RegExp(esc(code) + "[A-D]\\b"))[0]);
      if (!yn && q.length < 8) q = clean((sec.querySelector("h2") || {}).textContent || "") + ": which one?";

      var s = el("article", "dk-slide"); s.hidden = idx !== 0;
      var head = el("div", "dk-head");
      var where = el("a", "dk-where", (sec.querySelector("h2") || {}).textContent || ""); where.href = "#" + ask.id;
      head.append(el("span", "dk-code", code), where);
      var qrow = el("div", "dk-qrow"); qrow.append(el("p", "dk-q", q)); s.append(head, qrow);

      if (yn) {
        var fig = figureFor(sec, short, code), sh = shot(fig, short, code);
        if (sh) { var one = el("div", "dk-one"); one.append(sh); s.append(one); }
        var row = el("div", "dk-yn");
        opts.forEach(function (o) {
          var b = el("button", "dk-pick", o.name + (o.mine ? " · my pick" : "")); b.type = "button";
          b.addEventListener("click", function () { s._chosen = o; if (!on(o)) live(o).click(); sync(); });
          o.mirror = b; row.append(b);
        });
        s.append(row);
      } else {
        var side = el("div", "dk-side");
        opts.forEach(function (o) {
          var letter = o.name.slice(-1), seg = "";
          var m = body.match(new RegExp(esc(o.name) + "\\b\\s*([\\s\\S]*?)(?=" + esc(code) + "[A-D]\\b|$)"));
          if (m) seg = m[1];
          var info = split(seg || "");
          var col = el("div", "dk-opt");
          var top = el("div", "dk-otop");
          var c = el("span", "dk-ocode", o.name); if (o.mine) c.append(el("span", "dk-mine", "my pick"));
          top.append(c);
          if (info.label) top.append(el("b", "dk-olabel", info.label));
          if (info.line && info.line !== "undefined") top.append(el("span", "dk-oline", info.line));
          col.append(top);
          // Owner, Dec 28: "allow me to choose by pressing the card at the top (do not force me to scroll all the way to the bottom)".
          // The option's top card picks it, and the Pick button sits right under it, above the picture.
          top.setAttribute("role", "button"); top.tabIndex = 0; top.title = "Pick " + o.name;
          var pickIt = function () { s._chosen = o; if (!on(o)) live(o).click(); sync(); }; // a tap on the chosen card keeps it chosen (Dec 30 fix)
          // Fix Dec 28: the whole option card picks (a tap on its picture used to do nothing).
          col.addEventListener("click", function (e) { if (e.target.closest("a, textarea, input, select")) return; pickIt(); });
          top.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pickIt(); } });
          // Owner, Dec 28: "remove the button": the card itself picks.
          o.mirror = top; o.col = col;
          var ui = window.REVIEW_UI && window.REVIEW_UI[short + letter];
          var sh2 = ui ? (function () { var u = el("div", "dk-ui"); u.innerHTML = ui(); return u; })() : shot(figureFor(sec, short + letter, o.name), short + letter, o.name);
          if (sh2) col.append(sh2);
          side.append(col);
        });
        if (!side.querySelector(".dk-shot, .dk-ui")) {
          // No picture per option: show the decision's own picture once, above the options.
          var shared = shot(figureFor(sec, short, code), short, code);
          if (shared) { var one2 = el("div", "dk-one"); one2.append(shared); s.append(one2); }
        }
        s.append(side);
        if (opts.length > 1) { var pk = el("p", "dk-peek", "Swipe for the next option ›"); s.append(pk);
          side.addEventListener("scroll", function () { pk.style.opacity = side.scrollLeft > 20 ? "0" : "1"; }, { passive: true }); }
      }
      // Why my pick, and a note, under the options
      var fb = el("div", "dk-fb");
      if (why) {
        var wb = el("button", "dk-link", "Why my pick?"); wb.type = "button";
        var wf = el("div", "dk-fold"), wi = el("div", null, why); wf.append(wi);
        wb.addEventListener("click", function () { wf.classList.toggle("open"); });
        fb.append(wb);
      }
      var nb = el("button", "dk-link", "Add a note"); nb.type = "button";
      var nf = el("div", "dk-fold"), ni = el("div"), ta = el("textarea"); ta.placeholder = "Your note on " + code; ni.append(ta); nf.append(ni);
      var orig = ask.querySelector("textarea"); if (orig) ta.value = orig.value;
      ta.addEventListener("input", function () { var o2 = ask.querySelector("textarea"); if (o2) { o2.value = ta.value; o2.dispatchEvent(new Event("input", { bubbles: true })); } if (box._sync) box._sync(); });
      nb.addEventListener("click", function () { nf.classList.toggle("open"); if (nf.classList.contains("open")) setTimeout(function () { ta.focus(); }, 200); });
      // Owner, Dec 28: "there should be a submt button before auto advancng to the next decision".
      var sub = el("button", "dk-submit", "Submit"); sub.type = "button"; sub.disabled = true; s._sub = sub;
      sub.addEventListener("click", function () { submit(s); });
      // Owner, Dec 28: "submit button should be above the cards to the right of the queston".
      qrow.append(sub);
      fb.append(nb); s.append(fb); if (why) s.append(wf); s.append(nf);
      s._opts = opts;
      stage.append(s);
      return s;
    });

    var i = 0, n = slides.length;
    function answered(s) { return !!s._chosen || s._opts.some(on) || !!(s.querySelector(".dk-fold textarea") || {}).value; }
    function submit(s) {
      if (s._chosen && !on(s._chosen)) live(s._chosen).click(); // the card he tapped is the pick, whatever the panel shows (Dec 30 fix)
      var send = document.querySelector(".sendbar .send-btn");
      s._sub.disabled = true; s._sub.textContent = "Sending…";
      if (send && !send.disabled) send.click();
      var tries = 0;
      (function wait() {
        var txt = send ? send.textContent : "Sent";
        if (txt === "Sent" || txt === "Send all" && !send.disabled && tries > 0 || tries > 40) {
          var ok = txt === "Sent";
          s._sub.textContent = ok ? "Sent ✓" : "Kept · press Send all";
          s.classList.add("dk-sent");
          setTimeout(function () { s._sub.textContent = ok ? "Sent ✓" : "Submit"; s._sub.disabled = !ok ? false : true; if (ok) advance(); }, ok ? 650 : 1600);
          return;
        }
        tries++; setTimeout(wait, 120);
      })();
    }
    box._sync = function () { sync(); };
    if ("IntersectionObserver" in window) new IntersectionObserver(function (es) { document.body.classList.toggle("dk-on", es[0].isIntersecting); }, { rootMargin: "-30% 0px -30% 0px" }).observe(box);
    function sync() {
      slides.forEach(function (s) { s._opts.forEach(function (o) { var p = on(o); o.mirror.setAttribute("aria-pressed", p ? "true" : "false"); if (o.col) o.col.classList.toggle("dk-chosen", p); }); if (s._sub && s._sub.textContent !== "Sending…") { var a = answered(s); s._sub.disabled = !a; if (a && s._sub.textContent === "Sent ✓" && !s._isSent) s._sub.textContent = "Submit"; } });
    }
    // Changing decisions glides (owner, Dec 30: "after hitting submit, the transition between cards is very jumpy"):
    // the deck keeps its height, the old card slides out under a still copy (its live mockups go back to their section at once),
    // the new one slides in, then the height eases to the new card's.
    var calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches, glideT = null, ghost = null;
    function glide(oldS, newS, dir, h0) {
      clearTimeout(glideT); if (ghost) { ghost.remove(); ghost = null; }
      if (calm || !oldS || oldS === newS || !h0) { newS.classList.remove("in", "in-back"); void newS.offsetWidth; newS.classList.add(dir < 0 ? "in-back" : "in"); return; }
      ghost = oldS.cloneNode(true); ghost.hidden = false; ghost.removeAttribute("id"); ghost.classList.remove("in", "in-back"); ghost.classList.add("dk-ghost", dir < 0 ? "out-back" : "out"); ghost.setAttribute("aria-hidden", "true"); ghost.inert = true;
      stage.style.height = h0 + "px"; stage.classList.add("dk-gliding"); stage.appendChild(ghost);
      newS.classList.remove("in", "in-back"); void newS.offsetWidth; newS.classList.add(dir < 0 ? "in-back" : "in");
      requestAnimationFrame(function () { requestAnimationFrame(function () { stage.style.height = newS.offsetHeight + "px"; }); });
      glideT = setTimeout(function () { if (ghost) { ghost.remove(); ghost = null; } stage.style.height = ""; stage.classList.remove("dk-gliding"); }, 320);
    }
    function show(k) {
      if (!n) { count.textContent = "Nothing needs you"; prev.disabled = next.disabled = true; return; }
      var oldS = slides[i], from = i, h0 = stage.offsetHeight;
      slides[i].hidden = true; i = Math.max(0, Math.min(n - 1, k)); slides[i].hidden = false;
      glide(oldS, slides[i], i < from ? -1 : 1, h0);
      prev.disabled = i === 0; next.disabled = i === n - 1; fit(slides[i]);
      var sd = slides[i].querySelector(".dk-side"), pk = slides[i].querySelector(".dk-peek");
      if (sd && pk) pk.hidden = sd.scrollWidth <= sd.clientWidth + 4;
      count.textContent = (i + 1) + " of " + n + " need you";
    }
    var t = null;
    function advance() { clearTimeout(t); t = setTimeout(function () { if (i < n - 1) { show(i + 1); if (box.getBoundingClientRect().top < 0) box.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" }); } }, 300); }
    prev.addEventListener("click", function () { show(i - 1); });
    next.addEventListener("click", function () { show(i + 1); });
    box.addEventListener("keydown", function (e) { if (e.target.tagName === "TEXTAREA") return; if (e.key === "ArrowRight") show(i + 1); if (e.key === "ArrowLeft") show(i - 1); });
    sync(); show(0);
    document.addEventListener("click", function (e) { if (e.target.closest(".pick-opt")) setTimeout(sync, 0); });
  }

  // Review 3: each section's notes (what changed, where it's built, the tablet picture) fold behind "More about this".
  function foldNotes() {
    document.querySelectorAll("section.review").forEach(function (sec) {
      var parts = [].slice.call(sec.querySelectorAll(":scope > header .meta, :scope > ul.changes"))
        .filter(function (x) { return !x.querySelector(".ask, figure"); }); // pictures never fold away (owner, Dec 30: "I don't want to have to click down into the abyss to be able to make an informed decision")
      if (!parts.length) return;
      var d = el("details", "more-about"), sm = el("summary", null, "More about this"); d.append(sm);
      var head = sec.querySelector(":scope > header"); (head || sec.firstChild).after(d);
      parts.forEach(function (x) { d.append(x); });
    });
  }

  // HTML mockups are drawn by their own scripts: wait a moment so the copies show them drawn.
  function go() { foldNotes(); setTimeout(build, 400); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(go, 0); });
  else setTimeout(go, 0);
})();
