"use client";

import { useEffect, useSyncExternalStore } from "react";
import { packingListsAction } from "@/app/actions";
import { normalizePacking, type PackingList } from "@/lib/inventory";
import { isOffline, offlineOwner, pendingFor, saveOrQueue } from "@/lib/offline";
import { clearTicksOf, restoreTicksOf } from "@/lib/prep-clear";

/**
 * The packing lists as the quest and habit cards, editors and Engage screen see them (owner, Nov 28: prep lists).
 * One copy in memory for the whole app, loaded the first time anything asks, saved in the background when a tick or a
 * link changes. The Packing window keeps its own copy while it is open and hands its changes to this one
 * (`setPrepLists(lists, false)`), so a tick on a card and an edit in the window don't overwrite each other.
 */
let lists: PackingList[] | null = null;
let state: "idle" | "loading" | "ready" = "idle";
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
let timer: ReturnType<typeof setTimeout> | undefined;
let pending: PackingList[] | null = null;
let listening = false;

const keptKey = () => `offline-packing:${offlineOwner() ?? ""}`;
function keepLocal(v: PackingList[]) {
  try {
    window.localStorage.setItem(keptKey(), JSON.stringify(v));
  } catch {
    /* storage unavailable */
  }
}
function readLocal(): PackingList[] | null {
  try {
    const raw = window.localStorage.getItem(keptKey());
    return raw ? normalizePacking(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** Load them once (a failed load is tried again the next time something asks; nothing is saved from a failed load). */
export function ensurePrepLoaded() {
  if (state !== "idle" || typeof window === "undefined") return;
  state = "loading";
  if (!listening) {
    listening = true;
    window.addEventListener("pagehide", () => void flushPrepSave());
  }
  const local = () => pendingFor<PackingList[]>("packing") ?? readLocal();
  const ready = (v: PackingList[]) => {
    lists = normalizePacking(v);
    state = "ready";
    emit();
  };
  if (isOffline()) {
    const l = local();
    if (l) ready(l);
    else state = "idle";
    return;
  }
  packingListsAction().then(
    (server) => ready(pendingFor<PackingList[]>("packing") ?? server),
    () => {
      const l = local();
      if (l) ready(l);
      else state = "idle";
    }
  );
}

export const getPrepLists = () => lists;
export const subscribePrepLists = (cb: () => void) => {
  subs.add(cb);
  return () => void subs.delete(cb);
};

/** Every quest or habit card's way in: null until the lists are here. */
export function usePrepLists(): PackingList[] | null {
  useEffect(() => ensurePrepLoaded(), []);
  return useSyncExternalStore(subscribePrepLists, getPrepLists, () => null);
}

/** Replace the lists. `save: false` when the caller (the Packing window) saves them itself. */
export function setPrepLists(next: PackingList[], save = true) {
  lists = next;
  state = "ready";
  keepLocal(next);
  emit();
  if (save) {
    pending = next;
    clearTimeout(timer);
    timer = setTimeout(() => void flushPrepSave(), 500);
  }
}

/** Send what's waiting now (the Packing window does this before it loads, so it opens on the latest). */
export function flushPrepSave(): Promise<void> {
  clearTimeout(timer);
  const next = pending;
  pending = null;
  if (!next) return Promise.resolve();
  return saveOrQueue("savePacking", next, "packing").then(
    () => undefined,
    () => undefined
  );
}

/** A quest or habit was completed: its ticks clear (kept aside, so Undo can put them back). */
export async function clearPrepTicks(kind: "quest" | "habit", id: string) {
  ensurePrepLoaded();
  // Cards might ask before the lists arrive: wait for them (a few seconds at most).
  const ok = await whenLoaded();
  if (ok && lists) {
    const next = clearTicksOf(lists, kind, id);
    if (next) setPrepLists(next);
  }
}

/** Undo on a completion: the ticks come back. */
export async function restorePrepTicks(kind: "quest" | "habit", id: string) {
  ensurePrepLoaded();
  const ok = await whenLoaded();
  if (ok && lists) {
    const next = restoreTicksOf(lists, kind, id);
    if (next) setPrepLists(next);
  }
}

function whenLoaded(): Promise<boolean> {
  if (state === "ready") return Promise.resolve(true);
  if (state === "idle") return Promise.resolve(false);
  return new Promise((res) => {
    const t = setTimeout(() => (off(), res(false)), 8000);
    const off = subscribePrepLists(() => {
      if (state === "ready") {
        clearTimeout(t);
        off();
        res(true);
      }
    });
  });
}
