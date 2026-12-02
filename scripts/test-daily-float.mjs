// Checks for a daily event's float (FL-2A/3A, owner Nov 27): with a best range it sits in the best range
// when it can, else at the nearest free time inside its whole can-be-done range; it never shrinks.
// Run with: node scripts/test-daily-float.mjs
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const out = join(mkdtempSync(join(tmpdir(), "float-")), "auto-schedule.mjs");
execSync(`npx --yes esbuild --bundle --format=esm --platform=neutral --log-level=warning src/lib/auto-schedule.ts --outfile=${out}`, { cwd: new URL("..", import.meta.url).pathname, stdio: "inherit" });
const { holdAt, bestRange, mealsOn } = await import(out);

let failed = 0;
const ok = (cond, msg) => {
  console.log(cond ? "OK:  " : "FAIL:", msg);
  if (!cond) failed++;
};
const day = new Date(2026, 11, 2);
const t = (h, m = 0) => new Date(2026, 11, 2, h, m).getTime();
const clock = (ms) => (ms == null ? "none" : new Date(ms).toTimeString().slice(0, 5));
// Call Dad: can be done 8 AM to 8:30 PM, best 2:30 to 7:15 PM, 30 minutes.
const wide = [t(8), t(20, 30)];
const best = { from: t(14, 30), to: t(19, 15) };

ok(clock(holdAt(...wide, 30, [], null, best)) === "14:30", "free afternoon: it starts at the best range's start");
ok(clock(holdAt(...wide, 30, [{ start: t(14), end: t(16) }], null, best)) === "16:00", "best range's start taken: next free time inside it");
const fullBest = [{ start: t(14, 30), end: t(19, 15) }];
ok(clock(holdAt(...wide, 30, fullBest, null, best)) === "14:00", "best range full: the nearest free time (just before it, earlier wins a tie)");
ok(clock(holdAt(...wide, 30, [{ start: t(13), end: t(19, 15) }], null, best)) === "19:15", "best range and before full: just after it");
const fullBestAndAfter = [{ start: t(13), end: t(20, 30) }];
ok(clock(holdAt(...wide, 30, fullBestAndAfter, null, best)) === "12:30", "best range and after full: the nearest free time before it");
ok(holdAt(...wide, 30, [{ start: t(8), end: t(20, 30) }], null, best) === null, "the whole range full: crowded out");
ok(clock(holdAt(...wide, 30, [], t(12), null)) === "12:00", "no best range: the ideal time as before");

ok(bestRange({ from: 480, to: 1230, bestFrom: 870, bestTo: 1155 })?.from === 870, "bestRange reads a whole best range");
ok(bestRange({ from: 480, to: 1230, bestFrom: 870 }) === null, "half a best range is no best range");
ok(bestRange({ from: 900, to: 1230, bestFrom: 870, bestTo: 910 }) === null, "a best range under 15 minutes inside the range is none");

const s = { dayStart: 540, dayEnd: 1260, maxPerDay: 180, buffer: 10, horizon: 14, skipWeekends: false, prefs: {}, meals: { breakfast: { on: false }, lunch: { on: false }, winddown: { on: false }, dinner: { on: false }, tidy: { on: false }, "e:dad": { on: true, from: 480, to: 1230, minutes: 30, bestFrom: 870, bestTo: 1155, name: "Call Dad" } } };
const dad = mealsOn(day, s).find((m) => m.key === "e:dad");
ok(dad && dad.best && clock(dad.best.from) === "14:30" && clock(dad.best.to) === "19:15", "mealsOn gives the best range on the day");
ok(dad && clock(dad.ideal) === "14:30", "mealsOn's ideal is the best range's start");

if (failed) process.exit(1);
