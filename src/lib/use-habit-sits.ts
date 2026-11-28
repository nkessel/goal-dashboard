"use client";

import { useSyncExternalStore } from "react";
import type { HabitSitsSeed } from "@/lib/habit-sits";

// Each habit's best sit and today's sits (count, seconds, XP): sent with Today so cards are right from the
// first paint, then kept here as you save and undo sits (kept on the account, `life_wheel.habitSits`).
type State = HabitSitsSeed & { loaded: boolean };
const EMPTY: State = { best: {}, today: {}, loaded: false };
let state: State = EMPTY;
const subs = new Set<() => void>();
const seeds = new WeakMap<object, State>();
function seeded(seed?: HabitSitsSeed | null): State {
  if (!seed) return EMPTY;
  let s = seeds.get(seed);
  if (!s) seeds.set(seed, (s = { best: seed.best, today: seed.today, loaded: true }));
  return s;
}
function current(seed?: HabitSitsSeed | null): State {
  if (seed && !state.loaded) state = seeded(seed);
  return state;
}

export function setHabitSits(next: Partial<HabitSitsSeed>) {
  state = { ...state, ...next, loaded: true };
  subs.forEach((f) => f());
}
export const habitSitsNow = () => state;

export function useHabitSits(seed?: HabitSitsSeed | null) {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => current(seed),
    () => seeded(seed)
  );
}
