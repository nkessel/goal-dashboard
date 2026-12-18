"use client";

import { useSyncExternalStore } from "react";

/**
 * The family board's screens (owner, Dec 17, on a call): "in the settings for the whole app,
 * you can turn on and off the different screen views... and you can order them however you want."
 * One list in Settings › Family board; the board opens on the top screen that's on. Saved on this device.
 */
export type FamilyScreenKey = "calendar" | "byday" | "week" | "lists" | "meals" | "photos" | "kitchen";
export const FAMILY_SCREENS: { key: FamilyScreenKey; label: string; hint: string; ready: boolean }[] = [
  { key: "calendar", label: "Calendar + to-dos", hint: "The week beside everyone's to-dos", ready: true },
  { key: "byday", label: "To-dos by day", hint: "A column per day", ready: true },
  { key: "week", label: "Week", hint: "The whole week at a glance", ready: true },
  { key: "lists", label: "Shared lists", hint: "Boards you share with each other", ready: true },
  { key: "meals", label: "Meal plan", hint: "Dinners for the week", ready: true },
  { key: "photos", label: "Photos", hint: "A slideshow when the board sits idle", ready: true },
  { key: "kitchen", label: "Kitchen inventory", hint: "What's running low", ready: true },
];
export type FamilyScreens = { order: FamilyScreenKey[]; off: FamilyScreenKey[] };
const DEFAULTS: FamilyScreens = { order: FAMILY_SCREENS.map((s) => s.key), off: ["kitchen"] };
const KEY = "family-screens";
const listeners = new Set<() => void>();
let cached: FamilyScreens | null = null;

function read(): FamilyScreens {
  if (cached) return cached;
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as FamilyScreens | null;
    const known = new Set(FAMILY_SCREENS.map((s) => s.key));
    const order = (saved?.order ?? []).filter((k) => known.has(k));
    for (const s of FAMILY_SCREENS) if (!order.includes(s.key)) order.push(s.key);
    cached = { order, off: (saved?.off ?? DEFAULTS.off).filter((k) => known.has(k)) };
  } catch {
    cached = DEFAULTS;
  }
  return cached;
}
function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
export function saveFamilyScreens(next: FamilyScreens) {
  cached = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l());
}
export function useFamilyScreens(): FamilyScreens {
  return useSyncExternalStore(subscribe, read, () => DEFAULTS);
}
/** The screens the board shows, in your order. */
export function shownScreens(s: FamilyScreens): FamilyScreenKey[] {
  const ready = new Set(FAMILY_SCREENS.filter((x) => x.ready).map((x) => x.key));
  return s.order.filter((k) => ready.has(k) && !s.off.includes(k));
}
