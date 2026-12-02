"use client";

import { useEffect, useState } from "react";
import { saveSitAction, setSitCoinsAction, setSitXpAction, undoSitAction } from "@/app/actions";
import { celebrateProgress } from "@/components/celebration/QuestCelebrationHost";
import { PlayIcon } from "@/components/ui/Icons";
import type { RiteView } from "@/components/evening/EveningRites";
import { sitClock, sitXp } from "@/lib/habit-sits";
import { habitSitsNow, setHabitSits } from "@/lib/use-habit-sits";
import { clearSit, pauseSit, sitSpent, startSit, useSit } from "@/lib/sit-timer";
import { xpGained } from "@/lib/xp-live";

/**
 * The meditation timer on a habit (owner, Nov 28: MT-1A). It reuses Focus mode's timer look (the digits, the 12px
 * brown status line, the gold Pause / Resume, an underline Reset only while paused) and counts up. The card's play
 * button starts a sit and this panel opens inside the card; the ⋯ menu's Focus mode shows the very same sit full screen.
 */

/** The habit's timer settings, as the store wants them. */
const cfgOf = (h: RiteView) => ({ bellStart: !!h.bell_start, end: h.bell_end_minutes ?? null });

/** A clock that ticks while `on`. */
function useNow(on: boolean) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [on]);
  return now;
}

/** What a saved sit pays on the card: tell Today the habit is done (or open again), and refresh. */
export const SIT_DONE = "habit-sit-done";
const announce = (riteId: string, done: boolean) => window.dispatchEvent(new CustomEvent(SIT_DONE, { detail: { riteId, done } }));

/** The completion card for a saved sit (MT-4A, MT-8A): the app's habit celebration, with Undo this sit. */
function celebrateSit(h: RiteView, day: string, res: Awaited<ReturnType<typeof saveSitAction>>) {
  // What this sit has paid so far (the XP can be changed on the card).
  let paid = res.xp;
  celebrateProgress({
    title: h.title,
    habit: true,
    fromPct: 0,
    toPct: 100,
    xp: res.xp,
    xpMax: 999,
    coinsEarned: res.coinsEarned,
    // A new best gets its moment; an ordinary sit is just its time (8A).
    ...(res.newBest ? { chip: `New best ${sitClock(res.seconds)}` } : { line: `${sitClock(res.seconds)} sat` }),
    felt: { kind: "habit", riteId: h.id, day },
    onXp: (n) => {
      const before = paid;
      paid = n;
      xpGained(n - before);
      return setSitXpAction(h.id, day, res.id, n)
        .then((r) => {
          const cur = habitSitsNow().today[h.id];
          if (cur) setHabitSits({ today: { ...habitSitsNow().today, [h.id]: { ...cur, xp: r.dayXp } } });
        })
        .catch(() => {});
    },
    onCoins: (n) => setSitCoinsAction(h.id, day, res.id, n).catch(() => {}),
    onUndo: () => {
      xpGained(-paid);
      const left = (habitSitsNow().today[h.id]?.n ?? 1) - 1;
      announce(h.id, left > 0);
      void undoSitAction(h.id, day, res.id)
        .then((r) => {
          const best = { ...habitSitsNow().best };
          if (r.best) best[h.id] = r.best;
          else delete best[h.id];
          setHabitSits({ best, today: { ...habitSitsNow().today, [h.id]: { n: r.n, seconds: r.daySeconds, xp: r.dayXp } } });
          announce(h.id, r.n > 0);
        })
        .catch(() => xpGained(paid));
    },
  });
}

/** Save what's been sat: pays by the second, ticks the habit, opens the completion card. Returns an error line, or null. */
export async function saveSit(h: RiteView, day: string, seconds: number): Promise<string | null> {
  const secs = Math.round(seconds);
  if (secs < 1) return "Sit a little first.";
  try {
    const res = await saveSitAction(h.id, day, secs);
    pauseSit(h.id);
    clearSit(h.id);
    xpGained(res.xp);
    setHabitSits({ best: { ...habitSitsNow().best, [h.id]: res.best }, today: { ...habitSitsNow().today, [h.id]: { n: res.n, seconds: res.daySeconds, xp: res.dayXp } } });
    announce(h.id, true);
    celebrateSit(h, day, res);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : "Couldn't save that.";
  }
}

/** The play button on the card (MT-1A). Hidden while a sit is on, since the panel has its own Pause. */
export function SitPlay({ habit }: { habit: RiteView }) {
  const sit = useSit(habit.id);
  if (sit) return null;
  return (
    <button
      type="button"
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onClick={() => startSit(habit.id, cfgOf(habit))}
      data-sit-play
      aria-label={`Start a timed sit: ${habit.title}`}
      title="Start the timer"
      className="one-thing-primary relative z-[1] flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
    >
      <PlayIcon size={17} />
    </button>
  );
}

/**
 * The right side of a timer habit's card: the rate before you sit ("10 XP / min"), "Sitting now" with the XP so far while
 * a sit is on (MT-1A), and the day's XP total once there are sits (MT-6A). Your best never shows here (MT-2).
 */
