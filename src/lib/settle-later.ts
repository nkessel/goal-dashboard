"use client";

import { startTransition } from "react";
import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";

/**
 * Saves behind the screen, settled later (Arch 1A, architecture plan step K).
 * A quiet save (`quiet` on the action, `lib/data/revalidate.ts`) answers without redrawing the screen,
 * because the screen already shows the change. What the server works out from it (today's victories, the
 * XP totals, other tabs) arrives in one refresh once the person pauses: `SETTLE_MS` after the last quiet
 * save has answered and no finger is down, or straight away before they leave for another screen.
 * Several quick ticks make one refresh instead of one each, and no tap waits behind a redraw.
 */
const SETTLE_MS = 1500;
let router: AppRouterInstance | null = null;
let inFlight = 0;
let dirty = false;
let timer = 0;
let lastPointer = 0;

export function registerSettleRouter(r: AppRouterInstance | null) {
  router = r;
}

export function notePointer() {
  lastPointer = performance.now();
}

function schedule() {
  window.clearTimeout(timer);
  if (inFlight > 0 || !dirty) return;
  timer = window.setTimeout(() => {
    // A finger is still busy on the screen: wait for it to rest.
    if (performance.now() - lastPointer < 800) return schedule();
    settleNow();
  }, SETTLE_MS);
}

/** Refresh now if a quiet save is waiting to settle (e.g. before going to another screen). */
export function settleNow() {
  window.clearTimeout(timer);
  if (!dirty || inFlight > 0 || !router) return;
  dirty = false;
  const r = router;
  startTransition(() => r.refresh());
}

/** True while a quiet save hasn't been settled by a refresh yet. */
export function hasUnsettled() {
  return dirty || inFlight > 0;
}

/** Runs a quiet save; the screen is refreshed once the person pauses. */
export async function quietSave<T>(save: () => Promise<T>): Promise<T> {
  inFlight++;
  window.clearTimeout(timer);
  try {
    return await save();
  } finally {
    inFlight--;
    // Failed or not, what's on screen may now differ from the server: settle it.
    dirty = true;
    schedule();
  }
}
