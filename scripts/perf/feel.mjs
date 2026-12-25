// How the app feels on a phone: the same numbers the app records on the owner's iPhone (`SpeedTrail`, table
// `speed_marks`), measured here on the built app against the UI check's fake database.
//   node scripts/perf/feel.mjs [--latency 90] [--net 60] [--throttle 4] [--runs 3] [--out feel.json]
//   node scripts/perf/feel.mjs --diff before.json after.json
// Needs a build made against the fake database (`npm run ui-check` leaves one). Every database request waits
// --latency ms (Vercel to Supabase), every request from the phone --net ms (the phone's own connection), and the
// processor is slowed --throttle times (an iPhone is about 4× slower than this container's cores for this app).
// For each step: "first" = from the tap until the screen first changed; "done" = until it stopped changing
// (the server's answer has landed and been drawn). Loads: first paint, taps working ("ready"), whole ("done").
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import http from "node:http";
const R = new URL("../../", import.meta.url).pathname;
const require = createRequire(R + "package.json");
const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(`--${k}`) ? args[args.indexOf(`--${k}`) + 1] : d);
const med = (xs) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : null);

if (args.includes("--diff")) {
  const [a, b] = args.slice(args.indexOf("--diff") + 1).map((f) => JSON.parse(readFileSync(f, "utf8")));
  const pad = (s, n) => String(s ?? "–").padEnd(n);
  console.log(pad("step", 34), pad("first change, ms", 22), pad("save answered, ms", 22), "done, ms");
  for (const r of a) {
    const s = b.find((x) => x.name === r.name);
    if (s) console.log(pad(r.name, 34), pad(`${r.first} → ${s.first}`, 22), pad(`${r.server} → ${s.server}`, 22), `${r.done} → ${s.done}`);
  }
  process.exit(0);
}

let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  ({ chromium } = require("/opt/node-tools/node_modules/playwright"));
}
const { encode } = require("next-auth/jwt");
const { startFakeDb } = await import(R + "scripts/ui-check/fake-db.mjs");
const { makeFixtures, OWNER_ID } = await import(R + "scripts/ui-check/fixtures.mjs");
const LAT = Number(opt("latency", 90)), NET = Number(opt("net", 60)), THROTTLE = Number(opt("throttle", 4)), RUNS = Number(opt("runs", 3));
const SECRET = "ui-check-secret-ui-check-secret-0123", DB = 54329, REAL_DB = 54339, APP = Number(opt("port", 3197));
const env = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${DB}`, NEXT_PUBLIC_SUPABASE_ANON_KEY: "ui-check", SUPABASE_SERVICE_ROLE_KEY: "ui-check", AUTH_SECRET: SECRET, NEXTAUTH_SECRET: SECRET, AUTH_TRUST_HOST: "true", NEXT_TELEMETRY_DISABLED: "1", CLOUDFLARE_API_TOKEN: "", CLOUDFLARE_ACCOUNT_ID: "", RESEND_API_KEY: "", NO_PROXY: "127.0.0.1,localhost", no_proxy: "127.0.0.1,localhost" };
const cookie = await encode({ token: { name: "Robin Tester", email: "ui-check@example.com", picture: null, sub: OWNER_ID, googleSub: "ui-check-owner", profileId: OWNER_ID }, secret: SECRET, salt: "authjs.session-token" });
await startFakeDb({ port: REAL_DB, fixtures: makeFixtures });
const proxy = http.createServer(async (req, res) => {
  const body = [];
  for await (const c of req) body.push(c);
  await new Promise((r) => setTimeout(r, LAT));
  const up = http.request({ host: "127.0.0.1", port: REAL_DB, path: req.url, method: req.method, headers: req.headers }, (r) => {
    res.writeHead(r.statusCode, r.headers);
    r.pipe(res);
  });
  up.end(Buffer.concat(body));
});
await new Promise((r) => proxy.listen(DB, "127.0.0.1", r));
const srv = spawn("npx", ["next", "start", "-p", String(APP)], { cwd: R, env, stdio: "ignore", detached: true });
process.on("exit", () => {
  try {
    process.kill(-srv.pid, "SIGTERM");
  } catch {}
});
for (let i = 0; i < 100; i++) {
  await new Promise((r) => setTimeout(r, 300));
  try {
    if ((await fetch(`http://localhost:${APP}/api/auth/session`)).ok) break;
  } catch {}
}
const base = `http://localhost:${APP}`;
const browser = await chromium.launch();

