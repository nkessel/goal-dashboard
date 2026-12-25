"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useEscape } from "@/lib/use-escape";

/** The sequence stack on a quest card and its peek, kept apart from `SequenceDialog` so cards don't load the dialog. */

export type Waiting = { id: string; title: string; estimate_minutes: number | null };

export const mins = (m: number | null) => (m ? (m >= 60 ? `${Math.round((m / 60) * 10) / 10} h` : `${m} min`) : null);

/**
 * The quests waiting behind a quest: blank card outlines peeking out above it (owner, Nov 3),
 * one per quest (up to three drawn); "N after this" shows on hover (or focus) to peek at what's next.
 */
export function SequenceStack({ queue, isAdventure, onEdit }: { queue: Waiting[]; isAdventure: boolean; onEdit: () => void }) {
  const [peekAt, setPeekAt] = useState<HTMLElement | null>(null);
  const peek = !!peekAt;
  const layers = Math.min(3, queue.length);
  const edge = isAdventure ? "#b39a6a" : "var(--t-card-border)";
  return (
    <>
      {Array.from({ length: layers }, (_, n) => layers - 1 - n).map((i) => (
        <div
          key={i}
          aria-hidden
          className="pointer-events-none absolute rounded-2xl"
          style={{
            zIndex: 0,
            left: 10 + i * 9,
            right: 10 + i * 9,
            top: stackPad(queue.length) - (i + 1) * 6,
            bottom: 16,
            border: `1.5px solid ${edge}`,
            background: isAdventure ? `rgba(240,226,196,${0.92 - i * 0.18})` : "var(--t-card)",
            opacity: 1 - i * 0.18,
            boxShadow: "0 2px 5px rgba(0,0,0,.18)",
          }}
        />
      ))}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          const el = e.currentTarget;
          setPeekAt((v) => (v ? null : el));
        }}
        onPointerDown={(e) => e.stopPropagation()}
        aria-label={`${queue.length} more ${queue.length === 1 ? "quest" : "quests"} in this sequence — peek`}
        aria-expanded={peek}
        className="seq-tab absolute left-1/2 z-[3] flex h-6 -translate-x-1/2 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold"
        data-open={peek ? "true" : undefined}
        style={{
          top: -6,
          background: isAdventure ? "linear-gradient(180deg,#f4e7c6,#e3cd9b)" : "var(--t-card)",
          border: `1.5px solid ${edge}`,
          color: "var(--t-ink-soft)",
          boxShadow: "0 1px 3px rgba(0,0,0,.2)",
        }}
      >
        <StackMini /> {queue.length} after this
      </button>
      {peek && (
        <SequencePeek
          anchor={peekAt}
          queue={queue}
          isAdventure={isAdventure}
          onClose={() => setPeekAt(null)}
          onEdit={() => {
            setPeekAt(null);
            onEdit();
          }}
        />
      )}
    </>
  );
}

/** Room under a card for its stack and the peek tab. */
export const stackPad = (n: number) => (n ? Math.min(3, n) * 6 + 2 : 0);

export function StackMini() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="4" y="9" width="16" height="11" rx="2.2" stroke="currentColor" strokeWidth="2.2" />
      <path d="M6.5 6h11M9 3h6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

/** A small card showing what comes next (the next one clearly, the rest faintly). */
function SequencePeek({ anchor, queue, isAdventure, onClose, onEdit }: { anchor: HTMLElement | null; queue: Waiting[]; isAdventure: boolean; onClose: () => void; onEdit: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    if (!anchor) return;
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const w = Math.min(300, window.innerWidth - 16);
      const h = ref.current?.offsetHeight ?? 160;
      setPos({ left: Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)), top: Math.max(8, Math.min(r.bottom + 6, window.innerHeight - h - 8)) });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [anchor]);
  useEscape(onClose);
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const el = e.target as Element;
      if (ref.current?.contains(el) || anchor?.contains(el) || el.closest?.("[data-feedback-root]")) return;
      onClose();
    };
    const t = setTimeout(() => document.addEventListener("pointerdown", down, true), 0);
    return () => {
      clearTimeout(t);
      document.removeEventListener("pointerdown", down, true);
    };
  }, [anchor, onClose]);
  const [next, ...rest] = queue;
  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label="Coming up in this sequence"
      onClick={(e) => e.stopPropagation()}
      className={`card-pop-in fixed z-[70] flex flex-col gap-2 rounded-xl p-3 shadow-2xl ${isAdventure ? "parchment" : ""}`}
      style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: Math.min(300, typeof window === "undefined" ? 300 : window.innerWidth - 16), background: isAdventure ? "var(--t-panel-2)" : "var(--t-card)", border: `1.5px solid ${isAdventure ? "var(--t-panel-border)" : "var(--t-card-border)"}`, color: "var(--t-ink)" }}
    >
      <p className="relative z-[1] m-0 text-[12px] font-semibold uppercase tracking-wide" style={{ color: "var(--t-ink-soft)" }}>
        Unlocks when this one is done
      </p>
      {next && (
        <div className="relative z-[1] flex items-baseline gap-2">
          <span className="text-[15px] font-semibold leading-snug">{next.title}</span>
          {mins(next.estimate_minutes) && (
            <span className="shrink-0 text-[12.5px]" style={{ color: "var(--t-ink-soft)" }}>
              {mins(next.estimate_minutes)}
            </span>
          )}
        </div>
      )}
      {rest.length > 0 && (
        <ol className="relative z-[1] m-0 flex list-none flex-col gap-0.5 p-0 text-[13.5px]" style={{ color: "var(--t-ink-soft)" }}>
          {rest.slice(0, 5).map((q, i) => (
            <li key={q.id} className="truncate">
              then {i + 2}. {q.title}
            </li>
          ))}
          {rest.length > 5 && <li>and {rest.length - 5} more</li>}
        </ol>
      )}
      <button type="button" onClick={onEdit} className="relative z-[1] self-end rounded-full px-3 py-1 text-[13px] font-semibold hover:bg-black/5" style={{ border: "1.5px solid #b39a6a" }}>
        Edit the sequence…
      </button>
    </div>,
    document.body
  );
}


/**
 * Search your open quests, or name a new one. Used to add a quest before or
 * after another.
 */
