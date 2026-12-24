/**
 * The auto-scheduler: takes the scheduling list in order and finds each quest
 * a place in free time, one by one. Pure and time-zone local (it runs in the
 * browser, so "9 AM" means the viewer's 9 AM).
 */

import { byDuePriority } from "./due-soon";

export type TimeOfDay = "any" | "morning" | "afternoon" | "evening";

export type SchedulerSettings = {
  /** Minutes after midnight the planning day starts and ends. */
  dayStart: number;
  dayEnd: number;
  /** At most this many minutes of auto-placed quests on one day. */
  maxPerDay: number;
  /** Breathing room kept around everything, in minutes. */
  buffer: number;
  /** How many days ahead to look. */
  horizon: number;
  /** Leave Saturdays and Sundays free. */
  skipWeekends: boolean;
  /** Each quest's preferred time of day (missing = any). */
  prefs: Record<string, TimeOfDay>;
  /** Calendars whose events don't block time ("just so you know"). Unset = the ones you can't edit. */
  fyi?: string[];
  /** Meal time kept free: an hour that floats inside each range (never booked, just never crowded out). */
  meals?: Record<string, Partial<Meal>>;
  /** Days ("YYYY-MM-DD") that also keep breakfast free, when breakfast is off by default. */
  breakfastDays?: string[];
  /** One day's changes to its non-negotiables (meals by key, timed habits as "h:<id>"): kept at a time, or left out that day. */
  essentialDays?: Record<string, Record<string, DayHold>>;
};

/** A non-negotiable on one day: kept at `at` (minutes after midnight, for `minutes`), or `off` for that day. */
/** `gid` (HQ-4A): the Google event a confirmed hold was written to on his main calendar; later moves update it. */
export type DayHold = { at?: number; minutes?: number; off?: boolean; gid?: string };

/** Daily essentials kept free: meals, the wind-down, the after-dinner tidy. */
export type MealKey = "breakfast" | "lunch" | "dinner" | "winddown" | "tidy";
/** `ideal` (minutes after midnight): where it would best go; the hold leans toward it. */
export type Meal = { on: boolean; from: number; to: number; minutes: number; ideal?: number; /** FL-2A (owner, Nov 27): the best range inside from–to (minutes after midnight), green on the bar; the hold tries it first, then the nearest free time in the whole range (FL-3A). */ bestFrom?: number; bestTo?: number; /** Your own name and emoji (owner, Nov 14: "Wind-down" → "End of day routine"). */ name?: string; icon?: string; /** One you added yourself and then removed. */ gone?: boolean };
export type Meals = Record<MealKey, Meal>;
export const MEAL_DEFAULTS: Meals = {
  breakfast: { on: true, from: 7 * 60, to: 10 * 60, minutes: 30, ideal: 8 * 60 },
  lunch: { on: true, from: 11 * 60, to: 15 * 60, minutes: 60, ideal: 12 * 60 },
  winddown: { on: true, from: 14 * 60 + 30, to: 18 * 60, minutes: 25, ideal: 16 * 60 },
  dinner: { on: true, from: 17 * 60, to: 20 * 60, minutes: 60, ideal: 18 * 60 },
  tidy: { on: true, from: 18 * 60, to: 22 * 60, minutes: 30, ideal: 19 * 60 + 30 },
};
export const MEAL_NAMES: Record<MealKey, string> = { breakfast: "Breakfast", lunch: "Lunch", winddown: "Wind-down", dinner: "Dinner", tidy: "Clean up & breakfast prep" };
export const MEAL_ICONS: Record<MealKey, string> = { breakfast: "🍳", lunch: "🍽", winddown: "🕯", dinner: "🍲", tidy: "🧽" };

