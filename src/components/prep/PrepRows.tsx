"use client";

import type { PackLink, PackingList } from "@/lib/inventory";
import { AddField, Check } from "@/components/settings/PackingLists";
import { addPrepItems, itemsOf, setPrepTick, type PrepKind } from "@/lib/prep-lists";
import { getPrepLists, setPrepLists } from "@/lib/prep-store";

/** Changes go through the shared copy of the lists at the moment of the tap, never a stale one. */
function change(f: (lists: PackingList[]) => PackingList[]) {
  const cur = getPrepLists();
  if (cur) setPrepLists(f(cur));
}

/**
 * A prep list's things for one quest or habit: the Packing window's tick circle on each, "+ Add item" at the end.
 * Ticks belong to this link only (a list shared with another quest ticks separately). Used under a card's chip,
 * in the Engage Quest "Get ready" fold and in the editors.
 */
export function PrepRows({ kind, id, list, link }: { kind: PrepKind; id: string; list: PackingList; link: PackLink }) {
  const items = itemsOf(list);
  return (
    <div className="flex flex-col" style={{ color: "var(--t-ink)" }}>
      {items.length > 0 && (
        <ul className="m-0 list-none p-0">
          {items.map((it) => {
            const on = link.ticks.includes(it.id);
            return (
              <li key={it.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  aria-label={on ? `Unpack ${it.name}` : `Pack ${it.name}`}
                  onClick={() => change((l) => setPrepTick(l, kind, id, it.id, !on))}
                  className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-1 text-left hover:bg-black/[.04]"
                >
                  <Check on={on} />
                  <span className="min-w-0 break-words text-[15px]" style={{ opacity: on ? 0.5 : 1, textDecoration: on ? "line-through" : undefined, textDecorationColor: "rgba(42,28,16,.4)" }}>
                    {it.name}
                    {(it.qty ?? 1) > 1 && <span className="ml-1.5 text-[12px] font-bold" style={{ color: "var(--t-ink-soft)" }}>×{it.qty}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <AddField placeholder="+ Add item" onAdd={(names) => change((l) => addPrepItems(l, list.id, names))} />
    </div>
  );
}
