"use client";

import { useEffect, useRef, useState } from "react";
import { getStatsAction, setStatsAction } from "@/app/actions";
import { DEFAULT_STATS, cleanStatName, setShare, statAbbr, type StatSplit } from "@/lib/stats";
import { Fold } from "@/components/ui/Fold";
import { CloseIcon } from "@/components/ui/Icons";

/**
 * "Stats" under a quest's XP reward: slide a share of the XP to each
 * character stat (all 0% by default). XP sent to stats doesn't fill the main
 * level meter. Past 100%, the stat chosen last gives up the difference (then
 * the one before it); lowering a stat again gives back what it took. Their order (and removing
 * one) lives in Settings → Stats.
 */
export function StatSplitEditor({
  xp,
  split,
  onChange,
  isAdventure,
  open: openProp,
  onOpenChange,
}: {
  /** Opened from outside (the "Add to stats" button under the XP reward's title); the tray's own link is then left out. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  xp: number;
  split: StatSplit;
  onChange: (next: StatSplit) => void;
  isAdventure: boolean;
}) {
  // Folded away by default: sharing XP with stats is an option, not a step.
  const [openOwn, setOpenOwn] = useState(false);
  const controlled = openProp !== undefined;
  const open = controlled ? openProp : openOwn;
  const setOpen = (v: boolean | ((o: boolean) => boolean)) => {
    const next = typeof v === "function" ? v(open) : v;
    if (controlled) onOpenChange?.(next);
    else setOpenOwn(next);
  };
  const [stats, setStats] = useState<string[]>([...DEFAULT_STATS]);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  // What each stat took from the others on its way up, to give back on its way down.
  const borrowed = useRef<Record<string, Record<string, number>>>({});
  // The order stats were chosen in (the last one gives way first).
  const picked = useRef<string[]>(Object.keys(split));

  useEffect(() => {
    let live = true;
    getStatsAction()
      .then((r) => live && setStats(r.stats))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  // Stats named in this quest's split but no longer in the list still show.
  const shown = [...stats, ...Object.keys(split).filter((k) => !stats.includes(k))];
  const total = Object.values(split).reduce((a, b) => a + b, 0);
  const toStats = Math.round((xp * total) / 100);

  function changeShare(stat: string, pct: number) {
    const prev = split;
    if (!(prev[stat] > 0) && pct > 0) picked.current = [...picked.current.filter((k) => k !== stat), stat];
    const next = setShare(prev, stat, pct, picked.current);
    const d = (next[stat] ?? 0) - (prev[stat] ?? 0);
    const lent = { ...(borrowed.current[stat] ?? {}) };
    if (d > 0) {
      for (const k of Object.keys(prev)) {
        const took = (prev[k] ?? 0) - (next[k] ?? 0);
        if (k !== stat && took > 0) lent[k] = (lent[k] ?? 0) + took;
      }
    } else if (d < 0) {
      let back = -d;
      for (const k of Object.keys(lent)) {
        const give = Math.min(lent[k], back);
        if (give <= 0) continue;
        next[k] = (next[k] ?? 0) + give;
        lent[k] -= give;
        back -= give;
        if (!lent[k]) delete lent[k];
      }
    }
    borrowed.current[stat] = lent;
    onChange(next);
  }

  function add() {
    const n = cleanStatName(name);
    setName("");
    setAdding(false);
    if (!n || stats.some((s) => s.toLowerCase() === n.toLowerCase())) return;
    const next = [...stats, n];
    setStats(next);
    void setStatsAction(next).catch(() => {});
  }

  const soft = "var(--t-ink-soft)";
  return (
    <div className={`${controlled ? "" : "-mt-1 "}flex flex-col gap-1.5`}>
      {/* A quiet link under the XP: share some of it with your character stats. */}
      {!controlled && (
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex items-center gap-1 self-start text-[12px] underline-offset-2 hover:underline" style={{ color: soft }}>
        <svg width="9" height="9" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0 transition-transform" style={{ transform: open ? "rotate(90deg)" : undefined }}>
          <path d="M9 5l7 7-7 7" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {total === 0 ? "Share XP with your stats" : `${toStats} XP to stats · ${xp - toStats} to your level`}
      </button>
      )}

      <Fold open={!!open}>
        <div
          className="reveal flex flex-col gap-1.5 rounded-xl px-3 py-2.5"
          // One dark, even panel; the text inside turns light to match.
          style={{ background: "#2b2214", border: "1.5px solid #8a6c2c", ["--t-ink" as string]: "#f3e7cb", ["--t-ink-soft" as string]: "rgba(243,231,203,.7)", color: "#f3e7cb" }}
        >
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {shown.map((stat) => (
              <StatRow key={stat} stat={stat} pct={split[stat] ?? 0} xp={Math.round((xp * (split[stat] ?? 0)) / 100)} isAdventure={isAdventure} onPct={(p) => changeShare(stat, p)} />
            ))}
          </ul>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {adding ? (
              <span className="reveal flex min-w-0 flex-1 items-center gap-1.5">
                <input
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      add();
                    }
                    if (e.key === "Escape") {
                      e.stopPropagation();
                      setAdding(false);
                    }
                  }}
                  maxLength={24}
                  placeholder="Name it, e.g. Creativity"
                  // bare-input: the parchment field look (a light wash) made this dark tray's field unreadable (owner, Nov 5).
                  // No browser focus ring (blue on iPhone, owner Nov 19): the gold rim brightens instead; 16px so iOS doesn't zoom.
                  className="bare-input h-9 min-w-0 flex-1 rounded-full border px-3.5 text-[16px] outline-none placeholder:italic placeholder:text-[rgba(243,231,203,.45)] focus:outline-none focus:border-[#f2d58a]!"
                  style={{ borderColor: "#8a6c2c", background: "rgba(0,0,0,.25)", color: "#f3e7cb", boxShadow: "inset 0 1px 3px rgba(0,0,0,.5)" }}
                />
                <button type="button" onClick={add} disabled={!name.trim()} className="h-9 rounded-full px-3.5 text-[13.5px] font-bold disabled:opacity-50" style={{ background: "radial-gradient(circle at 35% 30%, #f6dc8e, #d9b45f 55%, #a88a3f)", border: "1.5px solid #4a3913", color: "#2a1c10" }}>
                  Add
                </button>
                <button type="button" onClick={() => setAdding(false)} aria-label="Cancel" className="flex h-9 w-7 items-center justify-center text-[17px]" style={{ color: soft }}>
                  <CloseIcon size={10} />
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="hover-glow flex h-8 items-center gap-1.5 rounded-full pl-1 pr-3 text-[13px] font-semibold"
                style={{ background: "linear-gradient(180deg, rgba(242,213,138,.16), rgba(242,213,138,.06))", border: "1px solid rgba(217,180,95,.55)", color: "#f3e7cb" }}
              >
                <span aria-hidden className="flex h-6 w-6 items-center justify-center rounded-full text-[15px] font-bold leading-none" style={{ background: "radial-gradient(circle at 35% 30%, #f6dc8e, #d9b45f 55%, #a88a3f)", color: "#2a1c10", border: "1px solid #4a3913" }}>
                  +
                </span>
                A new stat
              </button>
            )}
            {total > 0 && !adding && (
              <button type="button" onClick={() => ((borrowed.current = {}), onChange({}))} className="ml-auto text-[13px] underline underline-offset-2" style={{ color: soft }}>
                Clear
              </button>
            )}
          </div>
          {/* What's left goes to your level, so the shares needn't add up to 100 (owner, Nov 5: "why doesn't it add up to 100?"). */}
          <p className="m-0 text-[12.5px]" style={{ color: soft }}>
            {/* The share left stands out (owner, Nov 16: "make the % amount left to give to stats be more visible"). */}
            {total >= 100 ? "All of it goes to your stats: raising one now takes from the others." : (
              <>
                <b className="text-[14px] tabular-nums" style={{ color: "var(--t-ink)" }}>{100 - total}% left to share</b> · it goes to your level ({xp - toStats} XP)
              </>
            )}
          </p>
          {/* Save closes the tray; the button above then names what each stat gets (owner, Nov 5). */}
          <button type="button" onClick={() => setOpen(false)} className="h-8 self-end rounded-full px-4 text-[13.5px] font-bold" style={{ background: "radial-gradient(circle at 35% 30%, #f6dc8e, #d9b45f 55%, #a88a3f)", border: "1.5px solid #4a3913", color: "#2a1c10" }}>
            Save
          </button>
        </div>
      </Fold>
    </div>
  );
}

