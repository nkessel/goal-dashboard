"use client";

import { InlineNumber } from "@/components/ui/InlineNumber";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { FeltTarget } from "@/app/felt-actions";
import { FeltAsk } from "@/components/ui/FeltAsk";
import { CoinIcon, PencilIcon, UndoIcon } from "@/components/ui/Icons";
import { coinsForXp } from "@/lib/coins";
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
  onXp?: (xp: number) => void | Promise<unknown>;
  /** Largest XP the number can be changed to (default 500). */
  xpMax?: number;
  /** A line under the bar ("7:40 sat"). */
  line?: string;
  /** A small gold chip beside that line ("New best 13:05"). */
  chip?: string;
  /** Takes it back (XP and coins out), as QuestComplete's Undo does: an underline link under Close. */
  onUndo?: () => void;
  undoLabel?: string;
  /**
   * This is a habit's completion (owner, Dec 2): "Habit completed", the time and date it was done, no bar, and the XP and
   * coins on one line with one ✎ that opens both to change. `onCoins` gets the coins the habit should have paid in all.
   */
  habit?: boolean;
  onCoins?: (coins: number) => void | Promise<unknown>;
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
  habit = false,
  onCoins,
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
  // A habit's completion: when it was done, and the XP / coins editor under the line.
  const [doneAt] = useState(() => (habit ? new Date() : null));
  const [editing, setEditing] = useState(false);
  const [xpDraft, setXpDraft] = useState(xp);
  const [coinAdj, setCoinAdj] = useState(coinsEarned - coinsForXp(xp));
  const saveTimer = useRef<number | undefined>(undefined);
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

  /** What the habit pays in coins now: the automatic coins for its XP plus whatever the owner added or took off. */
  const coinNow = (x: number, adj: number) => Math.max(0, coinsForXp(x) + adj);
  // The numbers change on the screen at once and reach the server a moment after the last nudge: XP first, then the coins
  // (which are worked out against that XP).
  const pending = useRef<{ xp?: number; coins?: number }>({});
  function flushSoon() {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      const p = pending.current;
      pending.current = {};
      if (p.xp !== undefined) await Promise.resolve(onXp?.(p.xp)).catch(() => {});
      if (p.coins !== undefined) await Promise.resolve(onCoins?.(p.coins)).catch(() => {});
    }, 450);
  }
  function setXp(n: number) {
    const v = Math.max(0, Math.min(xpMax, Math.round(Number(n) || 0)));
    setXpDraft(v);
    pending.current.xp = v;
    flushSoon();
  }
  function setCoins(n: number) {
    const v = Math.max(0, Math.min(1000, Math.round(n)));
    setCoinAdj(v - coinsForXp(xpDraft));
    pending.current.coins = v;
    flushSoon();
  }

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
            {habit ? "Habit completed" : heading}
          </p>
          {title && (
            <p className="m-0 line-clamp-2 text-[14.5px] italic leading-snug" style={{ color: "#5a4a30" }}>
              {title}
            </p>
          )}
          {doneAt && (
            <p className="m-0 text-[12.5px] tabular-nums" style={{ color: "#7a6a4a" }} data-habit-when>
              {doneAt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })} · {doneAt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
            </p>
          )}
          {extra && (
            // Touching it keeps the card open.
            <div className="w-full" onPointerDownCapture={() => (setPinned(true), setLeaving(false))}>
              {extra}
            </div>
          )}

          {!noBar && !habit && <div className="mt-1 w-full">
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

          {habit ? (
            <>
              <div className="mt-1 flex items-center justify-center gap-1.5">
                <p className="m-0 flex flex-wrap items-center justify-center gap-x-2 text-[22px] font-bold leading-none tabular-nums" data-habit-pay>
                  <span className="pc-xp" style={{ color: "var(--t-xp)" }}>+{editing || edited !== null ? xpDraft : shown} XP</span>
                  {(xpDraft > 0 || coinNow(xpDraft, coinAdj) > 0) && (
                    <span className="flex items-center gap-1 text-[16px] font-semibold" style={{ color: "#5a4a30" }}>
                      <CoinIcon size={16} /> +{coinNow(xpDraft, coinAdj)} {coinNow(xpDraft, coinAdj) === 1 ? "coin" : "coins"}
                    </span>
                  )}
                </p>
                {(onXp || onCoins) && (
                  <button
                    type="button"
                    onClick={() => (setEditing((v) => !v), setEdited(xpDraft), setPinned(true), setLeaving(false))}
                    aria-label="Change the XP and coins"
                    aria-expanded={editing}
                    title="Change the XP and coins"
                    data-habit-edit
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
                    style={{ color: "#8a6f2f", background: editing ? "rgba(217,180,95,.28)" : "transparent" }}
                  >
                    <PencilIcon size={15} />
                  </button>
                )}
              </div>
              {editing && (
                <div className="reveal flex w-full flex-col gap-2 text-left" data-habit-editor>
                  {onXp && (
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => setXp(Math.max(0, xpDraft - 5))} aria-label="5 XP less" title="−5 XP" className="xp-nudge flex h-9 shrink-0 items-center justify-center rounded-full px-2 text-[13px] font-bold tabular-nums">
                        −5
                      </button>
                      <input type="range" min={0} max={100} step={5} value={Math.min(100, xpDraft)} onChange={(e) => setXp(Number(e.target.value))} aria-label="XP reward" className="h-8 min-w-0 flex-1" style={{ accentColor: "var(--t-xp)" }} />
                      <button type="button" onClick={() => setXp(Math.min(xpMax, xpDraft + 5))} aria-label="5 XP more" title="+5 XP" className="xp-nudge flex h-9 shrink-0 items-center justify-center rounded-full px-2 text-[13px] font-bold tabular-nums">
                        +5
                      </button>
                      <span className="flex h-9 shrink-0 items-center gap-0.5">
                        <span className="xp-type flex h-full items-center pr-px">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={xpMax}
                            value={xpDraft}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) => setXp(Number(e.target.value))}
                            aria-label="XP amount"
                            className="bare-input h-full w-10 bg-transparent px-1 text-right text-[17px] font-bold tabular-nums focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                            style={{ color: "var(--t-xp)" }}
                          />
                        </span>
                        <span className="text-[12px] font-bold" style={{ color: "var(--t-xp)" }}>XP</span>
                      </span>
                    </div>
                  )}
                  {onCoins && (
                    <span className="flex h-9 w-fit shrink-0 items-center gap-0.5 rounded-lg border px-1" style={{ borderColor: "#b39a6a" }} title="Coins earned">
                      <button type="button" onClick={() => setCoins(coinNow(xpDraft, coinAdj) - 1)} aria-label="Fewer coins" className="flex h-7 w-6 items-center justify-center text-[17px] leading-none" style={{ color: "#7a6a4a" }}>
                        −
                      </button>
                      <CoinIcon size={16} />
                      <span className="min-w-5 text-center text-[15px] font-bold tabular-nums" aria-live="polite">{coinNow(xpDraft, coinAdj)}</span>
                      <button type="button" onClick={() => setCoins(coinNow(xpDraft, coinAdj) + 1)} aria-label="More coins" className="flex h-7 w-6 items-center justify-center text-[17px] leading-none" style={{ color: "#7a6a4a" }}>
                        +
                      </button>
                    </span>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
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
            </>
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
            <button type="button" onClick={() => (onUndo(), onClose())} className={`pointer-events-auto -mt-0.5 cursor-pointer text-[13.5px] ${habit ? "inline-flex items-center gap-1" : "underline underline-offset-2"}`} style={{ color: "#5a4a30" }}>
              {habit && <UndoIcon size={14} />}
              {habit ? "Undo" : undoLabel}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
