// Mockup shots: friends and repeating quests on the calendar. Real app screens, the new parts added with the app's own markup.
const BASE = "http://localhost:3199";
const MARK = "outline:3px solid #e8792b;outline-offset:3px;";
const PLACE_SVG = '<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.4" stroke="currentColor" stroke-width="1.9" fill="none"></rect><path d="M3.5 9.6h17M8 3v4M16 3v4M12 12.5v5M9.5 15h5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"></path></svg>';
const chip = (t, on) => `<button type="button" aria-pressed="${on}" class="h-8 rounded-full px-3 text-[13px] font-semibold" style="${on ? "background: radial-gradient(circle at 32% 28%, rgb(246, 220, 142), rgb(217, 180, 95) 55%, rgb(168, 138, 63)); color: rgb(42, 28, 16); border: 1px solid rgb(90, 69, 32);" : "border: 1px solid rgb(179, 154, 106); color: var(--t-ink);"}">${t}</button>`;
const repeatChips = (sel) => ["Daily", "Certain days", "Every week", "Every month", "Custom…"].map((t) => chip(t, t === sel)).join("");
const statusBar = (html, btn) => `<div role="status" class="mb-2 flex items-center gap-2 rounded-xl px-3 py-2 text-[14px] font-semibold" style="background: radial-gradient(circle at 30% 20%, #f6e3a8, #d9b45f 70%); border: 1.5px solid #4a3913; color: #2a1c10; box-shadow: 0 4px 12px rgba(0,0,0,.25);"><span class="min-w-0 flex-1">${html}</span>${btn.map((b) => `<button type="button" class="h-8 shrink-0 rounded-full px-3 text-[13px]" style="background: #2a1c10; color: #f6dc8e">${b}</button>`).join("")}</div>`;

async function calendarDay(page, dev) {
  await page.goto(`${BASE}/calendar?view=day`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2200);
  const close = page.getByRole("button", { name: /^close the auto-scheduler$/i }).first();
  if (await close.isVisible().catch(() => false)) { await close.click(); await page.waitForTimeout(700); }
  await clean(page);
}
async function clean(page) {
  // His app is connected to Google: drop the fake account's "reconnect" banner from the shots.
  await page.evaluate(() => {
    for (const h of document.querySelectorAll("h2, h3, p, div")) {
      if (/^(Your Google calendars aren.t coming through|Link your Google Calendar\?)$/.test(h.textContent.trim())) {
        (h.closest("form") || h.closest(".rounded-2xl") || h).remove(); break;
      }
    }
  });
}
/** Today's "Gym with Sam" card wrapper (on screen). */
const todayCard = (title) => `(() => { const c = [...document.querySelectorAll(".quest-card")].find(e => e.textContent.includes(${JSON.stringify(title)}) && e.getBoundingClientRect().left > 0 && e.getBoundingClientRect().left < innerWidth); let p = c; while (p && !(p.style && p.style.top)) p = p.parentElement; return p; })()`;

async function cloneCard(page, { title, time, top, xp = "+20 XP", look = "quest", repeat = false, mark = true, height = 56 }) {
  return page.evaluate(({ src, title, time, top, xp, look, repeat, mark, MARK, height }) => {
    const w = eval(src);
    const n = w.cloneNode(true);
    // Hours to pixels from the original card ("6:11 – 7:11pm", one hour long).
    const t = w.querySelector(".quest-card > span.min-w-0 > span").textContent.match(/(\d+):(\d+)/);
    const pph = w.getBoundingClientRect().height + 2;
    const origH = (Number(t[1]) % 12) + 12 + Number(t[2]) / 60;
    const y0 = parseFloat(w.style.top) - (origH - top) * pph;
    n.style.top = y0 + "px"; n.style.height = (pph - 2) + "px"; n.style.zIndex = "6";
    const spans = n.querySelectorAll(".quest-card > span.min-w-0 > span");
    spans[0].textContent = (repeat ? "↻ " : "") + time;
    spans[1].textContent = title;
    if (xp) spans[2].innerHTML = `<span>${xp}</span>`; else spans[2].remove();
    n.querySelector("button").title = "";
    if (look === "event") {
      const b = n.querySelector(".quest-card");
      b.classList.remove("quest-card");
      b.style.cssText += "background: rgba(255,250,236,.55); border: 1px solid rgba(122,90,28,.45); border-radius: 8px; box-shadow:none;";
      n.querySelector(".quest-art").remove();
      b.style.paddingLeft = "10px";
    }
    if (mark) n.style.cssText += MARK;
    w.parentElement.appendChild(n);
    return true;
  }, { src: todayCard("Gym with Sam"), title, time, top, xp, look, repeat, mark, MARK, height });
}
const scrollToY = (page, y) => page.evaluate((y) => window.scrollTo(0, y), y);
const scrollCardIntoView = (page, title) => page.evaluate((src) => eval(src).scrollIntoView({ block: "center" }), todayCard(title));

