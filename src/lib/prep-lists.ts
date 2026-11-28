import type { PackItem, PackLink, PackingList } from "@/lib/inventory";

/**
 * Prep lists (owner, Nov 28): a packing list tied to a quest or a habit. These are the plain functions that
 * read and change those ties; each takes the packing lists and returns new ones (nothing here saves).
 * The ticks live in the link, so one list can serve several quests and habits, each ticking on its own.
 */
export type PrepKind = PackLink["kind"];

const newId = () => `b${crypto.randomUUID().slice(0, 8)}`;
const same = (k: PackLink, kind: PrepKind, id: string) => k.kind === kind && k.id === id;

export const itemsOf = (l: PackingList): PackItem[] => l.sections.flatMap((s) => s.items);

/** The list a quest or habit has, with its link. */
export function findPrep(lists: PackingList[] | null, kind: PrepKind, id: string): { list: PackingList; link: PackLink } | null {
  for (const list of lists ?? []) {
    const link = list.links?.find((k) => same(k, kind, id));
    if (link) return { list, link };
  }
  return null;
}

/** How many things on the list aren't ticked for this link. */
export const prepLeft = (list: PackingList, link: PackLink) => itemsOf(list).filter((i) => !link.ticks.includes(i.id)).length;

function setLinks(l: PackingList, links: PackLink[]): PackingList {
  const { links: _old, ...rest } = l;
  void _old;
  return links.length ? { ...rest, links } : rest;
}

/** Change one link (and nothing else). */
function mapLink(lists: PackingList[], kind: PrepKind, id: string, f: (k: PackLink, l: PackingList) => PackLink): PackingList[] {
  return lists.map((l) => (l.links?.some((k) => same(k, kind, id)) ? setLinks(l, l.links.map((k) => (same(k, kind, id) ? f(k, l) : k))) : l));
}

/** Tie a quest or habit to a list. It has one list at most, so any other tie it had is dropped. */
export function linkPrep(lists: PackingList[], listId: string, kind: PrepKind, id: string, name?: string): PackingList[] {
  return lists.map((l) => {
    const rest = (l.links ?? []).filter((k) => !same(k, kind, id));
    if (l.id !== listId) return rest.length === (l.links ?? []).length ? l : setLinks(l, rest);
    return setLinks(l, [...rest, { kind, id, ticks: [], ...(name ? { name: name.slice(0, 60) } : {}) }]);
  });
}

export function unlinkPrep(lists: PackingList[], kind: PrepKind, id: string): PackingList[] {
  return lists.map((l) => (l.links?.some((k) => same(k, kind, id)) ? setLinks(l, l.links.filter((k) => !same(k, kind, id))) : l));
}

/** The title shown for a link ("Linked to Chester Care") follows the quest's or habit's own name. */
export function renamePrepLink(lists: PackingList[], kind: PrepKind, id: string, name: string): PackingList[] {
  return mapLink(lists, kind, id, (k) => ({ ...k, name: name.slice(0, 60) }));
}

export function setPrepTick(lists: PackingList[], kind: PrepKind, id: string, itemId: string, on: boolean): PackingList[] {
  return mapLink(lists, kind, id, (k) => ({ ...k, ticks: on ? (k.ticks.includes(itemId) ? k.ticks : [...k.ticks, itemId]) : k.ticks.filter((t) => t !== itemId) }));
}

export function setPrepTicks(lists: PackingList[], kind: PrepKind, id: string, ticks: string[]): PackingList[] {
  return mapLink(lists, kind, id, (k) => ({ ...k, ticks }));
}

/** New things added to the list's first section (what "+ Add item" on a card does). */
export function addPrepItems(lists: PackingList[], listId: string, names: string[]): PackingList[] {
  return lists.map((l) => {
    if (l.id !== listId || !l.sections.length) return l;
    const [first, ...others] = l.sections;
    return { ...l, sections: [{ ...first, items: [...first.items, ...names.map((name): PackItem => ({ id: newId(), name, done: false, subs: [] }))].slice(0, 80) }, ...others] };
  });
}

/**
 * "Make a separate copy for…": the list is copied for one of its quests or habits, and that tie moves to the copy
 * (with its ticks, on the copy's own items). The others stay on the original.
 */
export function separatePrepCopy(lists: PackingList[], listId: string, kind: PrepKind, id: string): { lists: PackingList[]; copyId: string } | null {
  const at = lists.findIndex((l) => l.id === listId);
  const src = lists[at];
  const link = src?.links?.find((k) => same(k, kind, id));
  if (!src || !link) return null;
  const map = new Map<string, string>();
  const copyId = `p${crypto.randomUUID().slice(0, 8)}`;
  const copy: PackingList = {
    id: copyId,
    name: `${src.name} (${link.name ?? "copy"})`.slice(0, 40),
    sections: src.sections.map((s) => ({
      id: `s${crypto.randomUUID().slice(0, 8)}`,
      name: s.name,
      items: s.items.map((i) => {
        const nid = newId();
        map.set(i.id, nid);
        return { ...i, id: nid, done: false, subs: i.subs.map((u) => ({ id: newId(), name: u.name, done: false })) };
      }),
    })),
    links: [{ ...link, ticks: link.ticks.map((t) => map.get(t)).filter((t): t is string => !!t) }],
  };
  const original = setLinks(src, (src.links ?? []).filter((k) => !same(k, kind, id)));
  return { lists: [...lists.slice(0, at), original, copy, ...lists.slice(at + 1)], copyId };
}

/** "Chester Care, Gym": who a list is linked to, for the Packing window's line under its name. */
export const linkedNames = (l: PackingList) => (l.links ?? []).map((k) => k.name || (k.kind === "habit" ? "a habit" : "a quest"));
