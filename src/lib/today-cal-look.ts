"use client";

import { useSyncExternalStore } from "react";

/** Today's calendar (the panel on Today): what its view settings choose. Kept in this browser. */
export type TodayCalLook = { timeNow: boolean };
const KEY = "today-cal-look";
const DEFAULT: TodayCalLook = { timeNow: true };
const listeners = new Set<() => void>();
let cache: { raw: string | null; value: TodayCalLook } | null = null;

function read(): TodayCalLook {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    /* storage unavailable */
  }
  if (cache && cache.raw === raw) return cache.value;
  let value = DEFAULT;
  try {
    const o = raw ? (JSON.parse(raw) as Partial<TodayCalLook>) : {};
    value = { timeNow: typeof o.timeNow === "boolean" ? o.timeNow : DEFAULT.timeNow };
  } catch {
    /* keep the default */
  }
  cache = { raw, value };
  return value;
}

export function setTodayCalLook(patch: Partial<TodayCalLook>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), ...patch }));
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l());
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};

export function useTodayCalLook(): TodayCalLook {
  return useSyncExternalStore(subscribe, read, () => DEFAULT);
}