const STEPS = [
  { name: "open Today (fresh load)", load: "/" },
  // Before the habit ticks: their celebration card covers the quest cards for a while.
  { name: "quest ⋯ menu, for a snooze", tap: (p) => p.locator("button[aria-label='Quest actions']:not(section[aria-label='Due soon'] *)").first(), optional: true },
  { name: "Snooze… in the menu", tap: (p) => p.getByRole("menuitem", { name: /Snooze/ }).first(), optional: true },
  { name: "snooze until tomorrow", tap: (p) => p.locator("button.snooze-choice", { hasText: /^Tomorrow/ }).first(), optional: true },
  { name: "Daily Habits open", tap: (p) => p.locator("button", { hasText: /^Daily Habits/ }).first(), optional: true },
  { name: "tick a habit", tap: (p) => p.locator("[aria-label^='Done: ']").first() },
  { name: "untick it", tap: (p) => p.locator("[aria-label^='Undo ']").first() },
  { name: "quest ⋯ menu open", tap: (p) => p.locator("button[aria-label='Quest actions']").first() },
  { name: "quest ⋯ menu close", key: "Escape" },
  { name: "Due soon open", tap: (p) => p.locator("button[aria-label='Open Due soon']").first(), optional: true },
  { name: "Due soon close", tap: (p) => p.locator("button[aria-label='Close Due soon']").first(), optional: true },
  { name: "complete a quest", tap: (p) => p.locator("[aria-label^='Complete ']").first(), optional: true, after: async (p) => { await p.keyboard.press("Escape"); } },
  { name: "Calendar tab", screen: true, tap: (p) => p.locator("nav a[href='/calendar']").first() },
  { name: "All Quests tab", screen: true, tap: (p) => p.locator("nav a[href='/boards']").first() },
  { name: "Today tab", screen: true, tap: (p) => p.locator("nav a[href='/']").first() },
];

const results = new Map();
for (let run = 0; run < RUNS; run++) {
  await fetch(`http://127.0.0.1:${REAL_DB}/__reset`, { method: "POST" }).catch(() => {});
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.addCookies([{ name: "authjs.session-token", value: cookie, domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" }]);
  await ctx.addInitScript(() => {
    const d = new Date(Date.now() - 330 * 60_000);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    localStorage.setItem("tour-state", JSON.stringify({ done: true, step: "done" }));
    localStorage.setItem("daily-login", key);
    localStorage.setItem("evening-prompt-at", "off");
    localStorage.setItem("evening-invited", key);
    localStorage.removeItem("welcome-pending");
    localStorage.setItem("welcome-back-at", String(Date.now()));
  });
  const page = await ctx.newPage();
  let marks = [];
  await page.route("**/api/speed", async (route) => {
    try {
      marks.push(...(JSON.parse(route.request().postData() || "{}").marks ?? []));
    } catch {}
    await route.fulfill({ status: 200, body: "{}" });
  });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: NET, downloadThroughput: 4_000_000, uploadThroughput: 1_500_000 });
  // Today needs a page loaded once (the cookies and the day's welcome), as the phone would have.
  await page.goto(base + "/", { waitUntil: "load" });
  await page.waitForTimeout(2500);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: THROTTLE });
  const flush = async () => {
    await page.evaluate(() => window.dispatchEvent(new Event("pagehide"))).catch(() => {});
    await page.waitForTimeout(400);
  };
  for (const st of STEPS) {
    marks = [];
    try {
      if (st.load) {
        await page.goto(base + st.load, { waitUntil: "load", timeout: 60000 });
      } else if (st.key) {
        await page.keyboard.press(st.key);
      } else {
        const loc = st.tap(page);
        await loc.waitFor({ state: "visible", timeout: st.optional ? 3000 : 8000 });
        await loc.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
        await page.waitForTimeout(600);
        marks = [];
        await loc.tap({ timeout: 4000 });
      }
    } catch (e) {
      if (!st.optional) console.log(`  ! ${st.name}: ${e.message.split("\n")[0].slice(0, 120)}`);
      continue;
    }
    // Long enough for the slowest answer to land and the screen to go still.
    await page.waitForTimeout(st.load || st.screen ? 11000 : 5000);
    await flush();
    if (args.includes("--debug")) console.log(st.name, await page.evaluate(() => `${location.pathname} standins=${document.querySelectorAll("[data-standin]").length}`).catch(() => "?"), JSON.stringify(marks));
    const r = results.get(st.name) ?? { name: st.name, first: [], done: [], server: [], fcp: [], ready: [] };
    if (st.load) {
      const pick = (n) => marks.find((m) => m.kind === "load" && m.name === n)?.ms;
      if (pick("fcp") != null) r.fcp.push(pick("fcp"));
      if (pick("ready") != null) r.ready.push(pick("ready"));
      if (pick("done") != null) r.done.push(pick("done"));
    } else {
      const m = marks.find((x) => x.kind === "tap" || x.kind === "screen");
      if (m) {
        r.first.push(m.ms);
        r.done.push(m.done);
        if (m.server != null) r.server.push(m.server);
      }
    }
    results.set(st.name, r);
    if (st.after) await st.after(page).catch(() => {});
  }
  await ctx.close();
}
await browser.close();
const out = [...results.values()].map((r) => ({ name: r.name, first: med(r.first) ?? med(r.fcp), ready: med(r.ready), done: med(r.done), server: med(r.server), n: Math.max(r.first.length, r.done.length) }));
const pad = (s, n) => String(s ?? "–").padEnd(n);
console.log(`latency ${LAT} ms per database request, ${NET} ms phone network, processor ${THROTTLE}× slower, median of ${RUNS}`);
console.log(pad("step", 34), pad("first change", 14), pad("ready", 8), pad("save answered", 15), "done");
for (const r of out) console.log(pad(r.name, 34), pad(r.first, 14), pad(r.ready, 8), pad(r.server, 15), r.done);
if (opt("out")) writeFileSync(opt("out"), JSON.stringify(out, null, 2));
process.exit(0);
