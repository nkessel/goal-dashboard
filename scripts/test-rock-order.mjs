// Rocks, pebbles and sand (owner, Dec 6): the auto-scheduler books rocks first,
// pebbles (and unsorted) second, sand around everything else. Run with:
//   node scripts/test-rock-order.mjs
import { execSync } from "node:child_process";

const jsPath = "/tmp/auto-schedule-test.mjs";
execSync(`npx --yes esbuild --bundle --format=esm --platform=node --alias:@=./src src/lib/auto-schedule.ts --outfile=${jsPath}`, {
  cwd: new URL("..", import.meta.url).pathname,
  stdio: "inherit",
});
const { planSchedule, SCHEDULER_DEFAULTS } = await import(jsPath);

function assert(cond, msg) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
  console.log("OK:", msg);
}

const now = new Date("2026-01-05T08:00:00");
const items = [
  { id: "sand", title: "Sand", minutes: 60, tier: "sand" },
  { id: "plain", title: "Unsorted", minutes: 60 },
  { id: "pebble", title: "Pebble", minutes: 60, tier: "pebble" },
  { id: "rock", title: "Rock", minutes: 60, tier: "rock" },
];
const r = planSchedule(items, [], { ...SCHEDULER_DEFAULTS }, now);
const at = (id) => Date.parse(r.placed.find((p) => p.id === id)?.start ?? "");
assert(r.placed.length === 4, `all four placed (got ${r.placed.length})`);
assert(at("rock") < at("pebble") && at("rock") < at("plain"), "the rock is booked before the pebble and the unsorted one");
assert(at("pebble") < at("sand") && at("plain") < at("sand"), "sand is booked last");

// Inside a tier, deadlines still come first.
const r2 = planSchedule(
  [
    { id: "rock-late", title: "Rock, no date", minutes: 60, tier: "rock" },
    { id: "rock-due", title: "Rock due today", minutes: 60, tier: "rock", dueAt: "2026-01-05T20:00:00" },
  ],
  [],
  { ...SCHEDULER_DEFAULTS },
  now
);
const at2 = (id) => Date.parse(r2.placed.find((p) => p.id === id)?.start ?? "");
assert(at2("rock-due") < at2("rock-late"), "a rock with a deadline goes before a rock without");

console.log("\nRock order tests passed.");