function StatRow({ stat, pct, xp, isAdventure, onPct }: { stat: string; pct: number; xp: number; isAdventure: boolean; onPct: (p: number) => void }) {
  const step = "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[16px] font-bold leading-none disabled:opacity-30";
  const stepStyle = { border: "1px solid rgba(217,180,95,.5)", color: "#f2d58a", background: "rgba(0,0,0,.2)" };
  return (
    <li className="flex items-center gap-1.5">
      <span className="font-display w-8 shrink-0 text-center text-[11px] font-bold tracking-wide" style={{ color: "#d9b45f" }} title={stat}>
        {statAbbr(stat)}
      </span>
      {/* The whole name on one line, never broken mid-word (owner saw "Intellige / nce", Nov 22). */}
      <span className="min-w-0 flex-1 truncate text-[14px] leading-tight sm:w-[92px] sm:flex-none sm:shrink-0" style={{ color: "var(--t-ink)" }} title={stat}>
        {stat}
      </span>
      <button type="button" onClick={() => onPct(pct - 5)} disabled={pct <= 0} aria-label={`Less XP to ${stat}`} className={step} style={stepStyle}>
        −
      </button>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={pct}
        onChange={(e) => onPct(Number(e.target.value))}
        aria-label={`Share of XP to ${stat}`}
        // Phones: no room for a working slider beside the name (it shrank to its knob), so − and + do it (owner, Nov 19).
        className={isAdventure ? "gilded-range hidden h-8 min-w-0 flex-1 sm:block" : "hidden h-8 min-w-0 flex-1 sm:block"}
        style={isAdventure ? { ["--p" as string]: `${pct}%` } : { accentColor: "var(--t-accent)" }}
      />
      <button type="button" onClick={() => onPct(pct + 5)} disabled={pct >= 100} aria-label={`More XP to ${stat}`} className={step} style={stepStyle}>
        +
      </button>
      <span className={`${pct ? "w-[44px]" : "w-0"} shrink-0 text-right text-[13px] tabular-nums`} style={{ color: pct ? "var(--t-ink)" : "var(--t-ink-soft)", fontWeight: pct ? 700 : 400 }}>
        {/* Nothing at 0 (owner: "the 0% indicators are demotivating"); the share shows once it's given. */}
        {pct > 0 && (
          <>
            {pct}%<span className="block text-[11px] font-normal" style={{ color: "var(--t-ink-soft)" }}>{xp} XP</span>
          </>
        )}
      </span>
    </li>
  );
}
