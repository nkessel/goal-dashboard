"use client";

import { InlineNumber } from "@/components/ui/InlineNumber";
import { useEffect, useEffectEvent, useState } from "react";
import { createPortal } from "react-dom";
import type { FeltTarget } from "@/app/felt-actions";
import { FeltAsk } from "@/components/ui/FeltAsk";
import { CoinIcon } from "@/components/ui/Icons";
import { loadFx } from "@/lib/celebration-fx";

export type ProgressCelebrationDetail = {
  title: string;
  /** XP paid out by this bit of progress. */
  xp: number;
  coinsEarned?: number;
  fromPct: number;
  toPct: number;
  /** When the quest has steps: how many are ticked now. */
  steps?: { done: number; total: number };
  /** Big heading (default "Progress made!"). */
  heading?: string;
  /** Replaces the line under the bar. */
  barCaption?: string;
  /** Ask "How do you feel?" about it (a habit ticked, owner Nov 19); the card then stays until closed. */
  felt?: FeltTarget;
  /** The XP can be changed right here (owner, Nov 16): tap the number, type another. */
  onXp?: (xp: number) => void;
  /** Largest XP the number can be changed to (default 500). */
  xpMax?: number;
  /** A line under the bar ("7:40 sat"). */
  line?: string;
  /** A small gold chip beside that line ("New best 13:05"). */
  chip?: string;
  /** Takes it back (XP and coins out), as QuestComplete's Undo does: an underline link under Close. */
  onUndo?: () => void;
  undoLabel?: string;
};

const CONFETTI_COLORS = ["#f2c94c", "#e2bf63", "#58a04a", "#c0503a", "#4d7fc0", "#f6e6bb"];
const PIECES = Array.from({ length: 24 }, (_, i) => {
  const angle = ((i * 360) / 24 + (i % 3) * 9) * (Math.PI / 180);
  const dist = 120 + ((i * 41) % 80);
  return {
    dx: Math.round(Math.cos(angle) * dist),
    dy: Math.round(Math.sin(angle) * dist * 0.8 - 30),
    rot: ((i * 97) % 540) - 270,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    round: i % 4 === 0,
    delay: (i % 5) * 30,
  };
});

/** Off for now: XP screens stay until closed, so they can be reviewed. */
const AUTO_DISMISS = false;

/**
 * A small party for partial progress: confetti, the bar filling from where it
 * was to where it is now, and the XP counting up. For now it stays until
 * closed (so it can be looked at and given feedback on); set
 * AUTO_DISMISS to bring back the self-dismissing version.
 */
