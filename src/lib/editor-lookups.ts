"use client";

import { editorLookupsAction } from "@/app/actions";

type Lookups = Awaited<ReturnType<typeof editorLookupsAction>>;

/**
 * The quest editor's board list, known tags and templates, kept between opens so the editor draws them at
 * once (no "Category" turning into the board's name a moment later), then refreshed in the background.
 * Opening the + sheet starts the load, so a new quest's editor usually has it before it opens (Dec 24).
 */
let last: { at: number; value: Lookups } | null = null;
let inflight: Promise<Lookups> | null = null;

/** What the last load returned, or null before the first one. */
export function cachedEditorLookups(): Lookups | null {
  return last?.value ?? null;
}

/** Loads them (a load from the last few seconds is reused, and loads in flight are shared). */
export function loadEditorLookups(): Promise<Lookups> {
  if (last && Date.now() - last.at < 5000) return Promise.resolve(last.value);
  inflight ??= editorLookupsAction()
    .then((value) => {
      last = { at: Date.now(), value };
      return value;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Keeps the cached board list in step after the editor adds a board. */
export function rememberEditorBoards(boards: Lookups["boards"]) {
  if (last) last = { ...last, value: { ...last.value, boards } };
}
