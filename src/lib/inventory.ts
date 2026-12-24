/** The backpack: a utility pocket on top and a main pocket below, one item per slot. */

export type PocketKey = "top" | "main";
export type ItemStatus = "full" | "low" | "empty";

export type InventoryItem = {
  id: string;
  name: string;
  pocket: PocketKey;
  slot: number;
  icon: string | null;
  status: ItemStatus;
  note?: string | null;
  /** When it last ran out / was refilled (ISO). */
  emptiedAt?: string | null;
  refilledAt?: string | null;
};

/** The bring-from-home list in the backpack's side drawer: things to pack, ticked off as they go in. */
export type BringItem = { id: string; name: string; done: boolean };
export type BringList = { place: string; items: BringItem[] };
/**
 * Packing lists (owner, Nov 6), opened from the backpack's ☰ menu in a floating window: named
 * lists (a weekend away, the gym…), each with sections (Suitcase, Backpack…; the first may be
 * unnamed), each item with its own sub-checklist.
 */
export type PackItem = { id: string; name: string; done: boolean; subs: BringItem[]; /** How many (shown as ×N when more than one). */ qty?: number; /** A short note (which charger, whose…). */ note?: string };
export type PackSection = { id: string; name: string; items: PackItem[] };
/**
 * A prep list is a packing list tied to a quest or a habit (owner, Nov 28: "walking with Chester, I want to have my water
 * ready"). The tie lives in the list, so no table changes: `ticks` are the item ids ticked for that quest or habit (each
 * link ticks on its own, so one list can serve several), and `name` is the quest's or habit's title for display.
 */
export type PackLink = { kind: "quest" | "habit"; id: string; ticks: string[]; name?: string };
export type PackingList = { id: string; name: string; sections: PackSection[]; links?: PackLink[] };

export type Inventory = { slots: Record<PocketKey, number>; items: InventoryItem[]; bring: BringList; packing: PackingList[] };

export const POCKETS: { key: PocketKey; label: string; hint: string }[] = [
  { key: "top", label: "Utility pocket", hint: "The little pocket on top" },
  { key: "main", label: "Main pocket", hint: "The big pocket below" },
];

export const EMPTY_INVENTORY: Inventory = { slots: { top: 4, main: 8 }, items: [], bring: { place: "", items: [] }, packing: [] };

function normalizeItems(raw: unknown): BringItem[] {
  return (Array.isArray(raw) ? raw : [])
    .filter((i): i is BringItem => !!i && typeof i.id === "string" && typeof i.name === "string" && !!i.name.trim())
    .map((i) => ({ id: i.id.slice(0, 40), name: i.name.replace(/\s+/g, " ").trim().slice(0, 80), done: i.done === true }))
    .slice(0, 60);
}

function normalizeBring(raw: unknown): BringList {
  const r = (raw ?? {}) as Partial<BringList>;
  return { place: typeof r.place === "string" ? r.place.replace(/\s+/g, " ").trim().slice(0, 40) : "", items: normalizeItems(r.items) };
}

const clip = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
const idOf = (v: unknown, fallback: string) => (typeof v === "string" && v ? v.slice(0, 40) : fallback);

function normalizePackItems(raw: unknown): PackItem[] {
  return (Array.isArray(raw) ? raw : [])
    .filter((i) => !!i && typeof i === "object" && clip((i as PackItem).name, 80))
    .map((i: PackItem, k) => {
      const qty = Math.max(1, Math.min(99, Math.round(Number(i.qty) || 1)));
      const note = typeof i.note === "string" ? i.note.replace(/\s+/g, " ").trim().slice(0, 120) : "";
      return { id: idOf(i.id, `pi${k}`), name: clip(i.name, 80), done: i.done === true, subs: normalizeItems(i.subs).slice(0, 30), ...(qty > 1 ? { qty } : {}), ...(note ? { note } : {}) };
    })
    .slice(0, 80);
}