const rightClickCard = async (page, title, block = "center") => {
  const r = await page.evaluate(({ src, block }) => { const w = eval(src); w.scrollIntoView({ block }); if (block === "start") window.scrollBy(0, -140); const b = w.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, { src: todayCard(title), block });
  await page.waitForTimeout(300);
  await page.mouse.click(r.x, r.y, { button: "right" });
  await page.waitForTimeout(900);
};
export default async ({ page, shot, dev }) => {
  const phone = dev === "phone";

  // ---------- Friends: now (Keep in touch as it is).
  await calendarDay(page, dev);
  const kitBtn = () => page.getByRole("button", { name: /^keep in touch$/i }).first();
  await kitBtn().click(); await page.waitForTimeout(900);
  await page.evaluate(() => document.querySelector('[data-friend="f-sam"]').scrollIntoView({ block: "center" }));
  await page.waitForTimeout(300);
  await shot("friends-now");

  // ---------- Friends 1B: a place button on each friend's row (same icon as the scheduling list's).
  await page.evaluate(({ PLACE_SVG, MARK }) => {
    for (const li of document.querySelectorAll("li[data-friend]")) {
      const row = li.querySelector("div.flex.items-center.gap-1\\.5");
      const b = document.createElement("button");
      b.type = "button"; b.className = "flex h-8 w-7 shrink-0 items-center justify-center rounded-full"; b.style.cssText = "color: var(--t-ink-soft);" + MARK + "outline-offset:1px;";
      b.innerHTML = PLACE_SVG;
      row.appendChild(b);
    }
  }, { PLACE_SVG, MARK });
  await shot("friends-1b");

  // ---------- Friends 1C: tap the calendar button: "Within…" choices open under the row, the app books it (FM-6).
  await page.evaluate(({ chipsHtml, MARK }) => {
    const li = document.querySelector('li[data-friend="f-sam"]');
    const d = document.createElement("div");
    d.className = "reveal flex flex-col gap-1.5 pt-1.5";
    d.style.cssText = MARK + "outline-offset:-3px;border-radius:10px;padding:8px;";
    d.innerHTML = `<span class="text-[12.5px] font-semibold" style="color: var(--t-ink-soft)">See Sam within…</span><div class="flex flex-wrap gap-1.5">${chipsHtml}</div>`;
    li.appendChild(d);
    for (const b of document.querySelectorAll("li[data-friend] button[style*='outline']")) b.style.outline = "none";
  }, { chipsHtml: ["A day", "3 days", "A week", "2 weeks", "Other…"].map((t, i) => chip(t, i === 2)).join(""), MARK });
  await shot("friends-1c");

  // ---------- Friends 1A: a Friends section in the auto-scheduler, under Today's quests.
  await calendarDay(page, dev);
  await page.getByRole("button", { name: /^auto-scheduler/i }).first().click(); await page.waitForTimeout(1600); await clean(page);
  await page.evaluate(({ MARK }) => {
    const today = document.querySelector('section[data-sched-section="today"]');
    // Fold Today's quests so the new part shows.
    today.querySelector(".drawer-body").setAttribute("data-open", "false");
    today.querySelector("button[aria-expanded]").firstElementChild.style.transform = "none";
    const f = today.cloneNode(true);
    f.removeAttribute("data-sched-section");
    f.querySelector("h4").innerHTML = 'Friends<span class="ml-1.5 font-normal normal-case tracking-normal tabular-nums">3</span>';
    f.querySelector("h4 + button").textContent = "✨ All 3";
    f.querySelector(".drawer-body").setAttribute("data-open", "true");
    f.querySelector("button[aria-expanded]").firstElementChild.style.transform = "rotate(90deg)";
    const ol = f.querySelector("ol");
    const tmpl = ol.querySelector("li");
    ol.innerHTML = "";
    for (const [name, sub] of [["See Sam", "Most due · rises over 2 weeks · 1h"], ["See Ava", "Due soon · rises over a month · 1h"], ["See Leo", "Rises over a month · 1h"]]) {
      const li = tmpl.cloneNode(true);
      li.querySelector("button span.line-clamp-2").textContent = name;
      li.querySelector("button span.block.text-\\[12px\\]").textContent = sub;
      li.querySelector('button[draggable]').setAttribute("aria-label", `Place ${name} on the calendar`);
      ol.appendChild(li);
    }
    f.style.cssText += MARK + "border-radius:12px;";
    today.after(f);
    // Additional quests stays folded; fold Habits too.
    const hab = [...document.querySelectorAll("section")].find((s) => /^Habits/i.test(s.querySelector("h4")?.textContent || ""));
    if (hab) { hab.querySelector(".drawer-body")?.setAttribute("data-open", "false"); const c = hab.querySelector("button[aria-expanded]")?.firstElementChild; if (c) c.style.transform = "none"; }
  }, { MARK });
  await page.waitForTimeout(500);
  await shot("friends-1a");

  // ---------- Friends 2A / 2B: what lands on the calendar.
  for (const [code, look] of [["friends-2a", "quest"], ["friends-2b", "event"]]) {
    await calendarDay(page, dev);
    await cloneCard(page, { title: "See Sam", time: "10 – 11am", top: 10, xp: look === "quest" ? "+20 XP" : null, look });
    await scrollCardIntoView(page, "Gym with Sam");
    await page.evaluate(() => window.scrollBy(0, -260));
    await shot(code);
  }

  // ---------- Repeat: the quest editor with a Repeats pill (the habit editor's), open.
  await calendarDay(page, dev);
  const openEditor = async () => {
    await rightClickCard(page, "Gym with Sam");
    await page.getByRole("menuitem", { name: /^edit quest$/i }).first().click();
    await page.waitForTimeout(1500);
  };
  await openEditor();
  await page.evaluate(({ MARK, chips }) => {
    const due = document.querySelector('.qe-fact[data-tour="fact-due"]');
    const p = due.cloneNode(true);
    p.removeAttribute("data-tour");
    p.setAttribute("aria-expanded", "true");
    p.querySelector("img").outerHTML = '<span class="text-[14px] leading-none">↻</span>';
    p.querySelector("span.truncate").textContent = "Every Monday";
    p.style.cssText += MARK;
    due.after(p);
    const row = due.parentElement.parentElement; // the wrapping pill row
    const tray = document.createElement("div");
    tray.className = "relative z-[1] flex flex-col gap-2 reveal qe-fact-panel pill-tray-box rounded-xl p-3";
    tray.innerHTML = `<div class="flex flex-wrap items-center gap-1.5">${chips}</div><span class="text-[12.5px]" style="color: var(--t-ink-soft)">Each Monday is a fresh quest with its own 20 XP, on Today on its day.</span>`;
    tray.style.cssText = "order: 1; width: 100%;" + MARK;
    // Drawer right under the pill's own row, its point on the pill.
    const pr = p.getBoundingClientRect(), rr = row.getBoundingClientRect();
    tray.style.setProperty("--tray-x", Math.round(pr.left + pr.width / 2 - rr.left) + "px");
    // Put it after the last pill on the Repeats pill's line.
    const kids = [...row.querySelectorAll(":scope > *, :scope > .contents > *")].filter((e) => e.getBoundingClientRect().height > 0);
    const line = kids.filter((e) => Math.abs(e.getBoundingClientRect().top - pr.top) < 6);
    const last = line[line.length - 1];
    last.after(tray);
  }, { MARK, chips: repeatChips("Every week") });
  await page.waitForTimeout(400);
  await shot("repeat-1a");

  // ---------- Repeat 1B: Repeat… in the calendar card's menu, its choices open in the menu.
  await calendarDay(page, dev);
  await rightClickCard(page, "Gym with Sam", "start");
  await page.evaluate(({ MARK, chips }) => {
    const loc = [...document.querySelectorAll('[role="menuitem"]')].find((e) => /location or travel/i.test(e.textContent));
    const r = loc.cloneNode(true);
    r.textContent = "↻ Repeat: Every Monday";
    loc.after(r);
    const d = document.createElement("div");
    d.className = "reveal flex flex-col gap-1.5 px-4 pb-3 pt-1";
    d.innerHTML = `<div class="flex flex-wrap items-center gap-1.5">${chips}</div><span class="text-[12.5px]" style="color: var(--t-ink-soft)">Each Monday is a fresh quest with its own XP.</span>`;
    r.after(d);
    r.style.cssText += MARK + "outline-offset:-2px;";
    d.style.cssText += MARK + "outline-offset:-2px;";
    // Keep the whole menu on screen above the bottom bar (the real menu re-measures itself).
    let m = r.closest('[role="menu"]') || r.parentElement; console.log("menu", m.tagName, m.className.slice(0, 80), getComputedStyle(m).position, Math.round(m.getBoundingClientRect().bottom));
    const over = m.getBoundingClientRect().bottom - (innerHeight - 96);
    if (over > 0) { const t0 = m.getBoundingClientRect().top; m.style.bottom = "auto"; m.style.maxHeight = "none"; m.style.top = Math.max(8, t0 - over) + "px"; }
  }, { MARK, chips: repeatChips("Every week") });
  await page.waitForTimeout(400);
  await shot("repeat-1b");

  // ---------- Repeat 2A / 2B: after dragging one Monday's card to another time.
  for (const code of ["repeat-2a", "repeat-2b"]) {
    await calendarDay(page, dev);
    await cloneCard(page, { title: "Gym with Sam", time: "9 – 10am", top: 9, repeat: true, mark: false });
    await page.evaluate((src) => { const w = eval(src); w.style.display = "none"; }, todayCard("Gym with Sam"));
    await scrollCardIntoView(page, "Gym with Sam");
    await page.evaluate(({ MARK, code, bar }) => {
      const cards = [...document.querySelectorAll(".quest-card")].filter((e) => e.textContent.includes("Gym with Sam") && e.getBoundingClientRect().left > 0 && e.getBoundingClientRect().left < innerWidth && e.offsetParent);
      const card = cards[cards.length - 1];
      const r = card.getBoundingClientRect();
      const d = document.createElement("div");
      d.innerHTML = bar;
      const el = d.firstElementChild;
      el.style.cssText += `position: fixed; left: ${r.left}px; width: ${Math.min(r.width, 420)}px; top: ${r.bottom + 10}px; z-index: 60;` + MARK;
      if (code === "repeat-2b") { el.style.top = ""; el.style.bottom = "118px"; el.style.left = Math.max(12, (innerWidth - 460) / 2) + "px"; el.style.width = Math.min(innerWidth - 24, 460) + "px"; }
      document.body.appendChild(el);
    }, {
      MARK,
      code,
      bar: code === "repeat-2a"
        ? `<div class="reveal flex flex-col gap-1.5 rounded-xl px-3 py-2" style="background:#faefd2;border:1px solid rgba(138,97,22,.55);box-shadow:0 6px 16px rgba(0,0,0,.25)"><span class="text-[13.5px] font-semibold" style="color:#2a1c10">Move which Mondays?</span><div class="flex flex-wrap gap-1.5">${chip("This one", true)}${chip("This and later", false)}${chip("All", false)}</div></div>`
        : statusBar("Moved this Monday to 9am", ["Undo", "All Mondays"]),
    });
    await page.waitForTimeout(400);
    await shot(code);
  }
};
