/**
 * Timed sits for habits with the meditation timer (owner, Nov 28: MT-1A … MT-8A). Kept in
 * `life_wheel.habitSits`, like the habits that count every tick: `best` is the longest saved sit per habit
 * (to the second), `days` holds each day's sits with what each one paid, so an undo takes back exactly that.
 * The day's first sit also completes the habit (`rite_completions`), so XP, coins and "How do you feel?" work as before.
 */
const ID = /^[0-9a-f-]{36}$/i;

export type Sit = {
  id: string;
  /** Seconds sat. */
  s: number;
  /** XP it paid (changeable on the completion card). */
  xp: number;
  /** When it was saved (ISO). */
  at: string;
  /** Coins it paid beyond the automatic ones for its XP (can be below zero); kept so an undo takes back exactly what it paid. */
  a?: number;
  /** Set when it beat the best: the best it beat (so an undo puts that back). */
  prev?: number;
};
export type HabitSits = { best: Record<string, number>; days: Record<string, Record<string, Sit[]>> };
/** What the page sends with Today: each habit's best, and today's sits (count, seconds, XP). */
export type HabitSitsSeed = { best: Record<string, number>; today: Record<string, { n: number; seconds: number; xp: number }> };

/** XP counted to the second at `rate` XP a minute: a 7:40 sit at 10 a minute is 76. */
export function sitXp(seconds: number, ratePerMinute: number) {
  return Math.max(0, Math.round((Math.max(0, seconds) / 60) * Math.max(0, ratePerMinute)));
}

/** A timer habit's coin rate when none is set: 1 coin per 50 XP. */
export const DEFAULT_SIT_COINS = 1;
export const DEFAULT_SIT_COINS_PER_XP = 50;

/** Coins a sit of `xp` pays at `coins` per `per` XP, rounded down. */
export function sitCoins(xp: number, coins: number | null | undefined, per: number | null | undefined) {
  const c = coins ?? DEFAULT_SIT_COINS;
  const p = Math.max(1, per ?? DEFAULT_SIT_COINS_PER_XP);
  return Math.floor((Math.max(0, xp) * Math.max(0, c)) / p);
}

/** "7:40", "12:30", "1:02:05". */
export function sitClock(seconds: number) {
  const t = Math.max(0, Math.round(seconds));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = String(t % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

export function cleanHabitSits(raw: unknown): HabitSits {
  const r = (raw && typeof raw === "object" ? raw : {}) as { best?: unknown; days?: unknown };
  const best: HabitSits["best"] = {};
  for (const [k, v] of Object.entries((r.best && typeof r.best === "object" ? r.best : {}) as Record<string, unknown>)) {
    if (ID.test(k) && typeof v === "number" && Number.isFinite(v) && v > 0) best[k] = Math.min(86_400, Math.round(v));
  }
  const days: HabitSits["days"] = {};
  for (const [d, v] of Object.entries((r.days && typeof r.days === "object" ? r.days : {}) as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !v || typeof v !== "object") continue;
    const row: Record<string, Sit[]> = {};
    for (const [k, list] of Object.entries(v as Record<string, unknown>)) {
      if (!ID.test(k) || !Array.isArray(list)) continue;
      const sits = list
        .map((x) => (x ?? {}) as Partial<Sit>)
        .filter((x) => typeof x.id === "string" && typeof x.s === "number" && typeof x.xp === "number")
        .slice(0, 50)
        .map((x) => ({
          id: String(x.id).slice(0, 40),
          s: Math.max(0, Math.min(86_400, Math.round(x.s as number))),
          xp: Math.max(0, Math.min(5000, Math.round(x.xp as number))),
          at: typeof x.at === "string" ? x.at.slice(0, 30) : "",
          ...(typeof x.a === "number" && Number.isFinite(x.a) && x.a !== 0 ? { a: Math.max(-5000, Math.min(5000, Math.round(x.a))) } : {}),
          ...(typeof x.prev === "number" && x.prev >= 0 ? { prev: Math.round(x.prev) } : {}),
        }));
      if (sits.length) row[k] = sits;
    }
    if (Object.keys(row).length) days[d] = row;
  }
  return { best, days };
}

export function habitSitsSeed(raw: unknown, day: string): HabitSitsSeed {
  const t = cleanHabitSits(raw);
  return {
    best: t.best,
    today: Object.fromEntries(Object.entries(t.days[day] ?? {}).map(([k, v]) => [k, { n: v.length, seconds: v.reduce((a, x) => a + x.s, 0), xp: v.reduce((a, x) => a + x.xp, 0) }])),
  };
}
