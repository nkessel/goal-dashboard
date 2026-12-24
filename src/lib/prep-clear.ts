import type { PackingList } from "@/lib/inventory";
import { findPrep, setPrepTicks, type PrepKind } from "@/lib/prep-lists";

/**
 * Completing a quest or habit clears its prep-list ticks (owner, Nov 28: PL-5A), so the list is ready again next time.
 * The cleared ticks are kept aside for the rest of the day (this tab's storage, and memory when storage is blocked) so Undo on the
 * completion screen can put them back. Unticking a habit (its own undo) restores them the same way.
 */
const KEY = "prep-cleared";
type Stash = Record<string, { ticks: string[]; at: number }>;
let memory: Stash = {};

function read(): Stash {
  try {
    const raw = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Stash | null;
    if (raw && typeof raw === "object") return raw;
  } catch {
    /* storage unavailable */
  }
  return memory;
}
function write(s: Stash) {
  memory = s;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable */
  }
}

/** The lists with this link's ticks cleared and kept aside; null when there was nothing ticked. */
export function clearTicksOf(lists: PackingList[], kind: PrepKind, id: string): PackingList[] | null {
  const hit = findPrep(lists, kind, id);
  if (!hit || !hit.link.ticks.length) return null;
  write({ ...read(), [`${kind}:${id}`]: { ticks: hit.link.ticks, at: Date.now() } });
  return setPrepTicks(lists, kind, id, []);
}

/** The lists with the ticks cleared at the last completion put back; null when none were kept. */
export function restoreTicksOf(lists: PackingList[], kind: PrepKind, id: string): PackingList[] | null {
  const all = read();
  const key = `${kind}:${id}`;
  const kept = all[key];
  if (!kept) return null;
  const { [key]: _gone, ...rest } = all;
  void _gone;
  write(rest);
  const hit = findPrep(lists, kind, id);
  if (!hit || new Date(kept.at).toDateString() !== new Date().toDateString()) return null;
  const have = new Set(itemIds(hit.list));
  return setPrepTicks(lists, kind, id, [...new Set([...hit.link.ticks, ...kept.ticks])].filter((t) => have.has(t)));
}

const itemIds = (l: PackingList) => l.sections.flatMap((s) => s.items.map((i) => i.id));
