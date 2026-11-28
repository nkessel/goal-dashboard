"use client";

import { useState } from "react";
import { BackpackIcon } from "@/components/settings/BackpackIcon";
import { Fold } from "@/components/ui/Fold";
import { TickIcon } from "@/components/ui/Icons";
import { findPrep, itemsOf, prepLeft, type PrepKind } from "@/lib/prep-lists";
import { usePrepLists } from "@/lib/prep-store";
import { PrepRows } from "./PrepRows";

/**
 * "Get ready" on the Engage Quest card, above the timer (owner, Nov 28: PL-4A): the quest's or habit's prep list, open
 * while anything is left, folding to "All packed" when everything is ticked (still tappable to open it again). It shows
 * whatever "Prep list chips on cards" says, because this is where you are about to start.
 */
export function GetReady({ kind, id }: { kind: PrepKind; id: string }) {
  const lists = usePrepLists();
  const [manual, setManual] = useState<boolean | null>(null);
  const hit = findPrep(lists, kind, id);
  const total = hit ? itemsOf(hit.list).length : 0;
  const left = hit ? prepLeft(hit.list, hit.link) : 0;
  const packed = total > 0 && left === 0;
  // Everything just got ticked: the fold goes back to doing what it does by itself.
  const [wasPacked, setWasPacked] = useState(packed);
  if (wasPacked !== packed) {
    setWasPacked(packed);
    setManual(null);
  }
  if (!hit) return null;
  const open = manual ?? !packed;
  return (
    <section aria-label="Get ready" data-get-ready className="relative z-[1] flex w-full flex-col items-stretch text-left" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setManual(!open)}
        aria-expanded={open}
        className="flex min-h-10 w-full items-center gap-2 rounded-xl px-3 text-[15px] font-semibold"
        style={packed ? { background: "rgba(122,160,60,.16)", border: "1px solid rgba(77,107,31,.5)", color: "#3d5a17" } : { background: "rgba(217,180,95,.2)", border: "1px solid rgba(139,112,64,.55)", color: "var(--t-ink)" }}
      >
        {packed ? <TickIcon size={15} /> : <BackpackIcon size={18} />}
        <span className="min-w-0 flex-1 truncate">{packed ? "All packed" : "Get ready"}</span>
        {!packed && <span className="shrink-0 text-[13px] font-normal tabular-nums">{total ? `${left} to pack` : "add items"}</span>}
        <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden className="shrink-0 transition-transform duration-200" style={{ transform: open ? "rotate(180deg)" : undefined }}>
          <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <Fold open={open}>
        <div className="mt-1 rounded-xl px-2.5 py-1.5" style={{ background: "rgba(120,90,40,.08)" }}>
          <PrepRows kind={kind} id={id} list={hit.list} link={hit.link} />
        </div>
      </Fold>
    </section>
  );
}
