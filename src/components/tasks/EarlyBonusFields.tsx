"use client";

import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { setEarlyBonusAction } from "@/app/actions";
import { useEscape } from "@/lib/use-escape";
import { useAppRouter as useRouter } from "@/lib/use-app-router";
import { useClosing } from "@/components/ui/Fold";
import { CloseIcon } from "@/components/ui/Icons";
import { DateField } from "@/components/ui/DateField";

/** A quest's early bonus: automatic (xp null), none (0), or your own XP, coins and extra XP per day early. */
export type EarlyBonus = { xp: number | null; coins: number | null; perDay: number | null; minDays?: number | null; by?: string | null };

const pad = (n: number) => String(n).padStart(2, "0");
/** The local calendar day of an ISO moment, as YYYY-MM-DD. */
function localDay(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** The last minute of a YYYY-MM-DD day, local, as ISO. */
function endOfDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, 23, 59, 0).toISOString();
}
const INK = "var(--t-ink)";
const SOFT = "var(--t-ink-soft)";

/** The choices, shared by the quest editor and the card's little popup. */
export function EarlyBonusFields({ value, onChange, chipBorder = "#b39a6a" }: { value: EarlyBonus; onChange: (v: EarlyBonus) => void; chipBorder?: string }) {
  // WH-4: Automatic · None · Lump sum · Each day early. Lump sum = XP and coins once; each day early = XP per full day early (same fields as before).
  const perDayMode = value.xp === 0 && (value.perDay ?? 0) > 0;
  const lumpMode = value.xp !== null && !perDayMode && (value.xp > 0 || (value.coins ?? 0) > 0);
  const [want, setWant] = useState<"lump" | "day" | null>(null);
  const mode: "auto" | "none" | "lump" | "day" = value.xp === null ? "auto" : want === "lump" || lumpMode ? "lump" : want === "day" || perDayMode ? "day" : "none";
  const pick = (on: boolean) => ({ border: `1px solid ${chipBorder}`, color: INK, background: on ? "rgba(217,180,95,.45)" : "rgba(255,250,235,.35)" });
  const chip = "h-8 rounded-full px-3 text-[13px] font-semibold";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={() => (setWant(null), onChange({ xp: null, coins: null, perDay: null, minDays: null, by: null }))} aria-pressed={mode === "auto"} className={chip} style={pick(mode === "auto")}>
          Automatic
        </button>
        <button type="button" onClick={() => (setWant(null), onChange({ xp: 0, coins: 0, perDay: 0, minDays: null, by: null }))} aria-pressed={mode === "none"} className={chip} style={pick(mode === "none")}>
          None
        </button>
        <button type="button" onClick={() => (setWant("lump"), onChange({ xp: value.xp || 10, coins: value.coins ?? 0, perDay: 0, minDays: value.by ? null : (value.minDays ?? 1), by: value.by ?? null }))} aria-pressed={mode === "lump"} className={chip} style={pick(mode === "lump")}>
          Lump sum
        </button>
        <button type="button" onClick={() => (setWant("day"), onChange({ xp: 0, coins: value.coins ?? 0, perDay: value.perDay || 5, minDays: null, by: null }))} aria-pressed={mode === "day"} className={chip} style={pick(mode === "day")}>
          Each day early
        </button>
      </div>
      {mode === "lump" && (
        <div className="reveal flex flex-col gap-1.5">
          <Stepper label="XP" value={value.xp ?? 0} step={5} onChange={(xp) => onChange({ ...value, xp, perDay: 0 })} color="var(--t-xp)" />
          <Stepper label="Coins" value={value.coins ?? 0} step={1} onChange={(coins) => onChange({ ...value, coins })} color="#8a6116" />
          {/* WH-4C: earned when done at least N days early, or by a chosen date. */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => onChange({ ...value, minDays: value.minDays ?? 1, by: null })} aria-pressed={!value.by} className={chip} style={pick(!value.by)}>
              Days early
            </button>
            <button type="button" onClick={() => onChange({ ...value, minDays: null, by: value.by ?? new Date(Date.now() + 86_400_000).toISOString() })} aria-pressed={!!value.by} className={chip} style={pick(!!value.by)}>
              By a date
            </button>
          </div>
          {value.by ? (
            <DateField value={localDay(value.by)} onChange={(d) => d && onChange({ ...value, minDays: null, by: endOfDay(d) })} ariaLabel="Earned if done by" className="h-8 min-w-0 rounded-lg border px-2 text-[15px]" style={{ borderColor: "#c8b38a", background: "rgba(255,250,238,.7)", color: INK }} />
          ) : (
            <Stepper label="At least this many days early" suffix="d" value={value.minDays ?? 1} step={1} onChange={(minDays) => onChange({ ...value, minDays: Math.max(0, minDays) })} color="var(--t-xp)" />
          )}
        </div>
      )}
      {mode === "day" && (
        <div className="reveal flex flex-col gap-1.5">
          <Stepper label="XP per day early" suffix="XP" value={value.perDay ?? 0} step={1} onChange={(perDay) => onChange({ ...value, xp: 0, perDay })} color="var(--t-xp)" />
          <Stepper label="Coins" value={value.coins ?? 0} step={1} onChange={(coins) => onChange({ ...value, coins })} color="#8a6116" />
        </div>
      )}
      <span className="text-[12px]" style={{ color: SOFT }}>
        {mode === "auto"
          ? "Automatic: half its XP when you finish 2 or more days early."
          : mode === "lump"
            ? `${value.by ? `Finish by ${localDay(value.by)}` : (value.minDays ?? 0) > 0 ? `Finish at least ${value.minDays} day${value.minDays === 1 ? "" : "s"} early` : "Finish before it's due"}: +${value.xp} XP${value.coins ? ` and ${value.coins} coins` : ""}.`
            : mode === "day"
              ? `+${value.perDay ?? 0} XP for each full day early${value.coins ? `, and ${value.coins} coins` : ""}.`
              : "No bonus for finishing early."}
      </span>
    </div>
  );
}

