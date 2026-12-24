"use client";

import { useEffect, useState } from "react";
import { BackpackIcon } from "@/components/settings/BackpackIcon";
import { Fold } from "@/components/ui/Fold";
import { TickIcon } from "@/components/ui/Icons";
import { findPrep, itemsOf, prepLeft, renamePrepLink, type PrepKind } from "@/lib/prep-lists";
import { usePrepChips } from "@/lib/prep-chips";
import { getPrepLists, setPrepLists, usePrepLists } from "@/lib/prep-store";
import { PrepRows } from "./PrepRows";

/** A tap on the chip or its list is its own: it never reaches the card's own taps, drags or swipes. */
const own = (e: React.SyntheticEvent) => e.stopPropagation();

/**
 * The prep-list chip on a quest or habit card (owner, Nov 28: PL-3A): a small backpack and "2 to pack", or a tick
 * and "Packed" once everything is ticked. Tapping it opens the list in place right under it (the app's fold, like
 * sub-habits open), with the tick rows and "+ Add item". Nothing shows for a quest or habit with no prep list, or
 * when "Prep list chips on cards" is off (behind the gear).
 */
export function PrepChip({ kind, id, title, className = "" }: { kind: PrepKind; id: string; title: string; className?: string }) {
  const lists = usePrepLists();
  const chipsOn = usePrepChips();
  const [open, setOpen] = useState(false);
  const hit = findPrep(lists, kind, id);
  const linked = !!hit;
  const linkName = hit?.link.name;
  // The Packing window says "Linked to Chester Care": keep that name current as the quest or habit is renamed.
  useEffect(() => {
    if (!linked || !title || linkName === title) return;
    const cur = getPrepLists();
    if (cur) setPrepLists(renamePrepLink(cur, kind, id, title));
  }, [linked, linkName, title, kind, id]);
  if (!hit || !chipsOn) return null;
  const total = itemsOf(hit.list).length;
  const left = prepLeft(hit.list, hit.link);
  const packed = total > 0 && left === 0;
  return (
    <div data-prep-chip className={`relative z-[1] flex w-full basis-full flex-col ${className}`} onClick={own} onPointerDown={own} onMouseDown={own} onTouchStart={own} onKeyDown={own}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`${hit.list.name}: ${packed ? "all packed" : total ? `${left} to pack` : "empty"}`}
        className="flex h-8 w-fit max-w-full items-center gap-1.5 rounded-full px-2.5 text-[13px] font-semibold"
        style={packed ? { background: "rgba(122,160,60,.16)", border: "1px solid rgba(77,107,31,.5)", color: "#3d5a17" } : { background: "rgba(217,180,95,.2)", border: "1px solid rgba(139,112,64,.55)", color: "var(--t-ink)" }}
      >
        {packed ? <TickIcon size={14} /> : <BackpackIcon size={16} />}
        <span className="min-w-0 truncate tabular-nums">{packed ? "Packed" : total ? `${left} to pack` : "Add items"}</span>
      </button>
      <Fold open={open}>
        <div className="mt-1 rounded-xl px-2.5 py-1.5" style={{ background: "rgba(120,90,40,.08)" }}>
          <PrepRows kind={kind} id={id} list={hit.list} link={hit.link} />
        </div>
      </Fold>
    </div>
  );
}