export function SitCardXp({ habit, xpToday }: { habit: RiteView; xpToday: number | null }) {
  const sit = useSit(habit.id);
  const now = useNow(sit?.runStart != null);
  if (sit) {
    const xp = sitXp(sitSpent(sit, now || sit.runStart || 0), habit.timer_xp_per_minute ?? 0);
    return (
      <>
        <span className="text-[12.5px] font-semibold leading-none" style={{ color: "var(--t-ink-soft)" }}>
          {sit.runStart !== null ? "Sitting now" : "Paused"}
        </span>
        <span className="flex items-center gap-1.5 text-[15px] font-bold tabular-nums" style={{ color: "var(--t-xp)" }} data-sit-xp>
          +{xp} XP
        </span>
      </>
    );
  }
  return (
    <span className="flex items-center gap-1.5 text-[15px] font-bold tabular-nums" style={{ color: "var(--t-xp)" }}>
      {xpToday !== null ? `+${xpToday} XP` : `${habit.timer_xp_per_minute} XP / min`}
    </span>
  );
}

/**
 * The timer inside the card (and in Focus mode): digits, "Sitting… · Best 12:30", the gold Pause / Resume, an underline
 * Reset only while paused, and a green Save under it. The best shows only while a sit is on (MT-2); Reset asks first (MT-3A).
 */
export function SitPanel({ habit, day, best, onSaved, startable = false }: { habit: RiteView; day: string; best: number; onSaved?: () => void; /** Full screen: with no sit yet, show 0:00 and a Start button. */ startable?: boolean }) {
  const sit = useSit(habit.id);
  const running = sit?.runStart != null;
  const now = useNow(running);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!sit && !startable) return null;
  if (!sit)
    return (
      <div data-sit-panel className="relative z-[1] flex w-full items-center gap-3 rounded-2xl px-3 py-2.5" style={{ background: "rgba(120,90,40,.1)", border: "1px solid rgba(139,112,64,.35)" }}>
        <div className="flex min-w-0 flex-1 flex-col items-start">
          <span className="font-display text-[26px] leading-none tabular-nums" style={{ color: "var(--t-ink)" }}>
            0:00
          </span>
          <span className="text-[12px]" style={{ color: "#6b5534" }}>
            {habit.timer_xp_per_minute} XP / min
          </span>
        </div>
        <button type="button" onClick={() => startSit(habit.id, cfgOf(habit))} className="one-thing-primary h-10 min-w-[84px] rounded-full px-4 text-[15px] font-bold">
          Start
        </button>
      </div>
    );
  const spent = sitSpent(sit, running ? now || sit.runStart! : 0);
  const secs = Math.floor(spent);
  const paused = !running;

  return (
    <div
      data-sit-panel
      className="reveal relative z-[1] flex w-full flex-col gap-2 rounded-2xl px-3 py-2.5"
      style={{ background: "rgba(120,90,40,.1)", border: "1px solid rgba(139,112,64,.35)" }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col items-start">
          <span className="font-display text-[26px] leading-none tabular-nums" style={{ color: "var(--t-ink)" }} data-sit-clock>
            {sitClock(secs)}
          </span>
          <span className="text-[12px]" style={{ color: "#6b5534" }}>
            {paused ? "Paused" : "Sitting…"}
            {best > 0 ? ` · Best ${sitClock(best)}` : ""}
          </span>
        </div>
        {paused && !confirming && secs > 0 && (
          <button type="button" onClick={() => setConfirming(true)} className="h-10 rounded-full px-2 text-[14px] underline" style={{ color: "#6b5534" }}>
            Reset
          </button>
        )}
        <button
          type="button"
          onClick={() => (running ? pauseSit(habit.id) : startSit(habit.id, cfgOf(habit)))}
          className="one-thing-primary h-10 min-w-[84px] rounded-full px-4 text-[15px] font-bold"
        >
          {running ? "Pause" : "Resume"}
        </button>
      </div>
      {confirming ? (
        <div role="alertdialog" aria-label="Reset this sit?" className="reveal flex flex-col gap-2">
          <p className="m-0 text-[14.5px] leading-snug" style={{ color: "var(--t-ink)" }}>
            Reset this {sitClock(secs)} sit? It won&apos;t be saved.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setConfirming(false);
                clearSit(habit.id);
              }}
              className="h-10 flex-1 rounded-full text-[15px] font-bold"
              style={{ background: "var(--t-warn)", color: "#fff" }}
            >
              Reset
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="h-10 flex-1 rounded-full text-[15px] font-semibold" style={{ border: "1.5px solid #a58c66", color: "var(--t-ink)" }}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={saving || secs < 1}
          onClick={async () => {
            setSaving(true);
            setError(null);
            const err = await saveSit(habit, day, spent);
            setSaving(false);
            if (err) setError(err);
            else onSaved?.();
          }}
          className="h-11 w-full rounded-full text-[16px] font-bold disabled:opacity-60"
          style={{ background: "radial-gradient(circle at 35% 30%, #a8d88a, #58a04a 60%, #3d7a32)", border: "1.5px solid #2f5a26", color: "#fff", boxShadow: "0 3px 10px rgba(0,0,0,.25), inset 0 1px 0 rgba(255,255,255,.35)" }}
        >
          {saving ? "Saving…" : "Save"}
        </button>
      )}
      {error && (
        <p className="m-0 text-[13px] font-semibold" style={{ color: "var(--t-warn)" }}>
          {error}
        </p>
      )}
    </div>
  );
}

/** The panel under a card, only while a sit is on. */
export function SitPanelSlot({ habit, day, best }: { habit: RiteView; day: string; best: number }) {
  const sit = useSit(habit.id);
  if (!sit) return null;
  return (
    <div className="due-in relative z-[1] mt-1 flex w-full basis-full">
      <SitPanel habit={habit} day={day} best={best} />
    </div>
  );
}
