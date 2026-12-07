"use client";

import { useState } from "react";
import type { ImportCard } from "@/lib/data/import-cards";
import { CloseIcon } from "@/components/ui/Icons";
import { QuestMonogram } from "@/components/tasks/QuestMonogram";
import { ImportFoot, LaterRow } from "./Card";

/**
 * The List view's bar (owner, Dec 7, Rocks 6B): tap a card in the columns and it lights gold, and this bar slides
 * up at the foot of the screen with its name, the card's own foot (Archive, Snooze, Already done, Import) and
 * the snooze choices opening right inside it (Rocks 7). ✕ or tapping the card again puts it away.
 */
export function FootBar({ card, open, onClose, onImport, onDone, onSkip, onDelete, onQuick, onBottom }: { card: ImportCard | null; open: boolean; onClose: () => void; onImport: () => void; onDone: () => void; onSkip: () => void; onDelete: () => void; onQuick: (until: Date, label: string) => void; onBottom: () => void }) {
  // The snooze choices, per card (a new card opens with them shut).
  const [laterFor, setLaterFor] = useState<string | null>(null);
  const later = !!card && laterFor === card.id;
  return (
    <div
      className="fixed inset-x-0 z-40 mx-auto w-full max-w-[560px] px-2"
      style={{ bottom: "calc(var(--app-nav-h, 0px) + 8px)", transform: open ? "translateY(0)" : "translateY(calc(100% + var(--app-nav-h, 0px) + 16px))", opacity: open ? 1 : 0, transition: "transform 280ms cubic-bezier(.2,.8,.2,1), opacity 200ms ease", pointerEvents: open ? undefined : "none" }}
      inert={!open}
      data-import-bar={open ? "open" : undefined}
    >
      {card && (
        <div className="parchment flex flex-col gap-1.5 rounded-3xl px-3 pb-2.5 pt-2" style={{ border: "1.5px solid #a88a3f", boxShadow: "0 -6px 24px rgba(40,26,8,.28), 0 10px 24px rgba(40,26,8,.3)" }}>
          <div className="flex items-center gap-2">
            <QuestMonogram id={card.id} title={card.title} size={24} />
            <span className="min-w-0 flex-1 truncate font-display text-[15px] font-semibold" style={{ color: "#2a1c10" }}>
              {card.title}
            </span>
            <button type="button" onClick={onClose} aria-label="Close" className="-mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-black/[.06]" style={{ color: "#6b5631" }}>
              <CloseIcon size={12} />
            </button>
          </div>
          <LaterRow key={card.id} open={later} done={card.kind === "done"} onBottom={onBottom} onSkip={onSkip} onDelete={onDelete} onQuick={onQuick} />
          <ImportFoot key={`f${card.id}`} card={card} later={later} onLater={() => setLaterFor(later ? null : card.id)} onImport={onImport} onDone={onDone} onArchive={onSkip} onDelete={onDelete} />
        </div>
      )}
    </div>
  );
}
