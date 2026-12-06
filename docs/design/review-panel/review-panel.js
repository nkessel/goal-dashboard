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

  // Codes that are already settled (Done, Answered, You picked) get no controls.
  var SETTLED = /^(done|answered|on merge|you picked)/i;
  var CODE = /^[A-Z][a-z]+ \d+[A-Z]?$/;
  var state = { picks: {}, notes: {}, sent: {} }, ID_OF = {};
  var db = null, timer = null;
  var bar = document.querySelector(".sendbar");
  var LS = "tq-review-draft";
  try { var s = JSON.parse(localStorage.getItem(LS) || "null"); if (s) state = Object.assign(state, s); } catch (e) {}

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
    if (!opts.length) opts = ["OK", "Not this"]; // a yes/no question; anything else goes in the note
    return { opts: opts, mine: mine };
  }

  function build(ask) {
    var code = LABEL[ask.id.toUpperCase()] || ask.id.toUpperCase();
    ask._code = code; ID_OF[code] = ask.id;
    var st = ask.querySelector(".st");
    if (st && SETTLED.test(st.textContent.trim())) return;
    var body = ask.querySelector(".ask-body");
    if (!body || body.querySelector(".pick")) return;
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
    document.querySelectorAll(".ask[id]").forEach(build); render();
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
          document.querySelectorAll(".pick").forEach(function (p) { p.remove(); });
          document.querySelectorAll(".ask[id]").forEach(function (a) { a._sent = null; });
          window.__buildPicks();
        }
      }, function () {});
    }, function () {});
  })();
})();