/** A daily event as it stands: the built-in ones (with your name, icon and times) and the ones you added ("e:<id>"). */
export type DailyEvent = Meal & { key: string; name: string; icon: string; own: boolean };
/** Every daily event, the built-in ones first (switched off ones too; removed ones of your own left out). */
export function dailyEvents(s: Partial<SchedulerSettings> | null | undefined): DailyEvent[] {
  const saved = (s?.meals ?? {}) as Record<string, Partial<Meal> | undefined>;
  const built = (Object.keys(MEAL_DEFAULTS) as MealKey[]).map((key) => {
    const m = { ...MEAL_DEFAULTS[key], ...(saved[key] ?? {}) };
    return { ...m, key, name: m.name?.trim() || MEAL_NAMES[key], icon: m.icon?.trim() || MEAL_ICONS[key], own: false };
  });
  const own = Object.entries(saved)
    .filter(([key, m]) => key.startsWith("e:") && m && !m.gone)
    .map(([key, m]) => {
      const x = { on: true, from: 9 * 60, to: 10 * 60, minutes: 30, ...m } as Meal;
      return { ...x, key, name: x.name?.trim() || "Daily event", icon: x.icon?.trim() || "✦", own: true };
    })
    .sort((a, b) => a.from - b.from);
  return [...built, ...own];
}
const pad2 = (n: number) => String(n).padStart(2, "0");
export const localDayKey = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/** The meals kept free on a day: each one's range on that day, in ms. */
export function mealsOn(day: Date, s: SchedulerSettings): { key: string; name: string; icon: string; from: number; to: number; minutes: number; ideal: number | null; best?: { from: number; to: number }; kept?: boolean }[] {
  const k = localDayKey(day);
  const today = s.essentialDays?.[k] ?? {};
  return dailyEvents(s)
    .filter((m) => (m.on || (m.key === "breakfast" && (s.breakfastDays ?? []).includes(k))) && !today[m.key]?.off)
    .map((m) => {
      const { key, name, icon } = m;
      const o = today[key];
      const minutes = Math.max(15, o?.minutes ?? m.minutes);
      // Kept by hand at a time that day: it holds exactly there.
      if (o?.at != null) {
        const from = at(day, o.at).getTime();
        return { key, name, icon, from, to: from + minutes * 60_000, minutes, ideal: from, kept: true };
      }
      const best = bestRange(m);
      return {
        key,
        name,
        icon,
        from: at(day, m.from).getTime(),
        to: at(day, m.to).getTime(),
        minutes,
        ideal: best ? at(day, best.from).getTime() : m.ideal != null ? at(day, m.ideal).getTime() : null,
        ...(best ? { best: { from: at(day, best.from).getTime(), to: at(day, best.to).getTime() } } : {}),
      };
    });
}

/** A daily event's best range (minutes after midnight), when it has a whole one inside its can-be-done range. */
export function bestRange(m: Pick<Meal, "from" | "to" | "bestFrom" | "bestTo">): { from: number; to: number } | null {
  if (m.bestFrom == null || m.bestTo == null) return null;
  const from = Math.max(m.from, m.bestFrom);
  const to = Math.min(m.to, m.bestTo);
  return to - from >= 15 ? { from, to } : null;
}

/**
 * Where a hold would sit, or null when crowded out. With a best range (FL-2A/3A): the earliest free stretch
 * inside it, else the free stretch in the whole range nearest to it. Without one: the free stretch closest to
 * its ideal time (or the first one).
 */
export function holdAt(from: number, to: number, minutes: number, busy: Busy[], ideal: number | null, best?: { from: number; to: number } | null): number | null {
  const need = minutes * 60_000;
  if (best) {
    // How far a start lies from the best range: 0 when the whole hold fits inside it.
    const gap = (a: number) => (a < best.from ? best.from - a : a + need > best.to ? a + need - best.to : 0);
    let pick: number | null = null;
    for (let a = from; a + need <= to; a += STEP * 60_000) {
      if (busy.some((b) => b.start < a + need && b.end > a)) continue;
      if (pick === null || gap(a) < gap(pick)) pick = a;
    }
    return pick;
  }
  if (ideal === null) return freeStretch(from, to, minutes, busy);
  let pick: number | null = null;
  for (let a = from; a + need <= to; a += STEP * 60_000) {
    if (busy.some((b) => b.start < a + need && b.end > a)) continue;
    if (pick === null || Math.abs(a - ideal) < Math.abs(pick - ideal)) pick = a;
  }
  return pick;
}

/** The first free stretch of `minutes` inside [from, to], or null when the range is crowded out. */
export function freeStretch(from: number, to: number, minutes: number, busy: Busy[]): number | null {
  const need = minutes * 60_000;
  const inside = busy.filter((b) => b.start < to && b.end > from).sort((a, b) => a.start - b.start);
  let cursor = from;
  for (const b of inside) {
    if (b.start - cursor >= need) return cursor;
    cursor = Math.max(cursor, b.end);
  }
  return to - cursor >= need ? cursor : null;
}

export const SCHEDULER_DEFAULTS: SchedulerSettings = {
  dayStart: 9 * 60,
  dayEnd: 21 * 60,
  maxPerDay: 180,
  buffer: 10,
  horizon: 14,
  skipWeekends: false,
  prefs: {},
};

