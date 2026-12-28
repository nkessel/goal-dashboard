// Mockups for the quest editor round of the Dec 28 backlog (docs/plans/2026-12-28-backlog.md).
// Drawn on the real editor: each option adds a few elements (data-mock) to the live screen, is shot, then removed.
// Run: copy this flow into FLOWS (scripts/ui-check/flows.mjs) on the review branch, then
//   npm run ui-check -- --only qemock --devices phone,tablet --times morning --snapshot <dir>/ --marks docs/design/backlog-editor/marks.json
export const qemock = {
  name: "qemock",
  async run(h) {
    const ed = () => h.page.locator("[role=dialog][data-menu-root]").first();
    const clear = () => h.page.evaluate(() => {
      document.querySelectorAll("[data-mock]").forEach((n) => n.remove());
      document.querySelectorAll("[data-mock-hid]").forEach((n) => { n.style.visibility = ""; n.removeAttribute("data-mock-hid"); });
      document.querySelectorAll("[data-mock-style]").forEach((n) => { n.setAttribute("style", n.getAttribute("data-mock-style")); n.removeAttribute("data-mock-style"); });
    });
    const shot = async (name, fn, arg) => {
      await h.page.evaluate(fn, arg);
      await h.settle(250);
      await h.check(name);
      await clear();
    };
    await h.goto("/", { name: "qemock", reset: true });
    await h.settle(1500);
    if (!(await h.tap("text=Pick up medication", "open the quest", { expectMove: true }))) return;
    await h.settle(700);
    await h.check("Now: the editor");

    // ---- Made: when the quest was made, and its edit history (055fa52c, 8a4b38d3) ----
    if (await h.tap((p) => p.getByRole("button", { name: /^more actions$/i }).first(), "more actions", { optional: true, expectMove: true })) {
      await shot("Made 1A: in the more menu", () => {
        const btn = document.querySelector("[role=dialog][data-menu-root] button[aria-label='More actions']");
        const menu = btn?.parentElement?.querySelector(".card-pop-in");
        if (!menu) return;
        const row = document.createElement("span");
        row.dataset.mock = "1"; row.dataset.mark = "MD-1A";
        row.className = "flex flex-col gap-0.5 rounded-lg px-3 pb-1.5 pt-1 text-left";
        row.style.borderBottom = "1px solid rgba(139,112,64,.25)";
        row.innerHTML = '<span style="font-size:12.5px;color:var(--t-ink-soft)">Made Dec 3, 9:40 AM</span><span style="font-size:12.5px;font-weight:600;color:var(--t-ink)">Edited 4 times ›</span>';
        menu.prepend(row);
      });
      await h.tap((p) => p.getByRole("button", { name: /^more actions$/i }).first(), "close more actions", { optional: true });
      await h.settle(300);
    }
    await shot("Made 1B: in the description's corner", () => {
      const ta = document.querySelector("[role=dialog][data-menu-root] textarea[placeholder^='Description']");
      if (!ta) return;
      const box = ta.parentElement;
      box.setAttribute("data-mock-style", box.getAttribute("style") || ""); box.style.position = "relative";
      const t = document.createElement("span");
      t.dataset.mock = "1"; t.dataset.mark = "MD-1B";
      t.textContent = "Made Dec 3 ›";
      t.style.cssText = "position:absolute;right:10px;bottom:6px;font:600 11.5px/1 var(--font-sans,system-ui);color:var(--t-ink-soft);opacity:.75;pointer-events:none";
      box.appendChild(t);
    });
    await shot("Made 1C: under the portrait", () => {
      const lab = [...document.querySelectorAll("[role=dialog][data-menu-root] label")].find((l) => /Tiny task/.test(l.textContent || ""));
      if (!lab) return;
      const t = document.createElement("span");
      t.dataset.mock = "1"; t.dataset.mark = "MD-1C";
      t.textContent = "Made Dec 3 ›";
      t.style.cssText = "display:block;text-align:center;font-size:11px;color:var(--t-ink-soft);opacity:.8;margin-top:1px";
      lab.after(t);
    });

    // ---- Links: clickable links in the description (61e9f9bc) ----
    const DESC = "Pick up at the back counter. Refill info:";
    await shot("Links 1A: links light up in the description", (d) => {
      const ta = document.querySelector("[role=dialog][data-menu-root] textarea[placeholder^='Description']");
      if (!ta) return;
      const div = document.createElement("div");
      div.dataset.mock = "1"; div.dataset.mark = "LK-1A";
      div.className = ta.className;
      const cs = getComputedStyle(ta);
      div.style.cssText = `min-height:${ta.offsetHeight}px;font:${cs.font};padding:${cs.padding};color:${cs.color};border:${cs.border};border-radius:${cs.borderRadius};background:${cs.backgroundColor};line-height:${cs.lineHeight};white-space:pre-wrap`;
      div.innerHTML = `${d} <a style="color:#8a6116;text-decoration:underline;text-decoration-color:rgba(168,138,63,.7);text-underline-offset:3px;font-weight:600">cvs.com/rx ↗</a>`;
      ta.setAttribute("data-mock-style", ta.getAttribute("style") || ""); ta.style.visibility = "hidden"; ta.style.position = "absolute";
      ta.before(div);
    }, DESC);
    await shot("Links 1B: a link pill under the description", (d) => {
      const ta = document.querySelector("[role=dialog][data-menu-root] textarea[placeholder^='Description']");
      if (!ta) return;
      const div = document.createElement("div");
      div.dataset.mock = "1";
      div.className = ta.className;
      const cs = getComputedStyle(ta);
      div.style.cssText = `min-height:${ta.offsetHeight}px;font:${cs.font};padding:${cs.padding};color:${cs.color};border:${cs.border};border-radius:${cs.borderRadius};background:${cs.backgroundColor};line-height:${cs.lineHeight};white-space:pre-wrap`;
      div.textContent = `${d} cvs.com/rx`;
      ta.setAttribute("data-mock-style", ta.getAttribute("style") || ""); ta.style.visibility = "hidden"; ta.style.position = "absolute";
      ta.before(div);
      const row = document.createElement("div");
      row.dataset.mock = "1"; row.dataset.mark = "LK-1B";
      row.className = "flex flex-wrap gap-1.5 pt-1.5";
      row.innerHTML = '<span class="qe-fact flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold">↗ cvs.com/rx</span>';
      div.after(row);
    }, DESC);

    // ---- Tentative: a quest you might do (a164ba67) ----
    await shot("Tentative 1A: a Tentative pill under the divider", () => {
      const g = document.querySelector("[role=dialog][data-menu-root] [role=group][aria-label='More details']");
      if (!g) return;
      const b = document.createElement("span");
      b.dataset.mock = "1"; b.dataset.mark = "TN-1A";
      b.className = "qe-fact flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold";
      b.setAttribute("data-open", "true");
      b.innerHTML = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.4 2"><circle cx="8" cy="8" r="6"/></svg> Tentative';
      g.prepend(b);
    });
    if (await h.tap((p) => p.getByRole("group", { name: "Quick details" }).locator("button", { hasText: /^Due/ }).first(), "due pill", { optional: true, expectMove: true })) {
      await h.settle(500);
      await shot("Tentative 1B: a switch in the Due drawer", () => {
        const tray = document.querySelector("[role=dialog][data-menu-root] .pill-tray-box");
        if (!tray) return;
        const row = document.createElement("div");
        row.dataset.mock = "1"; row.dataset.mark = "TN-1B";
        row.className = "flex items-center gap-3 pt-2";
        row.innerHTML = '<span class="flex-1 text-[14px] font-semibold" style="color:var(--t-ink)">Tentative<span class="block text-[12px] font-normal" style="color:var(--t-ink-soft)">Shows dashed until you confirm it</span></span><span class="relative block h-7 w-12 shrink-0 rounded-full" style="background:var(--t-gold);border:1px solid var(--t-panel-border)"><span class="absolute left-[2px] top-1/2 h-[22px] w-[22px] rounded-full bg-white shadow" style="transform:translate(20px,-50%)"></span></span>';
        tray.appendChild(row);
      });
      await h.tap((p) => p.getByRole("group", { name: "Quick details" }).locator("button", { hasText: /^Due/ }).first(), "due pill shut", { optional: true, expectMove: true });
      await h.settle(400);
    }

    // ---- Colour: a wheel, see-through, gradient, a preview, where it shows (e7cc39a0, cb1ba54a, 40853dd7) ----
    if (await h.tap((p) => p.getByRole("button", { name: /^color$/i }).first(), "color pill", { optional: true, expectMove: true })) {
      await h.settle(500);
      await h.check("Now: the Color drawer");
      const panel = (mode) => {
        const host = document.querySelector("[role=dialog][data-menu-root] [data-card-look]");
        if (!host) return;
        const seg = (opts, on) => `<span class="flex rounded-full p-0.5" style="background:rgba(70,50,20,.09)">${opts.map((o, i) => `<span class="flex h-7 items-center rounded-full px-2.5 text-[12.5px] font-semibold" style="${i === on ? "background:linear-gradient(180deg,#f6e3a8,#dcb763);color:#2a1c10;box-shadow:0 1px 2px rgba(60,40,10,.3)" : "color:var(--t-ink-soft)"}">${o}</span>`).join("")}</span>`;
        const wheel = (size) => `<span class="relative block shrink-0 rounded-full" style="width:${size}px;height:${size}px;background:radial-gradient(circle,#fff 0,rgba(255,255,255,0) 68%),conic-gradient(#e06666,#f6b26b,#ffd966,#93c47d,#6fa8dc,#8e7cc3,#c27ba0,#e06666);box-shadow:0 0 0 2px #a88a3f,0 2px 6px rgba(60,40,10,.3)"><span class="absolute rounded-full" style="width:18px;height:18px;left:${size * 0.62}px;top:${size * 0.2}px;background:#93c47d;border:2.5px solid #fff;box-shadow:0 0 0 1.5px #6b4a12"></span></span>`;
        const preview = `<span data-mark="${mode === "a" ? "CL-1A" : "CL-1B"}" class="flex items-center gap-2 rounded-[14px] px-2.5 py-2" style="background:linear-gradient(135deg,rgba(147,196,125,.85),rgba(111,168,220,.55));border:1px solid rgba(139,112,64,.4)"><span class="h-8 w-8 shrink-0 rounded-full" style="border:2px solid #a4884f;background:rgba(255,250,236,.7)"></span><span class="font-display text-[15px]" style="color:#2a1c10">Pick up medication</span><span class="ml-auto text-[12px] font-bold" style="color:#6a4b0e">20 XP</span></span>`;
        const seeThrough = `<span class="flex flex-col gap-1.5 text-[13px] font-semibold" style="color:var(--t-ink-soft)"><span class="flex justify-between">See-through<span>15%</span></span><span class="relative block h-1.5 rounded-full" style="background:linear-gradient(90deg,rgba(147,196,125,.1),rgba(147,196,125,1))"><span class="absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full" style="left:62%;background:#fffaf0;border:1.5px solid #8a6116"></span></span></span>`;
        const rows = `<span class="flex flex-wrap items-center gap-2 text-[13px] font-semibold" style="color:var(--t-ink-soft)">Gradient<span class="ml-auto flex items-center gap-2">${seg(["None", "→", "↓", "↘"], 3)}<span class="h-6 w-6 rounded-full" style="background:#6fa8dc;box-shadow:0 0 0 1.5px #a88a3f" title="Second colour"></span></span></span><span class="flex flex-wrap items-center gap-2 text-[13px] font-semibold" style="color:var(--t-ink-soft)">Shows on<span class="ml-auto">${seg(["Card and calendar", "Calendar only"], 0)}</span></span>`;
        const div = document.createElement("div");
        div.dataset.mock = "1";
        div.className = "flex flex-col gap-2.5";
        if (mode === "a") div.innerHTML = `${preview}<span class="flex items-center gap-4">${wheel(104)}<span class="flex min-w-0 flex-1 flex-col gap-2.5">${seeThrough}</span></span>${rows}`;
        else div.innerHTML = `${preview}<span class="flex flex-wrap items-center gap-1.5"><span class="h-7 w-7 rounded-full" style="background:linear-gradient(180deg,#fbf3dc,#eedcb3);border:1px solid rgba(139,112,64,.35)"></span>${["#fde8d0", "#dcefe0", "#e0e7fb", "#fbe0e6", "#fff4c2"].map((c) => `<span class="h-7 w-7 rounded-full" style="background:${c};border:1px solid rgba(139,112,64,.35)"></span>`).join("")}<span class="h-7 w-7 rounded-full" style="background:conic-gradient(#e06666,#f6b26b,#ffd966,#93c47d,#6fa8dc,#8e7cc3,#c27ba0,#e06666);border:2px solid #a88a3f"></span><span class="text-[12.5px] font-semibold" style="color:var(--t-ink-soft)">More ›</span></span><span class="card-pop-in flex flex-col gap-2.5 rounded-xl p-2.5" style="background:rgba(255,250,236,.7);border:1px solid rgba(139,112,64,.3)"><span class="flex items-center gap-4">${wheel(96)}<span class="flex min-w-0 flex-1 flex-col gap-2.5">${seeThrough}</span></span>${rows}</span>`;
        host.setAttribute("data-mock-style", host.getAttribute("style") || ""); host.style.visibility = "hidden"; host.style.position = "absolute";
        host.before(div);
      };
      await shot("Colour 1A: the wheel in the drawer", panel, "a");
      await shot("Colour 1B: swatches first, the wheel under More", panel, "b");
    }
  },
};
