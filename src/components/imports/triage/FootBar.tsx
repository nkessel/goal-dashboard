"use client";

import { useEffect, useRef, useState } from "react";
import type { ImportCard } from "@/lib/data/import-cards";
import { CloseIcon } from "@/components/ui/Icons";
import { ImportFoot } from "./Card";
import { SnoozeChoices } from "./Snooze";

type View = "main" | "snooze" | "custom";

/**
 * The List view's bar (owner, Dec 7, Rocks 6B): tap a card in the columns and it lights gold, and this bar slides
 * up at the foot of the screen with its name and the card's own foot (Archive, Snooze, Already done, Import).
 * Snooze turns the bar into his four choices (Rocks 7), and Custom into a day and a time, each with ‹ at the
 * upper left to go back (his note, Dec 7). ✕ or tapping the card again puts it away.
 */
export function FootBar({ card, open, onClose, onImport, onDone, onSkip, onCompleted, onMissed, onDelete, onQuick, onBottom }: { card: ImportCard | null; open: boolean; onClose: () => void; onImport: () => void; onDone: () => void; onSkip: () => void; onCompleted: () => void; onMissed: () => void; onDelete: () => void; onQuick: (until: Date, label: string) => void; onBottom: () => void }) {
  // What the bar shows, per card (a new card opens on its name and buttons).
  const [at, setAt] = useState<{ id: string; view: View } | null>(null);
  const view: View = card && at?.id === card.id ? at.view : "main";
  const go = (v: View) => card && setAt({ id: card.id, view: v });
  // Room under the page for the bar, as tall as it is, so nothing stays hidden under it.
  const panel = useRef<HTMLDivElement>(null);
  const [tall, setTall] = useState(0);
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setTall(el.getBoundingClientRect().height));
    ro.observe(el);
    return () => ro.disconnect();
  }, [card]);
  const title = view === "snooze" ? `Snooze “${card?.title ?? ""}”` : view === "custom" ? "Snooze until" : (card?.title ?? "");
  return (
    <>
      <div aria-hidden style={{ height: open ? tall + 8 : 0, transition: "height 280ms ease", flex: "none" }} />
      <div
        className="fixed inset-x-0 z-[50] mx-auto w-full max-w-[560px] px-2"
        style={{ bottom: "calc(var(--app-nav-h, 0px) + 8px)", transform: open ? "translateY(0)" : "translateY(calc(100% + var(--app-nav-h, 0px) + 16px))", opacity: open ? 1 : 0, transition: "transform 280ms cubic-bezier(.2,.8,.2,1), opacity 200ms ease", pointerEvents: open ? undefined : "none" }}
        inert={!open}
        data-import-bar={open ? "open" : undefined}
      >
        {card && (
          <div ref={panel} className="parchment flex flex-col gap-2 rounded-3xl px-3 pb-3 pt-2" style={{ border: "1.5px solid #a88a3f", boxShadow: "0 -6px 24px rgba(40,26,8,.28), 0 10px 24px rgba(40,26,8,.3)" }}>
            <div className="flex min-h-8 items-center gap-1">
              {view !== "main" && (
                <button type="button" onClick={() => go(view === "custom" ? "snooze" : "main")} aria-label={view === "custom" ? "Back to the snooze choices" : "Back"} className="-ml-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[20px] leading-none hover:bg-black/[.06]" style={{ color: "#6b5631" }}>
                  ‹
                </button>
              )}
              <span key={view} className="reveal min-w-0 flex-1 truncate font-display text-[15px] font-semibold" style={{ color: "#2a1c10" }}>
                {title}
              </span>
              <button type="button" onClick={onClose} aria-label="Close" className="-mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-black/[.06]" style={{ color: "#6b5631" }}>
                <CloseIcon size={12} />
              </button>
            </div>
            {/* Clear of the feedback button at the lower right on phones. */}
            <div className="pr-12 md:pr-0">
            {view === "main" ? (
              <div key="main" className="reveal">
                <ImportFoot card={card} later={false} onLater={() => go("snooze")} onImport={onImport} onDone={onDone} onArchive={onSkip} onCompleted={onCompleted} onMissed={onMissed} onDelete={onDelete} />
              </div>
            ) : (
              <SnoozeChoices custom={view === "custom"} onCustom={(on) => go(on ? "custom" : "snooze")} onPick={(to) => ("bottom" in to ? onBottom() : onQuick(to.until, to.label))} />
            )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
