"use client";

import { useRef } from "react";

/**
 * FL-2A (owner, Nov 27–28): one bar for a quest's time window. Gold = the range it can be done in,
 * green = the best range inside it. Four handles; drag them (or use the arrow keys, 15 minutes a step).
 * Times are "HH:MM". The bar shows 5 AM to 11 PM.
 */
const START = 5 * 60;
const END = 23 * 60;
const STEP = 15;
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const words = (m: number) => `${Math.floor(m / 60) % 12 || 12}${m % 60 ? `:${String(m % 60).padStart(2, "0")}` : ""} ${m / 60 >= 12 && m / 60 < 24 ? "PM" : "AM"}`;

export type WindowValue = { from: string; to: string; bestFrom?: string; bestTo?: string };
type Key = "from" | "bestFrom" | "bestTo" | "to";

export function WindowBar({ value, onChange }: { value: WindowValue; onChange: (v: WindowValue) => void }) {
  const bar = useRef<HTMLDivElement>(null);
  const from = Math.max(START, mins(value.from));
  const to = Math.min(END, mins(value.to));
  const hasBest = !!(value.bestFrom && value.bestTo);
  const bf = hasBest ? mins(value.bestFrom!) : from;
  const bt = hasBest ? mins(value.bestTo!) : to;
  const pct = (m: number) => `${((m - START) / (END - START)) * 100}%`;
  const cur: Record<Key, number> = { from, to, bestFrom: bf, bestTo: bt };

  const set = (k: Key, m: number) => {
    const v = Math.round(Math.max(START, Math.min(END, m)) / STEP) * STEP;
    let n = { ...cur, [k]: v };
    if (k === "from") n = { ...n, from: Math.min(v, n.to - STEP), bestFrom: Math.max(n.bestFrom, Math.min(v, n.to - STEP)) };
    if (k === "to") n = { ...n, to: Math.max(v, n.from + STEP), bestTo: Math.min(n.bestTo, Math.max(v, n.from + STEP)) };
    if (k === "bestFrom") n.bestFrom = Math.max(n.from, Math.min(v, n.bestTo - STEP));
    if (k === "bestTo") n.bestTo = Math.min(n.to, Math.max(v, n.bestFrom + STEP));
    const best = n.bestFrom > n.from || n.bestTo < n.to || hasBest;
    onChange({ from: hhmm(n.from), to: hhmm(n.to), ...(best && n.bestTo - n.bestFrom >= STEP ? { bestFrom: hhmm(n.bestFrom), bestTo: hhmm(n.bestTo) } : {}) });
  };
  const drag = (k: Key) => (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    const el = bar.current;
    if (!el) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const r = el.getBoundingClientRect();
      set(k, START + ((ev.clientX - r.left) / r.width) * (END - START));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const key = (k: Key) => (e: React.KeyboardEvent) => {
    const dir = e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : 0;
    if (!dir) return;
    e.preventDefault();
    set(k, cur[k] + dir * STEP);
  };
  const handle = (k: Key, label: string, color: string, top: boolean) => (
    <button
      key={k}
      type="button"
      role="slider"
      aria-label={label}
      aria-valuemin={START}
      aria-valuemax={END}
      aria-valuenow={cur[k]}
      aria-valuetext={words(cur[k])}
      onPointerDown={drag(k)}
      onKeyDown={key(k)}
      className="absolute flex h-8 w-6 -translate-x-1/2 items-center justify-center"
      style={{ left: pct(cur[k]), top: top ? -6 : 8, touchAction: "none", zIndex: top ? 2 : 3 }}
    >
      <span className="block h-4 w-2 rounded-full" style={{ background: color, border: "1.5px solid var(--t-ink)" }} />
    </button>
  );
  return (
    <div data-window-bar className="flex flex-col gap-1">
      <div ref={bar} className="relative mb-2.5 h-6 w-full" style={{ touchAction: "none" }}>
        <div className="absolute inset-x-0 top-2.5 h-1.5 rounded-full" style={{ background: "rgba(139,112,64,.25)" }} />
        <div className="absolute top-2 h-2.5 rounded-full" style={{ left: pct(from), width: `calc(${pct(to)} - ${pct(from)})`, background: "rgba(217,180,95,.8)" }} />
        {hasBest && <div className="absolute top-2 h-2.5 rounded-full" style={{ left: pct(bf), width: `calc(${pct(bt)} - ${pct(bf)})`, background: "rgba(90,140,80,.9)" }} />}
        {handle("from", `Can be done from ${words(from)}`, "rgba(217,180,95,1)", true)}
        {handle("to", `Can be done until ${words(to)}`, "rgba(217,180,95,1)", true)}
        {handle("bestFrom", `Best from ${words(bf)}`, "rgba(90,140,80,1)", false)}
        {handle("bestTo", `Best until ${words(bt)}`, "rgba(90,140,80,1)", false)}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 text-[12px] tabular-nums" style={{ color: "var(--t-ink-soft)" }}>
        <span>
          <span style={{ color: "rgba(180,140,50,1)" }}>●</span> Can be done {words(from)} – {words(to)}
        </span>
        <span>
          <span style={{ color: "rgba(90,140,80,1)" }}>●</span> {hasBest ? `Best ${words(bf)} – ${words(bt)}` : "Best: anywhere in it"}
        </span>
      </div>
    </div>
  );
}