export function ProgressCelebration({
  title,
  xp,
  coinsEarned = 0,
  fromPct,
  toPct,
  steps,
  felt,
  heading = "Progress made!",
  barCaption,
  onXp,
  xpMax = 500,
  line,
  chip,
  onUndo,
  undoLabel = "Undo",
  extra,
  card = false,
  noBar = false,
  onClose,
}: ProgressCelebrationDetail & {
  onClose: () => void;
  extra?: React.ReactNode;
  /** Always the full card, whatever Settings chose for progress (the daily welcome). */
  card?: boolean;
  /** Leave out the level bar. */
  noBar?: boolean;
}) {
  const [shown, setShown] = useState(0);
  const [edited, setEdited] = useState<number | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [pinned, setPinned] = useState(!AUTO_DISMISS || !!felt);
  const hasExtra = !!extra;
  // Settings › Visual effects: the full card, or a slim banner across the top.
  const [banner] = useState(() => (card || typeof window === "undefined" ? false : loadFx().cardStyle === "banner"));
  const dismiss = useEffectEvent(() => onClose());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && dismiss();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start - 350) / 700);
      setShown(Math.round(Math.max(0, t) * xp));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [xp]);

  // Fades away on its own, unless kept open.
  useEffect(() => {
    if (pinned) return;
    // A line to read (the day's welcome) gets longer before it fades.
    const fadeAt = hasExtra ? 7000 : 2800;
    const fade = setTimeout(() => setLeaving(true), fadeAt);
    const done = setTimeout(() => dismiss(), fadeAt + 500);
    return () => {
      clearTimeout(fade);
      clearTimeout(done);
    };
  }, [pinned, hasExtra]);

  return createPortal(
    <div className={`pointer-events-none fixed inset-0 z-[60] flex justify-center ${banner ? "items-start px-3 pt-[max(12px,env(safe-area-inset-top))]" : "items-center p-6"} ${leaving ? "pc-leave" : ""}`} role="status" aria-live="polite">
      <div className="relative">
        <div aria-hidden className={`pointer-events-none absolute left-1/2 top-1/2 ${banner ? "hidden" : ""}`}>
          {PIECES.map((p, i) => (
            <span
              key={i}
              className="pc-confetti absolute block"
              style={
                {
                  width: p.round ? 8 : 7,
                  height: p.round ? 8 : 12,
                  marginLeft: -4,
                  marginTop: -5,
                  borderRadius: p.round ? 999 : 2,
                  background: p.color,
                  "--dx": `${p.dx}px`,
                  "--dy": `${p.dy}px`,
                  "--rot": `${p.rot}deg`,
                  animationDelay: `${p.delay}ms`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>

        <div
          className={`pc-card parchment pointer-events-auto relative flex flex-col rounded-2xl ${banner ? "pc-banner w-[min(440px,94vw)] items-center gap-1 px-4 pb-2.5 pt-2.5 text-center" : "w-[290px] items-center gap-2 px-6 pb-5 pt-5 text-center"}`}
        >
          <p className={`font-display m-0 leading-none ${banner ? "text-[19px]" : "text-[25px]"}`} style={{ color: "var(--t-ink)" }}>
            {heading}
          </p>
          {title && (
            <p className="m-0 line-clamp-2 text-[14.5px] italic leading-snug" style={{ color: "#5a4a30" }}>
              {title}
            </p>
          )}
          {extra && (
            // Touching it keeps the card open.
            <div className="w-full" onPointerDownCapture={() => (setPinned(true), setLeaving(false))}>
              {extra}
            </div>
          )}

          {!noBar && <div className="mt-1 w-full">
            <div className="h-2.5 w-full overflow-hidden rounded-full" style={{ background: "rgba(70,50,20,.18)", boxShadow: "inset 0 1px 2px rgba(0,0,0,.2)" }}>
              <div
                className="pc-fill h-full rounded-full"
                style={
                  {
                    "--from": `${fromPct}%`,
                    "--to": `${toPct}%`,
                    width: `${toPct}%`,
                    background: "linear-gradient(90deg, #b8913f, #e2bf63 60%, #8fc46a)",
                  } as React.CSSProperties
                }
              />
            </div>
            <p className="m-0 mt-1 text-[12.5px] tabular-nums" style={{ color: "#5a4a30" }}>
              {barCaption ?? (steps ? `${steps.done} of ${steps.total} steps · ${toPct}%` : `${fromPct}% → ${toPct}%`)}
            </p>
          </div>}

          {(line || chip) && (
            <p className="m-0 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[15px] font-semibold tabular-nums" style={{ color: "var(--t-ink)" }}>
              {chip && (
                <span className="rounded-full px-2.5 py-0.5 text-[13px] font-bold" style={{ background: "radial-gradient(circle at 32% 28%, #f6dc8e, #d9b45f 55%, #a88a3f)", color: "#2a1c10", border: "1px solid #5a4520" }}>
                  {chip}
                </span>
              )}
              {line && <span>{line}</span>}
            </p>
          )}

          <p className="pc-xp m-0 mt-1 text-[34px] font-bold leading-none tabular-nums" style={{ color: "var(--t-xp)" }}>
            {onXp && (edited !== null || shown === xp) ? (
              <>
                +
                <InlineNumber value={edited ?? xp} onChange={(n) => (setEdited(n), onXp(n))} min={0} max={xpMax} suffix=" XP" label="XP for this (tap to change)" />
              </>
            ) : (
              <>+{shown} XP</>
            )}
          </p>
          {onXp && (
            <p className="m-0 text-[12px]" style={{ color: "#7a6a4a" }}>
              tap the XP to change it
            </p>
          )}
          {coinsEarned > 0 && (
            <p className="m-0 flex items-center gap-1.5 text-[14px]" style={{ color: "#5a4a30" }}>
              <CoinIcon size={16} /> +{coinsEarned} {coinsEarned === 1 ? "coin" : "coins"}
            </p>
          )}
          {felt && (
            <div className="mt-1 w-full">
              <FeltAsk target={felt} size={26} />
            </div>
          )}
          <button
            type="button"
            onClick={() => (pinned ? onClose() : (setPinned(true), setLeaving(false)))}
            className="pointer-events-auto mt-1 rounded-full border px-3 py-1 text-[13px]"
            style={{ borderColor: "#b39a6a", color: "#5a4a30" }}
          >
            {pinned ? "Close" : "Keep this open"}
          </button>
          {onUndo && (
            // Taken by mistake? Back it comes, XP and coins with it (the quest screen's Undo, on every completion).
            <button type="button" onClick={() => (onUndo(), onClose())} className="pointer-events-auto -mt-0.5 cursor-pointer text-[13.5px] underline underline-offset-2" style={{ color: "#5a4a30" }}>
              {undoLabel}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
