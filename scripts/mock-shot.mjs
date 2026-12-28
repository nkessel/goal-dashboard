// Mockup shots for review pages: signs in to the fake-database app on :3199 and runs a step file.
// node scripts/mock-shot.mjs <steps.mjs> <outdir> [phone|tablet]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW || "/opt/node-tools/node_modules/playwright");
import { encode } from "next-auth/jwt";
import { OWNER_ID } from "./ui-check/fixtures.mjs";
const [steps, out, dev = "phone"] = process.argv.slice(2);
const SECRET = "uicheckuicheckuicheckuicheck12";
const cookie = await encode({ token: { name: "Robin Tester", email: "ui-check@example.com", picture: null, sub: OWNER_ID, googleSub: "ui-check-owner", profileId: OWNER_ID, accessToken: "ui-check-google" }, secret: SECRET, salt: "authjs.session-token" });
const b = await chromium.launch();
const vp = dev === "phone" ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 820, height: 1180 }, hasTouch: true };
const ctx = await b.newContext({ ...vp, deviceScaleFactor: 2, timezoneId: "America/New_York" });
await ctx.addCookies([{ name: "authjs.session-token", value: cookie, domain: "localhost", path: "/" }]);
const page = await ctx.newPage();
page.on("console", (m) => m.text().startsWith("menu") && console.log(m.text()));
page.on("pageerror", (e) => console.log("pageerror", e.message.slice(0, 200)));
const mod = await import(steps);
await mod.default({ page, out, dev, shot: async (name, opts = {}) => { await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${name}-${dev}.png`, ...opts }); console.log("shot", name); } });
await b.close();
