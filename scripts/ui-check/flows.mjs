// The walk the UI check takes. Each flow visits a screen and opens/closes its
// parts; `h.check(label)` audits and screenshots. When you add a screen or a
// section, add it here (that's how the next thread's check covers it).
//
// Helpers (see run.mjs):
//   h.goto(path, { welcome })   welcome: true shows the day's welcome screen
//   h.check(label)              audit + screenshot (also at the bottom of the page)
//   h.tap(target, label, { optional, expectMove })
//   h.toggle(target, label, { closeWith, inside })  open, check, close, compare
//   h.typeIn(target, label)     focus + simulated iPhone keyboard (phone) + type
// target: a RegExp (button name), "text=…", "css=…", or (page) => locator.
// Taps marked optional are skipped quietly when the thing isn't there.

import { fakeKeyboard } from "./audit.mjs";

const esc = async (h) => {
  await h.page.keyboard.press("Escape");
  await h.settle(500);
};

// Today's calendar, "Date in the title" (CH-1S → CH-1J): turn the switch on behind the panel's gear, check the date
// (with the day's high just left of it) sits centered in the header with no date bar, swipe to the next day (no ‹ › in this look), check the "Back to
// today" pill, come back, and turn the switch off again. The panel must be showing (slid out on a phone).
async function dateInTitleSteps(h) {
  const panel = h.page.locator("[data-today-cal]").first();
  const gear = (p) => p.locator("[data-today-cal]").getByRole("button", { name: "Today's calendar settings" }).first();
  const setLook = async (on) => {
    if (!(await h.tap(gear, "calendar gear", { optional: true }))) return false;
    await h.settle(700);
    const sw = h.page.getByRole("switch", { name: "Date in the title" }).first();
    if (!(await sw.count())) {
      h.record({ kind: "date-in-title", severity: "error", target: "Today's calendar settings", detail: "No \"Date in the title\" switch behind the calendar's gear" });
      await esc(h);
      return false;
    }
    if (on) await h.check("calendar settings: date in the title switch");
    if ((await sw.getAttribute("aria-checked")) !== String(on)) await h.tap(() => sw, `date in the title ${on ? "on" : "off"}`);
    await h.settle(300);
    await h.tap((p) => p.getByRole("dialog").getByRole("button", { name: "Done" }).first(), "calendar settings done", { optional: true });
    await h.settle(700);
    return true;
  };
  if (!(await setLook(true))) return;
  await h.page.evaluate(() => document.querySelector("[data-cal-scroller]")?.scrollTo(0, 0)).catch(() => {});
  await h.settle(400);
  await h.check("calendar: date in the title");
  const placed = await panel
    .evaluate((a) => {
      const d = a.querySelector("[data-title-date]");
      const box = a.getBoundingClientRect();
      const r = d?.getBoundingClientRect();
      return {
        date: r ? Math.round(r.left + r.width / 2 - (box.left + box.width / 2)) : null,
        bar: a.querySelectorAll("[data-slim-head]").length,
        arrows: a.querySelectorAll("[aria-label='The day after'], [aria-label='The day before']").length,
      };
    })
    .catch(() => null);
  if (!placed || placed.date === null) h.record({ kind: "date-in-title", severity: "error", target: "Today's calendar header", detail: "No date in the header with Date in the title on" });
  else if (Math.abs(placed.date) > 4) h.record({ kind: "date-in-title", severity: "error", target: "Today's calendar header", detail: `Date ${placed.date}px off the header's centre` });
  if (placed && placed.date !== null) {
    // Nothing in the header may run past the panel (300px wide on a tablet, the narrowest).
    const over = await panel.evaluate((a) => { const r = a.getBoundingClientRect(); return [...a.firstElementChild.querySelectorAll("*")].some((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > r.right + 0.5 || b.left < r.left - 0.5); }); }).catch(() => false);
    if (over) h.record({ kind: "date-in-title", severity: "error", target: "Today's calendar header", detail: "Something in the header runs past the panel" });
  }
  if (placed && (placed.bar || placed.arrows)) h.record({ kind: "date-in-title", severity: "error", target: "Today's calendar", detail: "The slim date bar or its ‹ › still shows with Date in the title on" });
  // A sideways swipe on the hours moves a day.
  const sc = await h.page.locator("[data-today-cal] [data-cal-scroller]").first().boundingBox().catch(() => null);
  if (sc) {
    const before = await h.page.locator("[data-today-cal-day]").first().getAttribute("data-today-cal-day").catch(() => null);
    const cdp = await h.page.context().newCDPSession(h.page);
    const y = sc.y + Math.min(sc.height / 2, 260);
    const send = (type, x) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
    await send("touchStart", sc.x + sc.width * 0.8);
    for (let i = 1; i <= 10; i++) await send("touchMove", sc.x + sc.width * (0.8 - 0.06 * i)), await h.page.waitForTimeout(16);
    await send("touchEnd", sc.x + sc.width * 0.2);
    await cdp.detach().catch(() => {});
    await h.settle(1500);
    const after = await h.page.locator("[data-today-cal-day]").first().getAttribute("data-today-cal-day").catch(() => null);
    const back = h.page.locator("[data-today-cal]").getByRole("button", { name: "Back to today" }).first();
    if (!before || before === after) h.record({ kind: "date-in-title", severity: "error", target: "Today's calendar", detail: "A sideways swipe didn't move a day with Date in the title on" });
    else if (!(await back.isVisible().catch(() => false))) h.record({ kind: "date-in-title", severity: "error", target: "Today's calendar header", detail: "No Back to today pill on another day with Date in the title on" });
    else {
      await h.check("calendar: date in the title, another day, Back to today");
      await h.tap(() => back, "calendar: back to today (date in the title)");
      await h.settle(1200);
      const home = await h.page.locator("[data-today-cal-day]").first().getAttribute("data-today-cal-day").catch(() => null);
      if (home !== before) h.record({ kind: "date-in-title", severity: "error", target: "Back to today", detail: "Back to today didn't bring today back" });
    }
  }
  await setLook(false);
  await h.check("calendar: date bar again");
}