export type PlanItem = {
  id: string;
  title: string;
  minutes: number | null;
  /** Plan it by then (from "Plan it within…"): a soft deadline. */
  planBy?: string | null;
  /** 0–5: how much it takes out of you (hard quests go early in the day). */
  effort?: number | null;
  dueAt?: string | null;
  /** Its own time range, minutes after midnight (owner, Nov 16: "the time range can be something any item can have"):
   * either end alone works ("sometime before 2 PM"). It replaces the time-of-day preference. */
  from?: number | null;
  to?: number | null;
  /** Rock, pebble or sand (owner, Dec 6): rocks are booked first, pebbles second, sand around everything else. None = with the pebbles. */
  tier?: "rock" | "pebble" | "sand" | null;
};

export type Busy = { start: number; end: number; cal?: string };

export type Placement = {
  id: string;
  title: string;
  start: Date;
  end: Date;
  /** Couldn't fit before its due date, so it's the first time after. */
  late?: boolean;
  /** Longer than one sitting: this is its first session. */
  split?: boolean;
};

export type PlanResult = { placed: Placement[]; unplaced: { id: string; title: string; why: string }[] };

/** Times a quest shouldn't go ("Another time"), by quest id. */
export type Avoid = Record<string, Busy[]>;

const STEP = 15;
const MAX_SITTING = 180;

function windowFor(pref: TimeOfDay, s: SchedulerSettings): [number, number] {
  const noon = 12 * 60;
  const five = 17 * 60;
  if (pref === "morning") return [s.dayStart, Math.max(s.dayStart + 60, Math.min(noon, s.dayEnd))];
  if (pref === "afternoon") return [Math.max(s.dayStart, noon), Math.min(s.dayEnd, five)];
  if (pref === "evening") return [Math.max(s.dayStart, five), s.dayEnd];
  return [s.dayStart, s.dayEnd];
}

/** An item's own range as [from, to] minutes: a missing end falls back to the day's hours, widened so it still has room. */
function itemWindow(item: Pick<PlanItem, "from" | "to">, minutes: number, w0: number, w1: number): [number, number] {
  const to = item.to ?? Math.max(w1, (item.from ?? 0) + minutes);
  const from = item.from ?? Math.min(w0, Math.max(0, to - minutes - 120));
  return [Math.max(0, from), Math.min(24 * 60, to)];
}

/** "before 2 PM", "after 9 AM", "between 9 AM and 2 PM" from minutes after midnight. */
export function rangeWords(from?: number | null, to?: number | null) {
  if (from != null && to != null) return `between ${clockOf(from)} and ${clockOf(to)}`;
  if (to != null) return `before ${clockOf(to)}`;
  if (from != null) return `after ${clockOf(from)}`;
  return "any time";
}

/** "14:30" to minutes after midnight, or null. */
export function minutesOf(hhmm?: string | null): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm ?? "");
  return m ? Math.min(24 * 60, Number(m[1]) * 60 + Number(m[2])) : null;
}

const at = (day: Date, minutes: number) => {
  const d = new Date(day);
  d.setHours(0, 0, 0, 0);
  d.setMinutes(minutes);
  return d;
};

/**
 * Place each item into the first free stretch that suits it.
 * `now` is when planning starts; nothing lands in the past.
 */
