(function () {
  // Owner, Dec 6: every mockup has a one-word name, each decision a number, lettered options, and the full code on every
  // option ("Fullscreen 2A"), never a nested code. The page's ids keep the old short codes, so every link still works.
  var WORDS = { "questions": "Ask", "editor-full-screen": "Fullscreen", "drag-subboard": "Subboard", "welcome-kind": "Welcome",
    "inventory-car": "Inventory", "missed-penalty": "Penalty", "celebration-sound": "Fanfare", "calendar-upgrades": "Holds",
    "calendar-marks": "Marks", "portrait-tips": "Portrait", "editor-pills": "Pills", "boards-gear": "Gear", "meditation-timer": "Timer",
    "steps-any": "Anyone", "import-archive": "Archive", "prep-lists": "Prep", "settings-nov26": "Settings", "tour-back": "Walkthrough",
    "sleep-faces": "Sleep", "xp-totals": "Totals", "journal-see-all": "Journal", "insights-nov21": "Insights", "anti-habits": "Streaks",
    "leaf-why": "Leaf", "board-title": "Rename", "walkthrough-intro": "Greeting", "language-window": "Language", "subquests": "Subquests",
    "calendar-icons": "Icons" };
  var LABEL = {}, PREFIX_WORD = {};
  document.querySelectorAll("section.review").forEach(function (sec) {
    var word = sec.getAttribute("data-word") || WORDS[sec.id];
    if (!word) return;
    var n = 0, asks = [].slice.call(sec.querySelectorAll(".ask[id]"));
    var ids = asks.map(function (a) { return a.id.toUpperCase(); });
    var prefixes = {}; ids.forEach(function (i) { prefixes[i.split("-")[0]] = 1; });
    // Keep the numbers already used when they can't collide; otherwise number the decisions in page order.
    var keep = Object.keys(prefixes).length === 1 && ids.every(function (i) { return /^[A-Z]{2,3}-\d+$/.test(i); });
    asks.forEach(function (a) {
      var old = a.id.toUpperCase();
      if (LABEL[old]) return;
      LABEL[old] = word + " " + (keep ? old.split("-")[1] : ++n);
      var pre = old.split("-")[0];
      PREFIX_WORD[pre] = PREFIX_WORD[pre] || {};
      PREFIX_WORD[pre][sec.id] = word;
    });
  });
  function mapCode(tok) {
    if (LABEL[tok]) return LABEL[tok];
    var base = tok.slice(0, -1), letter = tok.slice(-1);
    if (/[A-Z]/.test(letter) && LABEL[base]) return LABEL[base] + letter;
    return null;
  }
  var TOKEN = /\b([A-Z]{2,3}-\d+[A-Z]?)\b/g;
  function relabelText(root) {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [], t;
    // TOKEN is global, so test() carries lastIndex from one text node to the next: reset it for each node.
    while ((t = walker.nextNode())) { TOKEN.lastIndex = 0; if (TOKEN.test(t.nodeValue)) nodes.push(t); }
    TOKEN.lastIndex = 0;
    nodes.forEach(function (node) { node.nodeValue = node.nodeValue.replace(TOKEN, function (m) { return mapCode(m) || m; }); });
  }
  function letterOptions(ask) {
    // "A the matrix's axes (my pick), or B the flame" -> "Pills 1A the matrix's axes (my pick), or Pills 1B the flame"
    var p = ask.querySelector(".ask-body p"); if (!p || p.querySelector("b")) return;
    var label = LABEL[ask.id.toUpperCase()]; if (!label) return;
    var re = /(^|[:?.,;]\s+|\bor\s+)([A-D])(\s+)(?=\S)/g, letters = [], m, txt = p.textContent;
    while ((m = re.exec(txt))) if (letters.indexOf(m[2]) < 0) letters.push(m[2]);
    if (letters[0] !== "A" || letters[1] !== "B") return;
    var walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT), t, list = [];
    while ((t = walker.nextNode())) list.push(t);
    list.forEach(function (node) {
      node.nodeValue = node.nodeValue.replace(re, function (all, lead, l, sp) { return lead + label + l + sp; })
        .replace(/My pick is ([A-D])\b/, function (all, l) { return "My pick is " + label + l; });
    });
  }
  function relabelAccepts() {
    document.querySelectorAll("section.review").forEach(function (sec) {
      var word = sec.getAttribute("data-word") || WORDS[sec.id]; if (!word) return;
      sec.querySelectorAll(".accept b").forEach(function (b) {
        // "WI, WB and WR OK", "PR and CB OK", "FL HQ EQ OK", "MP OK" -> "Leaf: OK"
        b.textContent = b.textContent.replace(/^(?:[A-Z]{2,3}(?:,\s*|\s+and\s+|\s+))*[A-Z]{2,3}:?\s+OK$/, word + ": OK");
      });
    });
  }
  document.querySelectorAll(".ask[id]").forEach(letterOptions);
  relabelText(document.querySelector("main") || document.body);
  relabelAccepts();

  // Owner, Dec 24: "I don't know which have been picked and which need to be picked." Every decision shows its state
  // in words at its top (Needs your pick, You picked …, My pick built without your OK, Done), the box at the top lists
  // what needs him, and sections that need him come first. A page can correct a state with window.REVIEW_STATUS
  // ({ askId: [state, words] }, state need | note | picked | mine | done) and say where a section is with
  // window.REVIEW_WHERE ({ sectionId: "live" | "branch" | "none" }); otherwise the state is read from the .st badge,
  // and anything he has sent from the page counts as answered at once.
  var CODE = /^[A-Z][a-z]+ \d+[A-Z]?$/;
  var OV = window.REVIEW_STATUS || {}, WHERE = window.REVIEW_WHERE || {};
  var state = { picks: {}, notes: {}, sent: {} }, ID_OF = {};
  var db = null, timer = null;
  var bar = document.querySelector(".sendbar");
  var LS = "tq-review-draft";
  try { var s0 = JSON.parse(localStorage.getItem(LS) || "null"); if (s0) state = Object.assign(state, s0); } catch (e) {}

  function where(ask) {
    var sec = ask.closest("section"), w = sec && WHERE[sec.id];
    if (w) return w;
    return sec && sec.querySelector(".st-built, .st-picked") ? "branch" : "none";
  }
  var WHERE_WORDS = { live: "live", branch: "built, not live yet", none: "not built yet", owed: "being moved onto the new check-in buttons, then live" };
  function day(iso) { try { return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }); } catch (e) { return ""; } }

  function statusOf(ask) {
    var code = ask._code, sent = state.sent[code], ov = OV[ask.id], r;
    if (ov) r = { s: ov[0], text: ov[1] };
    else {
      var st = ask.querySelector(".st"), t = st ? st.textContent.trim() : "", m;
      if (!st || /st-q/.test(st.className) || /^not built( yet| \(question\))/i.test(t)) r = { s: "need" };
      else if (/^(done|answered|redrawn)|see [A-Z][a-z]+ \d+/i.test(t)) r = { s: "done", text: t.replace(/^Your note · built, see/, "Redrawn as") };
      else if (/^(built|your note · built)$/i.test(t)) r = where(ask) === "live" ? { s: "picked", text: "Built from your note · live" } : { s: "need", ok: true, text: "Built · needs your OK" };
      else if ((m = t.match(/^You picked\s+(?:[A-Z][a-z]+ \d+)?([A-D])\b/))) r = { s: "picked", text: "You picked " + code + m[1] };
      else if (/^(you said ok|ok\b|decided)/i.test(t)) r = { s: "picked", text: /^decided/i.test(t) ? "Decided with you" : "You said OK" };
      else r = { s: "picked", text: t };
      if (r.s === "picked" && !/live|built/.test(r.text)) r.text += " · " + WHERE_WORDS[where(ask)];
    }
    if (r.s === "need" && sent && (sent.pick || sent.note)) {
      r = { s: "picked", text: "You sent " + (sent.pick || "a note") + (sent.pick && sent.note ? " and a note" : "") + " · " + day(sent.at) };
    }
    if (r.s === "need") {
      var o = options(ask, code), real = o.opts.length > 1 && o.opts[0] !== "Yes";
      if (!real) r.yn = true;
      if (!r.text) r.text = real ? "Needs your pick" : "Yes or no?";
      if (state.picks[code] || state.notes[code]) r.text = (state.picks[code] ? "Picked " + state.picks[code] : "Note written") + " · press Send all";
    }
    r.golive = r.s === "picked" && /not live/.test(r.text);
    return r;
  }

  function chipFor(ask) {
    var r = ask._st = statusOf(ask), c = ask._chip;
    if (!c) {
      c = ask._chip = document.createElement("div"); c.className = "rv-state";
      var body = ask.querySelector(".ask-body"); if (!body) return r;
      body.insertBefore(c, body.firstChild); ask.classList.add("has-rv");
    }
    c.setAttribute("data-s", r.yn ? "yn" : r.s); c.textContent = r.text;
    ask.setAttribute("data-s", r.yn ? "yn" : r.s);
    ask.classList.toggle("ask-yn", !!r.yn);
    return r;
  }

  function sectionsOf() { return [].slice.call(document.querySelectorAll("section.review")).filter(function (s) { return s.querySelector(".ask[id]"); }); }
  function secTitle(sec) { var h = sec.querySelector("h2"); return h ? h.textContent.trim() : sec.id; }
  function secRank(sec) {
    var asks = [].slice.call(sec.querySelectorAll(".ask[id]")), st = asks.map(function (a) { return a._st || {}; });
    if (st.some(function (r) { return r.s === "need" && !r.ok && !r.yn; })) return 0;
    if (st.some(function (r) { return r.s === "need" || r.s === "mine" || r.golive; })) return 1;
    return 2;
  }

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function chipLink(ask) {
    // A yes/no question is named by its own words, not a code (owner, Dec 24).
    var yn = ask._st.yn, p = ask.querySelector(".ask-body > p:not(.rv-state)"), words = p ? p.textContent.trim() : ask._code;
    if (yn && words.length > 60) words = words.slice(0, 58).replace(/\s+\S*$/, "") + "…";
    var a = el("a", "rv-chip" + (yn ? " rv-chip-sec" : ""), yn ? words : ask._code); a.href = "#" + ask.id; a.setAttribute("data-s", yn ? "yn" : ask._st.s); return a;
  }

  var ONLY = "tq-review-only";
  function applyOnly(on) {
    sectionsOf().forEach(function (sec) { sec.classList.toggle("rv-hidden", on && sec._rank === 2); });
  }

  function statusBox() {
    var secs = sectionsOf(), box = document.querySelector(".rv-status");
    if (!box) {
      box = el("nav", "rv-status"); box.setAttribute("aria-label", "What needs you");
      var old = document.querySelector("nav.index"), anchor = document.querySelector(".card.summary");
      if (old) { old.dataset.sorted = "1"; old.parentNode.replaceChild(box, old); }
      else if (anchor) anchor.parentNode.insertBefore(box, anchor.nextSibling);
      else if (secs[0]) secs[0].parentNode.insertBefore(box, secs[0]);
    }
    box.innerHTML = "";
    var need = [], yn = [], mine = [], golive = [], note = [], picked = [], done = [];
    secs.forEach(function (sec) {
      var asks = [].slice.call(sec.querySelectorAll(".ask[id]")).filter(function (a) { return a._st; });
      var n = asks.filter(function (a) { return a._st.s === "need" && !a._st.ok && !a._st.yn; });
      asks.forEach(function (a) { if (a._st.s === "need" && a._st.yn) yn.push(a); });
      if (n.length) need.push([sec, n]);
      if (asks.some(function (a) { return a._st.s === "need" && a._st.ok; })) { golive.push(sec); return void asks.forEach(function (a) { var g = ({ mine: mine, note: note, done: done, picked: picked })[a._st.s]; if (g) g.push(a); }); }
      asks.forEach(function (a) { ({ mine: mine, note: note, done: done, picked: picked })[a._st.s] && ({ mine: mine, note: note, done: done, picked: picked })[a._st.s].push(a); });
      if (!n.length && asks.some(function (a) { return a._st.golive; })) golive.push(sec);
    });
    var count = need.reduce(function (t, x) { return t + x[1].length; }, 0);
    var head = el("div", "rv-head");
    var h = el("h3", null, count ? "Needs your pick" : "Nothing needs your pick");
    if (count) h.appendChild(el("span", "rv-count", String(count)));
    head.appendChild(h);
    var sw = el("button", "rv-switch"); sw.type = "button"; sw.setAttribute("role", "switch");
    var on = false; try { on = localStorage.getItem(ONLY) === "1"; } catch (e) {}
    sw.setAttribute("aria-checked", on ? "true" : "false");
    sw.appendChild(el("span", "rv-knob")); sw.appendChild(el("span", "rv-sw-label", "Only what needs me"));
    sw.addEventListener("click", function () {
      var v = sw.getAttribute("aria-checked") !== "true"; sw.setAttribute("aria-checked", v ? "true" : "false");
      try { localStorage.setItem(ONLY, v ? "1" : "0"); } catch (e) {}
      applyOnly(v);
    });
    head.appendChild(sw);
    box.appendChild(head);
    var legend = el("p", "rv-legend");
    [["need", "Needs you"], ["picked", "You picked"], ["mine", "My pick, no OK yet"], ["done", "Done"]].forEach(function (x) { var s = el("span", "rv-chip", x[1]); s.setAttribute("data-s", x[0]); legend.appendChild(s); });
    box.appendChild(legend);
    if (need.length) {
      var ul = el("ul", "rv-list");
      need.forEach(function (x) {
        var li = el("li"), a = el("a", "rv-title", secTitle(x[0])); a.href = "#" + x[0].id; li.appendChild(a);
        var ch = el("span", "rv-chips"); x[1].forEach(function (ask) { ch.appendChild(chipLink(ask)); }); li.appendChild(ch);
        ul.appendChild(li);
      });
      box.appendChild(ul);
    }
    function group(title, items, open) {
      if (!items.length) return;
      var d = el("details", "rv-group"); if (open) d.open = true;
      d.appendChild(el("summary", null, title + " (" + items.length + ")"));
      var ch = el("div", "rv-chips");
      items.forEach(function (it) {
        if (it.tagName === "SECTION") { var a = el("a", "rv-chip rv-chip-sec", secTitle(it)); a.href = "#" + it.id; a.setAttribute("data-s", "picked"); ch.appendChild(a); }
        else ch.appendChild(chipLink(it));
      });
      d.appendChild(ch); box.appendChild(d);
    }
    group("Yes or no", yn, true);
    group("My picks, built without your OK", mine, true);
    group("Built, waiting on your OK to go live", golive, true);
    group("Your notes I still owe an answer", note, false);
    group("You picked", picked, false);
    group("Done", done, false);
    applyOnly(on);
  }

  function orderSections() {
    var secs = sectionsOf(); if (!secs.length) return;
    secs.forEach(function (s) { s._rank = secRank(s); var b = s.querySelector(".rv-sec"); if (!b) { b = el("p", "rv-sec"); var h2 = s.querySelector("h2"); if (h2) h2.parentNode.insertBefore(b, h2.nextSibling); } 
      var asks = [].slice.call(s.querySelectorAll(".ask[id]")), n = asks.filter(function (a) { return a._st && a._st.s === "need" && !a._st.ok && !a._st.yn; }).length;
      b.setAttribute("data-s", n ? "need" : s._rank === 1 ? "mine" : "done");
      b.textContent = n ? (n === 1 ? "1 decision needs your pick" : n + " decisions need your pick") : s._rank === 1 ? "Built · waiting on your OK to go live" : "All answered";
    });
    if (document.body.dataset.rvOrdered) return; document.body.dataset.rvOrdered = "1";
    var parent = secs[0].parentNode, same = secs.filter(function (s) { return s.parentNode === parent; });
    var marker = document.createComment("sections"); parent.insertBefore(marker, same[0]);
    [0, 1, 2].forEach(function (rank) { same.forEach(function (s) { if (s._rank === rank) parent.insertBefore(s, marker); }); });
  }

  function refreshStatus() {
    document.querySelectorAll(".ask[id]").forEach(function (a) { if (a._code) chipFor(a); });
    orderSections(); statusBox();
  }

  function sectionTitle(el) { var sec = el.closest("section"); var h = sec && sec.querySelector("h2"); return h ? h.textContent.trim() : ""; }

  function options(ask, code) {
    var opts = [], mine = null;
    ask.querySelectorAll(".ask-body p b").forEach(function (b) {
      var t = b.textContent.trim();
      if (CODE.test(t) && t !== code && t.indexOf(code) === 0 && opts.indexOf(t) < 0) opts.push(t);
    });
    var txt = ask.querySelector(".ask-body p") ? ask.querySelector(".ask-body p").textContent : "";
    var m = txt.match(/My pick is\s+([A-Z][a-z]+ \d+[A-Z]?)/);
    if (m) mine = m[1];
    if (!opts.length) {
      // Plain letter options, already given their full codes above: "Pills 1A the matrix's axes (my pick), or Pills 1B the flame."
      var esc = code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), re = new RegExp(esc + "([A-D])\\b", "g"), mm;
      while ((mm = re.exec(txt))) if (opts.indexOf(code + mm[1]) < 0) opts.push(code + mm[1]);
      if (opts.length < 2) opts = [];
      var pm = txt.match(new RegExp(esc + "([A-D])[^,;]*?\\(my pick\\)"));
      if (pm) mine = code + pm[1];
    }
    if (!opts.length) opts = ["Yes", "No"]; // a yes/no question (owner, Dec 24: no option codes on these); anything else goes in the note
    return { opts: opts, mine: mine };
  }

  function build(ask, force) {
    var code = ask._code;
    var body = ask.querySelector(".ask-body");
    if (!body || body.querySelector(".pick")) return;
    var r = chipFor(ask);
    if (r.s !== "need" && !force) {
      // Answered: the answer shows in words at the top; the pick buttons stay folded away until he wants to change it.
      if (r.s !== "done" && !body.querySelector(".rv-change")) {
        var cb = el("button", "rv-change", r.s === "mine" ? "Pick another" : "Change my answer"); cb.type = "button";
        cb.addEventListener("click", function () { cb.remove(); build(ask, true); window.dispatchEvent(new Event("resize")); });
        body.appendChild(cb);
      }
      return;
    }
    var o = options(ask, code);
    var wrap = document.createElement("div"); wrap.className = "pick";
    var row = document.createElement("div"); row.className = "pick-row"; row.setAttribute("role", "group"); row.setAttribute("aria-label", "Your answer to " + code);
    o.opts.forEach(function (opt) {
      var b = document.createElement("button"); b.type = "button"; b.className = "pick-opt"; b.textContent = opt;
      b.setAttribute("aria-pressed", state.picks[code] === opt ? "true" : "false");
      if (o.mine === opt) { var s = document.createElement("span"); s.className = "mine"; s.textContent = "my pick"; b.appendChild(s); }
      b.addEventListener("click", function () {
        state.picks[code] = state.picks[code] === opt ? undefined : opt; // tapping a picked one again clears it
        if (!state.picks[code]) delete state.picks[code];
        row.querySelectorAll(".pick-opt").forEach(function (x) { x.setAttribute("aria-pressed", x.firstChild.nodeValue === state.picks[code] ? "true" : "false"); });
        changed();
      });
      row.appendChild(b);
    });
    var nb = document.createElement("button"); nb.type = "button"; nb.className = "pick-note-btn";
    nb.textContent = state.notes[code] ? "Your note" : "Add a note";
    row.appendChild(nb);
    var sent = document.createElement("span"); sent.className = "pick-sent"; row.appendChild(sent);
    var nw = document.createElement("div"); nw.className = "pick-note" + (state.notes[code] ? " open" : "");
    var inner = document.createElement("div");
    var ta = document.createElement("textarea"); ta.placeholder = "Your note on " + code; ta.value = state.notes[code] || ""; ta.setAttribute("aria-label", "Your note on " + code);
    ta.addEventListener("input", function () { if (ta.value.trim()) state.notes[code] = ta.value; else delete state.notes[code]; changed(); });
    inner.appendChild(ta); nw.appendChild(inner);
    nb.addEventListener("click", function () { var open = nw.classList.toggle("open"); nb.textContent = open ? "Your note" : (state.notes[code] ? "Your note" : "Add a note"); if (open) setTimeout(function () { ta.focus(); }, 60); });
    wrap.appendChild(row); wrap.appendChild(nw);
    body.appendChild(wrap);
    ask._sent = sent;
  }

  function items() {
    var codes = {};
    Object.keys(state.picks).forEach(function (c) { codes[c] = 1; });
    Object.keys(state.notes).forEach(function (c) { codes[c] = 1; });
    return Object.keys(codes).map(function (c) {
      var id = ID_OF[c] || c.toLowerCase(), el = document.getElementById(id);
      return { code: c, was: id.toUpperCase(), pick: state.picks[c] || null, note: state.notes[c] || null, section: el ? sectionTitle(el) : "" };
    });
  }
  function unsent() { return items().filter(function (it) { var s = state.sent[it.code]; return !s || s.pick !== it.pick || s.note !== it.note; }); }

  function render() {
    var all = items(), fresh = unsent();
    var picks = fresh.filter(function (i) { return i.pick; }).length, notes = fresh.filter(function (i) { return i.note; }).length;
    var show = all.length > 0;
    bar.hidden = !show; document.body.classList.toggle("has-sendbar", show);
    requestAnimationFrame(function () { bar.classList.toggle("up", show); });
    var cnt = bar.querySelector(".count"), btn = bar.querySelector(".send-btn");
    if (fresh.length) {
      cnt.textContent = picks + (picks === 1 ? " pick" : " picks") + (notes ? " · " + notes + (notes === 1 ? " note" : " notes") : "") + " ready to send";
      btn.disabled = false; btn.textContent = "Send all";
    } else {
      cnt.textContent = "All sent. The next Claude session on the app picks them up.";
      btn.disabled = true; btn.textContent = "Sent";
    }
    document.querySelectorAll(".ask[id]").forEach(function (a) {
      if (!a._sent) return;
      var c = a._code, s = state.sent[c];
      a._sent.textContent = s && s.pick === (state.picks[c] || null) && s.note === (state.notes[c] || null) ? "Sent" : "";
    });
    refreshStatus();
  }

  function flashSaved() { var s = bar.querySelector(".saved"); s.classList.add("on"); clearTimeout(s._t); s._t = setTimeout(function () { s.classList.remove("on"); }, 1400); }

  function changed() {
    state.at = new Date().toISOString();
    try { localStorage.setItem(LS, JSON.stringify(state)); } catch (e) {}
    render();
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (db) db.doc("drafts/current").set({ picks: state.picks, notes: state.notes, sent: state.sent, at: state.at }).then(flashSaved, function () {});
      else flashSaved();
    }, 700);
  }

  bar.querySelector(".send-btn").addEventListener("click", function () {
    var fresh = unsent(); if (!fresh.length) return;
    var btn = this; btn.disabled = true; btn.textContent = "Sending…";
    var at = new Date().toISOString();
    var done = function () {
      fresh.forEach(function (it) { state.sent[it.code] = { pick: it.pick, note: it.note, at: at }; });
      changed();
    };
    if (!db) { btn.disabled = false; btn.textContent = "Send all"; bar.querySelector(".count").textContent = "Can't send from here yet. Your picks are kept on this device."; return; }
    db.doc("submissions/" + at.replace(/[:.]/g, "-")).set({ at: at, status: "new", items: fresh }).then(done, function () {
      btn.disabled = false; btn.textContent = "Try again";
      bar.querySelector(".count").textContent = "Couldn't send. Your picks are kept.";
    });
  });

  window.__buildPicks = function () {
    document.querySelectorAll(".ask[id]").forEach(function (a) { a._code = LABEL[a.id.toUpperCase()] || a.id.toUpperCase(); ID_OF[a._code] = a.id; });
    document.querySelectorAll(".ask[id]").forEach(function (a) { build(a); }); render();
    window.dispatchEvent(new Event("resize")); // the questions beside each screenshot re-measure their places
  };
  window.__buildPicks();

  // Shared store, so Claude can read what was sent (and drafts come back on any device).
  var tries = 0;
  (function connect() {
    if (!(window.claude && window.claude.use)) { if (++tries < 40) setTimeout(connect, 250); return; }
    window.claude.use("db").then(function (d) {
      if (!d) return;
      db = d;
      db.doc("drafts/current").get().then(function (snap) {
        var v = snap && snap.exists ? snap.data() : null;
        if (v && v.at && (!state.at || v.at > state.at)) {
          state.picks = v.picks || {}; state.notes = v.notes || {}; state.sent = v.sent || {};
          document.querySelectorAll(".pick, .rv-change").forEach(function (p) { p.remove(); });
          document.querySelectorAll(".ask[id]").forEach(function (a) { a._sent = null; });
          window.__buildPicks();
        }
      }, function () {});
    }, function () {});
  })();
})();
