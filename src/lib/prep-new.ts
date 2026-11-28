import type { PackingList } from "@/lib/inventory";

/** A new, empty packing list (what "+ New list" makes, in the Packing window and in the editors). */
export function newPrepList(name: string): PackingList {
  return { id: `p${crypto.randomUUID().slice(0, 8)}`, name: name.slice(0, 40), sections: [{ id: `s${crypto.randomUUID().slice(0, 8)}`, name: "", items: [] }] };
}