export function planSchedule(items: PlanItem[], busyIn: Busy[], settings: SchedulerSettings, now = new Date(), avoid: Avoid = {}): PlanResult {
  const s = { ...SCHEDULER_DEFAULTS, ...settings };
  // Look far enough ahead to reach the latest "plan it by".
  const furthest = Math.max(0, ...items.map((i) => (i.planBy ? Math.ceil((Date.parse(i.planBy) - now.getTime()) / 86_400_000) : 0)));
  s.horizon = Math.min(62, Math.max(s.horizon, furthest + 1));
  const busy: Busy[] = busyIn.map((b) => ({ start: b.start - s.buffer * 60_000, end: b.end + s.buffer * 60_000 }));
  const used = new Map<string, number>(); // day key -> minutes placed
  const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const earliest = Math.ceil((now.getTime() + 15 * 60_000) / (STEP * 60_000)) * STEP * 60_000;
  const free = (a: number, b: number) => !busy.some((x) => x.start < b && x.end > a);

  const placed: Placement[] = [];
  const unplaced: PlanResult["unplaced"] = [];

  // Deadlines first (due next first, past due after), then the rest in the list's order.
  const horizonEnd = now.getTime() + s.horizon * 86_400_000;
  const byDue = byDuePriority(now.getTime());
  const deadline = (i: PlanItem) => {
    const d = [i.dueAt, i.planBy].filter(Boolean).map((x) => Date.parse(x!)).filter(Number.isFinite);
    return d.length ? new Date(Math.min(...d)).toISOString() : null;
  };
  const dueSoon = (i: PlanItem) => {
    const d = deadline(i);
    return d ? new Date(d).getTime() <= horizonEnd : false;
  };
  // Rocks first, pebbles (and anything unsorted) second, sand last (owner, Dec 6: "big rocks (schedule first…), pebbles (… schedule second), and sand (… schedule around everything else)").
  // Inside each, deadlines first as before.
  const rank = (i: PlanItem) => (i.tier === "rock" ? 0 : i.tier === "sand" ? 2 : 1);
  const inOrder = (group: PlanItem[]) => [...group.filter(dueSoon).sort((a, b) => byDue({ due_at: deadline(a) }, { due_at: deadline(b) })), ...group.filter((i) => !dueSoon(i))];
  const ordered = [0, 1, 2].flatMap((r) => inOrder(items.filter((i) => rank(i) === r)));
  // A quest may not crowd out a meal: each meal's range keeps a free stretch.
  const mealsFine = (a: number, b: number) => {
    const day = new Date(a);
    const trial = [...busy, { start: a, end: b }];
    return mealsOn(day, s).every((m) => m.to <= a || m.from >= b || freeStretch(m.from, m.to, m.minutes, trial) !== null);
  };

  for (const item of ordered) {
    const want = Math.max(STEP, Math.ceil((item.minutes ?? 30) / STEP) * STEP);
    const minutes = Math.min(want, MAX_SITTING);
    const ranged = item.from != null || item.to != null;
    const pref = ranged ? "any" : (s.prefs[item.id] ?? "any");
    // Hard quests, with no preference, look in the morning first.
    const tries: TimeOfDay[] = !ranged && pref === "any" && (item.effort ?? 0) >= 4 ? ["morning", "any"] : [pref];
    const dl = deadline(item);
    const due = dl ? new Date(dl).getTime() : null;
    const notHere = avoid[item.id] ?? [];

    const search = (beforeDue: boolean, capped = true): Placement | null => {
      for (const p of tries) {
        let [w0, w1] = windowFor(p, s);
        // Its own range wins over the day's usual hours ("before 8 AM" still gets room before the day starts).
        if (ranged) [w0, w1] = itemWindow(item, minutes, w0, w1);
        for (let d = 0; d < s.horizon; d++) {
          const day = new Date(now);
          day.setDate(day.getDate() + d);
          const dow = day.getDay();
          if (s.skipWeekends && (dow === 0 || dow === 6)) continue;
          const k = dayKey(day);
          if (capped && (used.get(k) ?? 0) + minutes > s.maxPerDay) continue;
          for (let m = w0; m + minutes <= w1; m += STEP) {
            const a = at(day, m).getTime();
            const b = a + minutes * 60_000;
            if (a < earliest) continue;
            if (beforeDue && due !== null && b > due) return null;
            if (!free(a, b) || !mealsFine(a, b) || notHere.some((x) => x.start < b && x.end > a)) continue;
            return { id: item.id, title: item.title, start: new Date(a), end: new Date(b), split: want > MAX_SITTING || undefined };
          }
        }
      }
      return null;
    };

    let spot = search(true);
    // Meeting a deadline beats the daily limit.
    if (!spot && due !== null) spot = search(true, false);
    if (!spot && due !== null) {
      spot = search(false);
      if (spot) spot.late = true;
    }
    if (!spot) {
      unplaced.push({ id: item.id, title: item.title, why: ranged ? (s.horizon === 1 ? `No room ${rangeWords(item.from, item.to)} that day` : `No room ${rangeWords(item.from, item.to)} in the next ${s.horizon} days`) : s.horizon === 1 ? (pref === "any" ? "No room left that day" : `No free ${pref} that day`) : pref === "any" ? `No free time in the next ${s.horizon} days` : `No free ${pref} in the next ${s.horizon} days` });
      continue;
    }
    placed.push(spot);
    busy.push({ start: spot.start.getTime() - s.buffer * 60_000, end: spot.end.getTime() + s.buffer * 60_000 });
    const k = dayKey(spot.start);
    used.set(k, (used.get(k) ?? 0) + minutes);
  }
  return { placed, unplaced };
}

/** "9 AM", "9:30 PM" from minutes after midnight. */
export function clockOf(minutes: number) {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
}
