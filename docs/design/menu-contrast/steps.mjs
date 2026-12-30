const BASE = "http://localhost:3199";
const M = '[aria-label="Menu"]';
const SMALL = `${M} .parchment [class*="text-[12"], ${M} .parchment [class*="text-[13"], ${M} .parchment [class*="text-xs"]`;
const INK = `${M}{--t-ink-soft:#3f3423}
${SMALL}{font-size:14.5px !important;color:#3f3423 !important;line-height:1.3}
${M} [data-settings-toggle] > span:nth-child(3){font-size:14px !important;white-space:nowrap}
${M} .parchment input::placeholder{color:#4f4330 !important}`;
const SANS = INK + `${SMALL}{font-family:var(--font-manrope),system-ui,sans-serif !important;font-size:13.5px !important;font-weight:500 !important;letter-spacing:.005em}
${M} [data-settings-toggle] > span:nth-child(3){font-family:var(--font-manrope),system-ui,sans-serif !important;font-size:13px !important;font-weight:500}`;
const NIGHT = INK + `${M}{--t-ink:#f1e5c4;--t-ink-soft:#d8c9a2}
${M} .parchment{background-image:none !important;background:linear-gradient(180deg,#2a3324,#1f261b) !important;border:1.5px solid #8a6c2c !important;color:#f1e5c4 !important;box-shadow:inset 0 0 0 1px rgba(217,180,95,.16),0 6px 16px rgba(0,0,0,.45) !important}
${M} .parchment [class*="font-display"], ${M} .parchment [class*="font-semibold"], ${M} .parchment [class*="font-medium"]{color:#f6ebcd !important}
${SMALL}{color:#d8c9a2 !important}
${M} .parchment [data-settings-group]{border-color:rgba(217,180,95,.35) !important}
${M} .parchment input{background:#161c13 !important;color:#f1e5c4 !important;border-color:#8a6c2c !important}
${M} .parchment input::placeholder{color:#c9b98f !important}
${M} .parchment p{color:#d8c9a2 !important}
${M} .parchment svg{color:#3a2a10}
${M} .parchment svg [stroke="#3a2a10"], ${M} .parchment svg [stroke="#2a1c10"], ${M} .parchment svg [stroke^="var(--t-ink"]{stroke:#e0bf6a !important}`;
const TINT = `body::after{content:"";position:fixed;inset:0;z-index:2147483647;pointer-events:none;background:rgb(255,118,48);mix-blend-mode:multiply}`;
const variants = { now: "", "1a": INK, "1b": SANS, "2b": NIGHT };
export default async function ({ page, shot, dev }) {
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);
  await page.locator('a[href^="/settings"]').first().click();
  await page.waitForSelector(M);
  await page.waitForTimeout(1500);
  await page.evaluate((y) => { document.querySelector('[aria-label="Menu"] .overflow-y-auto').scrollTop = y; }, dev === "phone" ? 330 : 0);
  for (const [k, css] of Object.entries(variants)) {
    for (const t of ["", "-red"]) {
      await page.evaluate(({ css }) => { let s = document.getElementById("mk"); if (!s) { s = document.createElement("style"); s.id = "mk"; document.head.appendChild(s); } s.textContent = css; }, { css: css + (t ? TINT : "") });
      await shot(`cm-${k}${t}`);
    }
  }
}
