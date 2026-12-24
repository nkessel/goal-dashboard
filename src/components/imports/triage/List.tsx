"use client";

import { FileChips } from "@/components/ui/FileChips";
import { useRef, useState } from "react";
import type { ImportCard, Tier } from "@/lib/data/import-cards";
import { AddMeters, TierRow, tiered } from "./Tier";
import { ScheduleWithin as SchedRate } from "@/components/tasks/ScheduleWithin";
import { AttrKey, Attrs, Kind, SOFT, chip, dayLabel, keyOf, rateable, withAttrs } from "./types";
import { BoardFold, PortraitBoard } from "./Boards";
import { SubQuests } from "./SubQuests";
import { AttrPills } from "./AttrPills";
import { ImportFoot, InlineCardText, KindBadge, KindPicker, LandsLine, LaterRow } from "./Card";

export function ListRow({ card, first, onTier, onEdit, onRetag, onRate, attrs, shownAttrs, onAttrs, onImport, onDone, onBottom, onQuick, onSkip, onDelete, foot = true }: { card: ImportCard; first: boolean; onTier?: (t: Tier | null) => void; onRate: (days: number | null) => void; attrs: Attrs; shownAttrs: AttrKey[]; onAttrs: (a: Attrs) => void; onQuick: (until: Date, label: string) => void; onEdit: (p: { title: string; description: string }) => void; onRetag: (k: Kind) => void; onImport: () => void; onDone: () => void; /** Put at bottom of list. */ onBottom: () => void; onSkip: () => void; onDelete: () => void; /** Its Import and Snooze here (off: they sit in the List bar, Rocks 6B). */ foot?: boolean }) {
  const [picking, setPicking] = useState(false);
  const [more, setMore] = useState(false);
  const [boarding, setBoarding] = useState(false);
  // Swipe the row left for Snooze, Archive and Delete (owner, Nov 6); right to put them away. Right-click too.
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const [dx, setDx] = useState(0);
  return (
    <li
      className="due-in flex flex-col gap-1 px-2.5 py-2"
      style={{ ...(first ? {} : { borderTop: "1px solid rgba(139,112,64,.22)" }), transform: dx ? `translateX(${dx}px)` : undefined, transition: dx ? "none" : "transform 200ms ease", touchAction: "pan-y" }}
      onContextMenu={(e) => (e.preventDefault(), setMore(true))}
      onTouchStart={(e) => (swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchMove={(e) => {
        const s0 = swipe.current;
        if (!s0) return;
        const mx = e.touches[0].clientX - s0.x;
        const my = e.touches[0].clientY - s0.y;
        if (Math.abs(my) > Math.abs(mx) + 6) return (swipe.current = null, setDx(0));
        if (mx < 0 || more) setDx(Math.max(-60, Math.min(more ? 40 : 0, mx / 2)));
      }}
      onTouchEnd={(e) => {
        const s0 = swipe.current;
        swipe.current = null;
        setDx(0);
        if (!s0) return;
        const mx = e.changedTouches[0].clientX - s0.x;
        if (mx < -50) setMore(true);
        else if (mx > 50) setMore(false);
      }}
    >
      <div className="flex items-start gap-2">
        {withAttrs(card.kind) && <PortraitBoard card={card} attrs={attrs} small open={boarding} onToggle={() => setBoarding((v) => !v)} onAttrs={onAttrs} />}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <InlineCardText card={card} onEdit={onEdit} small />
        </span>
        <KindBadge kind={card.kind} open={picking} onToggle={() => setPicking((v) => !v)} small />
      </div>
      {withAttrs(card.kind) && <BoardFold card={card} attrs={attrs} open={boarding} onAttrs={onAttrs} onClose={() => setBoarding(false)} />}
      <SubQuests card={card} small attrs={attrs} onAttrs={onAttrs} />
      <FileChips files={card.attachments} />
      <KindPicker open={picking} kind={card.kind} onPick={(k) => (onRetag(k), setPicking(false))} />
      {rateable(card.kind) && !withAttrs(card.kind) && <SchedRate days={card.plan_within_days} onRate={onRate} small />}
      {/* The pills get the row's whole width; Import sits under them at the right. */}
      {withAttrs(card.kind) && <AttrPills card={card} attrs={attrs} shown={shownAttrs} onChange={onAttrs} onRate={onRate} small />}
      {onTier && tiered(card.kind) && (
        <>
          <TierRow tier={card.tier} onPick={onTier} small />
          {withAttrs(card.kind) && <AddMeters attrs={attrs} onAttrs={onAttrs} small />}
        </>
      )}
      <span className="text-[11.5px] leading-snug" style={{ color: "#6b5631" }}>
        <LandsLine card={card} attrs={attrs} />
      </span>
      {foot && (
        <>
          <ImportFoot card={card} small later={more} onLater={() => setMore((v) => !v)} onImport={onImport} onDone={onDone} onArchive={onSkip} onDelete={onDelete} />
          <LaterRow open={more} small done={card.kind === "done"} onBottom={onBottom} onSkip={onSkip} onDelete={onDelete} onQuick={onQuick} />
        </>
      )}
    </li>
  );
}

export function SetAside({ cards, onBack, isAdventure }: { cards: ImportCard[]; onBack: (c: ImportCard) => void; isAdventure: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex items-center gap-1.5 self-start text-[13.5px]" style={{ color: isAdventure ? "rgba(242,226,180,.85)" : SOFT }}>
        <span aria-hidden className="inline-block transition-transform" style={{ transform: open ? "rotate(90deg)" : undefined }}>
          ›
        </span>
        Archived ({cards.length})
      </button>
      <div className="drawer-body" data-open={open || undefined}>
        <div className="drawer-inner">
          <div className="parchment flex flex-col gap-1 rounded-2xl p-2" style={{ border: "1px solid #a88a3f", background: "linear-gradient(180deg,#fbf3df,#f1e3c0)" }}>
            {cards.map((c) => (
              <div key={c.id} className="flex items-center gap-2 rounded-lg px-2 py-1">
                <span className="min-w-0 flex-1 truncate text-[14px]" style={{ color: "#2a1c10" }}>
                  {c.title}
                </span>
                <span className="shrink-0 text-[12px] italic" style={{ color: "#7a6440" }}>
                  {c.status === "snoozed" && c.snoozed_until ? `until ${dayLabel(keyOf(new Date(c.snoozed_until)))}` : "skipped"}
                </span>
                <button type="button" onClick={() => onBack(c)} className="h-8 shrink-0 rounded-full px-3 text-[12.5px] font-semibold" style={chip(false)}>
                  Bring back
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