function Stepper({ label, value, step, onChange, color, suffix }: { label: string; value: number; step: number; onChange: (v: number) => void; color: string; suffix?: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="min-w-0 flex-1 text-[13px]" style={{ color: INK }}>
        {label}
      </span>
      <span className="flex h-8 items-center rounded-full border px-0.5" style={{ borderColor: "#c8b38a", background: "rgba(255,250,238,.7)" }}>
        <button type="button" onClick={() => onChange(Math.max(0, value - step))} aria-label={`Less: ${label}`} className="flex h-7 w-7 items-center justify-center text-[16px] leading-none" style={{ color: SOFT }}>
          −
        </button>
        <span className="min-w-[2.2em] text-center text-[14px] font-bold tabular-nums" style={{ color }}>
          {value}
          {suffix ? <span className="ml-0.5 text-[10.5px]">{suffix}</span> : null}
        </span>
        <button type="button" onClick={() => onChange(Math.min(1000, value + step))} aria-label={`More: ${label}`} className="flex h-7 w-7 items-center justify-center text-[16px] leading-none" style={{ color: SOFT }}>
          +
        </button>
      </span>
    </div>
  );
}

/** From a quest card's bonus pill: the same choices in a small popup, saved on Done. */
export function EarlyBonusPopup({ taskId, initial, onClose: closeNow }: { taskId: string; initial: EarlyBonus; onClose: () => void }) {
  const { closing, close: onClose } = useClosing(closeNow);
  const [v, setV] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const router = useRouter();
  useEscape(onClose);
  const save = () =>
    start(async () => {
      try {
        await setEarlyBonusAction(taskId, v);
        router.refresh();
        onClose();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't save that.");
      }
    });
  return createPortal(
    <div className={`${closing ? "overlay-fade-out pointer-events-none" : "overlay-fade-in"} fixed inset-0 z-[80] flex items-center justify-center p-4`} style={{ background: "var(--t-overlay, rgba(10,8,4,.55))" }} onClick={(e) => (e.stopPropagation(), onClose())} onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.key !== "Escape" && e.stopPropagation()}>
      <div role="dialog" aria-modal="true" aria-label="Early-completion reward" className="card-pop-in parchment relative flex w-full max-w-[340px] flex-col gap-2.5 rounded-2xl p-4" style={{ background: "linear-gradient(180deg,#fbf3df,#f1e3c0)", border: "1.5px solid #a88a3f", boxShadow: "0 16px 40px rgba(0,0,0,.45)", color: "#2a1c10" }} onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full text-[20px] leading-none" style={{ color: SOFT }}>
          <CloseIcon size={12} />
        </button>
        <h3 className="m-0 font-display text-[18px]" style={{ color: "#2a1c10" }}>
          Early-completion reward
        </h3>
        <EarlyBonusFields value={v} onChange={setV} />
        {error && (
          <p role="alert" className="m-0 text-[13px]" style={{ color: "var(--t-warn)" }}>
            {error}
          </p>
        )}
        <button type="button" onClick={save} disabled={saving} className="h-9 self-end rounded-full px-5 text-[14px] font-semibold" style={{ background: "var(--t-gold)", color: "#2a1c10", border: "1px solid #8a6116", opacity: saving ? 0.7 : 1 }}>
          {saving ? "Saving…" : "Done"}
        </button>
      </div>
    </div>,
    document.body
  );
}