export const FLOWS = [
  {
    // Paused by default (owner, Nov 17): the day's first visit opens no welcome screen; Settings can turn it back on.
    name: "welcomeoff",
    async run(h) {
      await h.goto("/", { name: "welcomeoff" });
      await h.page.evaluate(() => {
        for (const k of ["daily-login", "welcome-pending", "daily-login-open", "welcome-back-at"]) localStorage.removeItem(k);
        const fx = JSON.parse(localStorage.getItem("goalFxSaved") || "{}");
        delete fx.welcomeMode;
        localStorage.setItem("goalFxSaved", JSON.stringify(fx));
      });
      await h.page.reload();
      await h.page.waitForTimeout(4000);
      if (await h.page.locator("[data-welcome-root]").count()) throw new Error("welcomeoff: the welcome screen opened while switched off");
      if (await h.page.evaluate(() => document.documentElement.hasAttribute("data-fog"))) throw new Error("welcomeoff: the mist stayed over Today");
      await h.check("first visit, welcome screen off");
      await h.goto("/settings?open=welcome-screen", { name: "welcomeoff-settings" });
      if (!(await h.page.locator("[data-welcome-mode] button[aria-pressed=true]", { hasText: "Off" }).count())) throw new Error("welcomeoff: Settings doesn't show the welcome screen as Off");
      await h.page.locator("[data-welcome-mode]").scrollIntoViewIfNeeded();
      await h.check("Settings › Welcome Screen: Off");
    },
  },
  {
    // Pick which welcome screen opens from the welcome screen's own gear (owner's picks Welcome 1A, 2A, 3A, Dec 7):
    // the pills are the first line of the Opens fold, and a quiet line says what opens next time.
    name: "welcomekind",
    async run(h) {
      await h.goto("/", { welcome: true, name: "welcome" });
      await h.tap(/welcome screen settings/i, "arrange welcome", { expectMove: true });
      await h.settle(500);
      await h.tap((p) => p.getByRole("button", { name: /^opens/i }).first(), "open Opens", { optional: true, expectMove: true });
      await h.settle(500);
      await h.check("Opens fold with the kind pills");
      await h.tap((p) => p.locator("[data-welcome-kind]").getByRole("button", { name: /^off$/i }).first(), "pick Off", { expectMove: true });
      await h.settle(500);
      await h.check("Off picked, next-visit line");
      await h.tap((p) => p.locator("[data-welcome-kind]").getByRole("button", { name: /^full$/i }).first(), "pick Full again", { expectMove: true });
      await h.settle(300);
    },
  },
  {
    // The toucan's question (owner, Nov 19): just the toucan, over a grey mist, asking what's most important.
    name: "toucanask",
    timeoutMs: 300_000,
    async run(h) {
      await h.goto("/", { name: "toucanask" });
      await h.page.evaluate(() => {
        for (const k of ["daily-login", "welcome-pending", "daily-login-open", "welcome-back-at", "toucan-kept"]) localStorage.removeItem(k);
        localStorage.setItem("evening-prompt-at", "off");
        const fx = JSON.parse(localStorage.getItem("goalFxSaved") || "{}");
        localStorage.setItem("goalFxSaved", JSON.stringify({ ...fx, welcomeMode: "toucan" }));
      });
      await h.page.reload();
      await h.page.waitForSelector("[data-toucan-question]", { timeout: 15000 }).catch(() => {});
      await h.settle(900);
      if (!(await h.page.locator("[data-toucan-question]").count())) throw new Error("toucanask: the toucan's question didn't open on the day's first visit");
      await h.check("the toucan's question");
      await h.typeIn((p) => p.locator("[data-toucan-question] textarea").first(), "toucan's question answer");
      await h.page.locator("[data-toucan-question] textarea").first().fill("Call Dad about Sunday");
      await h.check("the toucan's question, answered");
      // The card's gear (owner, Nov 21): his settings open in a panel above the card.
      if (await h.tap((p) => p.locator("[data-toucan-question]").getByRole("button", { name: /^the toucan's settings$/i }).first(), "toucan's question: gear", { optional: true, expectMove: true })) {
        await h.settle(500);
        await h.check("the toucan's question: its settings");
        await h.tap((p) => p.locator("[data-toucan-question]").getByRole("button", { name: /^close the toucan's settings$/i }).first(), "toucan's question: gear closed", { optional: true, expectMove: true });
        await h.settle(500);
      }
      await h.tap((p) => p.locator("[data-toucan-question]").getByRole("button", { name: /^keep it$/i }).first(), "keep it", { expectMove: true });
      await h.settle(1200);
      await h.check("kept: the floating target");
      if (await h.tap((p) => p.getByRole("button", { name: /^what's most important today$/i }).first(), "open the kept target", { optional: true, expectMove: true })) {
        await h.check("kept: open");
        // Hold the wise line for its menu: Like it · Skip to another · Hide quotes (owner, Nov 21).
        const q = h.page.locator("[data-kept-quote]").first();
        if (await q.count()) {
          await q.click({ button: "right" }).catch(() => {});
          await h.settle(400);
          await h.check("kept: the quote's menu");
          await h.tap((p) => p.getByRole("menuitem", { name: /^skip to another$/i }).first(), "kept: skip the quote", { optional: true });
          await h.settle(300);
        }
        await h.tap((p) => p.locator("[data-kept-card]").getByRole("button", { name: /^shrink$/i }).first(), "kept: shrink", { optional: true, expectMove: true });
      }
      await h.goto("/settings?open=welcome-screen", { name: "toucanask-settings" });
      await h.page.locator("[data-welcome-mode]").scrollIntoViewIfNeeded().catch(() => {});
      await h.check("Settings › Welcome Screen: the toucan's question");
      await h.goto("/settings?open=toucan-spirit", { name: "toucanask-look" });
      if (await h.tap((p) => p.getByRole("button", { name: /^his look/i }).first(), "his look", { optional: true, expectMove: true })) {
        await h.page.locator("[data-toucan-ask-bg]").scrollIntoViewIfNeeded().catch(() => {});
        await h.check("Settings › His look: behind the toucan's question");
      }
    },
  },
  {
    name: "welcome",
    async run(h) {
      await h.goto("/", { welcome: true, name: "welcome" });
      await h.check("shown");
      // He's quiet on arrival (owner, Nov 4 and Nov 6): no saying until he's tapped.
      await h.settle(3400);
      const early = await h.page.locator(".toucan-bubble").count();
      if (early) throw new Error(`toucan: he spoke on arrival (${early} bubble), he should wait to be tapped`);
      await h.tap(/^the toucan:/i, "toucan tapped: his saying", { optional: true });
      // Right-click a part's button to shape it (words, icon, XP), folding open under it (owner, Nov 6).
      const sleepBtn = h.page.getByRole("button", { name: /^sleep/i }).first();
      if (await sleepBtn.count()) {
        await sleepBtn.click({ button: "right" });
        await h.settle(500);
        if (!(await h.page.locator("[data-button-editor]").count())) throw new Error("welcome: right-clicking the Sleep button didn't open its editor");
        await h.check("button editor");
        await h.page.locator("[data-button-editor]").getByRole("button", { name: /^done$/i }).click();
        await h.settle(500);
      }
      await h.toggle(/emotional check-in/i, "emotional check-in");
      await h.toggle(/^sleep/i, "sleep");
      // Sleep and wake on one line; each opens its time ruler right under it (no popup, no keyboard).
      await h.tap(/^sleep/i, "sleep open", { expectMove: true });
      await h.tap(/last night.s sleep time:/i, "bedtime ruler", { optional: true, expectMove: true });
      await h.check("bedtime ruler");
      await h.tap(/this morning.s wake time:/i, "wake ruler", { optional: true });
      await h.check("wake ruler");
      await h.tap((p) => p.getByRole("button", { name: /^type$/i }).first(), "type a time", { optional: true });
      await h.check("typing a time");
      await esc(h);
      await h.tap((p) => p.getByRole("button", { name: /^done$/i }).first(), "ruler done", { optional: true, expectMove: true });
      await h.tap(/^sleep/i, "sleep close", { expectMove: true });
      await h.toggle(/^habits/i, "habits");
      // The Dawn path (owner, Nov 9): stones, Short on time, the offering card, its gear.
      if (await h.page.locator(".dawn-sky").count()) {
        await h.check("dawn path");
        await h.tap((p) => p.locator("[data-stone]").nth(1), "dawn: tick a stone", { optional: true });
        await h.tap((p) => p.getByRole("button", { name: /short on time/i }).first(), "dawn: short on time", { optional: true });
        await h.check("dawn path ticked, short");
        // Its title renames in place (owner, Nov 10).
        if (await h.tap((p) => p.getByRole("button", { name: /morning routine/i }).first(), "morning routine: rename", { optional: true })) {
          await h.check("morning routine title editing");
          await h.page.keyboard.press("Escape");
        }
        if (await h.tap((p) => p.getByRole("button", { name: /choose which parts you use/i }).first(), "dawn: gear", { optional: true, expectMove: true })) {
          await h.settle(500);
          await h.check("dawn settings");
          await h.tap((p) => p.getByRole("button", { name: /close the settings/i }).first(), "dawn: gear shut", { optional: true, expectMove: true });
        }
        if (await h.tap((p) => p.getByRole("button", { name: /choose today.s stones|change today.s stones/i }).first(), "dawn: choose stones", { optional: true, expectMove: true })) {
          await h.tap((p) => p.locator(".dawn-sky").locator("xpath=..").getByRole("button", { name: /＋ more/i }).first(), "dawn: more ideas", { optional: true, expectMove: true });
          await h.check("dawn: choosing stones");
          await h.tap((p) => p.getByRole("button", { name: /done choosing/i }).first(), "dawn: done choosing", { optional: true, expectMove: true });
        }
      } else throw new Error("welcome: no Dawn path");
      // Top priorities sit behind the Journal button, its first pill (owner, Nov 6).
      await h.tap((p) => p.locator("button[aria-expanded]", { hasText: /journal/i }).first(), "journal open", { expectMove: true }); // the check-in's "✎ Journal" button shares the name
      await h.check("journal open");
      await h.tap((p) => p.getByRole("tab", { name: /morning pages/i }).first(), "morning pages pill", { optional: true });
      await h.typeIn((p) => p.getByPlaceholder(/write here/i).first(), "morning pages");
      // Two lines of prompts, "Show more prompts", ✎ edits them, "+ My own" adds one (owner, Nov 9).
      if (await h.tap((p) => p.getByRole("button", { name: /show more prompts/i }).first(), "journal: more prompts", { optional: true, expectMove: true })) await h.check("journal: all prompts");
      if (await h.tap((p) => p.getByRole("button", { name: /edit the journal prompts/i }).first(), "journal: edit prompts", { optional: true, expectMove: true })) {
        await h.settle(400);
        await h.check("journal: editing prompts");
        await h.tap((p) => p.getByRole("button", { name: /edit the journal prompts/i }).first(), "journal: edit prompts closed", { optional: true });
      }
      if (await h.tap((p) => p.getByRole("button", { name: /^\+ my own$/i }).first(), "journal: my own", { optional: true, expectMove: true })) await h.check("journal: my own prompt");
      await h.tap((p) => p.getByRole("button", { name: /^cancel$/i }).first(), "journal: my own cancel", { optional: true });
      await h.tap((p) => p.getByRole("tab", { name: /top priorities/i }).first(), "top priorities pill", { optional: true });
      await h.typeIn((p) => p.getByPlaceholder(/most important/i).first(), "top priority");
      await h.toggle(/other priorities/i, "other priorities");
      await h.toggle(/choose today.s quests/i, "choose today's quests");
      await h.typeIn((p) => p.getByPlaceholder(/respond/i).first(), "toucan respond");
      // The toucan dragged to the right edge: his bubble must stay on screen.
      await h.page.evaluate(() => {
        try {
          localStorage.setItem("welcome-toucan-at", JSON.stringify({ x: window.innerWidth - 40, y: 120 }));
        } catch {}
      });
      await h.goto("/", { welcome: true, name: "welcome-toucan-right" });
      await h.check("toucan at right edge");
      await h.tap(/^the toucan:/i, "toucan saying", { optional: true });
      await h.tap(/^the toucan:/i, "toucan menu", { optional: true });
      await h.check("toucan menu");
      await esc(h);
      // × must close his saying (owner, Nov 2: "closing the toucan phrase isn't working"): fail the check if it stays.
      if (await h.tap(/close what he.s saying/i, "close his saying", { optional: true, expectMove: true })) {
        await h.settle(400);
        const still = await h.page.locator(".toucan-bubble").count();
        if (still) throw new Error(`toucan: his bubble is still there after × (${still})`);
      }
      await h.check("toucan bubble closed");
      // Right-click (a hold on phones) on the Habits button opens its editor: words, icon, which habits (owner, Nov 9).
      {
        const hb = h.page.locator("[data-welcome-root] button[aria-expanded]", { hasText: /habits/i }).first();
        if (await hb.count()) {
          await hb.click({ button: "right" }).catch(() => {});
          await h.settle(450);
          await h.check("habits button editor");
          await hb.click({ button: "right" }).catch(() => {});
          await h.settle(300);
        }
      }
      // His bubble in the spirit's glow, words first (owner, Nov 10: choose the design and interaction styles).
      await h.page.evaluate(() => {
        localStorage.removeItem("welcome-toucan-at");
        localStorage.setItem("toucan-bubble-look", "spirit");
        localStorage.setItem("toucan-bubble-way", "quiet");
      });
      await h.goto("/", { welcome: true, name: "welcome-toucan-spirit" });
      await h.tap(/^the toucan:/i, "toucan saying (spirit, words first)", { optional: true });
      await h.check("toucan spirit bubble, words first");
      await h.tap(/^respond to him/i, "toucan: show the respond line", { optional: true });
      await h.check("toucan spirit bubble, respond line");
      await h.page.evaluate(() => {
        localStorage.setItem("toucan-bubble-look", "parchment");
        localStorage.setItem("toucan-bubble-way", "full");
      });
      await h.goto("/", { welcome: true, name: "welcome-toucan-full" });
      await h.tap(/^the toucan:/i, "toucan saying (everything showing)", { optional: true });
      await h.check("toucan bubble, everything showing");
      await h.page.evaluate(() => {
        localStorage.removeItem("toucan-bubble-look");
        localStorage.removeItem("toucan-bubble-way");
      });
      await h.goto("/", { welcome: true, name: "welcome" });
      await h.tap(/welcome screen settings/i, "arrange welcome", { expectMove: true }); // the "when it opens" panel appears above
      await h.check("arranging");
      await h.tap(/^edit habits/i, "arrange: habit options", { optional: true, expectMove: true });
      await h.check("arranging: habit options");
      await h.tap(/done arranging/i, "done arranging", { expectMove: true });
      await h.tap(/complete check-in/i, "complete check-in", { expectMove: true }); // the card dives away
      await h.settle(2500);
      h.screen = "today-after-welcome";
      await h.check("after check-in");
    },
  },
  {
    // The longest flow was split in two (S3, Nov 22): this is the first half, `today2` the second.
    timeoutMs: 420_000,
    name: "today",
    async run(h) {
      await h.goto("/", { name: "today", reset: true });
      await h.check("loaded");
      await h.toggle(/due soon/i, "due soon");
      // Due soon's reach picker (the owner's recording, Nov 1: it opened underneath Daily Habits).
      if (await h.tap((p) => p.getByRole("button", { name: /counting quests due/i }).first(), "due soon reach", { optional: true })) {
        await h.check("due soon reach picker");
        await esc(h);
      }
      // A Due soon quest's menu offers "Take out of Due soon" (owner, Nov 9); right-click opens it like a held finger.
      if (await h.tap((p) => p.locator('section[aria-label="Due soon"] .quest-dots').first(), "due soon quest menu", { optional: true, expectMove: true })) {
        await h.check("due soon quest menu");
        await esc(h);
      }
      await h.toggle(/additional quests/i, "additional quests");
      await h.toggle(/daily habits/i, "daily habits");
      // (toggle shows it open, then closes it again): open it to tick one.
      // A real click (not el.click() from a script): the browser then counts the tray sliding open as an answer to
      // input, so Today's Quests moving down under it is not reported as a jump (it was, Nov 21: "up to check-in open").
      await h.page.locator("button[aria-expanded='false']", { hasText: /Daily Habits/ }).first().click({ timeout: 3000 }).catch(() => {});
      await h.settle(700);
      // The Check in button folds away as the check-in opens, so it's closed with its ×.
      await h.tap(/^check in/i, "open check-in", { expectMove: true });
      await h.check("check-in open");
      // Last night on Today's dark card: the time under the bedtime ruler must read on dark, and the five sleep faces
      // are solid cream tiles like the bedtime and wake pills (they were a grey wash, Nov 25).
      if (await h.tap(/last night.s sleep time:/i, "check-in: bedtime ruler", { optional: true, expectMove: true })) {
        await h.check("check-in bedtime ruler");
        // Done closes the ruler first, so the faces aren't moving under the tap as it folds away.
        await h.tap((p) => p.getByRole("button", { name: /^done$/i }).first(), "check-in: ruler done", { optional: true, expectMove: true });
      }
      if (await h.tap((p) => p.getByRole("radio", { name: /^good$/i }).first(), "check-in: sleep face", { optional: true })) {
        await h.check("check-in sleep face picked");
      }
      await esc(h);
      // A quest card's board tag opens the board right there: what's on it, and "See quest in board" (owner, Nov 12).
      if (await h.tap((p) => p.locator("[data-board-tag]:not([disabled])").first(), "card: board tag", { optional: true, expectMove: true })) {
        await h.settle(700);
        await h.check("quest card: board popover");
        await esc(h);
      }
      // Quest editor from the first quest card.
      if (await h.tap("text=Pick up medication", "open quest editor", { expectMove: true })) {
        await h.check("quest editor");
        // Complete asks when it was finished (owner, Nov 8): Just now, or Earlier… on the time wheels. Closed again without completing.
        if (await h.tap((p) => p.getByRole("button", { name: /complete (quest|task)/i }).first(), "editor: complete asks when", { optional: true, expectMove: true })) {
          await h.tap((p) => p.locator("[data-complete-when]").getByRole("button", { name: /earlier/i }).first(), "editor: complete earlier", { optional: true, expectMove: true });
          await h.settle(400);
          await h.check("editor: when did you finish");
          // Any earlier day: More… opens the calendar straight away (owner, Nov 21).
          if (await h.tap((p) => p.locator("[data-complete-when]").getByRole("button", { name: /^another day$/i }).first(), "editor: earlier, more", { optional: true, expectMove: true })) {
            await h.settle(400);
            await h.check("editor: earlier, the calendar");
            await h.tap((p) => p.getByRole("dialog", { name: /^another day$/i }).getByRole("button", { name: /^\d{1,2}$/ }).first(), "editor: earlier, pick a day", { optional: true, expectMove: true });
            await h.check("editor: earlier, a day picked");
          }
          await h.tap((p) => p.locator("[data-complete-when]").getByRole("button", { name: /not yet/i }).first(), "editor: not yet", { optional: true });
        }
        // The board tag on the portrait opens the board picker under it (owner, Nov 12).
        if (await h.tap((p) => p.locator("[role=dialog] [data-board-chip]").first(), "editor: board tag", { expectMove: true })) {
          await h.settle(500);
          await h.check("quest editor: board picker");
          await h.tap((p) => p.locator("[role=dialog] [data-board-chip]").first(), "editor: board picker shut", { optional: true, expectMove: true });
        }
        // Arranging the editor: its own Done is the only button, no Save or Complete below (owner, Nov 4, note 1dbf8020).
        if (await h.tap((p) => p.locator("[role=dialog]").getByRole("button", { name: /^arrange the editor$/i }).first(), "editor: arrange", { optional: true, expectMove: true })) {
          await h.settle(400);
          await h.check("quest editor: arranging");
          // Behind popups (owner, Dec 24, Backdrop 2A): the editor's gear links to it, opened over the editor.
          if (await h.tap((p) => p.locator("[data-behind-popups-link]").first(), "editor arrange: behind popups", { optional: true, expectMove: true })) {
            await h.settle(500);
            await h.check("quest editor: behind popups over it");
            await h.tap((p) => p.getByRole("dialog", { name: /behind popups settings/i }).getByRole("button", { name: /^done$/i }).first(), "behind popups: done", { optional: true, expectMove: true });
            await h.settle(300);
          }
          // Location arranges like every part (owner, Nov 4, note 33c04dab): tuck it under More, open it there, bring it back.
          const tuckedPlace = await h.tap((p) => p.locator("[role=dialog]").getByRole("button", { name: /^tuck location under more$/i }).first(), "editor arrange: tuck location", { optional: true, expectMove: true });
          await h.tap((p) => p.locator("[role=dialog]").getByRole("button", { name: /^done arranging$/i }).first(), "editor: done arranging", { optional: true, expectMove: true });
          if (tuckedPlace) {
            await h.settle(300);
            if (await h.tap((p) => p.getByRole("group", { name: "More details" }).getByRole("button", { name: /^location$/i }).first(), "+ location under More", { optional: true, expectMove: true })) {
              await h.settle(400);
              await h.check("quest editor: location under More");
              await h.tap((p) => p.getByRole("group", { name: "More details" }).getByRole("button", { name: /^location$/i }).first(), "+ location shut", { optional: true, expectMove: true });
            }
            if (await h.tap((p) => p.locator("[role=dialog]").getByRole("button", { name: /^arrange the editor$/i }).first(), "editor: arrange again", { optional: true, expectMove: true })) {
              await h.tap((p) => p.locator("[role=dialog]").getByRole("button", { name: /^show location on the surface$/i }).first(), "editor arrange: location back", { optional: true, expectMove: true });
              await h.tap((p) => p.locator("[role=dialog]").getByRole("button", { name: /^done arranging$/i }).first(), "editor: done arranging again", { optional: true, expectMove: true });
            }
          }
        }
        // The XP amount: no box; tapping it selects and pulses the number, with a gold bar for a cursor (owner, Nov 9).
        if (await h.tap((p) => p.locator("[role=dialog] button", { hasText: /^\W*\d+ XP/ }).first(), "editor: XP pill", { optional: true, expectMove: true })) {
          if (await h.tap((p) => p.getByLabel("XP amount").first(), "editor: XP amount", { optional: true })) await h.check("quest editor: XP typed");
          // Stats: share some of the XP with character stats (the tray under the XP bar), then the add-a-stat field.
          // Each stat's share shows under the XP slider (owner's pick, Nov 19: C3, divided, no "+"): checked with 2, 5 and 10 stats.
          await h.page.getByLabel("XP amount").first().fill("60").catch(() => {});
          // With many stats the tray scrolls, so a + can scroll into view as it's tapped.
          const more = (st, expectMove = false) => h.tap((p) => p.getByRole("button", { name: new RegExp(`^more xp to ${st}$`, "i") }).first(), `stats: ${st} +`, { optional: true, expectMove });
          const openTray = async () => { const ok = await h.tap((p) => p.locator("[role=dialog] button", { hasText: /add to stats|^stats$/i }).first(), "editor: stats tray", { optional: true, expectMove: true }); if (ok) await h.settle(700); return ok; };
          const saveTray = () => h.tap((p) => p.locator("[role=dialog]").getByRole("button", { name: /^save$/i }).first(), "stats: save", { optional: true, expectMove: true });
          const line = async (n) => { await h.settle(300); await h.check(`quest editor: stats ${n} under the slider`); };
          if (await openTray()) {
            await more("strength"); await more("strength"); await more("wisdom");
            await h.check("quest editor: stats tray");
            await saveTray();
            await line(2);
            if (await openTray()) {
              for (const st of ["intelligence", "charisma", "dexterity"]) await more(st);
              await saveTray();
              await line(5);
            }
            if (await openTray()) {
              await more("constitution", true);
              for (const name of ["Creativity", "Courage", "Focus", "Kindness"]) {
                if (await h.tap((p) => p.getByRole("button", { name: /a new stat/i }).first(), "stats: new stat", { optional: true, expectMove: true })) {
                  await h.page.getByPlaceholder(/name it/i).first().fill(name).catch(() => {});
                  await h.page.keyboard.press("Enter").catch(() => {});
                  await h.settle(300);
                  await more(name.toLowerCase(), true);
                }
              }
              await h.check("quest editor: new stats added");
              await saveTray();
              await line(10);
            }
          }
          await h.tap((p) => p.locator("[role=dialog] button", { hasText: /^\W*\d+ XP/ }).first(), "editor: XP pill shut", { optional: true, expectMove: true });
        }
        // The extra pills (no "More" fold): open the scales, then the due panel with scheduling and early bonus.
        if (await h.tap((p) => p.getByRole("button", { name: /importance & effort/i }).first(), "editor: scales pill", { optional: true, expectMove: true })) await h.check("quest editor: scales");
        // The When pill (When 2): "When", "Within a week", "Around Fri", "By Fri · Thu 3pm", "Due today", "Overdue".
        if (await h.tap((p) => p.locator("[role=dialog] button.qe-fact[data-tour=fact-due]").first(), "editor: when", { optional: true, expectMove: true })) {
          await h.check("quest editor: when panel");
          // Complete by: a range (Flexible), the switch, Fixed with its early bonus line, then folded to one pill.
          const panel = (p) => p.locator("[data-when-panel]").first();
          if (await h.tap((p) => panel(p).getByRole("button", { name: /^within a week$/i }).first(), "when: within a week", { optional: true, expectMove: true })) {
            await h.check("quest editor: when, flexible within a week");
            if (await h.tap((p) => p.locator("[data-when-firm]").getByRole("button", { name: /^fixed$/i }).first(), "when: fixed", { optional: true, expectMove: true })) {
              await h.check("quest editor: when, fixed");
              if (await h.tap((p) => p.locator("[data-when-early]").getByRole("button", { name: /early bonus/i }).first(), "when: early bonus", { optional: true, expectMove: true })) await h.check("quest editor: when, early bonus open");
            }
            if (await h.tap((p) => p.locator("[data-when-firm]").getByRole("button", { name: /^done$/i }).first(), "when: done picking", { optional: true, expectMove: true })) await h.check("quest editor: when, folded to one pill");
            await h.tap((p) => p.locator("[data-when-face]").first(), "when: change the date", { optional: true, expectMove: true });
          }
          // Other…: the month calendar (owner, Nov 7: "the due date picker isn't working"; it opened off screen in the adventure theme).
          await h.tap((p) => panel(p).getByRole("button", { name: /^other/i }).first(), "when: other", { optional: true, expectMove: true });
          if (await h.tap((p) => p.locator('[role=dialog] button[aria-label="Complete by date"]').first(), "editor: complete by calendar", { optional: true, expectMove: true })) {
            await h.check("quest editor: complete by calendar");
            const cal = h.page.locator('[role=dialog][aria-label="Complete by date"]').last();
            const box = await cal.boundingBox().catch(() => null);
            const vh = h.page.viewportSize()?.height ?? 844;
            if (!box || box.y < 0 || box.y + box.height > vh + 1) throw new Error(`quest editor: the complete-by calendar isn't on screen (${JSON.stringify(box)})`);
            await cal.locator("button", { hasText: /^20$/ }).first().click();
            await h.settle(300);
          }
          // WH-8A: one Time pill: Any time · A window · Exact time (the window is a range for the auto-scheduler).
          await h.tap((p) => p.locator("[data-when-time] button[aria-expanded]").first(), "editor: time pill", { optional: true, expectMove: true });
          await h.tap((p) => p.locator("[data-when-time] [role=group] button", { hasText: /^A window$/ }).first(), "editor: time, a window", { optional: true, expectMove: true });
          // FL-2A: Between shows the one bar (gold can be done, green best).
          if (await h.tap((p) => p.locator("[data-when-time] button", { hasText: /^Between$/ }).first(), "editor: time, between", { optional: true, expectMove: true })) await h.check("quest editor: window bar");
          if (await h.tap((p) => p.locator("[data-when-time] button", { hasText: /^Before$/ }).first(), "editor: time, before", { optional: true, expectMove: true })) {
            await h.check("quest editor: sometime before");
            await h.tap((p) => p.locator("[data-when-time] [role=group] button", { hasText: /^Any time$/ }).first(), "editor: time, any", { optional: true, expectMove: true });
          }
          // Exact time: the day drawn in place to pick a time (no popup). "Any time" folded the pill, so open it again.
          if (!(await h.page.locator("[data-when-time] [role=group]").count().catch(() => 0)) || !(await h.page.locator("[data-when-time] [role=group]").first().isVisible().catch(() => false))) await h.tap((p) => p.locator("[data-when-time] button[aria-expanded]").first(), "editor: time pill again", { optional: true, expectMove: true });
          await h.tap((p) => p.locator("[data-when-time] [role=group] button", { hasText: /^Exact time$/ }).first(), "editor: time, exact", { optional: true, expectMove: true });
          // The day drawn in place to pick a time (no popup).
          // When 3: the real calendar, small, in place. Tap a spot, Auto-schedule, the next day, Done.
          // Exact time opens the small calendar by itself; with a time already set, "Change" opens it.
          if (!(await h.page.locator("[data-mini-calendar]").count().catch(() => 0))) await h.tap((p) => p.locator("[data-when-slot] button", { hasText: /^(Pick a time|Change)$/ }).first(), "editor: pick a time", { optional: true, expectMove: true });
          if (await h.page.locator("[data-mini-calendar]").count().catch(() => 0)) {
            await h.find((p) => p.locator("[data-mini-calendar] [data-cal-hit]").first()).waitFor({ timeout: 8000 }).catch(() => h.note?.("mini calendar: no grid"));
            await h.check("quest editor: mini calendar");
            if (await h.tap((p) => p.locator("[data-mini-calendar] [data-cal-hit]").first(), "mini calendar: tap a spot", { optional: true, expectMove: true })) await h.check("mini calendar: placed");
            if (await h.tap((p) => p.locator("[data-mini-calendar]").getByRole("button", { name: /^auto-schedule$/i }).first(), "mini calendar: auto-schedule", { optional: true, expectMove: true })) await h.check("mini calendar: auto-scheduled");
            if (await h.tap((p) => p.locator("[data-mini-calendar]").getByRole("button", { name: /^later days$/i }).first(), "mini calendar: next day", { optional: true, expectMove: true })) await h.check("mini calendar: next day");
            await h.tap((p) => p.getByRole("button", { name: /^done$/i }).last(), "mini calendar: done", { optional: true, expectMove: true });
          }
        }
        await h.typeIn((p) => p.locator("[role=dialog] input, [role=dialog] textarea").first(), "quest editor title");
        // The portrait picker with the keyboard up: it sits above the keyboard (owner's recording, Nov 3).
        if (await h.tap((p) => p.getByTitle("Change the portrait").first(), "portrait picker", { optional: true, expectMove: true })) {
          await h.check("portrait picker");
          await h.typeIn((p) => p.getByPlaceholder(/describe the portrait/i).first(), "portrait description");
          await h.page.keyboard.press("Escape");
          await h.settle(300);
        }
        await h.tap(/^close$|^×$/i, "close quest editor", { optional: true });
        await esc(h);
      }
      // A habit with sub-habits: tapping its card shows them inside the card (owner, Nov 2).
      // (Daily Habits is already open from the toggle above; tapping its header again would close it.)
      // (Daily Habits is open from the toggle above.) Clicked from the page, since the card can sit under the bottom bar on a phone.
      const vit = h.page.locator(".habit-row", { hasText: "Vitamins before 12pm" }).first().getByRole("button", { name: /Vitamins before 12pm/ }).first();
      if (await vit.count()) {
        // Centred first (so the bottom bar isn't over it), then a real click, so the card growing counts as an answer to input.
        await vit.evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
        await vit.click({ timeout: 3000 }).catch(() => vit.evaluate((el) => el.click()).catch(() => {}));
        await h.settle(600);
        await h.check("habit sub-habits open");
        // Idea D (owner, Nov 18): the count line under the name changes as one is ticked; a dotted thread joins the checks.
        await h.page.locator(".habit-row", { hasText: "Vitamins before 12pm" }).first().getByRole("checkbox", { name: /^B12/ }).first().evaluate((el) => el.click()).catch(() => {});
        await h.settle(600);
        await h.check("habit sub-habit ticked");
        // Its editor shows today's ticks on the sub-habit rows too (owner's note 7ba2172e).
        await h.page.locator(".habit-row", { hasText: "Vitamins before 12pm" }).first().getByRole("checkbox", { name: /^B12/ }).first().dispatchEvent("contextmenu").catch(() => {});
        await h.settle(300);
        if (await h.tap((p) => p.getByRole("menuitem", { name: /edit sub-habits/i }).first(), "edit sub-habits from a sub-habit", { optional: true, expectMove: true })) {
          await h.check("habit editor: ticked sub-habit shown");
          const ok = await h.page.getByRole("dialog").getByRole("checkbox", { name: /^untick b12/i }).count().catch(() => 0);
          if (!ok) h.record({ kind: "sub-habit-tick", severity: "error", target: "habit editor", detail: "B12 ticked on its card but not in the habit editor" });
          // "Done after any one" (owner, Nov 28): the gold switch under Sub-habits; on hides "optional", off again leaves nothing to save.
          if (await h.tap((p) => p.getByRole("dialog").getByRole("switch", { name: /done after any one/i }).first(), "habit editor: done after any one on", { optional: true })) {
            await h.settle(300);
            await h.check("habit editor: done after any one on");
            await h.tap((p) => p.getByRole("dialog").getByRole("switch", { name: /done after any one/i }).first(), "habit editor: done after any one off", { optional: true });
            await h.settle(300);
          } else h.record({ kind: "steps-any", severity: "error", target: "habit editor", detail: "No \"Done after any one\" switch for a habit with three sub-habits" });
          await h.tap((p) => p.getByRole("dialog").getByRole("button", { name: /^close$/i }).last(), "close habit editor", { optional: true, expectMove: true });
          await h.settle(400);
          // A real click to fold the card again, so its shrinking counts as an answer to input.
          await vit.evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
          await vit.click({ timeout: 3000 }).catch(() => vit.evaluate((el) => el.click()).catch(() => {}));
        } else await vit.evaluate((el) => el.click()).catch(() => {});
        await h.settle(300);
      }
      // Schedule a quest from its ⋯ menu: the day drawn, tap a time (repeat ask 10).
      if (await h.tap((p) => p.getByRole("button", { name: /^quest actions$/i }).first(), "quest menu for schedule", { optional: true })) {
        if (await h.tap((p) => p.getByText(/^(re)?schedule…$|^(re)?schedule on calendar$/i).first(), "schedule picker", { optional: true, expectMove: true })) {
          await h.settle(1200);
          await h.check("schedule window");
          await h.tap((p) => p.locator("[aria-label^='Your ']").first(), "pick a time", { optional: true });
          await h.check("schedule window: red line on the time");
          await esc(h);
        } else await esc(h);
      }
      // A quest's ⋯ menu.
      if (await h.tap((p) => p.getByRole("button", { name: /^quest actions$/i }).first(), "quest menu", { optional: true })) {
        await h.check("quest menu");
        await esc(h);
      }
      // Snooze from a quest's ⋯: a small menu beside the card (1 hour, Tomorrow, Other; owner, Nov 4).
      if (await h.tap((p) => p.locator("li", { hasText: "Pick up medication" }).getByRole("button", { name: /^quest actions$/i }).last(), "quest menu for snooze", { optional: true })) {
        if (await h.tap((p) => p.getByRole("menuitem", { name: /snooze/i }).first(), "snooze menu", { optional: true, expectMove: true })) {
          await h.check("snooze menu");
          await h.tap("text=Other…", "snooze other", { optional: true, expectMove: true });
          await h.check("snooze menu: other");
        }
        await esc(h);
        await esc(h);
      }
      // Move… on a quest in Today's Quests: Additional Quests or a board, inside the menu (owner, Nov 4).
      if (await h.tap((p) => p.locator("li", { hasText: "Pick up medication" }).getByRole("button", { name: /^quest actions$/i }).last(), "quest menu for move", { optional: true })) {
        if (await h.tap((p) => p.getByRole("menuitem", { name: /^move/i }).first(), "move", { optional: true, expectMove: true })) {
          await h.check("move menu");
          if (await h.tap((p) => p.getByRole("menuitem", { name: /quest board/i }).first(), "move to a board", { optional: true, expectMove: true })) {
            await h.settle(600);
            await h.check("move menu: boards");
          }
        }
        await esc(h);
        await esc(h);
        await esc(h);
      }
      // Archive asks Fail / Archive / Delete; Fail writes its reason on the menu's parchment (owner, Nov 9).
      if (await h.tap((p) => p.locator("li", { hasText: "Pick up medication" }).getByRole("button", { name: /^quest actions$/i }).last(), "quest menu for archive", { optional: true })) {
        if (await h.tap((p) => p.getByRole("menuitem", { name: /^archive/i }).first(), "archive choices", { optional: true, expectMove: true })) {
          await h.check("archive choices");
          if (await h.tap((p) => p.getByRole("button", { name: /mark as failed/i }).first(), "quest failure", { optional: true, expectMove: true })) await h.check("quest failure form");
        }
        await esc(h);
        await esc(h);
        await esc(h);
      }
      // A quest with steps: tapping its card slides the steps tray open under it (repeat ask 9: no overlap).
      if (await h.tap("text=read chapter four", "steps tray", { optional: true, expectMove: true })) {
        await h.settle(500);
        await h.check("steps tray open");
        // Sub-quests in the editor: labelled Done / Share of XP rows, each % typed over in place (owner, Nov 4).
        const editSubs = h.page.getByRole("button", { name: /edit sub-quests/i }).first();
        if (await editSubs.isVisible().catch(() => false)) {
          await editSubs.evaluate((el) => el.click());
          await h.page.waitForTimeout(1500);
          // In the fake database the card can come back closed (a refresh); open the editor from its ⋯ menu instead.
          if (!(await h.page.getByText("Share of XP").count())) {
            await h.page.locator("text=read chapter four").first().click({ button: "right" }).catch(() => {});
            await h.page.waitForTimeout(600);
            await h.page.getByRole("menuitem", { name: /^edit/i }).first().click({ timeout: 3000 }).catch(() => {});
          }
          await h.page.getByPlaceholder(/quest title/i).first().waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
          await h.settle(800);
          await h.page.getByText("Share of XP").first().scrollIntoViewIfNeeded().catch(() => {});
          await h.check("editor sub-quests");
          if (await h.tap((p) => p.getByRole("button", { name: /share of the quest's xp.*tap to change/i }).first(), "type a share", { optional: true })) await h.check("share typed in place");
          await esc(h);
          await esc(h);
        }
        await h.tap("text=read chapter four", "steps tray close", { optional: true, expectMove: true });
      }
      // Log progress from a card (tap its % or "12 of 32 pages"): − / + and a number, in place.
      if (await h.tap((p) => p.getByTitle("Log progress").first(), "log progress", { optional: true, expectMove: true })) {
        await h.check("progress stepper");
        await h.tap((p) => p.getByTitle("Log progress").first(), "close progress stepper", { optional: true, expectMove: true });
      }
      // The compass left of Today's Quests: a focusing question, with Prioritize and Auto-schedule under it (owner, Nov 12).
      const compass = (p) => p.getByRole("button", { name: /^focus: a question/i }).first();
      await h.page.hover("text=Today's Quests").catch(() => {});
      if (await h.tap(compass, "compass", { expectMove: true })) {
        await h.settle(600);
        await h.check("compass: question and tools");
      }
    },
  },
  {
    // Second half of the old `today` flow (split in S3, Nov 22: the whole flow ran past its time limit on a phone).
    timeoutMs: 420_000,
    name: "today2",
    async run(h) {
      await h.goto("/", { name: "today2" });
      await h.check("loaded");
      const compass = (p) => p.getByRole("button", { name: /^focus: a question/i }).first();
      await h.page.hover("text=Today's Quests").catch(() => {});
      await h.tap(compass, "compass", { optional: true, expectMove: true });
      await h.settle(600);
      // Prioritize: today's quests first, one five-part bar, Save, skip by swipe, additional quests behind a button.
      if (await h.tap((p) => p.getByRole("button", { name: /^prioritize$/i }).first(), "prioritize", { expectMove: true })) {
        await h.settle(1200);
        await h.check("prioritize cards");
        // Tap a card: a short preview (a second tap opens the editor).
        if (await h.tap((p) => p.locator("[data-prioritize-preview]").first(), "prioritize preview", { optional: true, expectMove: true })) {
          await h.settle(400);
          await h.check("prioritize preview");
        }
        await h.tap((p) => p.locator("[data-prioritize-card]").getByRole("button", { name: /add a due or plan-by date|due|plan/i }).first(), "card dates", { optional: true, expectMove: true });
        await h.check("prioritize card dates");
        const bars = h.page.locator("[data-prioritize-card] [data-prioritize-bars]").first();
        if (await bars.count()) {
          const r = await bars.boundingBox();
          // Tap the third part, then Save.
          if (r) await h.page.mouse.click(r.x + r.width * 0.5, r.y + r.height / 2);
          await h.settle(300);
          await h.check("prioritize: 3 of 5 chosen");
          await h.tap((p) => p.locator("[data-prioritize-save]").first(), "save the priority", { optional: true, expectMove: true });
          await h.settle(600);
          await h.check("prioritize: saved, next");
        }
        await h.tap((p) => p.locator("[data-prioritize]").getByRole("button", { name: /^snooze…$/i }).first(), "card snooze", { optional: true, expectMove: true });
        await h.check("prioritize snooze row");
        await h.tap((p) => p.getByRole("tab", { name: /^list$/i }).first(), "prioritize list", { optional: true, expectMove: true });
        await h.check("prioritize list");
        await h.tap((p) => p.locator("[data-prioritize]").getByRole("button", { name: /due and plan-by dates/i }).first(), "list dates", { optional: true, expectMove: true });
        await h.check("prioritize list dates");
        if (await h.tap((p) => p.locator("[data-prioritize-more]").first(), "additional quests", { optional: true, expectMove: true })) {
          await h.settle(400);
          await h.check("prioritize: additional quests");
        }
        await h.tap((p) => p.getByRole("tab", { name: /^cards$/i }).first(), "back to cards", { optional: true, expectMove: true });
        // Habits in the day's plan (owner, Nov 14): pick one for today, mark one core, let one rest.
        if (await h.tap((p) => p.locator("[data-prioritize-kind=habits]").first(), "prioritize habits", { optional: true, expectMove: true })) {
          await h.settle(1200);
          await h.check("prioritize habits");
          await h.tap((p) => p.locator("[data-prioritize-habit]").first().getByRole("button", { name: /^today$/i }), "habit: today", { optional: true });
          await h.tap((p) => p.locator("[data-prioritize-habit]").nth(1).getByRole("button", { name: /core habit/i }), "habit: core", { optional: true });
          await h.tap((p) => p.locator("[data-prioritize-habit]").nth(2).getByRole("button", { name: /^rest$/i }), "habit: rest", { optional: true });
          await h.settle(800);
          await h.check("prioritize habits chosen");
        }
        await esc(h);
        // The chosen habits sit inside Today's Quests.
        await h.settle(1500);
        if (await h.page.locator("[data-habits-in-today]").first().isVisible().catch(() => false)) await h.check("habits in Today's Quests");
      }
      // Auto-schedule from the compass: a popup with today's quests, right on Today (owner, Nov 12: not the calendar screen).
      await h.settle(500);
      if (!(await h.page.getByRole("button", { name: /^auto-schedule$/i }).first().isVisible().catch(() => false))) await h.tap(compass, "compass again", { optional: true, expectMove: true });
      if (await h.tap((p) => p.getByRole("button", { name: /^auto-schedule$/i }).first(), "auto-schedule today", { expectMove: true })) {
        await h.settle(2500);
        if (!/^\/($|\?)/.test(new URL(h.page.url()).pathname + "")) throw new Error("Auto-schedule left Today: " + h.page.url());
        await h.check("auto-schedule popup on Today");
        await esc(h);
      }
    },
  },
  {
    // Tabs that feel instant (owner, Nov 22): tapping a bottom-bar tab commits at once onto the tab's stand-in
    // (its loading.tsx) and the slide plays there; the real screen then replaces it in place. The screen's data
    // is held back here (the fake database answers 1.4s late while a tab loads), so the stand-in moment can be
    // seen and screenshot. A tab whose screen the app had already preloaded may open at once with no stand-in:
    // that's fine (nothing to wait for), so it's noted, not an error.
    name: "tabsinstant",
    timeoutMs: 300_000,
    async run(h) {
      const slowDb = (ms) => fetch(`http://127.0.0.1:${h.dbPort ?? 54329}/__delay?ms=${ms}`, { method: "POST" }).catch(() => {});
      const TABS = [["/calendar", "Calendar"], ["/boards", "Quests"], ["/insights", "Insights"], ["/feed", "Friends"], ["/", "Today"]];
      // Two passes. "cached": as the app runs, every tab but the Calendar is preloaded and opens at once (no
      // stand-in needed). "uncached": every preload is refused (as when they've gone stale), so each tab is
      // fetched on the tap and shows its stand-in while its data loads.
      const refusePreloads = async (route) => {
        const req = route.request();
        if (req.headers()["next-router-prefetch"]) return route.abort().catch(() => {});
        return route.continue().catch(() => {});
      };
      for (const pass of ["cached", "uncached"]) {
        if (pass === "uncached") await h.page.route(/_rsc=/, refusePreloads);
        await h.goto("/", { name: "tabsinstant" });
        await h.settle(1200);
        let shownAny = false;
        for (const [href, label] of TABS) {
          const tab = h.page.locator(`nav[data-app-nav] a[href="${href}"]`);
          if (!(await tab.count())) { h.record({ kind: "tabsinstant", severity: "error", target: label, detail: `no ${href} tab` }); continue; }
          // A finger resting on the tab starts its prefetch (the Calendar is prefetched only then); let that land first.
          if (pass === "cached") {
            await tab.dispatchEvent("pointerdown").catch(() => {});
            await h.settle(1000);
          }
          // Long enough in the uncached pass for the check's own audit to finish while the stand-in still shows.
          await slowDb(pass === "cached" ? 1400 : 3500);
          await tab.click({ timeout: 3000 }).catch(() => {});
          const shown = await h.page.waitForSelector("main[data-standin]", { timeout: 2500 }).then(() => true).catch(() => false);
          const name = pass === "cached" ? label : `${label} (not preloaded)`;
          if (!shown) {
            const already = await h.page.evaluate((p) => location.pathname === p && !!document.querySelector("main:not([data-standin])"), href);
            if (!already) h.record({ kind: "tabsinstant", severity: "error", target: label, detail: `${href} (${pass}): neither a stand-in nor the screen showed after the tap` });
          } else {
            shownAny = true;
            await h.settle(150);
            await h.check(`${name}: stand-in, mid-slide`);
            await h.settle(500);
            if (await h.page.locator("main[data-standin]").count()) await h.check(`${name}: stand-in, at rest`);
            // TI-6: the +, the chat button, the bell and the corner button stay through the switch.
            if (await h.page.locator("main[data-standin]").count()) {
              const missing = await h.page.evaluate(() => {
                const has = (sel) => !!document.querySelector(sel);
                return [
                  !has("button.fab-ring") && "the +",
                  !has('button[aria-label="Feedback (F)"]') && "the chat button",
                  !has("button[data-bell]") && "the bell",
                  !has("a[data-owl-cage]") && "the corner button",
                ].filter(Boolean);
              });
              if (missing.length) h.record({ kind: "tabsinstant", severity: "error", target: label, detail: `${href} (${pass}): missing on the stand-in: ${missing.join(", ")}` });
            }
          }
          await h.page.waitForSelector("main[data-standin]", { state: "detached", timeout: 15000 }).catch(() => h.record({ kind: "tabsinstant", severity: "error", target: label, detail: `${href} (${pass}): the stand-in never gave way to the screen` }));
          await slowDb(0);
          await h.settle(700);
          if (await h.page.evaluate(() => document.documentElement.hasAttribute("data-nav-pending"))) h.record({ kind: "tabsinstant", severity: "error", target: label, detail: `${href} (${pass}): the wait marker stayed on after the screen loaded` });
          await h.check(`${name}: loaded`);
        }
        if (!shownAny) h.record({ kind: "tabsinstant", severity: "error", target: "tabs", detail: `${pass}: no tab showed its stand-in while its data loaded` });
      }
      await h.page.unroute(/_rsc=/, refusePreloads);
      // A popup over a tab never shows a stand-in under it.
      await slowDb(0);
      await h.goto("/settings", { name: "tabsinstant-settings" });
      if (await h.page.locator("main[data-standin]").count()) h.record({ kind: "tabsinstant", severity: "error", target: "settings", detail: "a stand-in showed under Settings" });
    },
  },
  {
    // Drag a quest on a board into one of its sub-boards (owner, Dec 5: "Should be able to drag a quest
    // in this board into a sub-board"): the sub-board under the finger takes a gold outline, and the
    // quest flies into it when let go (Dec 6: "make sure there's an animation as the goal goes into the board").
    name: "subdrag",
    async run(h) {
      await h.goto("/boards", { name: "subdrag" });
      const href = await h.page.locator("main a[href^='/boards/']", { hasText: "Home & garden" }).first().getAttribute("href").catch(() => null);
      if (!href) return h.record({ kind: "no-board", severity: "error", target: "subdrag", detail: "no Home & garden board link" });
      await h.goto(href.split("?")[0], { name: "subdrag" });
      await h.settle(900);
      await h.check("board with sub-boards");
      const quest = h.page.locator("main [data-task-id]", { hasText: "Repot the fiddle-leaf fig" }).first();
      const target = h.page.locator("main [data-drop-board]", { hasText: "Garden beds" }).first();
      await target.scrollIntoViewIfNeeded().catch(() => {});
      const a = await quest.boundingBox().catch(() => null);
      const b = await target.boundingBox().catch(() => null);
      if (!a || !b) return h.record({ kind: "no-drag", severity: "error", target: "subdrag", detail: `no ${a ? "" : "quest "}${b ? "" : "sub-board"}` });
      await h.page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await h.page.mouse.down();
      await h.page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 - 14, { steps: 3 });
      await h.settle(200);
      await h.check("holding a quest", { scroll: false });
      await h.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 14 });
      await h.settle(250);
      const over = await h.page.locator("[data-drop-board][data-quest-over]").count();
      if (!over) h.record({ kind: "subdrag", severity: "error", target: "subdrag", detail: "Garden beds didn't light up under the quest" });
      await h.check("quest over Garden beds", { scroll: false });
      await h.page.mouse.up();
      await h.page.waitForTimeout(160);
      await h.page.screenshot({ path: `${h.outDir ?? "ui-check-out"}/subdrag-flying-${h.page.viewportSize()?.width}.png` }).catch(() => {});
      await h.page.waitForTimeout(150);
      const glow = await h.page.locator("[data-drop-board][data-quest-landing]").count();
      if (!glow) h.record({ kind: "subdrag", severity: "warn", target: "subdrag", detail: "Garden beds didn't glow as it took the quest" });
      await h.settle(1500);
      const left = await h.page.locator("main [data-task-id]", { hasText: "Repot the fiddle-leaf fig" }).count();
      if (left) h.record({ kind: "subdrag", severity: "error", target: "subdrag", detail: "the quest is still on Home & garden after the drop" });
      await h.check("quest moved into Garden beds");
    },
  },
  {
    // The bottom bar's tabs reorder by dragging a tab (owner, Nov 14); the screen slide follows the new order.
    name: "navorder",
    async run(h) {
      await h.goto("/", { name: "navorder" });
      await h.settle(1200);
      const hrefs = () => h.page.$$eval("nav[data-app-nav] [data-nav-slot] a[href]", (as) => as.map((a) => a.getAttribute("href")));
      const drag = async (from, to, label) => {
        const a = await h.page.locator(`nav[data-app-nav] a[href="${from}"]`).boundingBox().catch(() => null);
        const b = await h.page.locator(`nav[data-app-nav] a[href="${to}"]`).boundingBox().catch(() => null);
        if (!a || !b) return h.record({ kind: "no-drag", severity: "error", target: "navorder", detail: `no ${from} or ${to} tab` });
        await h.page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
        await h.page.mouse.down();
        await h.page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2, { steps: 3 });
        await h.page.mouse.move(b.x + b.width / 2 + (to === "/feed" ? 10 : -10), b.y + b.height / 2, { steps: 12 });
        await h.settle(250);
        await h.check(label);
        await h.page.mouse.up();
        await h.settle(700);
      };
      await drag("/calendar", "/feed", "dragging the Calendar tab");
      const after = await hrefs();
      if (after[after.length - 1] !== "/calendar") h.record({ kind: "nav-order", severity: "error", target: "navorder", detail: `Calendar didn't move to the end: ${after.join(" ")}` });
      await h.check("Calendar tab moved to the end");
      // Today → Calendar is now a step to the right: the screen leaves to the left.
      await h.page.locator('nav[data-app-nav] a[href="/calendar"]').click({ timeout: 3000 }).catch(() => {});
      // data-enter is the slide once the route commits; data-nav-pending the direction before it, or
      // "standin" (not a direction: the tab's stand-in is up and the screen still loading).
      const dir = await h.page.evaluate(() => {
        const html = document.documentElement;
        const pending = html.getAttribute("data-nav-pending");
        return html.getAttribute("data-enter") ?? (pending === "standin" ? null : pending);
      });
      if (dir && dir !== "nav-forward") h.record({ kind: "nav-order", severity: "error", target: "navorder", detail: `slide to the moved Calendar went ${dir}` });
      await h.page.waitForURL(/\/calendar/, { timeout: 15000 }).catch(() => {});
      await h.settle(1500);
      await h.check("calendar after the reordered tab");
      const kept = await hrefs();
      if (kept[kept.length - 1] !== "/calendar") h.record({ kind: "nav-order", severity: "error", target: "navorder", detail: `order not kept on the next screen: ${kept.join(" ")}` });
      // Put it back for the flows after this one.
      await drag("/calendar", "/boards", "dragging Calendar back");
      const back = await hrefs();
      if (back[0] !== "/calendar") h.record({ kind: "nav-order", severity: "warn", target: "navorder", detail: `couldn't put Calendar back: ${back.join(" ")}` });
    },
  },
  {
    // Today's day calendar beside Today (owner, Nov 12): side by side on a tablet, a slide-out tab on a phone;
    // a quest card dragged onto it shows where it lands and goes there; the place panel's driving time; the card's look.
    name: "todaycal",
    async run(h) {
      await h.goto("/", { name: "todaycal" });
      await h.settle(1500);
      await h.check("today with its calendar");
      if (h.isPhone && (await h.tap((p) => p.locator("[data-today-cal-tab]").first(), "calendar tab", { expectMove: true }))) {
        await h.settle(600);
        await h.check("calendar slid out");
        // The slim date bar: › moves a day (the header then offers Back to today), which brings it back.
        await h.page.evaluate(() => document.querySelector("[data-cal-scroller]")?.scrollTo(0, 0)).catch(() => {});
        await h.settle(400);
        if (await h.tap((p) => p.getByRole("button", { name: "The day after" }).first(), "calendar: the day after", { optional: true })) {
          await h.settle(1200);
          await h.check("calendar on another day: Back to today");
          await h.tap((p) => p.getByRole("button", { name: "Back to today" }).first(), "calendar: back to today", { optional: true });
          await h.settle(1200);
        }
        await dateInTitleSteps(h);
        // Open › to the full calendar, then drag the days slider and pinch-free zoom: the owner saw it not draw
        // properly and the app crash here on his iPhone (Nov 25).
        if (await h.tap((p) => p.getByRole("link", { name: /^open (calendar|›)$/i }).first(), "open the full calendar", { optional: true, expectMove: true })) {
          await h.settle(1500);
          await h.check("full calendar from today's slide-out");
          const zoom = h.page.locator("[data-days-zoom] input[type=range]").first();
          const zb = (await zoom.count()) ? await zoom.boundingBox().catch(() => null) : null;
          if (zb) {
            // A real drag, end to end and back, the way a thumb slides it.
            await h.page.mouse.move(zb.x + zb.width - 4, zb.y + zb.height / 2);
            await h.page.mouse.down();
            await h.page.mouse.move(zb.x + 4, zb.y + zb.height / 2, { steps: 25 });
            await h.page.mouse.move(zb.x + zb.width * 0.6, zb.y + zb.height / 2, { steps: 20 });
            await h.page.mouse.up();
            await h.settle(2000);
            await h.page.evaluate(() => (window.__uiShifts || []).splice(0)).catch(() => {});
            await h.check("full calendar: days slider dragged");
            // The same with a finger (iPhone sends touches, not a mouse), all the way out to the most days and back.
            const tb = await zoom.boundingBox().catch(() => null);
            if (tb) {
              const cdp = await h.page.context().newCDPSession(h.page);
              const y = tb.y + tb.height / 2;
              const touch = (type, x) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
              await touch("touchStart", tb.x + tb.width * 0.6);
              for (let i = 0; i <= 30; i++) await touch("touchMove", tb.x + tb.width * 0.6 - (tb.width * 0.6 - 2) * (i / 30)), await h.page.waitForTimeout(16);
              await touch("touchEnd", tb.x + 2);
              await h.settle(2500);
              const t2 = await zoom.boundingBox().catch(() => null);
              if (t2) {
                const y2 = t2.y + t2.height / 2;
                const touch2 = (type, x) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: y2 }] });
                await touch2("touchStart", t2.x + 2);
                for (let i = 0; i <= 30; i++) await touch2("touchMove", t2.x + 2 + (t2.width - 4) * (i / 30)), await h.page.waitForTimeout(16);
                await touch2("touchEnd", t2.x + t2.width - 2);
              }
              await h.settle(2500);
              await cdp.detach().catch(() => {});
              await h.page.evaluate(() => (window.__uiShifts || []).splice(0)).catch(() => {});
              await h.check("full calendar: days slider by finger, out and back");
              if (process.env.UI_CHECK_MEASURE) {
                await h.goto("/calendar?view=day", { name: "todaycal" });
                await h.settle(1500);
                const cdp2 = await h.page.context().newCDPSession(h.page);
                await cdp2.send("Emulation.setCPUThrottlingRate", { rate: 4 });
                const r = await h.page.evaluate(async () => {
                  const el = document.querySelector("[data-days-zoom] input[type=range]");
                  if (!el) return null;
                  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
                  const long = [];
                  const po = new PerformanceObserver((l) => l.getEntries().forEach((e) => long.push(Math.round(e.duration))));
                  po.observe({ type: "longtask", buffered: false });
                  const heap0 = performance.memory?.usedJSHeapSize ?? 0;
                  const t0 = performance.now();
                  let frames = 0;
                  for (let k = 0; k < 3; k++)
                    for (let i = 0; i <= 60; i++) {
                      const v = k % 2 ? 1000 * (i / 60) : 1000 * (1 - i / 60);
                      set.call(el, String(Math.round(v)));
                      el.dispatchEvent(new Event("input", { bubbles: true }));
                      await new Promise((res) => requestAnimationFrame(() => res()));
                      frames++;
                    }
                  const ms = performance.now() - t0;
                  await new Promise((res) => setTimeout(res, 300));
                  po.disconnect();
                  return { frames, msPerFrame: Math.round(ms / frames), longTasks: long.length, worst: Math.max(0, ...long), heap0: Math.round(heap0 / 1e6), heap1: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6), nodes: document.querySelectorAll("*").length };
                }).catch((e) => ({ err: String(e).slice(0, 200) }));
                await cdp2.send("Emulation.setCPUThrottlingRate", { rate: 1 });
                await cdp2.detach().catch(() => {});
                h.record({ kind: "measure", severity: "warn", target: "calendar slider x4 cpu", detail: JSON.stringify(r) });
                await h.settle(3000);
                const m =await h.page.evaluate(() => ({ nodes: document.querySelectorAll("*").length, heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6), url: location.search })).catch(() => null);
                h.record({ kind: "measure", severity: "warn", target: "calendar", detail: JSON.stringify(m) });
              }
            }
          } else h.record({ kind: "zoom", severity: "error", target: "days zoom", detail: "No days slider on the calendar opened from Today" });
          await h.goto("/", { name: "todaycal" });
          await h.settle(1200);
        } else {
          await h.tap((p) => p.getByRole("button", { name: /^close the calendar$/i }).first(), "calendar away", { optional: true, expectMove: true });
          await h.settle(500);
        }
      }
      if (!h.isPhone) await dateInTitleSteps(h);
      if (!h.isPhone) {
        // Drag the first of Today's Quests onto 2 PM with a mouse.
        const card = h.page.locator(".quest-card", { hasText: "Relational Leadership" }).first();
        await card.scrollIntoViewIfNeeded().catch(() => {});
        await h.settle(300);
        const cell = h.page.locator("[data-today-cal] [data-cal-hit]").first();
        const cb = await card.boundingBox().catch(() => null);
        const hb = await cell.boundingBox().catch(() => null);
        if (cb && hb) {
          await h.page.mouse.move(cb.x + 40, cb.y + 20);
          await h.page.mouse.down();
          await h.page.mouse.move(cb.x + 60, cb.y + 30, { steps: 4 });
          const hb2 = (await cell.boundingBox().catch(() => null)) ?? hb;
          await h.page.mouse.move(hb2.x + hb2.width / 2, Math.max(hb2.y + 40, 300), { steps: 14 });
          await h.settle(300);
          await h.check("dragging a card over the calendar");
          await h.page.mouse.up();
          await h.settle(1200);
          await h.check("card dropped on the calendar");
        } else h.record({ kind: "no-drag", severity: "warn", target: "todaycal", detail: "no card or calendar to drag between" });
      }
      // The place pill: driving time; and the card's colour or picture.
      if (await h.tap((p) => p.locator(".quest-card").first(), "open a quest", { optional: true, expectMove: true })) {
        await h.settle(800);
        if (await h.tap((p) => p.getByRole("button", { name: /^add a place$|^place:/i }).first(), "place pill", { optional: true, expectMove: true })) {
          await h.tap((p) => p.getByRole("button", { name: /^20 min$/i }).first(), "drive 20 min", { optional: true });
          await h.check("place with driving time");
        }
        if (await h.tap((p) => p.getByRole("button", { name: /^card colour or picture$/i }).first(), "card look pill", { optional: true, expectMove: true })) {
          await h.tap((p) => p.locator("[data-card-look]").getByRole("button", { name: /#dcefe0/i }).first(), "pick a colour", { optional: true });
          await h.check("card look picker");
        }
        await esc(h);
      }
    },
  },
  {
    // Quests in a sequence: tap one in "Edit the sequence…" to edit it (owner, Nov 3).
    name: "sequence",
    async run(h) {
      await h.goto("/", { name: "sequence" });
      // A sequence: open it from the quest's ⋯ menu and tap the quest waiting behind to edit it (Nov 3).
      if (await h.tap((p) => p.getByRole("button", { name: /^quest actions$/i }).first(), "quest menu for sequence", { optional: true })) {
        if (await h.tap((p) => p.getByRole("menuitem", { name: /sequence/i }).first(), "edit the sequence", { optional: true, expectMove: true })) {
          await h.settle(800);
          await h.check("sequence dialog");
          if (await h.tap((p) => p.locator("[aria-label='Quest sequence']").getByText(/post the reflection link/i).first(), "edit a waiting quest", { optional: true, expectMove: true })) {
            await h.settle(1200);
            await h.check("sequence: waiting quest in the editor");
          }
          await esc(h);
        }
        await esc(h);
      }
      // Sub-quests and Sequence: two pills side by side, one tap each (owner, Nov 20).
      await h.goto("/", { name: "sequence" });
      if (await h.tap("text=Pick up medication", "open quest editor", { optional: true, expectMove: true })) {
        await h.settle(900);
        await h.check("sub-quests and sequence pills");
        if (await h.tap((p) => p.getByRole("group", { name: "Quick details" }).locator("button", { hasText: "Sub-quests" }).first(), "sub-quests pill", { optional: true, expectMove: true })) {
          await h.settle(500);
          await h.check("sub-quests: adding one");
          // Sub-quests as little cards (owner's pick C, Nov 20): type two, then open one's ⋯ and its time and details.
          await h.page.keyboard.type("Call the pharmacy");
          await h.page.keyboard.press("Enter");
          await h.page.keyboard.type("Bring the insurance card");
          await h.page.keyboard.press("Enter");
          await h.settle(400);
          await h.check("sub-quests: two cards");
          if (await h.tap((p) => p.getByRole("button", { name: /^More for Bring the insurance card$/ }).first(), "a sub-quest's ⋯", { optional: true, expectMove: true })) {
            await h.settle(800);
            await h.check("sub-quests: its ⋯ menu");
            await h.tap((p) => p.getByRole("button", { name: /^More for Bring the insurance card$/ }).first(), "a sub-quest's ⋯ closed", { optional: true });
            // Its fields open from its ✎ only (owner, Nov 22).
            if (await h.tap((p) => p.getByRole("button", { name: /^Edit Bring the insurance card$/ }).first(), "a sub-quest's ✎", { optional: true, expectMove: true })) {
              await h.settle(400);
              await h.check("sub-quests: its card editor (pills)");
              const card = (name) => (p) => p.locator("[data-step-card-editor]").getByRole("button", { name }).first();
              for (const [label, re] of [["time", /^(Time|\d+ min|\d+h)/], ["XP", /\d+ XP$/], ["stats", /^(Stats|[A-Z]{3} \d+%)/], ["when", /^(When|[A-Z][a-z]{2},? )/]]) {
                if (await h.tap(card(re), `sub-quest card: ${label} pill`, { optional: true, expectMove: true })) {
                  await h.settle(500);
                  await h.check(`sub-quests: card ${label} tray`);
                }
              }
            }
          }
        }
        if (await h.tap((p) => p.getByRole("group", { name: "Quick details" }).locator("button", { hasText: "Sequence" }).first(), "sequence pill", { optional: true, expectMove: true })) {
          await h.settle(700);
          await h.check("sequence: its window");
          await esc(h);
          await h.settle(400);
        }
        // The card's picture background sits at the foot of the portrait picker (owner, Nov 20).
        if (await h.tap((p) => p.locator("button[title='Change the portrait']").first(), "portrait picker", { optional: true, expectMove: true })) {
          await h.settle(600);
          await h.check("portrait picker: its foot");
          await esc(h);
          await h.settle(300);
        }
        // "+ Color" is last in the + row (owner, Nov 20).
        if (await h.tap((p) => p.getByRole("group", { name: "More details" }).getByRole("button", { name: /color/i }).first(), "+ color", { optional: true, expectMove: true })) {
          await h.settle(500);
          await h.check("+ color: its panel");
        }
        await esc(h);
      }
    },
  },
  {
    // "How do you feel?" (owner, Nov 19): five one-ink faces after a habit tick, a victory and a fail.
    name: "faces",
    async run(h) {
      await h.goto("/", { name: "faces" });
      await h.toggle(/daily habits/i, "daily habits");
      const tick = h.page.getByRole("checkbox", { name: /^Done: Walk Chester/ }).first();
      if (await tick.count()) {
        await tick.evaluate((el) => { el.scrollIntoView({ block: "center" }); el.click(); }).catch(() => {});
        await h.settle(1800);
        await h.check("habit kept: its card asks how you feel");
        if (await h.tap((p) => p.locator("[data-felt-ask] [role=radio][aria-label=Good]").first(), "habit felt: good", { optional: true, expectMove: true })) await h.check("habit felt: saved, with undo");
        await h.tap((p) => p.getByRole("button", { name: /^close$/i }).last(), "close the habit card", { optional: true, expectMove: true });
        await h.settle(1400);
      }
      // A victory: the celebration asks too, above Claim your reward · Continue Your Journey.
      if (await h.tap((p) => p.getByRole("button", { name: /^quest actions$/i }).first(), "quest menu for complete", { optional: true })) {
        if (await h.tap((p) => p.getByRole("menuitem", { name: /^✓?\s*complete this/i }).first(), "complete from the menu", { optional: true, expectMove: true })) {
          // Completing from a card completes it now (owner, Nov 25, eb3348b1: "checking a quest should complete it right
          // now, I can use the context menu for past entries"); no "When did you finish it?" in between.
          if (await h.page.getByRole("dialog", { name: /when was it completed/i }).count()) h.record({ kind: "complete-ask", severity: "error", target: "complete", detail: "Completing from a card still asks when it was finished" });
          await h.settle(3500);
          await h.check("celebration: how do you feel");
          if (await h.tap((p) => p.locator("[data-felt-ask] [role=radio][aria-label=Great]").first(), "celebration: great", { optional: true, expectMove: true })) await h.check("celebration: felt kept");
          // Its ✎ opens the editor over the celebration, which is still there once it closes (owner, 3afc21f4).
          if (await h.tap((p) => p.getByRole("button", { name: /^edit this quest$/i }).first(), "celebration: edit", { optional: true, expectMove: true })) {
            await h.settle(1500);
            await h.check("celebration: editor over it");
            await esc(h);
            await h.settle(900);
            await h.check("celebration: back after the editor");
          }
          // The chest that can't be read says so with Try again, never "0 in your purse" (b285e3e2).
          let failOnce = true;
          const failChest = (route) => {
            if (failOnce && route.request().method() === "POST" && route.request().headers()["next-action"]) {
              failOnce = false;
              return route.abort();
            }
            return route.continue();
          };
          await h.page.route("**/*", failChest);
          if (await h.tap(/^claim your reward$/i, "celebration: claim your reward", { optional: true, expectMove: true })) {
            await h.settle(1200);
            await h.check("celebration: chest wouldn't open");
            await h.page.unroute("**/*", failChest);
            if (await h.tap((p) => p.getByRole("button", { name: /^try again$/i }).first(), "chest: try again", { optional: true, expectMove: true })) {
              await h.settle(1500);
              await h.check("celebration: reward chest");
            }
            await h.tap((p) => p.getByRole("button", { name: /^back to quest complete$/i }).first(), "chest: back", { optional: true, expectMove: true });
            await h.settle(600);
          }
          await h.page.unroute("**/*", failChest).catch(() => {});
          await h.tap(/continue your journey/i, "continue your journey", { optional: true, expectMove: true });
          await h.settle(800);
        }
        await esc(h);
      }
      // A fail: a wise line, the faces, then Try again · Continue.
      if (await h.tap((p) => p.locator("li", { hasText: "AR class homework" }).getByRole("button", { name: /^quest actions$/i }).last(), "quest menu for fail")) {
        if (await h.tap((p) => p.getByRole("menuitem", { name: /^archive/i }).first(), "archive choices (fail)", { optional: true, expectMove: true })) {
          if (await h.tap((p) => p.getByRole("button", { name: /mark as failed/i }).first(), "fail form", { optional: true, expectMove: true })) {
            if (await h.tap((p) => p.getByRole("button", { name: /^mark failed$/i }).first(), "mark failed", { optional: true, expectMove: true })) {
              await h.settle(1200);
              await h.page.waitForSelector("[data-fail-scene]", { timeout: 6000 }).catch(() => {});
              await h.settle(600);
              await h.check("fail: wise line and faces");
              if (await h.tap((p) => p.locator("[data-fail-scene]").getByRole("button", { name: /^try again$/i }).first(), "fail: try again", { optional: true, expectMove: true })) await h.check("fail: copy or new");
            }
          }
        }
        await esc(h);
        await esc(h);
      }
    },
  },
  {
    // The habit editor (repeat ask 15).
    name: "habiteditor",
    async run(h) {
      await h.goto("/", { name: "habiteditor" });
      await h.tap(/^daily habits/i, "open daily habits", { optional: true, expectMove: true });
      // Additional Habits (Nov 18): the habits not up today, as their own section under Daily Habits, like Additional Quests.
      if (await h.tap(/^additional habits/i, "open additional habits", { optional: true, expectMove: true })) {
        await h.check("additional habits open");
        // (Playwright's touch tap times out on habit ticks inside the sortable list, so this one is a click.)
        if (await h.page.evaluate(() => { const el = document.querySelector('[aria-label="Done: Water the garden beds"]'); el?.click(); return !!el; })) {
          await h.settle(900);
          await h.check("additional habit done");
          // The "Habit kept!" card stays until closed (it asks how it felt): close it, as a person would, before the next step.
          await h.tap((p) => p.locator(".pc-card").getByRole("button", { name: /^close$/i }).first(), "close habit kept", { optional: true });
          await h.settle(400);
        }
        await h.tap(/^additional habits/i, "close additional habits", { optional: true, expectMove: true });
      }
      await h.page.getByText("Gym 🏋️").first().evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
      await h.settle(300);
      // Count every tick (owner, Nov 16): a habit set to it gives another completion, XP and celebration each tick,
      // the card counts the day's times, the menu undoes the last one, and the XP changes on the celebration.
      const walk = (p) => p.locator("li", { hasText: "Walk Chester" }).first();
      await walk(h.page).evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
      await h.settle(300);
      await h.check("habit cards: listen link inline");
      if (await h.tap((p) => walk(p).getByRole("button", { name: /more for walk chester/i }), "habit menu", { optional: true, expectMove: true })) {
        await h.check("habit menu: count every time");
        await h.tap((p) => p.getByRole("menuitem", { name: /count every time/i }).first(), "count every time", { optional: true, expectMove: true });
        await h.settle(300);
        const closeParty = async () => {
          await h.tap((p) => p.getByRole("button", { name: /^close$/i }).first(), "close celebration", { optional: true });
          await h.settle(500);
        };
        if (await h.tap((p) => walk(p).getByRole("checkbox").first(), "tick: first", { optional: true })) {
          await h.settle(1400);
          await h.check("habit tick: celebration with XP to change");
          await closeParty();
          await h.tap((p) => walk(p).getByRole("checkbox").first(), "tick: again", { optional: true });
          await h.settle(1600);
          await h.check("habit tick: done again");
          await closeParty();
          await h.check("habit card: times today");
          if (await h.tap((p) => walk(p).getByRole("button", { name: /more for walk chester/i }), "habit menu again", { optional: true, expectMove: true })) {
            await h.check("habit menu: undo the last one");
            await h.tap((p) => p.getByRole("menuitem", { name: /undo the last one/i }).first(), "undo the last one", { optional: true });
            await h.settle(600);
          }
        }
      }
      // Snooze… in a habit's menu: 1 hour, Tomorrow, Other… beside the card (owner, Nov 16, 2a2e4926).
      if (await h.tap((p) => walk(p).getByRole("button", { name: /more for walk chester/i }), "habit menu for snooze", { optional: true, expectMove: true })) {
        if (await h.tap((p) => p.getByRole("button", { name: /^snooze…$/i }).first(), "habit: snooze…", { optional: true, expectMove: true })) {
          await h.settle(400);
          await h.check("habit snooze choices");
          await h.page.keyboard.press("Escape").catch(() => {});
          await h.settle(400);
        }
      }
      // The habit editor (repeat ask 15): sub-habits in view, dragged to reorder, a dot opens XP/coins/Remove.
      if (await h.tap("text=Gym 🏋️", "habit editor", { optional: true, expectMove: true })) {
        await h.settle(500);
        await h.check("habit editor");
        await h.page.getByLabel("Add a sub-habit").first().fill("Stretch").catch(() => {});
        await h.page.getByLabel("Add a sub-habit").first().press("Enter").catch(() => {});
        await h.settle(300);
        if (await h.tap((p) => p.getByRole("button", { name: /options for stretch/i }).first(), "sub-habit options", { optional: true, expectMove: true })) {
          await h.check("habit editor: sub-habit options");
          // Give it XP (shows on its row), then mark it not required (owner, Nov 14).
          await h.tap((p) => p.getByRole("menuitem", { name: /give xp/i }).first(), "sub-habit: give XP", { optional: true, expectMove: true });
          await h.check("habit editor: sub-habit XP on its row");
          await h.tap((p) => p.getByRole("button", { name: /options for stretch/i }).first(), "sub-habit options again", { optional: true, expectMove: true });
          await h.tap((p) => p.getByRole("menuitemcheckbox", { name: /required to finish/i }).first(), "sub-habit: not required", { optional: true });
          await h.check("habit editor: sub-habit optional");
          await h.page.keyboard.press("Escape").catch(() => {});
          await h.settle(200);
        }
        // Escape above may have shut the editor: open it again for the pills.
        if (!(await h.page.locator("[data-mi=pills]").first().isVisible().catch(() => false))) {
          await h.tap("text=Gym 🏋️", "habit editor again", { optional: true, expectMove: true });
          await h.settle(500);
        }
        // Its details are pills now: open Repeats, then pick Certain days.
        await h.tap((p) => p.locator("[data-mi=pills] button").first(), "repeats pill", { optional: true, expectMove: true });
        await h.check("habit editor: repeats pill");
        if (await h.tap((p) => p.getByRole("button", { name: /^certain days$/i }).first(), "certain days", { optional: true, expectMove: true })) {
          await h.check("habit editor: certain days");
        }
        // XP & coins: the quest editor's −5 [bar] +5 row; When: the time of day; ⋯: Delete habit.
        await h.tap((p) => p.locator("[data-mi=pills] button").nth(2), "xp pill", { optional: true, expectMove: true });
        await h.check("habit editor: xp pill");
        await h.tap((p) => p.locator("[data-mi=pills] button").nth(3), "when pill", { optional: true, expectMove: true });
        await h.check("habit editor: when pill");
        // When (owner, Nov 16): Any time · At · Before · Between; "Before" needs only an end time.
        if (await h.tap((p) => p.locator("[data-time-range] button", { hasText: /^Before$/ }).first(), "when: before", { optional: true, expectMove: true })) await h.check("habit editor: sometime before");
        if (await h.tap((p) => p.locator("[data-time-range] button", { hasText: /^Between$/ }).first(), "when: between", { optional: true, expectMove: true })) await h.check("habit editor: between two times");
        if (await h.tap((p) => p.getByRole("button", { name: /^more$/i }).first(), "habit menu", { optional: true, expectMove: true })) {
          await h.check("habit editor: menu");
        }
        // Leaving with unsaved edits asks first (note b9d04a98): Keep editing · Discard · Save, in the foot.
        if (!(await h.page.getByRole("dialog", { name: /edit rite/i }).first().isVisible().catch(() => false))) {
          await h.tap("text=Gym 🏋️", "habit editor for leaving", { optional: true, expectMove: true });
          await h.settle(500);
        }
        await h.page.getByRole("dialog", { name: /edit rite/i }).getByLabel(/^habit$/i).first().fill("Gym and a stretch").catch(() => {});
        await h.settle(200);
        if (await h.tap((p) => p.getByRole("dialog", { name: /edit rite/i }).getByRole("button", { name: /^close$/i }).first(), "habit editor: close with edits", { optional: true, expectMove: true })) {
          await h.check("habit editor: save your changes?");
          await h.tap((p) => p.getByRole("alertdialog", { name: /save your changes/i }).getByRole("button", { name: /^discard$/i }).first(), "habit editor: discard", { optional: true, expectMove: true });
          await h.settle(300);
        }
        await esc(h);
      }
    },
  },
  {
    // The new-adventurer walkthrough (owner, Nov 13–15): his first words and your name, the character painter,
    // the two starter quests, Explore the realm (Today's parts, the screens, claimed with a celebration), then
    // Create your first quest (name, time, due, reward with the XP guide, create, claim), and the end.
    name: "tour",
    async run(h) {
      await h.goto("/", { name: "tour" });
      await h.page.evaluate(() => {
        localStorage.setItem("tour-state", JSON.stringify({ step: "intro", done: false, at: Date.now() + 1e9 }));
        window.dispatchEvent(new Event("tour-change"));
      });
      await h.settle(900);
      if (!(await h.page.locator("[data-tour-card]").count())) throw new Error("Walkthrough card didn't show");
      await h.check("tour: intro");
      // His welcome in the other two looks (the speech bubble shows him saying it).
      for (const look of ["spirit", "page"]) {
        await h.page.evaluate((l) => (localStorage.setItem("tour-look", l), window.dispatchEvent(new Event("tour-look-change"))), look);
        await h.settle(500);
        await h.check(`tour: intro, look ${look}`);
      }
      await h.page.evaluate(() => (localStorage.removeItem("tour-look"), window.dispatchEvent(new Event("tour-look-change"))));
      await h.settle(300);
      const card = (p) => p.locator("[data-tour-card]");
      const next = async (label, shot) => {
        await h.tap((p) => card(p).getByRole("button", { name: new RegExp(`^${label}`, "i") }), `tour: ${shot}`, { optional: true, expectMove: true });
        await h.settle(700);
        await h.check(`tour: ${shot}`);
      };
      // Snooze sits at the card's lower left and opens its choices in place.
      await h.tap((p) => p.getByRole("button", { name: /snooze or skip the walkthrough/i }), "tour: snooze choices", { expectMove: true });
      await h.check("tour: snooze choices");

      // Other… › Pick a day… (owner, Nov 26: another snooze length).
      await h.tap((p) => card(p).getByRole("button", { name: /^other/i }), "tour: snooze other", { optional: true, expectMove: true });
      await h.check("tour: snooze other");
      await h.tap((p) => card(p).getByRole("button", { name: /^pick a day/i }), "tour: snooze pick a day", { optional: true, expectMove: true });
      await h.check("tour: snooze pick a day");
      await h.tap((p) => p.getByRole("button", { name: /close the snooze choices/i }), "tour: snooze choices closed", { optional: true });
      await h.page.locator("#tour-name").fill("Robin").catch(() => {});
      await next("let's begin", "character");
      if (!(await h.page.locator("[data-tour-character]").count())) throw new Error("Character painter missing from the walkthrough");
      // On a tall card low on the screen the choices cover its lower part and stay on screen (note 541eb830).
      await h.tap((p) => p.getByRole("button", { name: /snooze or skip the walkthrough/i }), "tour: snooze on a tall card", { optional: true, expectMove: true });
      await h.check("tour: snooze on a tall card");
      await h.tap((p) => p.getByRole("button", { name: /close the snooze choices/i }), "tour: snooze on a tall card closed", { optional: true });
      await h.typeIn((p) => p.locator("[data-tour-character] textarea").first(), "tour character", "A calm monk with a lantern");
      await h.tap((p) => card(p).getByRole("radio", { name: /storybook/i }), "tour: art style", { optional: true });
      await h.tap((p) => card(p).getByRole("button", { name: /tips for a great portrait/i }), "tour: portrait tips", { optional: true, expectMove: true });
      await h.check("tour: character described");
      // The fake database can't paint: skip the step, which sets out the two starter quests and tours the home screen.
      await next("skip this step", "home: you");
      await next("next", "home: due soon");
      // ‹ Back, the opposite of Skip (owner, Nov 26).
      await next("‹ back", "home: back to you");
      for (const shot of ["home: due soon", "home: daily habits", "home: today's quests", "home: additional quests", "home: victories today"]) await next("next", shot);
      await next("next", "two starter quests");
      if ((await h.page.getByText(/explore the realm/i).count()) < 2) throw new Error("Starter quest “Explore the realm” isn't on Today");
      await next("explore the realm", "explore: calendar");
      for (const shot of ["explore: boards", "explore: insights", "explore: party", "explore: treasure chest", "explore: feedback"]) await next("next", shot);
      await h.tap((p) => card(p).getByRole("button", { name: /claim this quest/i }), "tour: claim explore", { optional: true, expectMove: true });
      await h.settle(2500);
      await h.page.getByRole("button", { name: /^continue$/i }).first().click({ timeout: 3000 }).catch(() => {});
      await h.page.keyboard.press("Escape").catch(() => {});
      await h.settle(1200);
      await h.check("tour: one quest left");
      await next("create your first quest", "create: intro, pointing at +");
      await h.tap(/^create something new$/i, "tour: + ", { expectMove: true });
      await h.settle(500);
      await h.check("create: tap New quest");
      await h.tap((p) => p.getByRole("button", { name: /^new quest/i }).first(), "tour: + › New quest", { optional: true, expectMove: true });
      await h.settle(900);
      await h.check("create: name it");
      await h.typeIn((p) => p.locator('[role="dialog"][data-save-keys] [aria-label="Title"]').first(), "tour title", "Call the dentist");
      await next("next", "create: how long");
      await next("next", "create: due day");
      await next("next", "create: reward, tap XP");
      await h.tap((p) => p.locator('[role="dialog"][data-save-keys] [data-tour="fact-xp"]').first(), "tour: XP pill", { optional: true, expectMove: true });
      await h.settle(500);
      if (await h.page.locator('[data-xp-guide] button:not([aria-label="Hide this tip"])').count()) throw new Error("The XP tip still has buttons that fill the reward in");
      await h.check("create: XP controls lit");
      await next("next", "create: create it");
      await h.tap((p) => p.locator('[role="dialog"][data-save-keys] [data-submit]').first(), "tour: create quest", { optional: true, expectMove: true });
      await h.settle(2500);
      await h.check("create: engage your quest");
      await h.tap((p) => p.locator("[data-task-id]", { hasText: "Call the dentist" }).getByRole("button", { name: /^quest actions$/i }).first(), "tour: quest menu", { optional: true, expectMove: true });
      await h.settle(500);
      await h.tap((p) => p.getByRole("menuitem", { name: /engage quest/i }).first(), "tour: engage quest", { optional: true, expectMove: true });
      await h.settle(900);
      await h.check("create: one quest, nothing else");
      await h.tap((p) => p.locator(".one-thing").getByRole("button", { name: /complete/i }).first(), "tour: complete in engage", { optional: true, expectMove: true });
      await h.settle(2500);
      await h.page.getByRole("button", { name: /^continue$/i }).first().click({ timeout: 3000 }).catch(() => {});
      await h.page.keyboard.press("Escape").catch(() => {});
      await h.settle(1200);
      await h.check("create: claim your first victory");
      await h.tap((p) => p.getByRole("checkbox", { name: /complete create your first quest/i }).first(), "tour: claim create", { optional: true, expectMove: true });
      await h.settle(2500);
      await h.page.getByRole("button", { name: /^continue$/i }).first().click({ timeout: 3000 }).catch(() => {});
      await h.page.keyboard.press("Escape").catch(() => {});
      await h.settle(1200);
      await h.check("tour: you're ready");
      // The other two looks, on the last card.
      for (const look of ["spirit", "page"]) {
        await h.page.evaluate((l) => (localStorage.setItem("tour-look", l), window.dispatchEvent(new Event("tour-look-change"))), look);
        await h.settle(500);
        await h.check(`tour: look ${look}`);
      }
      await h.page.evaluate(() => (localStorage.removeItem("tour-look"), window.dispatchEvent(new Event("tour-look-change"))));
      // Leave the walkthrough finished for the flows after this one.
      // Skipped part-way: Settings › Help offers to pick up where it was left (owner, Nov 26).
      await h.page.evaluate(() => localStorage.setItem("tour-state", JSON.stringify({ step: "end", done: true, left: "home-habits", at: Date.now() + 2e9 })));
      await h.goto("/settings?open=help-support", { name: "tour: settings help" });
      await h.settle(800);
      if (!(await h.page.getByRole("button", { name: /pick up where i left off/i }).count())) throw new Error("Settings › Help has no “Pick up where I left off”");
      await h.page.getByRole("button", { name: /pick up where i left off/i }).first().scrollIntoViewIfNeeded().catch(() => {});
      await h.check("tour: settings pick up");
      await h.page.evaluate(() => localStorage.setItem("tour-state", JSON.stringify({ step: "end", done: true, at: Date.now() + 2e9 })));
    },
  },
  {
    name: "create",
    async run(h) {
      await h.goto("/", { name: "create" });
      if (await h.tap(/^create something new$/i, "+ button", { expectMove: true })) {
        await h.check("+ sheet");
        if (await h.tap(/new quest/i, "new quest", { optional: true, expectMove: true })) {
          await h.check("new quest");
          await h.typeIn((p) => p.locator("[role=dialog] input:visible, [role=dialog] textarea:visible").first(), "new quest title");
        }
        await esc(h);
      }
      // Closing from the + button's × fades the menu and its dark backdrop out (owner, Nov 9: no sudden lightening).
      await h.settle(500);
      if (await h.tap(/^create something new$/i, "+ button again", { optional: true, expectMove: true })) {
        await h.settle(400);
        await h.tap(/^close$/i, "close with the ×", { optional: true, expectMove: true });
        await h.settle(400);
        await h.check("+ closed by ×");
      }
      // Opened again after a × close, it must stay open (owner, Nov 12: every later tap opened and shut it at once).
      await h.tap(/^create something new$/i, "+ button a third time", { expectMove: true });
      await h.settle(900);
      if ((await h.page.locator(".create-sheet").count()) === 0) throw new Error("+ sheet closed itself after reopening");
      await h.check("+ sheet reopened");
      // A journal entry from the + sheet: its "Written in your journal" screen links to past entries (owner, Nov 20 [61806de0]).
      if (await h.tap((p) => p.locator(".create-sheet button", { hasText: /journal entry/i }).first(), "journal entry", { optional: true, expectMove: true })) {
        await h.typeIn((p) => p.locator(".create-sheet textarea:visible").first(), "a short journal note");
        if (await h.tap((p) => p.locator(".create-sheet button", { hasText: /^(save|write it|keep it)/i }).first(), "save journal entry", { optional: true, expectMove: true })) {
          await h.settle(500);
          const seeAll = await h.page.locator("a[href='/journal']", { hasText: /see all entries/i }).count();
          await h.check("journal written: see all entries");
          if (!seeAll) h.record({ kind: "journal-see-all", severity: "error", target: "journal written", detail: "No See all entries link after writing in the journal" });
          await h.settle(2400);
          return;
        }
      }
      await esc(h);
    },
  },
  {
    // Full screen quest editor (owner, Dec 6: "a simple full screen icon button to the left of the setting cog").
    name: "qefull",
    async run(h) {
      await h.goto("/", { name: "qefull" });
      await h.page.evaluate(() => localStorage.removeItem("qe-full-always"));
      if (await h.tap("text=Pick up medication", "open quest editor", { optional: true, expectMove: true })) {
        await h.settle(900);
        await h.check("qefull: popup");
        if (await h.tap((p) => p.locator("[data-qe-full]").first(), "full screen", { expectMove: true })) {
          await h.settle(600);
          await h.check("qefull: full screen");
          await h.tap((p) => p.locator("[data-qe-full]").first(), "leave full screen", { expectMove: true });
          await h.settle(600);
          await h.check("qefull: back to popup");
        }
        // Fullscreen 3B: "Always open full screen" in the gear; the next quest opened then opens full screen.
        if (await h.tap((p) => p.getByRole("button", { name: /arrange the editor/i }).first(), "editor gear", { optional: true, expectMove: true })) {
          await h.settle(500);
          if (await h.tap((p) => p.locator("[data-qe-full-always]").first(), "always open full screen", { optional: true, expectMove: true })) {
            await h.settle(500);
            await h.check("qefull: gear switch");
            await h.tap((p) => p.locator("[role=dialog]").getByRole("button", { name: /^done$/i }).first(), "arrange done", { optional: true, expectMove: true });
            await h.settle(400);
            await esc(h);
            await esc(h);
            await h.settle(600);
            if (await h.tap("text=Pick up medication", "open quest editor again", { optional: true, expectMove: true })) {
              await h.settle(900);
              await h.check("qefull: opens full screen");
            }
          }
        }
        await esc(h);
      }
      await h.page.evaluate(() => localStorage.removeItem("qe-full-always"));
    },
  },
  {
    // Ctrl/⌘+S and Ctrl/⌘+Enter save a quest (owner, Nov 2: "neither works"): a miss fails the check.
    name: "savekeys",
    async run(h) {
      const p = h.page;
      const report = (m) => {
        if (/STILL OPEN|no \+ Add quest/.test(m)) throw new Error(`save shortcut: ${m}`);
      };
      for (const combo of ["Control+s", "Control+Enter"]) {
        await h.goto("/", { name: "savekeys" });
        await h.tap(/^create something new$/i, "+ button", { expectMove: true });
        await h.tap(/new quest/i, "new quest", { optional: true, expectMove: true });
        const field = p.getByPlaceholder(/quest title/i).first();
        await field.fill(`Key test ${combo}`);
        await p.keyboard.press(combo);
        await p.waitForTimeout(1500);
        const open = await p.locator(".create-sheet").count();
        report(`+ sheet, ${combo}: ${open ? "STILL OPEN (not saved)" : "saved and closed"}`);
      }
      // A board's "+ Add quest" (the editor on its own, not inside the + sheet).
      for (const combo of ["Control+s", "Control+Enter"]) {
        await h.goto("/boards", { name: "savekeys" });
        await h.tap("text=Errands", "open a board", { expectMove: true });
        if (await h.tap(/^\+ add quest$/i, "add quest", { optional: true, expectMove: true })) {
          await p.getByPlaceholder(/quest title/i).first().fill(`Board key test ${combo}`);
          await p.keyboard.press(combo);
          await p.waitForTimeout(1500);
          const open = await p.locator("[role=dialog][data-save-keys]").count();
          report(`board add, ${combo}: ${open ? "STILL OPEN (not saved)" : "saved and closed"}`);
        } else report("board add: no + Add quest button found");
      }
      // Editing an existing quest.
      for (const combo of ["Control+s", "Control+Enter"]) {
        await h.goto("/", { name: "savekeys" });
        if (await h.tap("text=Pick up medication", "open quest editor", { expectMove: true })) {
          const t = p.getByPlaceholder(/quest title/i).first();
          await t.fill("Pick up medication ✓");
          await p.keyboard.press(combo);
          await p.waitForTimeout(1500);
          const open = await p.locator("[role=dialog][data-save-keys]").count();
          report(`editor, ${combo}: ${open ? "STILL OPEN" : "saved and closed"}`);
        }
      }
    },
  },
  {
    name: "cleaning",
    async run(h) {
      await h.goto("/", { name: "cleaning" });
      await h.tap(/daily habits/i, "open daily habits", { optional: true });
      if (await h.tap("text=20 mins of house cleaning", "cleaning check-in")) {
        await h.check("cleaning tray");
        // Set the bathroom's bar to messy: the rows sort themselves (owner, Nov 3).
        await h.page.getByLabel("How messy is Bathroom?").first().fill("9").catch(() => {});
        await h.page.getByLabel("How messy is Bathroom?").first().dispatchEvent("pointerup").catch(() => {});
        await h.settle(700);
        await h.check("cleaning: re-sorted");
        await h.tap("text=Kitchen", "edit a space", { optional: true });
        await h.check("space editor");
        await esc(h);
      }
    },
  },
  {
    name: "evening",
    times: ["evening"],
    async run(h) {
      await h.goto("/", { name: "evening" });
      await h.check("evening routine");
      await h.tap(/evening routine/i, "open evening routine", { expectMove: true });
      await h.check("evening routine open");
      // An evening rite's subtasks: tick one, then the editor's Subtasks list.
      await h.tap((p) => p.getByRole("checkbox", { name: /morning meetings/i }).first(), "tick a rite subtask", { optional: true });
      await h.check("rite subtask ticked");
      if (await h.tap((p) => p.getByRole("button", { name: /^calendar check-in with tiffany/i }).first(), "edit rite with subtasks", { optional: true })) {
        await h.check("rite editor subtasks");
        await esc(h);
      }
      if (await h.tap(/choose tomorrow.s quests/i, "choose tomorrow's quests")) {
        await h.check("tomorrow's quests");
        await h.tap((p) => p.getByRole("button", { name: /add another|choose a quest for tomorrow/i }).first(), "add to tomorrow", { optional: true });
        await h.check("tomorrow's quest picker");
        await esc(h);
        if (await h.tap((p) => p.getByRole("button", { name: /^prioritize tomorrow$/i }).first(), "prioritize tomorrow", { optional: true, expectMove: true })) {
          await h.settle(1200);
          await h.check("prioritize tomorrow cards");
          await esc(h);
        }
      }
      // The rite's own header (its name first): the whole card is also a swipe button ("Skip tonight Snooze Celebrate…"),
      // and tapping that one at its centre lands on a win in the open tray and opens its quest editor.
      await h.toggle(/^celebrate today.s wins/i, "today's wins");
      // Prepare for tomorrow's day opens with Tomorrow's dawn: wake time, room, stones, the seal (owner, Nov 9).
      if (await h.tap(/prepare for tomorrow/i, "prepare for tomorrow", { expectMove: true })) {
        await h.settle(800);
        await h.check("prepare for tomorrow: dawn");
        await h.tap((p) => p.getByRole("button", { name: /^6:30am$/ }).first(), "dusk: wake 6:30", { optional: true });
        await h.tap((p) => p.getByRole("button", { name: /fill my time/i }).first(), "dusk: fill my time", { optional: true });
        await h.check("dusk: wake and stones");
        await h.tap(/prepare for tomorrow/i, "prepare for tomorrow close", { optional: true, expectMove: true });
      }
      // Tonight: reflections and an evening offering.
      if (await h.tap((p) => p.getByRole("button", { name: /^🌙 tonight/i }).first(), "tonight", { optional: true, expectMove: true })) {
        await h.check("tonight open");
        await h.typeIn((p) => p.getByLabel(/what did i do right today/i).first(), "tonight: a reflection");
      }
    },
  },
  {
    name: "import",
    async run(h) {
      await h.goto("/import", { name: "import" });
      await h.check("one by one");
      // AR-1A/AR-4A (owner, Nov 28): the card's Archive button opens a sheet: Archive, Already completed, Missed opportunity, Delete, Cancel.
      if (await h.tap((p) => p.locator("[data-import-foot]").getByRole("button", { name: /^archive or delete/i }).first(), "card: archive sheet", { optional: true, expectMove: true })) {
        await h.settle(400);
        await h.page.locator("[data-archive-ask]").first().evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
        await h.settle(300);
        await h.check("archive sheet on the card");
        await h.tap((p) => p.locator("[data-archive-ask]").getByRole("button", { name: /^cancel$/i }).first(), "card: archive sheet cancel", { optional: true, expectMove: true });
      }
      // Sub-quests as in the quest editor: the label folds them, rows rename in place, XP on the row, ⋯ for Remove, + Add (owner, Nov 12).
      if (await h.tap((p) => p.locator("[data-import-steps]").getByRole("button", { name: /^sub-quests/i }).first(), "sub-quests: fold", { optional: true, expectMove: true })) {
        await h.check("sub-quests folded");
        await h.tap((p) => p.locator("[data-import-steps]").getByRole("button", { name: /^sub-quests/i }).first(), "sub-quests: unfold", { optional: true, expectMove: true });
      }
      if (await h.tap((p) => p.locator("[data-import-steps]").getByRole("button", { name: /^more for /i }).first(), "sub-quest: ⋯", { optional: true, expectMove: true })) {
        await h.check("sub-quest: menu");
        // Sub-quests can pay coins (owner, Nov 14): ⋯ › Give coins puts a coin count on the row.
        if (await h.tap((p) => p.locator("[data-import-steps]").getByRole("menuitem", { name: /give coins/i }).first(), "sub-quest: give coins", { optional: true, expectMove: true })) await h.check("sub-quest: coins");
        else await h.page.keyboard.press("Escape");
      }
      // The name edits where it sits (no ✎).
      if (await h.tap((p) => p.getByRole("textbox", { name: /^name$/i }).first(), "card: name in place", { optional: true })) {
        await h.check("card: editing the name");
        await h.page.keyboard.press("Escape");
      }
      if (await h.tap((p) => p.locator("[data-import-steps]").getByRole("button", { name: /^add a sub-quest$/i }).first(), "sub-quests: add", { optional: true, expectMove: true })) {
        await h.check("sub-quests: adding");
        await h.page.keyboard.press("Escape");
      }
      if (await h.tap((p) => p.locator("[data-import-foot]").getByRole("button", { name: /^snooze…$/i }).first(), "foot: snooze", { optional: true, expectMove: true })) {
        await h.check("foot: snooze row");
        // Rocks 7: Custom opens a day and the time wheels, ‹ goes back.
        if (await h.tap((p) => p.locator("[data-snooze-choices] button", { hasText: /^Custom$/ }).first(), "snooze: custom", { optional: true, expectMove: true })) {
          await h.check("snooze: custom");
          await h.tap((p) => p.getByRole("button", { name: /back to the snooze choices/i }).first(), "snooze: custom back", { optional: true, expectMove: true });
        }
        await h.tap((p) => p.locator("[data-import-foot]").getByRole("button", { name: /^snooze…$/i }).first(), "foot: snooze close", { optional: true, expectMove: true });
      }
      await h.find((p) => p.locator("[data-import-foot]").getByRole("button", { name: /^already done$/i }).first()).waitFor({ timeout: 3000 }).catch(() => h.note?.("import foot: no Already done check"));
      // Schedule within (owner, Nov 6): This week, Within 2 weeks, 1 month, Other… (opens in place).
      await h.tap((p) => p.locator("[data-sched-rate]").getByRole("button", { name: /^within 2 weeks$/i }).first(), "rate: within 2 weeks", { optional: true });
      if (await h.tap((p) => p.locator("[data-sched-rate]").getByRole("button", { name: /^other/i }).first(), "rate: other", { optional: true, expectMove: true })) await h.check("rate: other open");
      // Quest details as the editor's pills (owner, Nov 6): XP & coins in one, Time, Due, ⚡ Tiny, 🔥 Importance (with difficulty and energy), Board.
      if (await h.tap((p) => p.locator("[data-import-attrs]").getByRole("button", { name: /xp/i }).first(), "attrs: xp", { optional: true, expectMove: true })) await h.check("attrs: xp open");
      if (await h.tap((p) => p.locator("[data-import-attrs]").getByRole("button", { name: /^(urgency|importance)/i }).first(), "attrs: importance", { optional: true, expectMove: true })) await h.check("attrs: importance open");
      if (await h.tap((p) => p.locator("[data-import-attrs]").getByRole("button", { name: /^time$|^\d+m$/i }).first(), "attrs: time", { optional: true, expectMove: true })) await h.check("attrs: time open");
      // One When pill (owner, Nov 18): Complete by, then Flexible · Fixed, then an optional time on the calendar.
      if (await h.tap((p) => p.locator("[data-import-attrs]").getByRole("button", { name: /^(when|within|by |around)/i }).first(), "attrs: when", { optional: true, expectMove: true })) {
        await h.check("when open");
        if (await h.tap((p) => p.locator("[data-import-attrs] button", { hasText: /^Within a week$/ }).first(), "when: within a week", { optional: true, expectMove: true })) {
          await h.settle(400);
          await h.check("when: flexible within a week");
          if (await h.tap((p) => p.locator("[data-when-firm] button", { hasText: /^Fixed$/ }).first(), "when: fixed", { optional: true })) {
            await h.settle(300);
            await h.check("when: fixed");
          }
        }
        if (await h.tap((p) => p.locator("[data-import-attrs] button", { hasText: /^(Open the day|Change)$/ }).first(), "when: open the day", { optional: true, expectMove: true })) {
          await h.settle(700);
          await h.check("when: the day open");
          await h.tap((p) => p.locator("[data-import-attrs] button", { hasText: /^✨ Auto-schedule/ }).first(), "when: pick the time", { optional: true, expectMove: true });
          await h.check("when: time picked");
        }
      }
      // The board is the tag on the portrait (owner, Nov 12): it opens every board, sub-boards folded with a count.
      if (await h.tap((p) => p.locator("[data-import-portrait]").getByRole("button", { name: /^board/i }).first(), "portrait: board tag", { optional: true, expectMove: true })) {
        await h.check("board list open");
        if (await h.tap((p) => p.locator("[data-import-boards]").getByRole("button", { name: /boards? inside/i }).first(), "board list: open sub-boards", { optional: true, expectMove: true })) await h.check("board list: sub-boards");
        await h.tap((p) => p.locator("[data-import-boards]").getByRole("button", { pressed: false }).first(), "board list: pick", { optional: true, expectMove: true });
      }
      // Tiny sits under the portrait as in the quest editor (owner, Nov 14).
      if (await h.tap((p) => p.locator("[data-import-portrait]").getByText(/tiny task/i).first(), "portrait: tiny", { optional: true })) await h.check("tiny on");
      if (await h.tap((p) => p.getByRole("button", { name: /^more…$/i }).first(), "attrs: more", { optional: true, expectMove: true })) await h.check("attrs: more open");
      if (await h.tap((p) => p.getByRole("button", { name: /import settings/i }).first(), "import gear", { optional: true, expectMove: true })) {
        await h.check("import gear open");
        await h.tap((p) => p.getByRole("button", { name: /import settings/i }).first(), "import gear close", { optional: true });
      }
      // Rock · Pebble · Sand on the card, and the meters it adds (Rocks 2A, 4B; owner, Dec 6).
      if (await h.tap((p) => p.locator("[data-import-tier]").getByRole("radio", { name: /rock/i }).first(), "tier: rock", { optional: true })) await h.check("tier: rock");
      if (await h.tap((p) => p.getByRole("button", { name: /^\+ importance$/i }).first(), "tier: + importance", { optional: true, expectMove: true })) await h.check("tier: importance meter");
      // Snooze lives in the ⋯ menu one by one (owner, Nov 6).
      if (await h.tap((p) => p.getByRole("button", { name: /^more choices$/i }).first(), "card menu", { optional: true })) {
        if (await h.tap((p) => p.getByRole("button", { name: /^snooze…$/i }).first(), "snooze from menu", { optional: true, expectMove: true })) await h.check("snooze row");
      }
      if (await h.tap((p) => p.getByRole("button", { name: /^list$/i }).first(), "list view", { optional: true })) {
        await h.check("list view");
        // The columns (Rocks 1A): tap a card to open it under them.
        if (await h.tap((p) => p.locator('[data-tier-zone="rock"] button').first(), "columns: open a rock", { optional: true, expectMove: true })) await h.check("columns: card open");
        // Rocks 6B: the bar at the foot, its snooze choices (Rocks 7), Put at bottom of list, then open a card again.
        if (await h.tap((p) => p.locator("[data-import-bar] [data-import-foot]").getByRole("button", { name: /^snooze…$/i }).first(), "bar: snooze", { optional: true, expectMove: true })) {
          await h.settle(400);
          await h.check("bar: snooze choices");
          if (await h.tap((p) => p.locator("[data-import-bar] [data-snooze-choices] button", { hasText: /^Custom$/ }).first(), "bar: custom", { optional: true, expectMove: true })) {
            await h.settle(400);
            await h.check("bar: custom");
            await h.tap((p) => p.locator("[data-import-bar]").getByRole("button", { name: /back to the snooze choices/i }).first(), "bar: custom back", { optional: true, expectMove: true });
          }
          if (await h.tap((p) => p.locator("[data-import-bar] [data-snooze-choices] button", { hasText: /^Put at bottom of list$/ }).first(), "bar: put at bottom", { optional: true, expectMove: true })) {
            await h.settle(500);
            await h.check("bar: moved to the bottom");
          }
          await h.tap((p) => p.locator('[data-tier-zone="none"] button').first(), "columns: open a card again", { optional: true, expectMove: true });
        }
        if (await h.tap((p) => p.locator("[data-import-attrs]").getByRole("button", { name: /^(when|within|by |around)/i }).first(), "list: when", { optional: true })) {
          await h.tap((p) => p.locator("[data-import-attrs] button", { hasText: /^Within a week$/ }).first(), "list: within a week", { optional: true });
          await h.check("list: within a week");
        }
        await h.tap((p) => p.getByRole("button", { name: /import as|add as|log as/i }).first(), "import from list", { optional: true });
        await h.check("list: import steps");
        // After Import the message says where it went, with Auto-schedule now for a quest on the list (owner, Nov 18).
        if (await h.tap((p) => p.getByRole("button", { name: /^add to my list to schedule|^add the quest/i }).first(), "list: add it", { optional: true })) {
          await h.settle(900);
          await h.check("import toast");
          if (await h.tap((p) => p.locator("[role=status] button", { hasText: /^auto-schedule now/i }).first(), "toast: auto-schedule now", { optional: true })) {
            await h.settle(1500);
            await h.check("toast: auto-scheduled");
          }
        }
        if (await h.find((p) => p.getByPlaceholder(/search/i).first()).isVisible().catch(() => false)) await h.typeIn((p) => p.getByPlaceholder(/search/i).first(), "import search");
        // Archive choices from a List row (AR-1A), the toast after Already completed (AR-2A), the Archive fold's three tabs (AR-3A).
        if (await h.tap((p) => p.locator("[data-import-foot]").getByRole("button", { name: /^archive or delete/i }).first(), "list: archive sheet", { optional: true, expectMove: true })) {
          await h.settle(400);
          await h.page.locator("[data-archive-ask]").first().evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
          await h.settle(300);
          await h.check("archive sheet in the list");
          if (await h.tap((p) => p.locator("[data-archive-choice=completed]").first(), "list: already completed", { optional: true, expectMove: true })) {
            await h.settle(700);
            await h.check("toast: already completed");
          }
        }
        if (await h.tap((p) => p.locator("[data-archive-section]").getByRole("button", { name: /^archive \(/i }).first(), "archive fold: open", { optional: true, expectMove: true })) {
          await h.settle(500);
          await h.check("archive fold: archived");
          for (const tab of ["Already completed", "Missed"]) {
            if (await h.tap((p) => p.locator("[data-archive-section]").getByRole("tab", { name: new RegExp(`^${tab}`) }).first(), `archive fold: ${tab}`, { optional: true, expectMove: true })) {
              await h.settle(400);
              await h.check(`archive fold: ${tab}`);
            }
          }
        }
      }
    },
  },
  {
    name: "settings",
    async run(h) {
      await h.goto("/settings", { name: "settings" });
      await h.check("top");
      // The empty cage tile opens his settings, no link on it (owner, Nov 26, 0dc0e616).
      await h.goto("/settings", { name: "settings cage" });
      if (await h.tap((p) => p.locator("[data-owl-cage]").first(), "cage tile: open toucan settings", { optional: true, expectMove: true })) {
        await h.settle(900);
        await h.check("cage: toucan settings");
        // "How much he does" opened: its line on wisdom vs a guide and the check-in quiz (owner, Nov 26, 2220252c).
        if (await h.tap((p) => p.getByText("How much he does").first(), "cage: how much he does", { optional: true, expectMove: true })) {
          await h.settle(700);
          await h.check("cage: how much he does open");
        }
      }
      // Character portrait: tips open, the plain backdrop is the box you tick (owner, 0bd0922b).
      await h.goto("/settings/avatar", { name: "settings avatar" });
      if (await h.tap((p) => p.getByText("Tips for a great character portrait").first(), "avatar: tips", { optional: true })) {
        await h.check("avatar: tips open");
        // The backdrop box and the sample characters sit further down: bring each up clear of the nav bar.
        for (const [text, label] of [["Plain painted backdrop", "avatar: backdrop box"], ["Or start from one of these", "avatar: sample characters"]]) {
          await h.page.getByText(text).first().evaluate((el) => { el.scrollIntoView({ block: "center" }); }).catch(() => {});
          await h.settle(500);
          await h.check(label);
        }
      }
      // Roller trim (owner, Nov 20): Settings › Boards offers Ornaments · Lines · Plain with a preview.
      await h.goto("/settings?open=boards-look", { name: "settings roller trim" });
      await h.check("roller trim: ornaments");
      if (await h.tap((p) => p.getByRole("radio", { name: "Lines" }), "roller trim: lines", { optional: true })) await h.check("roller trim: lines");
      if (await h.tap((p) => p.getByRole("radio", { name: "Plain" }), "roller trim: plain", { optional: true })) await h.check("roller trim: plain");
      await h.tap((p) => p.getByRole("radio", { name: "Ornaments" }), "roller trim: back to ornaments", { optional: true });
      // Behind popups (owner, Dec 24, Backdrop 2A): darken, blur and mist sliders with a live preview.
      await h.goto("/settings?open=visual.popups", { name: "settings behind popups" });
      await h.settle(500);
      await h.check("behind popups open");
      const mist = h.page.getByRole("slider", { name: /^mist behind popups$/i }).first();
      if (await mist.count()) {
        await mist.fill("60").catch(() => {});
        await h.settle(300);
        await h.check("behind popups: mist added");
        await mist.fill("0").catch(() => {});
      }
      // Automatic early bonus numbers (WH-4S): Planning & evening › Automatic early bonus.
      await h.goto("/settings?open=planning", { name: "settings planning" });
      await h.check("planning open");
      if (await h.tap((p) => p.getByRole("button", { name: /Automatic early bonus/ }), "automatic early bonus: open", { optional: true })) {
        await h.check("automatic early bonus");
        if (await h.tap((p) => p.getByRole("button", { name: "75%" }), "automatic early bonus: 75%", { optional: true })) await h.check("automatic early bonus: 75%");
      }
      await h.goto("/settings", { name: "settings" });
      const rows = await h.page.locator("main button[aria-expanded=false]").count();
      for (let i = 0; i < Math.min(rows, 12); i++) {
        const row = h.page.locator("main button[aria-expanded=false]").first();
        const name = ((await row.innerText().catch(() => "")) || `group ${i + 1}`).split("\n")[0].slice(0, 30);
        if (!(await h.tap(() => row, `open ${name}`, { optional: true }))) break;
        await h.check(`group ${name}`);
      }
      // Search (owner, Nov 4): "loading" finds "While a screen loads" inside Visual settings and opens it.
      await h.goto("/settings", { name: "settings search" });
      const q = h.page.getByRole("searchbox", { name: /search settings/i }).first();
      if (await q.isVisible().catch(() => false)) {
        await q.fill("loading");
        await h.settle(400);
        await h.check("search results");
        await h.tap((p) => p.getByRole("button", { name: /while a screen loads/i }).first(), "open loading settings", { optional: true, expectMove: true });
        await h.settle(900);
        await h.check("found: loading");
        // Several loading looks can be on at once (they take turns at random); wise words switch.
        if (await h.tap((p) => p.getByRole("button", { name: /^fireflies$/i }).first(), "loading look: fireflies", { optional: true })) {
          await h.tap((p) => p.getByRole("button", { name: /^page turns$/i }).first(), "loading look: page turns", { optional: true });
          await h.settle(300);
          await h.check("loading looks picked");
        }
      }
      // His bubble: look and way (owner, Nov 10), found by search.
      await h.goto("/settings", { name: "settings bubble" });
      const q2 = h.page.getByRole("searchbox", { name: /search settings/i }).first();
      if (await q2.isVisible().catch(() => false)) {
        await q2.fill("bubble");
        await h.settle(400);
        await h.tap((p) => p.getByRole("button", { name: /his speech bubble/i }).first(), "open bubble settings", { optional: true, expectMove: true });
        await h.settle(900);
        await h.tap((p) => p.getByRole("radio", { name: /spirit glow/i }).first(), "bubble look: spirit glow", { optional: true });
        await h.tap((p) => p.getByRole("radio", { name: /words first/i }).first(), "bubble way: words first", { optional: true });
        await h.check("bubble style picked");
        await h.page.evaluate(() => (localStorage.removeItem("toucan-bubble-look"), localStorage.removeItem("toucan-bubble-way")));
      }
      // Secret Missions slides in from the right as its own screen.
      if (await h.tap((p) => p.getByRole("button", { name: /secret missions/i }).first(), "secret missions", { optional: true, expectMove: true })) {
        await h.settle(500);
        await h.check("secret missions screen");
        await esc(h);
      }
    },
  },
  {
    name: "insights",
    // The check-in rework, Streaks, the chart and the wheel all walk here now: more than the usual 4 minutes.
    timeoutMs: 420_000,
    async run(h) {
      await h.goto("/insights", { name: "insights" });
      await h.check("top");
      // The check-in log (owner, Nov 10 and 18): today's by default, a longer range from its drop-down, and each one's
      // ⋯ with Star, Change and Remove.
      // Today is one row of chips now (owner, Dec 6 CK-5): a check-in's chip opens the same Star, Change and Remove.
      if (await h.tap((p) => p.locator("[data-today-strip] button[aria-expanded]").first(), "check-in chip", { optional: true, expectMove: true })) {
        await h.settle(400);
        await h.check("check-in log: options");
        await h.tap((p) => p.locator("[data-checkin-log] [role=menuitem]", { hasText: /^Star$/ }).first(), "star a check-in", { optional: true });
        await h.settle(400);
        await h.check("check-in log: starred");
      } else h.record({ kind: "checkin-log", severity: "error", target: "check-in log", detail: "No check-in in today's log to open (the fixtures have one an hour ago)" });
      if (await h.tap((p) => p.locator("[data-checkin-log] button[aria-expanded]").first(), "check-in log range", { optional: true, expectMove: true })) {
        await h.tap((p) => p.locator("[data-checkin-log] [role=radio]", { hasText: "This week" }).first(), "this week", { optional: true, expectMove: true });
        await h.settle(500);
        await h.check("check-in log: this week");
        await h.tap((p) => p.locator("[data-checkin-log] button[aria-expanded]").first(), "check-in log range again", { optional: true, expectMove: true });
        await h.tap((p) => p.locator("[data-checkin-log] [role=radio]", { hasText: "Today" }).first(), "today", { optional: true, expectMove: true });
      }
      // Streaks (owner, Nov 9): keep-away streaks look like habits (Log it · Another time…), and habits have ⋯ › Edit habit.
      {
        const sec = h.page.locator("section[aria-label='Streaks']").first();
        if (await sec.count()) {
          await sec.scrollIntoViewIfNeeded().catch(() => {});
          await h.settle(300);
          await h.check("streaks");
          if (await h.tap((p) => p.getByRole("button", { name: /^another time…$/i }).first(), "streak: another time", { optional: true, expectMove: true })) {
            await h.settle(300);
            await h.check("streaks: another time");
            await h.tap((p) => p.getByRole("button", { name: /^another time…$/i }).first(), "streak: another time closes", { optional: true });
          }
          if (await h.tap((p) => p.locator("[aria-label^='More for'][aria-haspopup=menu]").last(), "habit streak ⋯", { optional: true, expectMove: true })) {
            await h.settle(300);
            await h.check("streaks: habit menu");
            if (await h.tap((p) => p.locator("[data-menu=habit-streak] [role=menuitem]").first(), "edit habit from streaks", { optional: true, expectMove: true })) {
              await h.settle(700);
              await h.check("streaks: habit editor");
              await h.page.keyboard.press("Escape");
              await h.settle(400);
            }
          }
          await h.page.evaluate(() => window.scrollTo(0, 0));
        } else h.record({ kind: "streaks", severity: "error", target: "streaks", detail: "No Streaks section on Insights (the fixtures have a streak)" });
      }
      // A tracked event's options (owner, Nov 9): right-click a pill for the wheels and Stop tracking.
      {
        const pill = h.page.getByRole("button", { name: /^◉?\s*Late sugar$/ }).first();
        if (await pill.count()) {
          await pill.scrollIntoViewIfNeeded().catch(() => {});
          await pill.click({ button: "right" }).catch(() => {});
          await h.settle(500);
          if (!(await h.page.locator("[data-tracked-options]").first().isVisible().catch(() => false))) h.record({ kind: "tracked-options", severity: "error", target: "tracked event", detail: "Right-clicking a tracked event didn't open its options" });
          await h.check("tracked event: options");
          // Cancel folds its own options away (a plain click: the tap check would read the fold closing as the button jumping).
          await h.page.locator("[data-tracked-options] button", { hasText: /^Cancel$/ }).first().click().catch(() => {});
          await h.settle(500);
          if (await h.page.locator("[data-tracked-options]").first().isVisible().catch(() => false)) h.record({ kind: "tracked-options", severity: "error", target: "tracked event", detail: "Cancel didn't fold a tracked event's options away" });
        }
      }
      // The chart waits behind a plain button (owner, Nov 9).
      if (await h.tap(/show insights chart/i, "show the chart", { optional: true })) {
        await h.settle(500);
        await h.check("chart open");
        // Pinch the chart with two fingers, the first one drifting up a little first (notes 69aa1cb8, a82f71a1: the
        // page took that finger as a scroll and the pinch stalled). It must zoom in, and Zoom out must bring it back.
        if (h.device !== "desktop") {
          const svg = h.page.locator("figure svg[role=img]").first();
          await svg.scrollIntoViewIfNeeded().catch(() => {});
          const b = await svg.boundingBox().catch(() => null);
          if (b) {
            const cdp = await h.page.context().newCDPSession(h.page);
            const cy = b.y + Math.min(b.height / 2, 80);
            const cx = b.x + b.width / 2;
            const send = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
            await send("touchStart", [[cx - 20, cy]]);
            for (let i = 1; i <= 4; i++) await send("touchMove", [[cx - 20, cy - i * 3]]), await h.page.waitForTimeout(16);
            await send("touchStart", [[cx - 20, cy - 12], [cx + 20, cy - 12]]);
            for (let i = 1; i <= 20; i++) await send("touchMove", [[cx - 20 - i * 6, cy - 12], [cx + 20 + i * 6, cy - 12]]), await h.page.waitForTimeout(16);
            await send("touchEnd", []);
            await cdp.detach().catch(() => {});
            await h.settle(500);
            const out = h.page.getByRole("button", { name: /^zoom out$/i }).first();
            if (await out.isVisible().catch(() => false)) {
              await h.check("chart: pinched in");
              await h.tap(() => out, "chart: zoom out", { optional: true });
              await h.settle(400);
            } else h.record({ kind: "pinch", severity: "error", target: "insights chart", detail: "A two-finger pinch on the chart didn't zoom it in (no Zoom out button after it)" });
          }
        }
        // Round 3 (owner, Nov 19): a week, things on the chart by how they felt; then split, with its panels resized.
        if (await h.tap((p) => p.getByRole("button", { name: /^chart view settings$/i }).first(), "chart gear", { optional: true, expectMove: true })) {
          await h.tap((p) => p.getByRole("dialog", { name: /chart view settings/i }).getByRole("radio", { name: /^week$/i }).first(), "chart: a week", { optional: true });
          await h.page.keyboard.press("Escape");
          await h.settle(500);
          await h.check("chart: the week, merged");
          // A month and three months: the dates squish together (owner, Nov 19).
          for (const [span, name] of [["month", "a month"], ["3 months", "three months"]]) {
            await h.tap((p) => p.getByRole("button", { name: /^chart view settings$/i }).first(), `chart gear for ${name}`, { optional: true, expectMove: true });
            await h.tap((p) => p.getByRole("dialog", { name: /chart view settings/i }).getByRole("radio", { name: new RegExp(`^${span}$`, "i") }).first(), `chart: ${name}`, { optional: true });
            await h.page.keyboard.press("Escape");
            await h.settle(500);
            await h.check(`chart: ${name}, squished`);
            // Grid lines: Few · Some · Many (owner, Nov 19), on the month.
            if (span !== "month") continue;
            for (const g of ["Few", "Many", "Some"]) {
              await h.tap((p) => p.getByRole("button", { name: /^chart view settings$/i }).first(), `chart gear, grid ${g}`, { optional: true, expectMove: true });
              await h.tap((p) => p.getByRole("dialog", { name: /chart view settings/i }).getByRole("radio", { name: new RegExp(`^${g}$`, "i") }).first(), `grid: ${g}`, { optional: true });
              await h.page.keyboard.press("Escape");
              await h.settle(400);
              if (g !== "Some") await h.check(`chart: a month, ${g.toLowerCase()} grid lines`);
            }
            // Lines between days (owner, Nov 19): each choice in the gear, then back to the default.
            for (const ln of ["Dotted", "Solid", "Weeks only", "None", "Dotted, weeks solid"]) {
              await h.tap((p) => p.getByRole("button", { name: /^chart view settings$/i }).first(), `chart gear, day lines ${ln}`, { optional: true, expectMove: true });
              await h.tap((p) => p.getByRole("dialog", { name: /chart view settings/i }).getByRole("radio", { name: ln, exact: true }).first(), `day lines: ${ln}`, { optional: true });
              await h.page.keyboard.press("Escape");
              await h.settle(400);
              if (ln !== "Dotted, weeks solid") await h.check(`chart: a month, day lines ${ln.toLowerCase()}`);
            }
            // XP as coins (owner, Nov 19: off by default, toggled on in the gear).
            for (const on of [true, false]) {
              await h.tap((p) => p.getByRole("button", { name: /^chart view settings$/i }).first(), `chart gear, coins ${on}`, { optional: true, expectMove: true });
              await h.tap((p) => p.getByRole("dialog", { name: /chart view settings/i }).getByText(/xp as coins/i).first(), `XP as coins ${on ? "on" : "off"}`, { optional: true });
              await h.page.keyboard.press("Escape");
              await h.settle(400);
              if (on) await h.check("chart: a month, XP as coins");
            }
            // XP totals line: hidden by default, a checkbox in the gear shows it (owner, Nov 24, note a82f71a1).
            for (const on of [true, false]) {
              await h.tap((p) => p.getByRole("button", { name: /^chart view settings$/i }).first(), `chart gear, XP totals ${on}`, { optional: true, expectMove: true });
              if (on) {
                await h.page.getByRole("dialog", { name: /chart view settings/i }).getByText(/xp totals and daily average/i).first().scrollIntoViewIfNeeded().catch(() => {});
                await h.settle(300);
                await h.check("chart: view settings, XP totals checkbox");
              }
              await h.tap((p) => p.getByRole("dialog", { name: /chart view settings/i }).getByText(/xp totals and daily average/i).first(), `XP totals ${on ? "on" : "off"}`, { optional: true });
              await h.page.keyboard.press("Escape");
              await h.settle(400);
              if (on) await h.check("chart: a month, XP totals line on");
            }
          }
          await h.tap((p) => p.getByRole("button", { name: /^chart view settings$/i }).first(), "chart gear, week again", { optional: true, expectMove: true });
          await h.tap((p) => p.getByRole("dialog", { name: /chart view settings/i }).getByRole("radio", { name: /^week$/i }).first(), "chart: week again", { optional: true });
          await h.page.keyboard.press("Escape");
          await h.tap((p) => p.getByRole("button", { name: /^chart view settings$/i }).first(), "chart gear again", { optional: true, expectMove: true });
          await h.tap((p) => p.getByRole("dialog", { name: /chart view settings/i }).getByRole("radio", { name: /^split$/i }).first(), "chart: split", { optional: true });
          await h.page.keyboard.press("Escape");
          await h.settle(500);
          await h.check("chart: split");
          const edge = h.page.locator("[role=separator][aria-label='Resize the time-of-day panel']").first();
          const box = await edge.boundingBox().catch(() => null);
          if (box) {
            await h.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
            await h.page.mouse.down();
            await h.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 60, { steps: 6 });
            await h.page.mouse.up();
            await h.settle(400);
            await h.check("chart: split, the time panel taller");
          }
          await h.tap((p) => p.getByRole("button", { name: /^show/i }).first(), "chart: what's shown", { optional: true, expectMove: true });
          await h.check("chart: the Show list");
          await h.page.keyboard.press("Escape");
          await h.tap((p) => p.getByRole("button", { name: /^chart view settings$/i }).first(), "chart gear, back", { optional: true, expectMove: true });
          await h.tap((p) => p.getByRole("dialog", { name: /chart view settings/i }).getByRole("radio", { name: /^merged$/i }).first(), "chart: merged", { optional: true });
          await h.page.keyboard.press("Escape");
        }
      }
      // The check-in's Journal: five faces, words on the card, and Tag / event and Supplement inside it; what you started
      // is kept if you leave and come back (owner, Nov 18).
      if (await h.tap((p) => p.locator("section[aria-label='Check in'] button", { hasText: /^✎ Journal$|^Journal$/ }).first(), "check-in journal", { optional: true, expectMove: true })) {
        await h.settle(500);
        await h.page.locator("[data-checkin-journal] textarea").first().fill("Slept well, slow start").catch(() => {});
        await h.check("check-in journal: faces, words, tag and supplement inside");
        if (!(await h.page.locator("[data-checkin-journal] button", { hasText: /tag \/ event/i }).count())) h.record({ kind: "checkin-journal", severity: "error", target: "check-in journal", detail: "Tag / event isn't inside the journal" });
        await h.page.reload();
        await h.settle(1500);
        const kept = (await h.page.locator("[data-checkin-draft]").count()) > 0;
        if (!kept) h.record({ kind: "checkin-draft", severity: "error", target: "check-in draft", detail: "A started check-in wasn't kept after leaving and coming back" });
        await h.check("check-in: kept from earlier");
        await h.tap((p) => p.locator("[data-checkin-draft] button").first(), "start fresh", { optional: true, expectMove: true });
      }
      // Saved to the journal: "✓ In your journal" with a See all link to past entries (owner, Nov 20 [61806de0]).
      if (await h.tap((p) => p.locator("section[aria-label='Check in'] button", { hasText: /^✎ Journal$|^Journal$/ }).first(), "check-in journal again", { optional: true, expectMove: true })) {
        await h.settle(400);
        await h.page.locator("[data-checkin-journal] textarea").first().fill("A calm morning").catch(() => {});
        if (await h.tap((p) => p.getByRole("button", { name: /^save to journal$/i }).first(), "save to journal", { optional: true, expectMove: true })) {
          await h.settle(600);
          await h.check("check-in journal saved: see all");
          if (!(await h.page.locator("a[href='/journal']", { hasText: /^see all$/i }).count())) h.record({ kind: "journal-see-all", severity: "error", target: "check-in journal saved", detail: "No See all link after saving to the journal" });
        }
      }
      // Spin the Wheel of Time by hand (owner, Nov 9; Nov 21): it spins freely and never asks or moves the count.
      {
        const wheel = h.page.locator("[data-wheel-spin]").first();
        if (await wheel.count()) {
          await wheel.scrollIntoViewIfNeeded().catch(() => {});
          const b = await wheel.boundingBox();
          if (b) {
            const cx = b.x + b.width / 2, cy = b.y + b.height * (207 / 440), r = b.width * 0.36;
            await h.page.mouse.move(cx + r, cy);
            await h.page.mouse.down();
            for (const deg of [20, 60, 100, 140, 180, 220]) await h.page.mouse.move(cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180), { steps: 3 });
            await h.page.mouse.up();
            await h.settle(1500);
            await h.check("wheel: spun by hand, free");
            if (await h.page.locator("[data-wheel-pulled]").count()) h.record({ kind: "wheel-spin", severity: "error", target: "wheel of time", detail: "A spin by hand asked what turned it (it should spin freely and not count)" });
          }
        }
      }
      // Wheel factors move by dragging (owner, Nov 17).
      if (await h.tap((p) => p.getByRole("button", { name: /edit what.s on the wheel/i }).first(), "edit the wheel", { optional: true, expectMove: true })) {
        await h.settle(500);
        await h.check("wheel: its lists, dragged to reorder");
        // Done sits at the end of the lists it closes (owner, Nov 20, c63a6861).
        await h.page.getByRole("button", { name: /^done$/i }).first().scrollIntoViewIfNeeded().catch(() => {});
        await h.settle(300);
        await h.check("wheel: Done at the end of the lists");
        await h.tap((p) => p.getByRole("button", { name: /^done$/i }).first(), "wheel lists done", { optional: true, expectMove: true });
      }
      // Sleep sits behind one Sleep check-in button (owner, Dec 6 CK-4).
      if (await h.tap((p) => p.locator("[data-sleep-checkin]").first(), "sleep check-in", { optional: true, expectMove: true })) {
        await h.settle(600);
        await h.check("sleep check-in open");
        await h.tap((p) => p.locator("[data-sleep-checkin]").first(), "sleep check-in closed", { optional: true, expectMove: true });
      }
      await h.tap(/did it/i, "ritual did it", { optional: true });
      await h.check("after ritual");
      // The one-tap row (owner, Dec 6 CK-1..3): tap → Now / Earlier…, logged → gold halo and its time.
      await h.goto("/insights", { name: "insights" });
      if (await h.tap((p) => p.locator("[data-quick-event='Ejaculation']").first(), "quick: ejaculation", { optional: true, expectMove: true })) {
        await h.settle(500);
        await h.check("quick: now or earlier");
        await h.tap((p) => p.getByRole("button", { name: /^now$/i }).first(), "quick: now", { optional: true, expectMove: true });
        await h.settle(1200);
        await h.check("quick: logged, gold halo");
        if (!(await h.page.locator("[data-quick-event='Ejaculation'][data-logged]").count())) h.record({ kind: "quick-log", severity: "error", target: "quick log", detail: "Logging Ejaculation didn't give its button the logged look" });
      }
      // Earlier…: time wheels, now by default, then Log it.
      if (await h.tap((p) => p.locator("[data-quick-event='Cannabis']").first(), "quick: cannabis", { optional: true, expectMove: true })) {
        await h.settle(400);
        if (await h.tap((p) => p.getByRole("button", { name: /^earlier/i }).first(), "quick: earlier", { optional: true, expectMove: true })) {
          await h.settle(500);
          await h.check("quick: earlier, time wheels");
          // Tap the chosen hour to type the time (owner, Nov 17).
          const hour = await h.page.locator("[data-time-wheels] [role=spinbutton][aria-label=Hour]").first().boundingBox().catch(() => null);
          if (hour) {
            await h.page.mouse.click(hour.x + hour.width / 2, hour.y + 34 * 1.5);
            const typed = await h.page.locator("[data-time-wheels] input[aria-label='Type a time']").first().waitFor({ timeout: 2000 }).then(() => true).catch(() => false);
            if (!typed) h.record({ kind: "time-type", severity: "error", target: "time wheels", detail: "Tapping the chosen hour didn't open a field to type the time" });
            else {
              await h.page.keyboard.press("Control+A");
              await h.page.keyboard.type("7:05 am");
              await h.check("time wheels: typing a time");
              await h.page.keyboard.press("Enter");
              await h.settle(400);
            }
          }
          await h.tap((p) => p.getByRole("button", { name: /^log it$/i }).first(), "log it", { optional: true, expectMove: true });
          await h.settle(1200);
          await h.check("quick: cannabis logged earlier");
        }
      }
      // Hold a button: its icon, or stop tracking it.
      {
        const b = await h.page.locator("[data-quick-event='Ejaculation']").first().boundingBox().catch(() => null);
        if (b) {
          await h.page.mouse.move(b.x + b.width / 2, b.y + 20);
          await h.page.mouse.down();
          await h.page.waitForTimeout(700);
          await h.page.mouse.up();
          await h.settle(500);
          await h.check("quick: hold, its icon");
          await h.tap((p) => p.getByRole("button", { name: /^done$/i }).first(), "quick: icon done", { optional: true, expectMove: true });
        }
      }
      // + Add: a name and its icon.
      if (await h.tap((p) => p.locator("[data-quick-log] button[title='Track something new']").first(), "quick: add", { optional: true, expectMove: true })) {
        await h.settle(500);
        await h.page.keyboard.type("Coffee");
        await h.check("quick: add, name and icon");
        await h.tap((p) => p.getByRole("button", { name: /^cancel$/i }).first(), "quick: add cancel", { optional: true, expectMove: true });
      }
      // Today as one row of chips (CK-5); a tap opens what it can do.
      if (await h.tap((p) => p.locator("[data-today-strip] button").last(), "today strip chip", { optional: true, expectMove: true })) {
        await h.settle(500);
        await h.check("today strip: a chip open");
      }
      // Check in, then: Edit check-in opens the latest to change, and Check in again is a gold button (owner, Nov 18).
      await h.goto("/insights", { name: "insights" });
      {
        const slider = h.page.locator("section[aria-label='Check in'] input[type=range]").first();
        if (await slider.count()) {
          await slider.focus().catch(() => {});
          for (let i = 0; i < 3; i++) await h.page.keyboard.press("ArrowRight");
          await h.settle(300);
          if (await h.tap((p) => p.getByRole("button", { name: /^submit check-in$/i }).first(), "submit check-in", { optional: true, expectMove: true })) {
            await h.settle(1200);
            await h.check("after checking in");
            if (await h.tap((p) => p.getByRole("button", { name: /^edit check-in$/i }).first(), "edit check-in", { optional: true, expectMove: true })) {
              await h.settle(700);
              await h.check("edit check-in: the latest one to change");
              await esc(h);
            }
          }
        }
      }
    },
  },
  {
    // Quest Drop (owner, Nov 18): the scheduling list as a falling-blocks game, from the calendar's plan buttons.
    name: "questdrop",
    async run(h) {
      await h.goto("/calendar?view=week", { name: "questdrop" });
      await h.settle(1000);
      await h.page.evaluate(() => localStorage.setItem("quest-drop", JSON.stringify({ sound: "off", startSpeed: 1, ramp: 0.5, musicLink: "" })));
      await h.page.locator("[data-quest-drop-open]").first().scrollIntoViewIfNeeded().catch(() => {});
      await h.page.locator("[data-quest-drop-open]").first().click({ timeout: 5000 });
      await h.page.locator("[data-quest-drop-card=ready]").waitFor({ timeout: 15000 });
      await h.check("ready to start");
      await h.page.getByRole("button", { name: /^game settings$/i }).first().click();
      await h.settle(500);
      await h.check("settings open");
      // My music (owner, Nov 19): songs saved to the account, and "Add this song for everyone".
      {
        const link = h.page.getByLabel("A song or playlist link");
        if (await link.count()) {
          await link.fill("https://open.spotify.com/playlist/37i9dQZF1DX0XUsuxWHRQd");
          await h.settle(500);
          await h.check("settings: adding a song");
          await link.fill("");
          await h.settle(300);
        }
      }
      await h.page.getByRole("button", { name: /^game settings$/i }).first().click();
      await h.settle(400);
      await h.page.locator("[data-quest-drop-start]").click();
      await h.settle(900);
      if (!(await h.page.locator("[data-quest-drop-falling]").count())) throw new Error("questdrop: no quest came down after Start");
      if (!(await h.page.locator("[data-quest-drop-ghost]").count())) h.record({ kind: "questdrop", severity: "warn", target: "ghost", detail: "No landing outline for the first quest" });
      await h.check("playing: first quest falling");
      // The quest list (owner, Nov 19): beside the board on large screens, a fold under "Next" on smaller ones.
      if (await h.page.locator("[data-quest-drop-queue-toggle]").isVisible()) {
        await h.page.locator("[data-quest-drop-queue-toggle]").click();
        await h.settle(500);
        await h.check("quest list open");
        await h.page.locator("[data-quest-drop-queue-toggle]").click();
        await h.settle(400);
      }
      await h.page.getByRole("button", { name: /^next day$/i }).click();
      await h.page.getByRole("button", { name: /^later in the day$/i }).click();
      await h.page.getByRole("button", { name: /^later in the day$/i }).click();
      await h.settle(300);
      await h.check("moved a day and down");
      await h.page.getByRole("button", { name: /^bring it back later$/i }).click();
      await h.settle(500);
      await h.check("later: when it comes back");
      await h.page.getByRole("button", { name: /^in 3 quests$/i }).click();
      await h.settle(500);
      // Enter asks "Put it here?" (owner, Nov 19): yes, adjust (15 min / a day), or redo.
      await h.page.getByRole("button", { name: /^place it$/i }).click();
      await h.settle(500);
      if (!(await h.page.locator("[data-quest-drop-ask]").count())) throw new Error("questdrop: Place didn't ask \"Put it here?\"");
      await h.check("asking: put it here?");
      await h.page.getByRole("button", { name: /^adjust$/i }).click();
      await h.page.getByRole("button", { name: /^15 minutes later$/i }).click();
      await h.page.getByRole("button", { name: /^a day later$/i }).click();
      await h.settle(400);
      await h.check("adjusting by hand");
      if (await h.page.getByRole("button", { name: /^done adjusting$/i }).isEnabled()) {
        await h.page.getByRole("button", { name: /^done adjusting$/i }).click();
      } else {
        await h.page.keyboard.press("Escape");
        await h.settle(300);
        await h.page.getByRole("button", { name: /^place it$/i }).click();
      }
      await h.settle(400);
      await h.page.getByRole("button", { name: /^yes, put it here$/i }).click();
      await h.settle(700);
      await h.check("placed one (with Undo)");
      await h.page.locator("[data-quest-drop] button[aria-label=Close]").click();
      await h.settle(600);
    },
  },
  {
    // Tentative 1B (owner, Dec 28): a quest with a time on the calendar gets a Tentative switch in its When
    // drawer; switched on, its calendar card turns into a dashed outline with no fill.
    name: "tentative",
    async run(h) {
      await h.goto("/calendar?view=day", { name: "calendar" });
      await h.settle(1500);
      const sel = "[data-cal-days] [title^='Edit \"Draft the facilitation']";
      const chip = h.page.locator(sel).first();
      if (!(await chip.count())) return h.record({ kind: "step-skipped", severity: "info", target: "tentative", detail: "no workshop card on the day view" });
      await chip.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await h.settle(300);
      await chip.click();
      await h.settle(1200);
      if (!(await h.tap((p) => p.locator("[data-tour='fact-due']").first(), "when pill", { expectMove: true }))) return;
      await h.settle(500);
      const sw = h.page.getByRole("switch", { name: "Tentative" }).first();
      if (!(await sw.count())) return h.record({ kind: "missing", severity: "error", target: "tentative", detail: "no Tentative switch in the When drawer of a quest on the calendar" });
      await sw.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await h.settle(300);
      await h.check("tentative: switch off");
      await sw.click();
      await h.settle(800);
      if ((await sw.getAttribute("aria-checked")) !== "true") h.record({ kind: "not-saved", severity: "error", target: "tentative", detail: "the switch didn't turn on" });
      await h.check("tentative: switch on");
      await h.tap((p) => p.getByRole("button", { name: /^close$/i }).first(), "close editor", { optional: true });
      await h.settle(1500);
      await chip.evaluate((el) => el.scrollIntoView({ block: "center" }));
      if (!(await h.page.locator(`${sel}.cal-tentative`).count())) h.record({ kind: "not-tentative", severity: "error", target: "tentative", detail: "the card isn't drawn dashed after switching Tentative on" });
      await h.check("tentative: dashed on the calendar");
    },
  },
  {
    // Failing a quest from its calendar menu (owner, Nov 20: "it took away a different item from the calendar
    // completely", until a reload): every other card must still be there after the fail, and the failed one shows ✕.
    name: "calfail",
    async run(h) {
      await h.goto("/calendar?view=day", { name: "calendar" });
      await h.settle(1500);
      const titles = () => h.page.evaluate(() => [...document.querySelectorAll("[data-cal-days] [title^='Edit \"']")].map((n) => n.getAttribute("title").split("\n")[0]).sort());
      const before = await titles();
      const chip = h.page.locator("[data-cal-days] [title^='Edit \"Goblin']").first();
      if (!(await chip.count())) return h.record({ kind: "step-skipped", severity: "info", target: "calfail", detail: "no Goblin card on the day view" });
      await chip.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await h.settle(300);
      await chip.click({ button: "right" });
      await h.settle(400);
      await h.tap((p) => p.locator("[data-mi='fail']").first(), "Fail");
      await h.settle(300);
      await h.check("calendar fail: reason");
      await h.tap((p) => p.getByRole("button", { name: /^mark failed$/i }).first(), "Mark failed");
      await h.settle(2500);
      await h.check("calendar fail: marked");
      const after = await titles();
      const gone = before.filter((t) => !after.includes(t));
      if (gone.length) h.record({ kind: "card-vanished", severity: "error", target: "calendar fail", detail: `after failing Goblin, gone from the day: ${gone.join("; ")}` });
      await h.tap((p) => p.getByRole("button", { name: /^(not now|continue)$/i }).first(), "Continue", { optional: true });
      await h.settle(2500);
      const after2 = await titles();
      const gone2 = before.filter((t) => !after2.includes(t));
      if (gone2.length) h.record({ kind: "card-vanished", severity: "error", target: "calendar fail (menu closed)", detail: `gone: ${gone2.join("; ")}` });
      const failed = await h.page.locator("[data-cal-days] [title^='Edit \"Goblin'] [aria-label='Failed']").count();
      if (!failed) h.record({ kind: "not-failed", severity: "error", target: "calendar fail", detail: "Goblin's card doesn't show the red ✕ after Mark failed" });
      await h.check("calendar fail: closed");
    },
  },
  {
    // His own Google event in the quest editor's frame (TK-3 A, Dec 3): ✎ in its popup, the When pill's small
    // calendar, the Location pill, Save to Google (the fake's 200). Needs --google; without it there are no events.
    name: "gevent",
    async run(h) {
      await h.goto("/calendar?view=day", { name: "calendar" });
      await h.settle(1500);
      const chip = h.page.locator(".cal-chip", { hasText: "Haircut" }).first();
      if (!(await chip.count())) return h.record({ kind: "step-skipped", severity: "info", target: "gevent", detail: "no Haircut event (run with --google)" });
      await chip.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await h.settle(300);
      if (!(await h.tap(() => chip, "event: open its popup", { expectMove: true }))) return;
      await h.check("event popup with its pencil");
      if (!(await h.tap((p) => p.getByRole("button", { name: /^edit event$/i }).first(), "event: ✎ edit", { expectMove: true }))) return;
      await h.settle(600);
      await h.check("event editor");
      const ed = (p) => p.locator("[data-event-editor]");
      if (await h.tap((p) => ed(p).getByRole("button", { name: /^when: /i }).first(), "event editor: When", { expectMove: true })) {
        await h.find((p) => p.locator("[data-event-editor] [data-mini-calendar] [data-cal-hit]").first()).waitFor({ timeout: 8000 }).catch(() => h.note?.("event editor: no mini calendar grid"));
        await h.settle(400);
        await h.check("event editor: When open");
        if (await h.tap((p) => p.locator("[data-event-editor] [data-mini-calendar] [data-cal-hit]").first(), "event editor: tap a time", { optional: true, expectMove: true })) await h.check("event editor: moved");
        await h.tap((p) => ed(p).getByRole("button", { name: /^done$/i }).first(), "event editor: When done", { optional: true, expectMove: true });
      }
      if (await h.tap((p) => ed(p).getByRole("button", { name: /location/i }).first(), "event editor: Location", { expectMove: true })) {
        await h.page.keyboard.type("Main St barber");
        await h.settle(300);
        await h.check("event editor: location typed");
        await h.page.keyboard.press("Enter");
        await h.settle(300);
      }
      // Closing with changes asks first; Keep editing goes back.
      if (await h.tap((p) => ed(p).getByRole("button", { name: /^close$/i }).first(), "event editor: close with changes", { expectMove: true })) {
        await h.check("event editor: leave without saving?");
        await h.tap((p) => p.getByRole("button", { name: /^keep editing$/i }).first(), "event editor: keep editing", { optional: true });
      }
      await h.tap((p) => ed(p).locator(".qe-actions").getByRole("button", { name: /^save$/i }).first(), "event editor: Save", { expectMove: true });
      await h.settle(2000);
      if (await h.page.locator("[data-event-editor]").count()) h.record({ kind: "not-saved", severity: "error", target: "event editor", detail: `still open after Save: ${(await h.page.locator("[data-event-editor] [role=alert]").first().textContent().catch(() => "")) || "no error shown"}` });
      await h.check("event editor: saved");
    },
  },
  {
    // Completing a quest from its calendar menu (owner, Nov 19: "The completed screen should show before the check
    // goes onto the quest card"): the celebration first, the card still open behind it; the check once it closes.
    name: "calcomplete",
    async run(h) {
      await h.goto("/calendar?view=day", { name: "calendar" });
      await h.settle(1500);
      const sel = "[data-cal-days] [title^='Edit \"Goblin']";
      const chip = h.page.locator(sel).first();
      if (!(await chip.count())) return h.record({ kind: "step-skipped", severity: "info", target: "calcomplete", detail: "no Goblin card on the day view" });
      await chip.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await h.settle(300);
      await chip.click({ button: "right" });
      await h.settle(400);
      await h.tap((p) => p.locator("[data-mi='complete']").first(), "Complete quest", { expectMove: true });
      await h.settle(2500);
      await h.check("calendar complete: celebration");
      if (await h.page.locator(`${sel} [aria-label='Completed']`).count())
        h.record({ kind: "early-check", severity: "error", target: "calendar complete", detail: "the card shows its check while the celebration is still up" });
      await h.tap((p) => p.getByRole("button", { name: /^continue your journey$/i }).first(), "Continue Your Journey", { optional: true });
      await h.settle(1200);
      if (!(await h.page.locator(`${sel} [aria-label='Completed']`).count()))
        h.record({ kind: "no-check", severity: "error", target: "calendar complete", detail: "Goblin's card shows no check after the celebration closed" });
      await h.check("calendar complete: checked");
    },
  },
  {
    // The calendar (owner, Nov 3: "beautiful like the mockup"): week and day, quests and mini-quests for their duration.
    name: "calendar",
    async run(h) {
      await h.goto("/calendar?view=week", { name: "calendar" });
      await h.settle(1200);
      // The server's first picture (Nov 19, the loading glitch): only the days that will show, and no cards placed by
      // the server's clock. Before the fix a day view sent 15 squeezed day columns, a week 21.
      for (const [view, want] of [["day", 1], ["week", 7]]) {
        const html = await h.page.request.get(new URL(`/calendar?view=${view}`, h.page.url()).href).then((r) => r.text()).catch(() => "");
        const cols = (html.match(/data-cal-hit="/g) || []).length;
        const cards = (html.match(/class="[^"]*cal-chip/g) || []).length;
        if (html && (cols > want || cards > 0)) h.record({ kind: "first-picture", severity: "error", target: `calendar ${view}`, detail: `the server's page has ${cols} day columns (want ${want}) and ${cards} cards (want 0: cards are placed in the browser, in its time zone)` });
      }
      await h.check("week");
      // A sub-quest with its own slot is a block of its own, with its quest's name under it.
      const subBlocks = await h.page.locator("[data-subquest-block]").count();
      if (subBlocks === 0) h.record({ kind: "missing", severity: "error", target: "calendar", detail: "the scheduled sub-quest (Highlight three ideas) has no block on the week" });
      else await h.check("week: a sub-quest block");
      // CAL-1 (owner, Nov 22): in days too narrow for words, cards are icons; a tap shows what one is.
      // One in view (the week keeps days on either side, out of sight), tapped where it is.
      const spot = await h.page.evaluate(() => {
        for (const el of document.querySelectorAll("[data-icon-only] .cal-chip")) {
          const r = el.getBoundingClientRect();
          if (r.width > 8 && r.left >= 72 && r.right <= innerWidth && r.top >= 80 && r.bottom <= innerHeight - 120) {
            const x = r.left + r.width / 2, y = r.top + Math.min(12, r.height / 2);
            // Only one that is really under the finger (not behind the hours bar or another card).
            if (el.closest("[data-icon-only]")?.contains(document.elementFromPoint(x, y))) return { x, y };
          }
        }
        return null;
      });
      if (spot) {
        await h.page.mouse.click(spot.x, spot.y);
        await h.settle(400);
        await h.check("week: an icon's name shown");
        await h.page.mouse.click(5, 5).catch(() => {});
        await h.settle(300);
      }
      // 7 AM–10:30 PM by default, the rest behind a button each (owner, Nov 6), and the day headings pinned once scrolled (Nov 12).
      if (await h.tap((p) => p.locator("[data-hours='early']").first(), "before 7 AM", { optional: true, expectMove: true })) {
        await h.settle(500);
        await h.check("week: early hours open");
        await h.tap((p) => p.locator("[data-hours='early']").first(), "hide before 7 AM", { optional: true, expectMove: true });
      }
      await h.page.evaluate(() => window.scrollTo({ top: 700 }));
      await h.settle(500);
      await h.check("week: date pin while scrolled");
      // "Today" beside the + button once now is off the screen; it brings today back to the middle (owner, Nov 12).
      if (await h.tap((p) => p.locator("[data-go-today]").first(), "go to today", { optional: true, expectMove: true })) {
        await h.settle(800);
        await h.check("week: back to today");
      }
      await h.page.evaluate(() => window.scrollTo({ top: 0 }));
      // Calendars of interest (owner, Nov 4): feeds for week and month, links to open.
      if (await h.tap((p) => p.getByRole("button", { name: /^calendars of interest$/i }).first(), "calendars of interest", { optional: true, expectMove: true })) {
        await h.check("calendars of interest");
        await h.tap((p) => p.getByRole("button", { name: /^calendars of interest$/i }).first(), "close calendars of interest", { optional: true });
      }
      // Keep in touch (owner, Nov 4): friends with bars like the cleaning list's.
      if (await h.tap((p) => p.getByRole("button", { name: /^keep in touch$/i }).first(), "keep in touch", { optional: true, expectMove: true })) {
        await h.settle(800);
        const add = h.page.getByLabel("Add a friend").first();
        if (await add.count()) {
          await add.fill("Sam");
          await add.press("Enter");
          await h.settle(600);
        }
        await h.check("keep in touch");
        await h.tap((p) => p.getByRole("button", { name: /^keep in touch$/i }).first(), "close keep in touch", { optional: true });
      }
      // The auto-scheduler window (owner, Nov 3): a list that moves, resizes and minimizes, over the full calendar.
      if (await h.tap((p) => p.getByRole("button", { name: /^auto-scheduler/i }).first(), "open the auto-scheduler", { optional: true, expectMove: true })) {
        await h.settle(500);
        await h.check("auto-scheduler window");
        // Sections on top (owner, Nov 6): Additional quests opens, the list switches between by-when and folders.
        if (await h.tap((p) => p.getByRole("button", { name: /^open additional quests$/i }).first(), "auto-scheduler: open additional", { optional: true, expectMove: true })) await h.check("auto-scheduler: additional open");
        if (await h.tap((p) => p.getByRole("button", { name: /by when|folders/i }).first(), "auto-scheduler: grouping", { optional: true, expectMove: true })) {
          await h.check("auto-scheduler: other grouping");
          await h.tap((p) => p.getByRole("button", { name: /by when|folders/i }).first(), "auto-scheduler: grouping back", { optional: true, expectMove: true });
        }
        // Tap a row's calendar button: the "Tap a time to place …" line shows above the window (owner, Nov 19).
        if (await h.tap((p) => p.getByRole("button", { name: /^place .+ on the calendar$/i }).first(), "auto-scheduler: carry a quest", { optional: true, expectMove: true })) {
          await h.settle(300);
          await h.check("auto-scheduler: tap a time to place");
          await h.tap((p) => p.getByRole("status").getByRole("button", { name: /^cancel$/i }).first(), "auto-scheduler: carry cancelled", { optional: true });
        }
        // Closed again: on a phone the window covers the calendar's gear, which the next steps tap.
        await h.tap((p) => p.getByRole("button", { name: /^close the auto-scheduler$/i }).first(), "close the auto-scheduler", { optional: true });
        await h.settle(400);
      }
      await h.page.locator("[title^='Edit \"Goblin']").first().evaluate((el) => el.scrollIntoView({ block: "start" })).catch(() => {});
      await h.settle(400);
      await h.check("week: the cards");
      // The calendars list, with a switch per calendar that turns its events into quests (EQ-1B). It shows
      // only with Google calendars, which the fake run has none of: the step is skipped until it has some.
      if (await h.tap((p) => p.getByRole("button", { name: /^choose which calendars show$/i }).first(), "calendars list", { optional: true, expectMove: true })) {
        await h.check("calendars list");
        if (await h.page.locator("[data-event-quests]").count()) await h.check("calendars: events as quests switches");
        await esc(h);
      }
      // Display settings: what quest cards show (creature, time, XP, coins).
      if (await h.tap((p) => p.getByRole("button", { name: /display settings|calendar settings/i }).first(), "calendar display", { optional: true, expectMove: true })) {
        await h.check("display settings");
        await h.tap((p) => p.getByRole("button", { name: /^creature$/i }).first(), "hide creature", { optional: true });
        await h.check("cards without creatures");
        await h.tap((p) => p.getByRole("button", { name: /^creature$/i }).first(), "show creature", { optional: true });
        await esc(h);
      }
      // Daily events (owner, Nov 14: rename "Wind-down", add your own), under the display gear. The gear's tap
      // above times out in the check (something lies over it in the fake run), so it's clicked from the page.
      {
        const gear = h.page.getByRole("button", { name: /^display settings$/i }).first();
        const listed = () => h.page.getByRole("button", { name: /add a daily event/i }).count();
        for (let i = 0; i < 2 && !(await listed()); i++) {
          await gear.evaluate((el) => el.click()).catch(() => {});
          await h.settle(400);
        }
      }
      if (await h.page.getByRole("button", { name: /add a daily event/i }).count()) {
        if (await h.tap((p) => p.getByRole("button", { name: /wind-down/i }).first(), "daily event: wind-down", { optional: true, expectMove: true })) {
          await h.check("daily event editor");
          // FL-2A: the one window bar. Arrow keys on "Best from" make a green best range inside the gold one.
          const bestFrom = h.page.getByRole("slider", { name: /^best from/i }).first();
          if (await bestFrom.count()) {
            await bestFrom.focus().catch(() => {});
            for (let i = 0; i < 4; i++) await h.page.keyboard.press("ArrowRight");
            await h.settle(900);
            await h.check("daily event: best range");
            if (!(await h.page.locator("[data-window-bar]", { hasText: /Best \d/ }).count()))
              h.record({ kind: "not-saved", severity: "error", target: "daily event window bar", detail: "Moving Best from didn't make a best range" });
          } else h.record({ kind: "missing", severity: "error", target: "daily event window bar", detail: "No window bar in the daily event editor" });
          await h.tap((p) => p.getByRole("button", { name: /wind-down/i }).first(), "daily event folded", { optional: true });
        }
        if (await h.tap((p) => p.getByRole("button", { name: /^\+ add a daily event$/i }).first(), "add a daily event", { optional: true, expectMove: true })) {
          await h.page.keyboard.type("Evening walk");
          await h.page.keyboard.press("Enter");
          await h.settle(500);
          await h.check("daily event added");
          if (!(await h.page.getByRole("button", { name: /evening walk/i }).count())) h.record({ kind: "not-added", severity: "error", target: "daily events", detail: "A new daily event didn't show in the list" });
        }
        await esc(h);
      }
      // Another session of a quest (owner, Nov 5: one quest in several calendar spots): right-click its card.
      {
        const card = h.page.locator("[title^='Edit \"Goblin']").first();
        if (await card.count()) {
          await card.click({ button: "right" }).catch(() => {});
          await h.settle(400);
          await h.check("quest menu: another session");
          // The menu's gear arranges it in place (owner, Nov 16): drag rows, the eye hides one, tap a name to rename.
          if (await h.tap((p) => p.locator("[data-menu=calendar-item]").getByRole("button", { name: /^arrange this menu/i }).first(), "calendar menu: arrange", { optional: true, expectMove: true })) {
            await h.check("calendar menu: arranging");
            if (await h.tap((p) => p.locator("[data-cal-menu-arrange]").getByRole("button", { name: /^hide remove from calendar$/i }).first(), "calendar menu: hide a row", { optional: true })) await h.check("calendar menu: a row hidden");
            await h.tap((p) => p.locator("[data-cal-menu-arrange]").getByRole("button", { name: /^show remove from calendar$/i }).first(), "calendar menu: show it again", { optional: true });
            await h.tap((p) => p.locator("[data-menu=calendar-item]").getByRole("button", { name: /^done arranging/i }).first(), "calendar menu: done arranging", { optional: true, expectMove: true });
            await h.check("calendar menu: arranged");
          }
          if (await h.tap((p) => p.getByRole("menuitem", { name: /additional time block/i }).first(), "another session", { optional: true, expectMove: true })) {
            await h.settle(900);
            await h.check("another session picker");
            await esc(h);
          } else await esc(h);
        }
      }
      // A repeating event's quests share a look (owner, Nov 18): raise one gym session's XP, close the editor,
      // and the card at the foot asks "Just this one · This and later · All".
      {
        const card = h.page.locator("[title^='Edit \"Gym with Sam']").first();
        if (await card.count()) {
          await card.click({ button: "right" }).catch(() => {});
          await h.settle(400);
          await h.check("event menu: failed-safe menu with ×");
          if (await h.tap((p) => p.getByRole("menuitem", { name: /^edit quest$/i }).first(), "edit the gym quest", { optional: true, expectMove: true })) {
            await h.settle(1200);
            await h.tap((p) => p.locator("[data-tour=fact-xp]").first(), "xp pill", { optional: true, expectMove: true });
            await h.settle(400);
            await h.tap((p) => p.locator("[data-tour=xp-row] button", { hasText: "+5" }).first(), "+5 XP", { optional: true });
            await h.settle(900);
            await h.page.keyboard.press("Escape");
            const asked = await h.page.locator("[data-series-ask]").first().waitFor({ timeout: 6000 }).then(() => true).catch(() => false);
            if (!asked) h.record({ kind: "series-ask", severity: "error", target: "series look", detail: "Changing one gym session's XP didn't ask about the other sessions" });
            else {
              await h.settle(500);
              await h.check("series look: asks this one / later / all");
              await h.tap((p) => p.locator("[data-series-ask] [data-scope=all]").first(), "save for all", { optional: true, expectMove: true });
              const saved = await h.page.locator("[data-series-ask]", { hasText: "Saved for" }).first().waitFor({ timeout: 4000 }).then(() => true).catch(() => false);
              if (!saved) h.record({ kind: "series-ask", severity: "error", target: "series look", detail: `After "All" the card never said it saved` });
              else await h.check("series look: saved for all");
              await h.settle(2200);
            }
          } else await esc(h);
        } else h.record({ kind: "series-ask", severity: "warning", target: "series look", detail: "The gym quest wasn't on the week view" });
      }
      // Shorter than its block (owner, Nov 5): the 90-minute workshop draft set to 30 min asks before shrinking.
      {
        const card = h.page.locator("[title^='Edit \"Draft the facilitation']").first();
        if (await card.count()) {
          await card.click({ button: "right" }).catch(() => {});
          await h.settle(400);
          if (await h.tap((p) => p.getByRole("menuitem", { name: /^edit quest$/i }).first(), "edit the workshop draft", { optional: true, expectMove: true })) {
            await h.settle(1200);
            await h.tap((p) => p.locator("[data-tour=fact-time]").first(), "time pill", { optional: true, expectMove: true });
            await h.settle(400);
            await h.tap((p) => p.getByRole("button", { name: /^30m$|^30 min$|^30$/ }).first(), "30 minutes", { optional: true });
            await h.settle(900);
            await h.page.keyboard.press("Escape");
            const asked = await h.page.locator("[data-shrink-ask]").first().waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
            if (!asked) h.record({ kind: "shrink-ask", severity: "warning", target: "shorter quest", detail: "Making a 90-minute calendar quest 30 minutes didn't ask about its block" });
            else {
              await h.check("shorter quest: asks before shrinking its block");
              await h.tap((p) => p.locator("[data-shrink-ask] [data-shrink=yes]").first(), "shorten it", { optional: true, expectMove: true });
              await h.settle(1500);
              await h.check("shorter quest: block shrunk");
            }
          } else await esc(h);
        }
      }
      // Seamless days (repeat ask 12): scroll sideways part of a day; it stays where it's left.
      await h.page.evaluate(() => document.querySelector(".cal-days-scroll")?.scrollBy({ left: 130 })).catch(() => {});
      await h.settle(900);
      await h.check("week: scrolled partway");
      // The days' zoom (owner, Nov 5 and 12: "a slider from 1-14 days… partial days… super smooth"): slide to about
      // 2½ days (close up, bigger words on the cards), let it settle and load, then glide out a day with the magnifier.
      {
        const zoom = h.page.locator("[data-days-zoom] input[type=range]").first();
        if (await zoom.count()) {
          await zoom.evaluate((el) => {
            const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
            set.call(el, String(1000 - Math.round((Math.log(2.5) / Math.log(14)) * 1000)));
            el.dispatchEvent(new Event("input", { bubbles: true }));
          });
          await h.settle(1800);
          // The hours grow with the zoom at once (measured 70 ms after the change). A person's drag counts as input, but
          // this scripted change doesn't, so the check took it for the page jumping by itself (Nov 19): drop those.
          await h.page.evaluate(() => (window.__uiShifts || []).splice(0)).catch(() => {});
          await h.check("week: zoomed to 2½ days");
          const words = await h.page.locator("[data-days-zoom]").first().innerText().catch(() => "");
          if (!/2½ days/.test(words)) h.record({ kind: "zoom", severity: "error", target: "days zoom", detail: `The slider reads "${words}" after sliding to 2½ days` });
          await h.tap((p) => p.getByRole("button", { name: /^more days/i }).first(), "zoom out a day", { optional: true });
          await h.settle(1500);
          await h.check("week: zoomed out a day");
          // Back to the week for the steps that follow.
          await zoom.evaluate((el) => {
            const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
            set.call(el, String(1000 - Math.round((Math.log(7) / Math.log(14)) * 1000)));
            el.dispatchEvent(new Event("input", { bubbles: true }));
          });
          await h.settle(1500);
        } else h.record({ kind: "zoom", severity: "error", target: "days zoom", detail: "No days zoom slider on the week view" });
      }
      await h.goto("/calendar?view=day", { name: "calendar" });
      await h.settle(1200);
      await h.page.locator("[title^='Edit \"Goblin']").first().evaluate((el) => el.scrollIntoView({ block: "start" })).catch(() => {});
      await h.settle(400);
      await h.check("day");
      if ((await h.page.locator("[data-subquest-block]").count()) > 0) await h.check("day: a sub-quest block");
      // A non-negotiable's menu (owner, Nov 4): right-click a meal hold that's on screen for keep / edit / remove.
      {
        const spot = await h.page.evaluate(() => {
          const n = [...document.querySelectorAll("[data-hold-key=lunch]")].find((el) => { const r = el.getBoundingClientRect(); return r.left >= 40 && r.right <= innerWidth + 40 && r.width > 60; });
          if (!n) return null;
          n.scrollIntoView({ block: "center", inline: "nearest" });
          const r = n.getBoundingClientRect();
          // A spot on the hold that isn't covered by a floating window (the auto-scheduler list sat over it).
          for (const fx of [0.6, 0.3, 0.85, 0.15]) {
            const x = r.left + r.width * fx, y = r.top + Math.min(r.height / 2, 20);
            const at = document.elementFromPoint(x, y);
            // On the hold itself: a quest drawn over it (the fixtures' times follow the clock) would open the quest's menu.
            // The holds let pointers through to the grid (pointer-events: none), so elementFromPoint finds the grid there.
            if (at && at.closest(".cal-days-scroll") && !at.closest(".cal-chip, .quest-card, button, [role=menu]")) return { x, y };
          }
          return { covered: true };
        });
        if (spot?.covered) h.record({ kind: "covered", severity: "warning", target: "essential's menu", detail: "Every spot on the lunch hold was under a floating window; menu not tried" });
        else if (spot) {
          await h.settle(300);
          await h.page.mouse.click(spot.x, spot.y, { button: "right" });
          await h.settle(400);
          if (!(await h.page.locator("[role=menu][aria-label=Lunch]").count())) h.record({ kind: "no-menu", severity: "error", target: "essential's menu", detail: "Right-click on a meal hold opened no menu" });
          await h.check("essential's menu");
          if (await h.tap((p) => p.getByRole("menuitem", { name: /rename or change every day/i }).first(), "essential: every day", { optional: true, expectMove: true })) await h.check("essential's every-day editor");
          await h.page.keyboard.press("Escape");
          await h.settle(300);
          // "I clicked keep it here on lunch, but it disappeared" (Nov 5): keep it, then it stays, and stays after a reload.
          await h.page.mouse.click(spot.x, spot.y, { button: "right" });
          await h.settle(400);
          if (await h.tap((p) => p.getByRole("menuitem", { name: /keep it here/i }).first(), "essential: keep it here", { optional: true })) {
            await h.settle(1500);
            const lunchShown = () => h.page.evaluate(() => [...document.querySelectorAll("[data-hold-key=lunch]")].some((el) => el.getBoundingClientRect().width > 20));
            if (!(await lunchShown())) h.record({ kind: "vanished", severity: "error", target: "essential: keep it here", detail: "Lunch left the calendar after Keep it here" });
            await h.check("essential kept here");
            await h.page.reload();
            await h.settle(1500);
            if (!(await lunchShown())) h.record({ kind: "vanished", severity: "error", target: "essential: keep it here", detail: "Lunch was gone after a reload, once kept" });
          } else {
            await h.page.keyboard.press("Escape");
            await h.settle(300);
          }
        }
      }
      // HQ (Run G): a floating hold is dashed with a ✓ Confirm on it; press and hold, then drag it to another time on
      // that day (HQ-1A, HQ-2A); dropping it keeps it there, solid (HQ-3A). The fake run has no Google, so nothing is written there.
      {
        const spot = await h.page.evaluate(() => {
          const n = [...document.querySelectorAll("[data-hold-key=lunch]")].find((el) => { const r = el.getBoundingClientRect(); return r.left >= 40 && r.width > 60; });
          if (!n) return null;
          n.scrollIntoView({ block: "center", inline: "nearest" });
          const r = n.getBoundingClientRect();
          for (const fx of [0.4, 0.2, 0.6]) {
            const x = r.left + r.width * fx, y = r.top + Math.min(r.height / 2, 14);
            const at = document.elementFromPoint(x, y);
            if (at && at.closest(".cal-days-scroll") && !at.closest(".cal-chip, .quest-card, button, [role=menu]")) return { x, y };
          }
          return null;
        });
        if (spot) {
          await h.settle(300);
          await h.check("hold: dashed, with Confirm");
          await h.page.mouse.move(spot.x, spot.y);
          await h.page.mouse.down();
          await h.page.waitForTimeout(500);
          for (let i = 1; i <= 6; i++) await h.page.mouse.move(spot.x, spot.y + i * 15);
          await h.settle(200);
          await h.check("hold: lifted, being dragged");
          await h.page.mouse.up();
          await h.settle(900);
          await h.check("hold: dropped, kept solid");
          const solid = await h.page.evaluate(() => {
            // The one on the day in view (the day view keeps the days either side drawn too).
            const n = [...document.querySelectorAll("[data-hold-key=lunch]")].find((el) => { const r = el.getBoundingClientRect(); return r.left >= 40 && r.right <= innerWidth + 4 && r.width > 60; });
            return n ? getComputedStyle(n).borderTopStyle !== "dashed" || n.classList.contains("quest-card") : null;
          });
          if (solid === false) h.record({ kind: "hold-drag", severity: "error", target: "hold drag", detail: "Lunch is still dashed after it was dragged and dropped" });
          await h.page.keyboard.press("Escape");
          await h.settle(300);
        } else h.record({ kind: "hold-drag", severity: "warning", target: "hold drag", detail: "No free spot on the lunch hold to drag" });
        if (await h.tap((p) => p.locator("[data-hold-key=dinner] [data-hold-confirm]").first(), "hold: confirm dinner", { optional: true })) await h.check("hold: confirmed");
      }
      await h.page.locator("[title^='Edit \"Take out the trash']").first().evaluate((el) => el.scrollIntoView({ block: "center", inline: "nearest" })).catch(() => {});
      await h.settle(400);
      await h.check("day: the mini-quest at 4:30");
    },
  },
  {
    // The feedback box (repeat asks 14 and the Nov 12 rebuild): one place decides where it is, so it never
    // jumps; it resizes from the bottom; the button is always there, the same size, above every popup.
    name: "feedback",
    async run(h) {
      const p = h.page;
      const KB = 336;
      const fail = (detail) => h.record({ kind: "feedback-box", severity: "error", target: "feedback box", detail });
      const btn = () => p.locator("[data-feedback-btn]").first();
      const press = (loc) => (h.isPhone ? loc.tap({ timeout: 4000 }) : loc.click({ timeout: 4000 }));
      const rectOf = (sel) =>
        p.evaluate((sel) => {
          const r = document.querySelector(sel)?.getBoundingClientRect();
          return r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
        }, sel);
      // Every frame: where the box and the button are, and how often the box's entrance starts.
      const traceStart = () =>
        p.evaluate(() => {
          const t = (window.__fbTrace = { rows: [], anims: 0, on: true });
          const onAnim = (e) => {
            if (e.animationName === "create-sheet-in" && e.target instanceof Element && e.target.closest("[data-feedback-box]")) t.anims++;
          };
          document.addEventListener("animationstart", onAnim, true);
          t.off = () => document.removeEventListener("animationstart", onAnim, true);
          const tick = () => {
            if (!t.on) return;
            const r = document.querySelector("[data-feedback-box]")?.getBoundingClientRect();
            const b = document.querySelector("[data-feedback-btn]")?.getBoundingClientRect();
            t.rows.push({ box: r ? [r.left, r.top, r.width, r.height] : null, btn: b ? [b.left, b.top, b.width, b.height] : null });
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
      const traceStop = () =>
        p.evaluate(() => {
          const t = window.__fbTrace;
          t.on = false;
          t.off();
          return { rows: t.rows, anims: t.anims };
        });
      /** The biggest change of the box's place or size between two frames in a row. */
      const maxStep = (rows) => {
        let m = 0;
        for (let i = 1; i < rows.length; i++) if (rows[i].box && rows[i - 1].box) for (let k = 0; k < 4; k++) m = Math.max(m, Math.abs(rows[i].box[k] - rows[i - 1].box[k]));
        return m;
      };
      const drag = async (from, dx, dy) => {
        await p.mouse.move(from.x, from.y);
        await p.mouse.down();
        for (let i = 1; i <= 12; i++) {
          await p.mouse.move(from.x + (dx * i) / 12, from.y + (dy * i) / 12);
          await p.waitForTimeout(16);
        }
        await p.mouse.up();
        await h.settle(250);
      };
      const centre = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
      const buttonOnTop = (where) =>
        p.evaluate((where) => {
          const b = document.querySelector("[data-feedback-btn]");
          if (!b) return `${where}: no feedback button on the page`;
          const r = b.getBoundingClientRect();
          const cs = getComputedStyle(b);
          if (Math.abs(r.width - 46) > 0.5 || Math.abs(r.height - 46) > 0.5) return `${where}: the button is ${r.width}×${r.height}, not 46×46`;
          if (cs.visibility !== "visible" || Number(cs.opacity) < 0.99 || cs.pointerEvents === "none") return `${where}: the button is hidden (visibility ${cs.visibility}, opacity ${cs.opacity}, pointer-events ${cs.pointerEvents})`;
          if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) return `${where}: the button is off screen`;
          const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          if (!top || !b.contains(top)) return `${where}: the button is covered by <${top?.tagName.toLowerCase()} class="${String(top?.className).slice(0, 60)}">`;
          return null;
        }, where);

      await h.goto("/", { name: "feedback" });
      await p.evaluate(() => ["feedback-box-v2", "feedback-kb-strip", "feedback-drafts"].forEach((k) => localStorage.removeItem(k)));
      await h.goto("/", { name: "feedback" });
      try {
        await btn().waitFor({ state: "visible", timeout: 8000 });
      } catch {
        fail("the feedback button never showed on Today");
        return;
      }

      // 1. Open and close ten times, with and without the keyboard: the box is put in one place and stays there.
      let first = null;
      for (let i = 0; i < 10; i++) {
        const withKb = h.isPhone && i % 2 === 1;
        await traceStart();
        await press(btn());
        await p.waitForTimeout(350);
        if (withKb) await p.evaluate(fakeKeyboard, KB);
        await p.waitForTimeout(650);
        const at = await rectOf("[data-feedback-box]");
        await press(p.locator('[data-feedback-box] button[aria-label="Minimize"]'));
        await p.waitForTimeout(150);
        if (withKb) await p.evaluate(fakeKeyboard, 0);
        await p.waitForTimeout(450);
        const t = await traceStop();
        const shownRows = t.rows.filter((r) => r.box);
        if (!at || shownRows.length < 10) {
          fail(`open ${i + 1}: the box didn't open (${shownRows.length} frames)`);
          break;
        }
        const step = maxStep(t.rows);
        if (step > 0.5) fail(`open ${i + 1}${withKb ? " (keyboard)" : ""}: the box moved or changed size by ${step.toFixed(1)}px between two frames`);
        if (t.anims !== 1) fail(`open ${i + 1}: the box's entrance played ${t.anims} times (once is right)`);
        if (!first) first = at;
        else if (["x", "y", "w", "h"].some((k) => Math.abs(at[k] - first[k]) > 0.5)) fail(`open ${i + 1}: the box opened at ${JSON.stringify(at)}, not where it first did ${JSON.stringify(first)}`);
        const b0 = t.rows.find((r) => r.btn)?.btn;
        if (t.rows.some((r) => !r.btn)) fail(`open ${i + 1}: the feedback button left the page`);
        else if (t.rows.some((r) => r.btn.some((v, k) => Math.abs(v - b0[k]) > 0.5))) fail(`open ${i + 1}: the feedback button moved or changed size`);
        if (await p.locator("[data-feedback-box]").count()) fail(`open ${i + 1}: the box didn't close`);
        if (i === 0 || i === 1 || i === 9) console.log(`    feedback open ${i + 1}${withKb ? " (keyboard)" : ""}: ${shownRows.length} frames with the box, biggest frame-to-frame change ${step.toFixed(2)}px, entrance played ${t.anims}×, at ${JSON.stringify(at)}`);
      }

      // 2. The button is on every screen, the same size, above every popup.
      for (const path of ["/boards", "/calendar", "/settings", "/import", "/insights"]) {
        await h.goto(path, { name: "feedback" });
        const bad = await buttonOnTop(path);
        if (bad) fail(bad);
      }
      await h.goto("/", { name: "feedback" });
      if (await h.tap("text=Pick up medication", "open quest editor", { expectMove: true })) {
        await h.settle(500);
        const bad = await buttonOnTop("quest editor open");
        if (bad) fail(bad);
        await h.check("quest editor with the feedback button");
        // Feedback opens over the editor, and the editor stays as it was.
        await press(btn());
        await h.settle(700);
        if (!(await p.locator("[data-feedback-box]").count())) fail("the feedback box didn't open over the quest editor");
        else if (!(await p.locator("[role=dialog]:not([data-feedback-box])").count())) fail("opening feedback closed the quest editor");
        await h.check("feedback over the quest editor");
        await p.evaluate(() => document.activeElement?.blur());
        await press(p.locator('[data-feedback-box] button[aria-label="Minimize"]')).catch(() => {});
        await h.settle(300);
        await esc(h);
        await h.settle(400);
      }

      // 3. Moved low, then written in: it glides into the strip above the keyboard (one smooth move), and
      //    the keyboard arriving and leaving moves nothing.
      await h.goto("/", { name: "feedback" });
      await press(btn());
      await h.settle(700);
      if (h.isPhone) {
        await p.evaluate(() => document.activeElement?.blur());
        const r0 = await rectOf("[data-feedback-box]");
        await drag({ x: r0.x + 70, y: r0.y + 22 }, 0, 330);
        const low = await rectOf("[data-feedback-box]");
        if (Math.abs(low.y - (r0.y + 330)) > 1.5) fail(`dragging the box down 330px put it at ${low.y}, from ${r0.y}`);
        await traceStart();
        await p.locator("[data-feedback-box] textarea").first().tap();
        await p.waitForTimeout(450);
        const before = await rectOf("[data-feedback-box]");
        await p.evaluate(fakeKeyboard, KB);
        await p.waitForTimeout(700);
        const up = await rectOf("[data-feedback-box]");
        await p.evaluate(() => document.activeElement?.blur());
        await p.evaluate(fakeKeyboard, 0);
        await p.waitForTimeout(700);
        const after = await rectOf("[data-feedback-box]");
        const t = await traceStop();
        const tops = t.rows.filter((r) => r.box).map((r) => r.box[1]);
        const vh = await p.evaluate(() => innerHeight);
        if (up.y + up.h > vh - KB - 7.5) fail(`with the keyboard up the box ends at ${up.y + up.h}, behind the keyboard (which starts at ${vh - KB})`);
        if (tops.some((y, i) => i && y > tops[i - 1] + 0.5)) fail("on its way above the keyboard the box went back down");
        if (new Set(tops.map((y) => Math.round(y))).size < 4) fail("the box jumped above the keyboard in one frame instead of gliding");
        if (maxStep(t.rows) > 130) fail(`the box jumped ${maxStep(t.rows).toFixed(0)}px in one frame on its way above the keyboard`);
        if (Math.abs(before.y - up.y) > 0.5 || Math.abs(before.h - up.h) > 0.5) fail(`the keyboard arriving moved the box (${before.y} → ${up.y})`);
        if (Math.abs(after.y - up.y) > 0.5 || Math.abs(after.h - up.h) > 0.5) fail(`the keyboard leaving moved the box (${up.y} → ${after.y})`);
        console.log(`    feedback glide: from ${low.y} to ${up.y} over ${new Set(tops.map((y) => Math.round(y))).size} distinct tops, biggest step ${maxStep(t.rows).toFixed(1)}px; keyboard up ${before.y}→${up.y}, down ${up.y}→${after.y}; box bottom ${up.y + up.h} vs keyboard top ${vh - KB}`);
      }

      // 4. Resize from the bottom: the top-left corner never moves; down to 220px wide and 150px tall.
      {
        const r0 = await rectOf("[data-feedback-box]");
        const corner = await rectOf('[data-feedback-resize="corner"]');
        await traceStart();
        await drag(centre(corner), -700, -700);
        let t = await traceStop();
        const small = await rectOf("[data-feedback-box]");
        const moved = (rows) => rows.some((r) => r.box && (Math.abs(r.box[0] - r0.x) > 0.5 || Math.abs(r.box[1] - r0.y) > 0.5));
        if (moved(t.rows)) fail("resizing from the corner moved the box's top-left corner");
        if (Math.abs(small.w - 220) > 0.5 || Math.abs(small.h - 150) > 0.5) fail(`the smallest box is ${small.w}×${small.h}, not 220×150`);
        await h.check("feedback box: smallest");
        const edge = await rectOf('[data-feedback-resize="height"]');
        await traceStart();
        await drag(centre(edge), 0, 120);
        t = await traceStop();
        const taller = await rectOf("[data-feedback-box]");
        if (moved(t.rows)) fail("resizing from the bottom edge moved the box's top");
        if (Math.abs(taller.h - 270) > 1.5 || Math.abs(taller.w - small.w) > 0.5) fail(`dragging the bottom edge down 120px made it ${taller.w}×${taller.h}, from ${small.w}×${small.h}`);
        const corner2 = await rectOf('[data-feedback-resize="corner"]');
        await traceStart();
        await drag(centre(corner2), 900, 900);
        t = await traceStop();
        const big = await rectOf("[data-feedback-box]");
        const [vw, vh] = await p.evaluate(() => [innerWidth, innerHeight]);
        if (moved(t.rows)) fail("making the box bigger moved its top-left corner");
        if (big.x + big.w > vw - 7.5 || big.y + big.h > vh - 7.5) fail(`the biggest box runs off the screen (${JSON.stringify(big)})`);
        console.log(`    feedback resize: smallest ${small.w}×${small.h}, bottom edge +120 → ${taller.w}×${taller.h}, biggest ${big.w}×${big.h} at ${big.x},${big.y} on ${vw}×${vh}; top-left stayed ${r0.x},${r0.y}`);
        // Back to the default for the rest of the walk.
        await press(p.locator('[data-feedback-box] button[aria-label="Minimize"]')).catch(() => {});
        await h.settle(300);
        await p.evaluate(() => {
          localStorage.removeItem("feedback-box-v2");
          sessionStorage.removeItem("feedback-open");
        });
      }

      // 5. The usual walk: the box, the keyboard, a screen picture (writing goes on), your recent notes.
      await h.goto("/", { name: "feedback" });
      if (await h.tap((p) => p.getByRole("button", { name: /^feedback \(f\)$/i }).first(), "open feedback", { optional: true, expectMove: true })) {
        await h.settle(600);
        await h.check("feedback box");
        await h.typeIn((p) => p.locator("[data-feedback-root] textarea").first(), "feedback writing");
        await h.tap((p) => p.getByRole("button", { name: /add a picture of this screen/i }).first(), "screen picture", { optional: true });
        await h.page.keyboard.type("Typing right after the picture").catch(() => {});
        await h.settle(1500);
        // The picture must really arrive (owner, Nov 13: "the screenshot tool doesn't work").
        const shotOk = await h.page.locator("[data-feedback-root] img").first().waitFor({ timeout: 12000 }).then(() => true, () => false);
        const shotErr = await h.page.getByText(/couldn't take a picture of this screen/i).count();
        if (!shotOk || shotErr) throw new Error("Screen picture never appeared in the feedback box");
        await h.check("feedback: picture and writing");
        if (await h.tap((p) => p.getByRole("button", { name: /your recent notes/i }).first(), "recent notes", { optional: true, expectMove: true })) {
          await h.settle(800);
          await h.check("feedback: recent notes");
        }
        // Left as it was found: the next flows start without a box over their screens.
        await h.page.evaluate(() => document.activeElement?.blur());
        await h.page.locator('[data-feedback-box] button[aria-label="Minimize"]').click({ timeout: 3000 }).catch(() => {});
        await h.settle(300);
      }
    },
  },
  {
    // Live builds (owner's picks, Live 1–9, Dec 23): "Build it now" on the XP row, the box turned into the build
    // (steps, the toucan's explanation that folds away, Stop), its questions (Show mockups / Build it; already
    // built: See it), done (Reload, Undo), the bubble when minimized, notes grouped by who's next, the mic.
    // The build is played by answering /api/feedback/build here, one state at a time.
    name: "livebuild",
    timeoutMs: 300_000,
    async run(h) {
      const p = h.page;
      const now = new Date().toISOString();
      const base = { id: "11111111-2222-4333-8444-555555555555", noteId: null, steps: ["Read your note", "Found the screen", "Making the change", "Checking it on a phone", "Going live"], step: 0, explain: null, ask: null, answer: null, result: null, kind: null, undoOf: null, stopRequested: false, createdAt: now, finishedAt: null, note: "The week view lags when I swipe", ahead: 0 };
      let build = null;
      await p.route("**/api/feedback/build*", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify(route.request().method() === "GET" ? { canBuild: true, build } : { ok: true, build }) }));
      const show = async (b, label, { open = true } = {}) => {
        build = b ? { ...base, ...b } : null;
        await p.evaluate(() => localStorage.removeItem("feedback-live-build"));
        await h.goto("/", { name: "livebuild" });
        await h.settle(1500);
        if (open && build) {
          const bubble = p.locator("[data-live-bubble]").first();
          if (!(await bubble.count())) throw new Error(`livebuild: no bubble for "${label}"`);
          await bubble.click();
          await h.settle(600);
          if (!(await p.locator("[data-live-build]").count())) throw new Error(`livebuild: the build didn't open for "${label}"`);
        }
        await h.check(label);
      };
      // The When pill on the XP row, with "Build it now" for the owner.
      await h.goto("/", { name: "livebuild" });
      await h.settle(1200);
      await p.locator("[data-feedback-btn]").first().click();
      await h.settle(800);
      await h.tap((pp) => pp.getByRole("menuitem", { name: /new feedback/i }).first(), "new feedback", { optional: true });
      await h.settle(500);
      const pick = p.locator("[data-feedback-box] select").first();
      if (await pick.count()) {
        await pick.selectOption("live").catch(() => {});
        await h.settle(300);
      }
      await h.check("feedback box: Build it now chosen");
      await esc(h);
      await show({ status: "running", step: 2, explain: "I'm making the week view keep up with your finger: it was redrawing every day on each swipe." }, "live build: under way");
      await show({ status: "queued", ahead: 1 }, "live build: waiting its turn");
      await show({ status: "asking", step: 2, explain: "Found it: the week view's day headers.", ask: { kind: "look", text: "Should the day headers stay put while the days slide, or slide with them?" } }, "live build: Show mockups or Build it");
      await show({ status: "asking", step: 1, ask: { kind: "match", text: "This looks like Holds on the calendar, built Dec 2 and waiting on your OK.", match: { title: "Holds on the calendar", state: "built", review_url: "https://claude.ai/artifact/7AcXR4TVfbLpan6hbmiAxa" } } }, "live build: already built");
      if (await h.tap(/^see it$/i, "see it", { optional: true, expectMove: true })) await h.check("live build: See it");
      await show({ status: "done", step: 5, finishedAt: now, result: "The week view now follows your finger without lag.", kind: "fix" }, "live build: live, Reload or Undo");
      await show({ status: "running", step: 3 }, "live build: the bubble", { open: false });
      if (!(await p.locator("[data-live-bubble]").count())) throw new Error("livebuild: no bubble while it's building");
      // Your notes, by who's next (example notes, one per group).
      build = null;
      const ex = (body, group, d) => ({ id: `n${d}${group}`, body, at: new Date(Date.now() - d * 3_600_000).toISOString(), group });
      await p.route("**/api/feedback/recent", (route) =>
        route.request().method() === "GET"
          ? route.fulfill({ contentType: "application/json", body: JSON.stringify({ notes: [ex("Hide an event on the calendar", "you", 2), ex("Tentative events should look dashed", "you", 5), ex("The week view lags when I swipe", "building", 1), ex("Daily Habits should show how many are left", "claude", 3), ex("Snooze a habit to tomorrow", "live", 30)] }) })
          : route.fallback()
      );
      await h.goto("/", { name: "livebuild" });
      await h.settle(1200);
      await p.locator("[data-feedback-btn]").first().click();
      await h.settle(800);
      await h.tap((pp) => pp.getByRole("menuitem", { name: /new feedback/i }).first(), "new feedback", { optional: true });
      await h.settle(500);
      if (await h.tap((pp) => pp.locator('[data-feedback-box] button[aria-label="Your recent notes"]').first(), "your notes", { optional: true, expectMove: true })) await h.check("your notes, by who's next");
      await esc(h);
    },
  },
  {
    // Learn a language: a window you move by its title, minimized to a chip you can name (owner, Nov 3).
    name: "language",
    async run(h) {
      await h.goto("/", { name: "language" });
      await h.tap(/^daily habits/i, "open daily habits", { optional: true, expectMove: true });
      if (await h.tap((p) => p.getByRole("button", { name: /practice a phrase/i }).first(), "open language window", { optional: true, expectMove: true })) {
        await h.settle(700);
        await h.check("language window");
        await h.tap((p) => p.getByRole("button", { name: /settings: the minimized button/i }).first(), "language chip settings", { optional: true, expectMove: true });
        await h.check("language window: chip settings");
        await h.tap((p) => p.getByRole("dialog", { name: /learn a language/i }).getByRole("button", { name: /^minimize$/i }).first(), "minimize language", { optional: true, expectMove: true });
        await h.check("language chip");
      }
      // The learning sheet (owner, Nov 12): once a phrase is learned, only the sheet, words one by one,
      // Learn / New phrase in the bottom-right corner, past phrases behind "My phrases", ideas you can edit.
      await h.page.evaluate(() => {
        const rows = [
          { language: "Japanese", text: "ありがとう", say: "ah-ree-gah-toh", words: [{ w: "あり", say: "ah-ree", means: "exist" }, { w: "がとう", say: "gah-toh", means: "(it is) hard" }] },
          { language: "Spanish", text: "Muchas gracias", say: "MOO-chahs GRAH-syahs", words: [{ w: "Muchas", say: "MOO-chahs", means: "many" }, { w: "gracias", say: "GRAH-syahs", means: "thanks" }] },
          { language: "Phoenician", text: "𐤁𐤓𐤊", say: "barak", approx: "Known only from inscriptions: a reconstruction, approximate." },
        ];
        localStorage.setItem("learn-language-last", JSON.stringify({ phrase: "Thank you", rows }));
        const day = (n) => new Date(Date.now() - n * 864e5).toISOString();
        localStorage.setItem("learn-language-sheets", JSON.stringify([{ phrase: "Thank you", rows, at: day(0) }, { phrase: "Good morning, friend", rows, at: day(1) }, { phrase: "Where is the bathroom?", rows, at: day(3) }]));
        localStorage.setItem("language-window", "open");
      });
      await h.goto("/", { name: "language sheet" });
      await h.settle(700);
      if (await h.page.getByRole("dialog", { name: /learn a language/i }).first().isVisible().catch(() => false)) {
        await h.check("language sheet");
        await h.tap((p) => p.getByRole("button", { name: /^my phrases$/i }).first(), "my phrases", { optional: true, expectMove: true });
        await h.check("language: my phrases");
        await h.tap((p) => p.getByRole("button", { name: /^new phrase$/i }).first(), "new phrase", { optional: true, expectMove: true });
        await h.settle(400);
        await h.check("language: new phrase");
        await h.page.getByRole("button", { name: /^hello$/i }).first().click({ button: "right", timeout: 3000 }).catch(() => {});
        await h.settle(300);
        await h.check("language: edit an idea");
      }
      await h.page.evaluate(() => ["learn-language-last", "learn-language-sheets", "language-window"].forEach((k) => localStorage.removeItem(k)));
    },
  },
  {
    // Offline (owner, Nov 6): the backpack and packing lists keep working without a connection,
    // the parchment pill says so, and everything syncs once the connection is back.
    name: "offline",
    async run(h) {
      await h.goto("/settings/inventory", { name: "offline" });
      const ctx = h.page.context();
      await ctx.setOffline(true);
      // Wait for the pill rather than a fixed pause (it was flaky in the full run), and never leave the
      // browser offline if this flow fails: the next flows' page loads all crashed with ERR_INTERNET_DISCONNECTED.
      const pill = await h.page.getByRole("button", { name: /^offline/i }).first().waitFor({ state: "visible", timeout: 5000 }).then(() => true, () => false);
      if (!pill) {
        await ctx.setOffline(false);
        throw new Error("offline: no Offline pill after the connection dropped");
      }
      await h.check("offline pill");
      await h.tap((p) => p.getByRole("button", { name: /^offline/i }).first(), "offline pill: why", { optional: true, expectMove: true });
      await h.check("offline pill: open");
      await h.tap((p) => p.getByRole("button", { name: /^offline/i }).first(), "offline pill: close", { optional: true, expectMove: true });
      await h.tap((p) => p.getByRole("separator", { name: /^tap to add a slot to the utility pocket/i }).first(), "offline: add slots", { optional: true, expectMove: true });
      if (await h.tap((p) => p.getByRole("button", { name: /^backpack menu$/i }).first(), "offline: backpack menu", { optional: true, expectMove: true })) {
        if (await h.tap((p) => p.getByRole("menuitem", { name: /packing lists/i }).first(), "offline: packing window", { optional: true, expectMove: true })) {
          await h.settle(900);
          const win = h.page.locator("[data-packing-window]");
          await h.tap((p) => p.locator("[data-packing-window]").getByRole("button", { name: /^new list$/i }).first(), "offline: new list", { optional: true, expectMove: true });
          await win.getByLabel("New list's name").fill("Offline trip").catch(() => {});
          await win.getByLabel("New list's name").press("Enter").catch(() => {});
          await win.getByLabel("+ Add item").first().fill("Offline socks").catch(() => {});
          await win.getByLabel("+ Add item").first().press("Enter").catch(() => {});
          await h.settle(1200);
          await h.check("offline: packing window");
        }
      }
      // A journal note written offline waits on the device too.
      if (await h.tap((p) => p.getByRole("button", { name: /^create something new$/i }).first(), "offline: + button", { optional: true, expectMove: true })) {
        if (await h.tap((p) => p.getByRole("tab", { name: /journal/i }).first(), "offline: journal tab", { optional: true, expectMove: true })) {
          await h.page.getByLabel("Journal entry").first().fill("Offline note").catch(() => {});
          await h.tap((p) => p.getByRole("button", { name: /^save entry$/i }).first(), "offline: save entry", { optional: true, expectMove: true });
          await h.settle(1200);
          const kinds = await h.page.evaluate(() => JSON.parse(localStorage.getItem("offline-queue-v1") || "[]").map((o) => o.kind));
          if (!kinds.includes("journal")) { await ctx.setOffline(false); throw new Error("offline: a journal note written offline wasn't kept on the device"); }
        }
      }
      const waiting = await h.page.evaluate(() => JSON.parse(localStorage.getItem("offline-queue-v1") || "[]").length);
      if (!waiting) { await ctx.setOffline(false); throw new Error("offline: changes made offline weren't kept on the device"); }
      await ctx.setOffline(false);
      await h.settle(3000);
      const left = await h.page.evaluate(() => JSON.parse(localStorage.getItem("offline-queue-v1") || "[]").length);
      if (left) throw new Error(`offline: ${left} change(s) still waiting after the connection came back`);
      await h.check("back online");
      await h.tap((p) => p.locator("[data-packing-window]").getByRole("button", { name: /^close$/i }).first(), "offline: close packing", { optional: true, expectMove: true });
      // The app opens offline: turn the offline helper on (it's off for automated browsers), let it keep
      // the main screens, then open them with the connection gone.
      await h.page.evaluate(() => localStorage.setItem("ui-check-sw", "1"));
      await h.page.reload();
      await h.page.waitForFunction(() => navigator.serviceWorker?.controller || navigator.serviceWorker?.ready.then(() => true), null, { timeout: 15000 }).catch(() => {});
      await h.settle(9000);
      // Online, a kept screen opens from the copy at once and is fetched again behind it; the page then
      // hears "fresh" and refreshes in place (owner, Nov 12: "instant load based off of older data").
      {
        const base = `http://localhost:${new URL(h.page.url()).port}`;
        await h.page.goto(`${base}/boards`, { waitUntil: "domcontentloaded" });
        await h.page.evaluate(() => navigator.serviceWorker?.addEventListener("message", (e) => ((window).__fresh = e.data)));
        const heard = await h.page.waitForFunction(() => (window).__fresh, null, { timeout: 15000 }).then((r) => r.jsonValue(), () => null);
        const fromKept = await h.page.evaluate(() => (performance.getEntriesByType("navigation")[0]?.workerStart ?? 0) > 0);
        if (!fromKept) throw new Error("instant open: /boards wasn't answered by the offline helper");
        if (!heard || !(heard.ok || heard.build)) throw new Error(`instant open: the page never heard back after opening from the kept copy (${JSON.stringify(heard)})`);
        await h.settle(1500);
        if (!(await h.page.locator("[data-app-shell]").count())) throw new Error("instant open: /boards opened without the app");
        await h.check("opened from the kept copy");
      }
      await ctx.setOffline(true);
      try {
        for (const path of ["/settings/inventory", "/boards"]) {
          await h.page.goto(`http://localhost:${new URL(h.page.url()).port}${path}`, { waitUntil: "domcontentloaded" }).catch((e) => {
            throw new Error(`offline: ${path} didn't open without a connection (${e.message.split("\n")[0]})`);
          });
          await h.settle(1500);
          if (!(await h.page.locator("[data-app-shell]").count())) throw new Error(`offline: ${path} opened without the app (kept copy missing)`);
        }
        await h.check("opened offline");
      } finally {
        await ctx.setOffline(false);
        await h.page.evaluate(async () => {
          localStorage.removeItem("ui-check-sw");
          for (const r of (await navigator.serviceWorker?.getRegistrations()) ?? []) await r.unregister();
          for (const k of await caches.keys()) await caches.delete(k);
        }).catch(() => {});
      }
    },
  },
  {
    // Inventory (owner, Nov 6): settings gear beside the title/×, ☰ on the pack opens packing lists (pills, copy, rename),
    // pockets fold from their title, a tap on the gold clasp at the bottom adds a slot, the clasp's seam drags the pocket's height.
    name: "inventory",
    async run(h) {
      await h.goto("/settings/inventory", { name: "inventory" });
      await h.check("inventory");
      if (await h.tap((p) => p.getByRole("button", { name: /^inventory settings$/i }).first(), "inventory gear", { optional: true, expectMove: true })) {
        await h.check("inventory settings");
        await h.tap((p) => p.getByRole("radio", { name: /^show all$/i }).first(), "pills: show all", { optional: true });
        await h.tap((p) => p.getByRole("button", { name: /^done$/i }).first(), "settings done", { optional: true, expectMove: true });
      }
      if (await h.tap((p) => p.getByRole("button", { name: /^backpack menu$/i }).first(), "backpack menu", { optional: true, expectMove: true })) {
        await h.check("backpack menu");
        if (await h.tap((p) => p.getByRole("menuitem", { name: /packing lists/i }).first(), "open packing window", { optional: true, expectMove: true })) {
          await h.settle(900);
          const win = () => h.page.locator("[data-packing-window]");
          await h.tap((p) => p.locator("[data-packing-window]").getByRole("button", { name: /^new list$/i }).first(), "new packing list", { optional: true, expectMove: true });
          await win().getByLabel("New list's name").fill("Weekend away").catch(() => {});
          await win().getByLabel("New list's name").press("Enter").catch(() => {});
          await h.settle(400);
          for (const t of ["Toothbrush", "Chargers"]) {
            await win().getByLabel("+ Add item").first().fill(t).catch(() => {});
            await win().getByLabel("+ Add item").first().press("Enter").catch(() => {});
          }
          await h.check("packing window");
          await h.typeIn((p) => p.locator("[data-packing-window]").getByLabel("+ Add item").first(), "packing add item", "Socks");
          // Listry-like (owner, Nov 7): commas add several; the name opens details (how many, note, sub-items, section).
          await win().getByLabel("+ Add item").first().fill("Hat, Sunscreen").catch(() => {});
          await win().getByLabel("+ Add item").first().press("Enter").catch(() => {});
          if (await h.tap((p) => p.locator("[data-packing-window]").getByRole("button", { name: /^chargers: details$/i }).first(), "packing: item details", { optional: true, expectMove: true })) {
            await h.tap((p) => p.locator("[data-packing-window]").getByRole("button", { name: /^one more$/i }).first(), "packing: quantity +", { optional: true });
            await win().getByLabel("↳ Add a sub-item").first().fill("Phone cable").catch(() => {});
            await win().getByLabel("↳ Add a sub-item").first().press("Enter").catch(() => {});
            await h.check("packing window: item details");
            await h.tap((p) => p.locator("[data-packing-window]").getByRole("button", { name: /^done$/i }).first(), "packing: details done", { optional: true, expectMove: true });
          }
          if (await h.tap((p) => p.locator("[data-packing-window]").getByRole("button", { name: /add a section/i }).first(), "packing: add section", { optional: true, expectMove: true })) {
            await h.page.keyboard.type("Suitcase").catch(() => {});
            await h.page.keyboard.press("Enter").catch(() => {});
          }
          await win().getByLabel("+ Add item").last().focus().catch(() => {});
          await h.settle(400);
          await h.check("packing window: suggestions");
          await h.tap((p) => p.locator("[data-packing-window]").getByRole("checkbox", { name: /pack toothbrush/i }).first(), "packing: tick", { optional: true });
          await h.check("packing window: ticked");
          await h.tap((p) => p.locator("[data-packing-window]").getByRole("button", { name: /^minimize$/i }).first(), "packing: minimize", { optional: true, expectMove: true });
          await h.check("packing chip");
          await h.tap((p) => p.getByRole("button", { name: /open packing lists/i }).first(), "packing: restore", { optional: true, expectMove: true });
          await h.tap((p) => p.locator("[data-packing-window]").getByRole("button", { name: /^close$/i }).first(), "packing: close", { optional: true, expectMove: true });
        }
      }
      // Add an item (owner's recording, Nov 8): the sheet sits above the keyboard, the picture choice is in view, a note folds.
      await h.goto("/settings/inventory", { name: "inventory" });
      if (await h.tap((p) => p.getByRole("button", { name: /^empty slot: add an item/i }).first(), "empty slot: add an item", { optional: true, expectMove: true })) {
        await h.settle(700);
        await h.check("add item sheet");
        await h.typeIn((p) => p.getByLabel("Item name").first(), "add item: name", "Thai spoon");
        await h.check("add item sheet: typing");
        await h.tap((p) => p.getByRole("button", { name: /custom portrait$|paint it$/i }).first(), "add item: paint it", { optional: true, expectMove: true });
        await h.typeIn((p) => p.getByLabel("Describe the portrait").first(), "add item: describe", "a wooden spoon");
        await h.check("add item sheet: describing");
        await h.tap((p) => p.getByRole("button", { name: /^\+ add a note$/i }).first(), "add item: add a note", { optional: true, expectMove: true });
        await h.check("add item sheet: note");
        await h.tap((p) => p.getByRole("button", { name: /^close$/i }).last(), "add item: close", { optional: true, expectMove: true });
      }
      await h.tap((p) => p.getByRole("separator", { name: /^tap to add a slot to the utility pocket/i }).first(), "add slots", { optional: true, expectMove: true });
      // Bring from home's gear: packed things to the bottom, new items at the top (owner, Dec 20, e6af32c5).
      if (await h.tap((p) => p.getByRole("button", { name: /^bring from home$/i }).first(), "bring from home", { optional: true, expectMove: true })) {
        await h.settle(600);
        if (await h.tap((p) => p.getByRole("button", { name: /^bring from home settings$/i }).first(), "bring: gear", { optional: true, expectMove: true })) {
          await h.settle(400);
          await h.check("bring: settings open");
        }
        await h.tap((p) => p.getByRole("dialog", { name: "Bring from home" }).getByRole("button", { name: /^close$/i }).first(), "bring: close", { optional: true, expectMove: true });
      }
      // Right-click (long-press on a phone) an empty slot takes it away, with Undo (owner, Dec 6, ed846739).
      if (await h.page.getByRole("button", { name: /^empty slot: add an item/i }).last().click({ button: "right", timeout: 3000 }).then(() => true).catch(() => false)) {
        await h.settle(500);
        await h.check("slot taken away");
      }
      await h.tap((p) => p.getByRole("button", { name: /^utility pocket/i }).first(), "fold utility pocket", { optional: true, expectMove: true });
      await h.check("pocket folded");
    },
  },
  {
    name: "pages",
    async run(h) {
      for (const path of ["/boards", "/quests", "/calendar", "/rewards", "/feed", "/plan", "/matrix", "/journal", "/notifications", "/settings/inventory", "/power-ups"]) {
        await h.goto(path);
        await h.check("loaded");
      }
      // Messages in the Guild Hall (owner, Nov 13): a party member's conversation opens in place.
      await h.goto("/feed");
      if (await h.tap((p) => p.locator("[data-message-friend]").first(), "feed: open a conversation", { optional: true, expectMove: true })) {
        await h.settle(900);
        await h.check("feed: conversation");
      }
      // A board scroll (owner, Nov 12–13): pull its bottom roller down to unroll more quests; the top roller rolls it up;
      // its title opens the board.
      await h.goto("/boards");
      {
        const pull = h.page.locator("main [data-scroll-pull]").first();
        if (await pull.count()) {
          await pull.scrollIntoViewIfNeeded().catch(() => {});
          const box = await pull.boundingBox();
          if (box) {
            await h.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
            await h.page.mouse.down();
            await h.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 40, { steps: 4 });
            await h.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 90, { steps: 4 });
            await h.page.mouse.up();
            await h.settle(500);
            await h.check("boards: pulled the scroll open");
          }
        } else h.record({ kind: "scroll-pull", severity: "warning", target: "board scroll", detail: "No scroll had a roller to pull (no board with more than one quest?)" });
      }
      if (await h.tap((p) => p.locator("main .board-card .scroll-rod-tap.top").first(), "boards: roll up a scroll", { optional: true })) {
        await h.settle(450);
        await h.check("boards: rolled up");
        await h.tap((p) => p.locator("main .board-card .scroll-rod-tap.top").first(), "boards: unroll it", { optional: true });
      }
      // The boards' gear, top right: their view settings in the app's settings popup (owner, Nov 30 [1e961275]).
      await h.goto("/boards");
      if (await h.tap((p) => p.getByRole("button", { name: /board view settings/i }).first(), "boards: settings gear", { optional: true, expectMove: true })) {
        await h.settle(700);
        await h.check("boards: view settings");
        await h.page.keyboard.press("Escape").catch(() => {});
      }
      // All Quests › List, by due date: each row says its due day, and past-due ones can be hidden (owner, Nov 13).
      await h.goto("/quests");
      if (await h.tap((p) => p.getByRole("radio", { name: /due soonest/i }).first(), "list: due soonest", { optional: true })) {
        await h.settle(400);
        await h.check("list: due soonest, past-due choices");
        await h.tap((p) => p.getByRole("radio", { name: /hide past due/i }).first(), "list: hide past due", { optional: true });
        await h.settle(400);
        await h.check("list: past due hidden");
        await h.tap((p) => p.getByRole("radio", { name: /all past due/i }).first(), "list: all past due", { optional: true });
        await h.tap((p) => p.getByRole("radio", { name: /newest/i }).first(), "list: newest", { optional: true });
      }
      // Find a quest from the boards list.
      await h.goto("/boards");
      await h.page.getByLabel("Find a quest").first().fill("insurance").catch(() => {});
      await h.settle(900);
      await h.check("boards: find a quest");
      // …and a board by name (owner [f6349b0f]): boards first, a sub-board says which board it's in.
      await h.page.getByLabel("Find a quest").first().fill("garden").catch(() => {});
      await h.settle(900);
      await h.check("boards: find a board");
      // A board's sub-board opens in place like a folder (Nov 6), with "See board ›".
      await h.goto("/boards");
      if (await h.tap((p) => p.locator('[data-fb-name="Sub-board: Garden beds"]').first(), "open a sub-board in place", { optional: true, expectMove: true })) {
        await h.settle(900);
        await h.check("boards: sub-board folder");
        await h.tap((p) => p.locator('[data-fb-name="Sub-board: Seeds to order"]').first(), "open a folder inside it", { optional: true, expectMove: true });
        await h.settle(900);
        await h.check("boards: folder in a folder");
        // Hold or right-click a sub-board: "Open the board ›" opens it as the popup, and the page behind doesn't run
        // down to its bottom (owner, Nov 6 and 12).
        const before = await h.page.evaluate(() => window.scrollY);
        await h.page.locator('[data-fb-name="Sub-board: Garden beds"]').first().click({ button: "right" }).catch(() => {});
        await h.settle(400);
        await h.check("boards: sub-board menu");
        if (await h.tap((p) => p.locator("[data-menu=sub-board] a", { hasText: /open the board/i }).first(), "open the board", { optional: true, expectMove: true })) {
          await h.settle(1500);
          const y = await h.page.evaluate(() => window.scrollY);
          if (y - before > 120) h.record({ kind: "page-jumped", severity: "error", target: "board popup", detail: `the page behind the board popup scrolled from ${before}px to ${y}px` });
          await h.check("board popup from a folder");
        }
      }
      // The first board.
      await h.goto("/boards");
      if (await h.tap((p) => p.locator("main a[data-board-title][href^='/boards/'], main a[href^='/boards/']").first(), "open a board", { optional: true, expectMove: true })) {
        h.screen = "board";
        await h.settle(1500);
        await h.check("board");
        // The open board's title renames where it sits (owner, Nov 20: "Why can't I edit the board title").
        if (await h.tap((p) => p.locator("[data-board-rename]").first(), "board: rename title", { optional: true, expectMove: true })) {
          await h.settle(300);
          await h.check("board: title being renamed");
          await h.page.keyboard.press("Escape").catch(() => {});
          await h.settle(300);
        }
        // A board's quests in an order you pick (owner, Nov 5): My order, Due soonest, Newest, Most XP, A–Z.
        if (await h.tap((p) => p.getByRole("button", { name: /my order|due soonest|newest|most xp|a–z/i }).first(), "board: order", { optional: true })) {
          await h.settle(400);
          await h.check("board: order choices");
          await h.tap((p) => p.getByRole("radio", { name: /due soonest/i }).first(), "board: due soonest", { optional: true });
          await h.settle(500);
          await h.check("board: by due date");
        }
        // Deleting a quest: its card glides out and the gap closes, no jump (owner, Dec 3 [53caf0f1]).
        const rows = h.page.locator("li").filter({ has: h.page.getByRole("button", { name: /^quest actions$/i }) });
        const n = await rows.count();
        if (n > 1) {
          const row = rows.nth(n - 1);
          await row.scrollIntoViewIfNeeded().catch(() => {});
          if (await h.tap(() => row.getByRole("button", { name: /^quest actions$/i }).last(), "board: quest menu for delete", { optional: true })) {
            if (await h.tap((p) => p.getByRole("menuitem", { name: /^archive/i }).first(), "board: archive choices", { optional: true, expectMove: true })) {
              const handle = await row.elementHandle().catch(() => null);
              const del = h.page.getByRole("button", { name: /^delete permanently$/i }).first();
              if (await del.click({ timeout: 2000 }).then(() => true, () => false)) {
                await h.page.waitForTimeout(260);
                // Mid-glide the card is still there, fading (inline opacity 0) as its gap closes.
                const mid = handle ? await handle.evaluate((el) => (!el.isConnected ? "gone" : el.style.opacity === "0" ? "gliding" : "still")).catch(() => "gone") : "gone";
                if (mid !== "gliding") h.record({ kind: "delete-jump", severity: "error", target: "board quest delete", detail: mid === "gone" ? "the deleted quest's card vanished at once instead of gliding out" : "the deleted quest's card didn't glide out" });
                await h.settle(900);
                await h.check("board: after deleting a quest");
              }
            }
          }
        }
      }
    },
  },
  {
    // Per-quest extras (split plan, S2): the fixtures give two quests a place, a drive time, a card colour and a
    // "12 of 32 pages" count; these shots are the before/after for moving them to columns.
    name: "questextras",
    async run(h) {
      await h.goto("/", { name: "questextras", reset: true });
      await h.settle(1500);
      if (await h.tap("text=Pick up medication", "open the quest", { expectMove: true })) {
        await h.settle(600);
        await h.check("quest editor: place on its pill");
        if (await h.tap((p) => p.getByRole("button", { name: /^location: cvs on main street/i }).first(), "place pill", { optional: true, expectMove: true })) {
          await h.check("quest editor: place panel");
        }
        // Progress counted in pills ("1 of 4 pills") and the card's colour, from the pills under the divider.
        if (await h.tap((p) => p.getByRole("button", { name: /^progress$/i }).first(), "progress pill", { optional: true, expectMove: true })) {
          await h.settle(500);
          await h.check("quest editor: 1 of 4 pills");
        } else h.record({ kind: "step-skipped", severity: "info", target: "questextras", detail: "no Progress pill in the editor" });
        if (await h.tap((p) => p.getByRole("button", { name: /^color$/i }).first(), "color pill", { optional: true, expectMove: true })) {
          await h.settle(500);
          await h.check("quest editor: card colour");
          // Colour 1B (Dec 28): the wheel opens in place with Shows on, Transparency, Add to palette and Gradient.
          await h.tap((p) => p.locator("[data-card-look]").getByRole("button", { name: /#dcefe0/i }).first(), "pick a swatch", { optional: true });
          if (await h.tap((p) => p.locator("[data-card-look]").getByRole("button", { name: /^colour wheel$/i }).first(), "colour wheel", { optional: true, expectMove: true })) {
            await h.settle(500);
            await h.tap((p) => p.getByRole("radio", { name: /^corner to corner$/i }).first(), "gradient corner", { optional: true });
            await h.settle(400);
            await h.page.getByRole("slider", { name: "Colour wheel" }).first().evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
            await h.check("quest editor: colour wheel open");
          }
        }
      }
      await h.goto("/calendar?view=day", { name: "questextras-calendar" });
      await h.settle(1500);
      await h.page.locator("[title^='Edit \"Goblin']").first().evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
      await h.settle(300);
      await h.check("calendar: card colour and place");
    },
  },
  {
    // Prep lists (owner, Nov 28: PL-1A to PL-8A): a packing list tied to a quest or a habit. The fixtures link "Chester walk"
    // (Water ticked, Headphones not) to the habit "Chester Care" and "Car cleaning" (3 things) to the quest "Clean the car".
    name: "preplists",
    async run(h) {
      await h.goto("/", { name: "preplists", reset: true });
      await h.settle(1800);
      const car = (p) => p.locator("li", { hasText: "Clean the car" }).first();
      await car(h.page).evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
      await h.settle(300);
      // PL-3A: the chip on a quest card, tapping it opens the list right under it (and doesn't open the editor).
      await h.check("prep: chip on the quest card (3 to pack)");
      if (await h.tap((p) => car(p).getByRole("button", { name: /^car cleaning: 3 to pack/i }), "prep: open the quest chip", { optional: true, expectMove: true })) {
        await h.settle(500);
        if (await h.page.getByRole("dialog", { name: /edit quest|new quest/i }).count()) h.record({ kind: "prep-chip", severity: "error", target: "prep chip", detail: "Tapping the prep chip opened the quest editor" });
        await h.check("prep: the quest's list open under its card");
        await h.tap((p) => car(p).getByRole("checkbox", { name: /^pack bucket/i }), "prep: pack the bucket", { optional: true });
        await h.settle(300);
        await h.check("prep: one thing packed (2 to pack)");
      } else h.record({ kind: "step-skipped", severity: "info", target: "preplists", detail: "no prep chip on the quest card" });
      // PL-3A and PL-7A: the habit's chip; ticking both things makes it "Packed", and the quest's ticks are its own.
      await h.tap(/^daily habits/i, "prep: open daily habits", { optional: true, expectMove: true });
      const chester = (p) => p.locator("li", { hasText: "Chester Care" }).first();
      await chester(h.page).evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
      await h.settle(300);
      await h.check("prep: chip on the habit card (1 to pack)");
      if (await h.tap((p) => chester(p).getByRole("button", { name: /^chester walk: 1 to pack/i }), "prep: open the habit chip", { optional: true, expectMove: true })) {
        await h.settle(500);
        await h.check("prep: the habit's list open");
        await h.tap((p) => chester(p).getByRole("checkbox", { name: /^pack headphones/i }), "prep: pack the headphones", { optional: true });
        await h.settle(400);
        await h.check("prep: habit packed");
      }
      // PL-8A: the gold switch behind the Daily Habits gear hides the chips, and back.
      if (await h.tap((p) => p.getByRole("button", { name: /how the daily habits header looks/i }).first(), "prep: habit gear", { optional: true, expectMove: true })) {
        await h.settle(300);
        await h.check("prep: the gear's switch");
        if (await h.tap((p) => p.getByRole("switch", { name: /prep list chips on cards/i }).first(), "prep: chips off", { optional: true, expectMove: true })) {
          await h.settle(300);
          if (await h.page.locator("[data-prep-chip]").count()) h.record({ kind: "prep-chip", severity: "error", target: "prep chips off", detail: "The prep chips still show with the switch off" });
          await h.check("prep: chips off");
          await h.tap((p) => p.getByRole("switch", { name: /prep list chips on cards/i }).first(), "prep: chips back on", { optional: true, expectMove: true });
        }
        await esc(h);
      }
      // PL-2A: the editors' "Prep list" part, opened in place.
      if (await h.tap((p) => chester(p).getByRole("button", { name: /^chester care/i }).first(), "prep: edit the habit", { optional: true, expectMove: true })) {
        await h.settle(500);
        if (await h.tap((p) => p.locator("[data-prep-part]").getByRole("button", { name: /^prep list/i }).first(), "prep: habit editor part", { optional: true, expectMove: true })) {
          await h.settle(400);
          await h.check("prep: habit editor, Prep list open");
        } else h.record({ kind: "step-skipped", severity: "info", target: "preplists", detail: "no Prep list part in the habit editor" });
        await esc(h);
      }
      await h.tap(/^daily habits/i, "prep: close daily habits", { optional: true, expectMove: true });
      if (await h.tap("text=Clean the car", "prep: open the quest editor", { optional: true, expectMove: true })) {
        await h.settle(600);
        if (await h.tap((p) => p.getByRole("group", { name: "More details" }).getByRole("button", { name: /prep list/i }).first(), "prep: quest editor part", { optional: true, expectMove: true })) {
          await h.settle(400);
          await h.check("prep: quest editor, Prep list pills");
        } else h.record({ kind: "step-skipped", severity: "info", target: "preplists", detail: "no Prep list pill under More in the quest editor" });
        await esc(h);
      }
      // PL-6A: the Packing window names who a list is linked to and offers a separate copy.
      await h.page.evaluate(() => window.dispatchEvent(new Event("packing-window")));
      await h.settle(1200);
      if (await h.page.locator("[data-packing-window]").count()) {
        await h.check("prep: packing window, linked line");
        if (await h.tap((p) => p.locator("[data-packing-window]").getByRole("button", { name: /^more for this list$/i }).first(), "prep: list menu", { optional: true, expectMove: true })) {
          await h.settle(300);
          await h.check("prep: make a separate copy for…");
        }
        await h.tap((p) => p.locator("[data-packing-window]").getByRole("button", { name: /^close$/i }).first(), "prep: close the packing window", { optional: true, expectMove: true });
      }
      // PL-4A and PL-5A: Get ready on Engage Quest; completing clears the ticks and Undo puts them back.
      await h.settle(400);
      if (await h.tap((p) => car(p).getByRole("button", { name: /^quest actions$/i }).first(), "prep: quest menu", { optional: true, expectMove: true })) {
        await h.settle(400);
        if (await h.tap((p) => p.getByRole("menuitem", { name: /engage quest/i }).first(), "prep: engage quest", { optional: true, expectMove: true })) {
          await h.settle(900);
          await h.check("prep: Get ready above the timer");
          const boxes = h.page.locator("[data-get-ready]").getByRole("checkbox");
          for (let i = 0, n = await boxes.count(); i < n; i++) {
            const box = h.page.locator("[data-get-ready]").getByRole("checkbox", { name: /^pack / }).first();
            if (await box.count()) await box.click({ timeout: 2000 }).catch(() => {});
          }
          await h.settle(900);
          await h.check("prep: Get ready folds to All packed");
          await h.tap((p) => p.locator("[data-get-ready]").getByRole("button", { name: /all packed/i }).first(), "prep: reopen the fold", { optional: true, expectMove: true });
          await h.settle(400);
          await h.check("prep: All packed, opened again");
          if (await h.tap((p) => p.locator(".one-thing").getByRole("button", { name: /complete/i }).first(), "prep: complete in engage", { optional: true, expectMove: true })) {
            await h.settle(2500);
            if (await h.tap((p) => p.getByRole("button", { name: /^undo quest completion$/i }).first(), "prep: undo the completion", { optional: true, expectMove: true })) {
              await h.settle(1500);
              await h.goto("/", { name: "preplists-after-undo" });
              await h.settle(1200);
              await car(h.page).evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
              await h.check("prep: after Undo, the ticks are back");
            }
          }
        }
        await esc(h);
      }
    },
  },
];