/** A list's links to quests and habits: a quest or habit has one list at most; ticks only name items the list still has. */
function normalizeLinks(raw: unknown, itemIds: Set<string>, taken: Set<string>): PackLink[] {
  const out: PackLink[] = [];
  for (const x of Array.isArray(raw) ? raw : []) {
    const r = x as Partial<PackLink> | null;
    if (!r || (r.kind !== "quest" && r.kind !== "habit") || typeof r.id !== "string" || !r.id) continue;
    const key = `${r.kind}:${r.id}`;
    if (taken.has(key)) continue;
    taken.add(key);
    const ticks = [...new Set((Array.isArray(r.ticks) ? r.ticks : []).filter((t): t is string => typeof t === "string" && itemIds.has(t)))].slice(0, 80);
    const name = clip(r.name, 60);
    out.push({ kind: r.kind, id: r.id.slice(0, 60), ticks, ...(name ? { name } : {}) });
    if (out.length >= 40) break;
  }
  return out;
}

export function normalizePacking(raw: unknown): PackingList[] {
  const seen = new Set<string>();
  const taken = new Set<string>();
  return (Array.isArray(raw) ? raw : [])
    .filter((l): l is PackingList & { items?: unknown } => !!l && typeof l.id === "string" && !seen.has(l.id) && !!seen.add(l.id))
    .map((l) => {
      // Lists made before sections (Nov 6 morning) kept a flat `items`: they become one unnamed section.
      const rawSections = (Array.isArray(l.sections) ? l.sections : [{ id: `${l.id}-s`, name: "", items: (l as { items?: unknown }).items }]) as PackSection[];
      const sections = rawSections
        .filter((s) => !!s && typeof s === "object")
        .map((s: PackSection, k) => ({ id: idOf(s.id, `${l.id}-s${k}`), name: clip(s.name, 40), items: normalizePackItems(s.items) }))
        .slice(0, 20);
      const links = normalizeLinks((l as { links?: unknown }).links, new Set(sections.flatMap((s) => s.items.map((i) => i.id))), taken);
      return { id: l.id.slice(0, 40), name: clip(l.name, 40) || "Packing list", sections: sections.length ? sections : [{ id: `${l.id}-s`, name: "", items: [] }], ...(links.length ? { links } : {}) };
    })
    .slice(0, 30);
}

export function normalizeInventory(raw: unknown): Inventory {
  const r = (raw ?? {}) as Partial<Inventory>;
  const slots = { top: Math.max(1, Math.min(16, Math.round(Number(r.slots?.top) || 4))), main: Math.max(1, Math.min(32, Math.round(Number(r.slots?.main) || 8))) };
  const items = (Array.isArray(r.items) ? r.items : [])
    .filter((i): i is InventoryItem => !!i && typeof i.id === "string" && typeof i.name === "string")
    .map((i) => ({
      id: i.id.slice(0, 40),
      name: i.name.replace(/\s+/g, " ").trim().slice(0, 48) || "Item",
      pocket: (i.pocket === "main" ? "main" : "top") as PocketKey,
      slot: Math.max(0, Math.floor(Number(i.slot) || 0)),
      icon: typeof i.icon === "string" && /^https?:\/\/|^\//.test(i.icon) ? i.icon : null,
      status: (["full", "low", "empty"].includes(i.status) ? i.status : "full") as ItemStatus,
      note: typeof i.note === "string" ? i.note.slice(0, 200) : null,
      emptiedAt: typeof i.emptiedAt === "string" ? i.emptiedAt : null,
      refilledAt: typeof i.refilledAt === "string" ? i.refilledAt : null,
    }))
    .slice(0, 48);
  for (const i of items) if (i.slot >= slots[i.pocket]) slots[i.pocket] = Math.min(32, i.slot + 1);
  return { slots, items, bring: normalizeBring(r.bring), packing: normalizePacking(r.packing) };
}

export const needsRefill = (inv: Inventory) => inv.items.filter((i) => i.status === "empty");

/** The owner's first bring-from-home list (asked for Oct 30), shown until their list has been saved once. */
const OWNER_BRING_SEED: BringList = { place: "Natick", items: [{ id: "bseed1", name: "Coconut milk", done: false }, { id: "bseed2", name: "Energy tinctures", done: false }] };

export function withOwnerBringSeed(inv: Inventory, raw: unknown, isOwner: boolean): Inventory {
  const saved = !!raw && typeof raw === "object" && "bring" in raw;
  return isOwner && !saved ? { ...inv, bring: OWNER_BRING_SEED } : inv;
}
