(function () {
  // Codes that are already settled (Done, Answered, You picked) get no controls.
  var SETTLED = /^(done|answered|on merge|you picked)/i;
  var CODE = /^[A-Z]{1,3}-\d+[A-Z]?$/;
  var state = { picks: {}, notes: {}, sent: {} };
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
    var m = txt.match(/My pick is\s+([A-Z]{1,3}-\d+[A-Z]?)/);
    if (m) mine = m[1];
    if (!opts.length) {
      // Letter choices written plainly: "A the matrix's axes (my pick), or B the flame."
      var re = /(?:^|[:?.,;]\s+|\bor\s+)([A-D])\s+(?=\S)/g, mm, letters = [];
      while ((mm = re.exec(txt))) if (letters.indexOf(mm[1]) < 0) letters.push(mm[1]);
      if (letters[0] === "A" && letters[1] === "B") {
        opts = letters.map(function (l) { return code + l; });
        var pm = txt.match(/\b([A-D])\s[^,;]*?\(my pick\)/) || txt.match(/My pick is\s+([A-D])\b/);
        if (pm) mine = code + pm[1];
      }
    }
    if (!opts.length) opts = ["OK", "Not this"]; // a yes/no question; anything else goes in the note
    return { opts: opts, mine: mine };
  }

  function build(ask) {
    var code = ask.id.toUpperCase();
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
      var el = document.getElementById(c.toLowerCase());
      return { code: c, pick: state.picks[c] || null, note: state.notes[c] || null, section: el ? sectionTitle(el) : "" };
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
      var c = a.id.toUpperCase(), s = state.sent[c];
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

  window.__buildPicks = function () { document.querySelectorAll(".ask[id]").forEach(build); render(); };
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
