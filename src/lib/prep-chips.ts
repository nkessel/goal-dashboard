"use client";

import { useSyncExternalStore } from "react";

/**
 * "Prep list chips on cards" (owner, Nov 28: PL-8A): on by default, behind the Daily Habits gear and the quest
 * cards' settings. Off hides the chip on Today's cards; the Engage Quest screen's "Get ready" fold still shows.
 * Saved on this device.
 */
const KEY = "prep-chips";
const listeners = new Set<() => void>();
let cached: boolean | null = null;

function read(): boolean {
  if (cached !== null) return cached;
  try {
    cached = window.localStorage.getItem(KEY) !== "off";
  } catch {
    cached = true;
  }
  return cached;
}
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
export function setPrepChips(on: boolean) {
  cached = on;
  try {
    if (on) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, "off");
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l());
}
export const usePrepChips = (): boolean => useSyncExternalStore(subscribe, read, () => true);
