"use client";

import { useState } from "react";
import { DndContext, DragOverlay, MouseSensor, TouchSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import type { ImportCard, Tier } from "@/lib/data/import-cards";
import { QuestMonogram } from "@/components/tasks/QuestMonogram";
import { TIER_LIST } from "./Tier";
import { atBottom } from "@/lib/import-order";
import { sensorOptions } from "@/lib/drag-sensors";

const PANEL: React.CSSProperties = { background: "linear-gradient(180deg,#f6ead0,#ecdab4)", boxShadow: "inset 0 0 0 1.5px #c7a96f" };
const PANEL_OVER: React.CSSProperties = { background: "linear-gradient(180deg,#fff4d6,#f3e2b6)", boxShadow: "inset 0 0 0 2.5px #e2bb5c, 0 0 14px rgba(242,210,126,.7)" };
const STRIP_FADE = "linear-gradient(90deg, #000 calc(100% - 44px), transparent)";
const HEAD = "flex items-center gap-1.5 font-display text-[13px] font-semibold uppercase tracking-[.04em]";

/**
 * The List view as rocks, pebbles and sand (owner, Dec 6; Rocks 1A and 5): the cards not sorted yet wait in a
 * strip on top (newest first), with Rocks, Pebbles and Sand side by side under it. Drag a card between them
 * (hold it a moment on a phone); tap one to open it, with Import, Snooze and the rest.
 * Larger screens (owner, Dec 7: "the incoming sort list be one horizontal bar, cut off at the right so the user
 * knows it's scrollable, and the rocks/pebbles etc be below the quest editor, in 3 columns"): the strip stays one
 * row across the top, the opened card sits under it, and the three columns under that.
 */
export function ColumnsView({ cards, selected, onSelect, onTier, detail }: { cards: ImportCard[]; selected: string | null; onSelect: (id: string | null) => void; onTier: (c: ImportCard, t: Tier | null) => void; /** The open card, shown under the columns. */ detail: React.ReactNode }) {
  const sensors = useSensors(useSensor(MouseSensor, sensorOptions({ activationConstraint: { distance: 5 } })), useSensor(TouchSensor, sensorOptions({ activationConstraint: { delay: 160, tolerance: 6 } })));
  const [dragging, setDragging] = useState<ImportCard | null>(null);
  // Just dropped: it lands with a little settle.
  const [landed, setLanded] = useState<string | null>(null);
  // Newest first; a card put at the bottom (Rocks 7) goes after them, in the order it was put there.
  const loose = cards.filter((c) => !c.tier).sort((a, b) => (atBottom(a) !== atBottom(b) ? (atBottom(a) ? 1 : -1) : atBottom(a) ? a.sort - b.sort : a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));
  const inTier = (t: Tier) => cards.filter((c) => c.tier === t);
  function start(e: DragStartEvent) {
    setDragging(cards.find((c) => c.id === e.active.id) ?? null);
  }
  function end(e: DragEndEvent) {
    setDragging(null);
    const card = cards.find((c) => c.id === e.active.id);
    const to = e.over?.id;
    if (!card || typeof to !== "string") return;
    const tier = to === "tier:none" ? null : (to.slice(5) as Tier);
    if ((card.tier ?? null) === tier) return;
    setLanded(card.id);
    onTier(card, tier);
  }
  return (
    <DndContext id="dnd-import-tiers" sensors={sensors} collisionDetection={pointerWithin} onDragStart={start} onDragEnd={end} onDragCancel={() => setDragging(null)}>
      <div className="card-pop-in flex flex-col gap-2" data-import-columns>
        <div className="drawer-body order-1" data-open={loose.length > 0 || dragging?.tier ? true : undefined}>
          <div className="drawer-inner">
            <Zone id="tier:none" className="flex flex-col gap-1.5 rounded-[18px] p-2">
              <span className={HEAD} style={{ color: "#5a4526" }}>
                To sort
                <span className="ml-auto font-sans text-[13px] font-normal normal-case tracking-normal tabular-nums" style={{ color: "#7a6440" }}>
                  {loose.length || ""}
                </span>
              </span>
              {/* One row that runs off the right edge, faded there, so it reads as "scroll for more". */}
              <div className="-mr-2 -ml-1 flex min-h-[48px] gap-1.5 overflow-x-auto pb-0.5 pl-1 pr-8" style={{ scrollbarWidth: "none", overscrollBehaviorX: "contain", maskImage: STRIP_FADE, WebkitMaskImage: STRIP_FADE }}>
                {loose.map((c) => (
                  <Mini key={c.id} card={c} wide on={selected === c.id} landed={landed === c.id} onTap={() => onSelect(selected === c.id ? null : c.id)} />
                ))}
              </div>
            </Zone>
          </div>
        </div>
        {/* The opened card: under the columns on a phone, between the strip and the columns on larger screens. */}
        {detail ? <div className="order-3 md:order-2">{detail}</div> : null}
        <div className="order-2 grid min-w-0 grid-cols-3 gap-1.5 md:order-3 md:gap-2.5">
          {TIER_LIST.map(({ key, many, Icon }) => {
            const list = inTier(key);
            return (
              <Zone key={key} id={`tier:${key}`} className="flex min-h-[200px] flex-col gap-1.5 rounded-[16px] px-1.5 py-2">
                <span className={`${HEAD} flex-wrap justify-center text-center`} style={{ color: "#5a4526" }}>
                  <Icon size={17} />
                  {many}
                  <span className="w-full font-sans text-[12.5px] font-normal normal-case tracking-normal tabular-nums" style={{ color: "#7a6440" }}>
                    {list.length || " "}
                  </span>
                </span>
                <span aria-hidden className="-mt-1 block h-px" style={{ background: "rgba(139,112,64,.22)" }} />
                {list.map((c) => (
                  <Mini key={c.id} card={c} on={selected === c.id} landed={landed === c.id} onTap={() => onSelect(selected === c.id ? null : c.id)} />
                ))}
              </Zone>
            );
          })}
        </div>
      </div>
      <DragOverlay dropAnimation={{ duration: 220, easing: "cubic-bezier(.2,.8,.2,1)" }}>{dragging ? <MiniFace card={dragging} wide={!dragging.tier} lifted /> : null}</DragOverlay>
    </DndContext>
  );
}

function Zone({ id, className, children }: { id: string; className: string; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div ref={setNodeRef} className={`${className} transition-[background,box-shadow] duration-200`} style={isOver ? PANEL_OVER : PANEL} data-tier-zone={id.slice(5)}>
      {children}
    </div>
  );
}

function Mini({ card, wide = false, on, landed, onTap }: { card: ImportCard; wide?: boolean; on: boolean; landed: boolean; onTap: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: card.id });
  return (
    <button ref={setNodeRef} type="button" {...attributes} {...listeners} onClick={onTap} aria-pressed={on} aria-label={`${card.title}: open it, or hold and drag it to Rocks, Pebbles or Sand`} className={`block text-left ${landed ? "card-pop-in" : ""}`} style={{ opacity: isDragging ? 0.35 : 1, touchAction: "manipulation", WebkitTouchCallout: "none", userSelect: "none", flex: wide ? "none" : undefined }}>
      <MiniFace card={card} wide={wide} on={on} />
    </button>
  );
}

function MiniFace({ card, wide = false, on = false, lifted = false }: { card: ImportCard; wide?: boolean; on?: boolean; lifted?: boolean }) {
  return (
    <span
      className={`flex items-center rounded-xl ${wide ? "w-[150px] gap-1.5 py-1.5 pl-1.5 pr-2 text-[14px] md:w-[176px]" : "gap-1 px-1 py-1 text-[12.5px]"}`}
      style={{
        background: "linear-gradient(180deg,#fbf3df,#f1e3c0)",
        border: "1px solid #c7a96f",
        color: "#2a1c10",
        lineHeight: 1.15,
        boxShadow: lifted ? "0 10px 22px rgba(60,40,10,.35)" : on ? "0 0 0 2px #e2bb5c, 0 0 12px rgba(242,210,126,.7)" : undefined,
        transform: lifted ? "scale(1.04) rotate(-1.5deg)" : undefined,
        cursor: lifted ? "grabbing" : "grab",
      }}
    >
      <span className="shrink-0">
        <QuestMonogram id={card.id} title={card.title} size={wide ? 28 : 20} />
      </span>
      <span className="min-w-0" style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
        {card.title}
      </span>
    </span>
  );
}
