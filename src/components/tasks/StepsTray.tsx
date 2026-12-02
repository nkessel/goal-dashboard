"use client";

import { Linked } from "@/components/ui/Linked";
import { progressWords } from "@/lib/progress-words";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { listQuestStepsAction, saveQuestStepsAction, setTaskProgressAction } from "@/app/actions";
import { celebrateProgress } from "@/components/celebration/QuestCelebrationHost";
import { descendants, parentKeys, stepPayload, stepsShare, treeOrder, type StepDraft } from "@/lib/quest-steps";
import type { Task } from "@/lib/data/types";

/**
 * Slides out under a quest card that has steps: tick them off right there.
 * Ticking pulls the quest's progress (and its share of the XP) up, like the
 * editor does; with every step done it offers to complete the quest.
 */
export function StepsTray({ task, isAdventure, onEdit, onComplete }: { task: Task; isAdventure: boolean; onEdit: () => void; onComplete: () => void }) {
  const router = useRouter();
  const [steps, setSteps] = useState<StepDraft[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pop, setPop] = useState<number | null>(null);
  const [, start] = useTransition();
  // Its own tick is still saving: a reload then would put back what the server had before it.
  const saving = useRef(0);
  // Reloads when the quest's step counts change from elsewhere (ticked in the quest editor, owner's
  // note 367d6ccd: the tray kept showing them undone after the editor closed).
  useEffect(() => {
    if (saving.current > 0) return;
    let current = true;
    listQuestStepsAction(task.id).then(
      (rows) => {
        if (current && saving.current === 0) setSteps(treeOrder((rows ?? []).map((r) => ({ key: r.id, id: r.id, title: r.title, done: r.done, xp: r.xp ?? 0, coins: r.coins ?? 0, minutes: r.minutes ?? null, statSplit: r.stat_split ?? null, weight: r.weight ?? null, progress: r.progress ?? (r.done ? 100 : 0), state: r.state ?? null, parentKey: r.parent_id ?? null, slotStart: r.scheduled_start ?? null, slotEnd: r.scheduled_end ?? null }))));
      },
      () => {
        if (current) setError("Couldn't load the sub-quests.");
      }
    );
    return () => {
      current = false;
    };
  }, [task.id, task.steps_done, task.steps_total]);

  const holders = steps ? parentKeys(steps) : new Set<string>();
  const live = (steps ?? []).filter((st) => !holders.has(st.key) && st.state !== "skipped");
  const allDone = live.length > 0 && live.every((st) => st.done);

  function tick(key: string, done: boolean) {
    if (!steps) return;
    const next = steps.map((st) => (st.key === key ? { ...st, done, progress: done ? 100 : 0, state: null } : st));
    setSteps(next);
    setError(null);
    saving.current += 1;
    start(async () => {
      try {
        const res = await saveQuestStepsAction(task.id, stepPayload(next)).finally(() => {
          saving.current -= 1;
        });
        let xp = res.xpEarned;
        // The steps carry the quest along: its progress rises to what they add up to (never down here).
        const share = stepsShare(next);
        if (share > (task.progress ?? 0) && share < 100) {
          const p = await setTaskProgressAction(task.id, share);
          xp += p.xpEarned;
          if (p.xpEarned > 0) celebrateProgress({ title: task.title, xp: p.xpEarned, coinsEarned: p.coinsEarned, fromPct: task.progress ?? 0, toPct: share, steps: { done: next.filter((s) => s.done).length, total: next.length } });
        }
        if (xp > 0) {
          setPop(xp);
          setTimeout(() => setPop(null), 1600);
        }
        router.refresh();
      } catch (e) {
        setSteps(steps);
        setError(e instanceof Error ? e.message : "Couldn't save that.");
      }
    });
  }

  // Groups (steps with steps inside) fold; the one holding your next step starts open.
  const nextKey = steps?.find((st) => !holders.has(st.key) && !st.done && st.state !== "skipped" && st.state !== "failed")?.key ?? null;
  const [openGroups, setOpenGroups] = useState<Set<string> | null>(null);
  const groupOpen = (key: string) => (openGroups ? openGroups.has(key) : !!(nextKey && steps && descendants(steps, key).has(nextKey)));
  const toggleGroup = (key: string) => {
    const now = new Set(steps ? [...holders].filter((k) => groupOpen(k)) : []);
    if (now.has(key)) now.delete(key);
    else now.add(key);
    setOpenGroups(now);
  };
  const doneCount = live.filter((x) => x.done).length;
  const pct = live.length ? Math.round((doneCount / live.length) * 100) : 0;
  const ink = isAdventure ? "#3a2a10" : "var(--t-ink)";
  const soft = isAdventure ? "#7a6440" : "var(--t-ink-soft)";

  const renderList = (parent: string | null, depth: number): React.ReactNode => {
    const here = (steps ?? []).filter((st) => (st.parentKey ?? null) === parent);
    if (!here.length) return null;
    return (
      <ul className="m-0 flex list-none flex-col p-0" style={depth ? { marginLeft: 11, paddingLeft: 10, borderLeft: `1.5px solid ${isAdventure ? "rgba(168,138,63,.35)" : "var(--t-card-border)"}` } : undefined}>
        {here.map((st) => {
          if (holders.has(st.key)) {
            const inside = [...descendants(steps!, st.key)].filter((k) => k !== st.key && !holders.has(k)).map((k) => steps!.find((y) => y.key === k)!);
            const done = inside.filter((x) => x.done || x.state === "skipped").length;
            const open = groupOpen(st.key);
            const all = inside.length > 0 && done === inside.length;
            return (
              <li key={st.key} className="flex flex-col">
                <button type="button" onClick={() => toggleGroup(st.key)} aria-expanded={open} className="step-group flex min-h-9 w-full items-center gap-2 rounded-lg px-1 text-left">
                  <GroupRing done={done} total={inside.length} isAdventure={isAdventure} />
                  <span className={`min-w-0 flex-1 truncate text-[14px] font-semibold ${all ? "opacity-60" : ""}`} style={{ color: ink }}>
                    {st.title}
                  </span>
                  <span className="text-[11.5px] tabular-nums" style={{ color: soft }}>
                    {progressWords(done, inside.length)}
                  </span>
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0 transition-transform duration-300" style={{ color: soft, transform: open ? "rotate(180deg)" : undefined }}>
                    <path d="M5.5 9l6.5 6.5L18.5 9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                <div className="drawer-body" data-open={open ? "true" : "false"}>
                  <div className="drawer-inner" inert={!open}>
                    {renderList(st.key, depth + 1)}
                  </div>
                </div>
              </li>
            );
          }
          const struck = st.state === "skipped" || st.state === "failed";
          const checked = st.done;
          return (
            <li key={st.key}>
              <label className={`step-row flex min-h-9 items-center gap-2.5 rounded-xl px-2 py-1.5 ${struck ? "" : "cursor-pointer"}`}>
                <input type="checkbox" checked={checked} disabled={struck} onChange={(e) => tick(st.key, e.target.checked)} className="peer sr-only" />
                <span
                  aria-hidden
                  className="step-check flex h-[22px] w-[22px] shrink-0 items-center justify-center peer-focus-visible:ring-2 peer-focus-visible:ring-[#8a6116]"
                  style={
                    checked
                      ? isAdventure
                        ? { background: "radial-gradient(circle at 35% 30%, #fff0bd, #e2bb5c 55%, #a88a3f)", border: "1.5px solid #4a3913", boxShadow: "0 0 6px rgba(242,210,126,.5), inset 0 1px 0 rgba(255,255,255,.6)" }
                        : { border: "1.5px solid var(--t-good)", background: "var(--t-good)" }
                      : { background: "radial-gradient(circle at 40% 35%, #fffaf0, #efe2c2)", border: `1.5px solid ${isAdventure ? "#b39a6a" : "var(--t-card-border)"}`, boxShadow: "inset 0 1px 2px rgba(0,0,0,.14), 0 1px 0 rgba(255,255,255,.7)" }
                  }
                >
                  {checked && (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" className="gold-check-draw">
                      <path d="M5 12.5l4.5 4.5L19 7.5" stroke={isAdventure ? "#3a2a10" : "#fff"} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </span>
                <span className={`min-w-0 flex-1 text-[14px] leading-snug transition-opacity duration-300 ${checked || struck ? "line-through opacity-55" : ""}`} style={{ color: ink }}>
                  {/* A web address in a step opens (course quests: "links work in the steps", owner Nov 3). */}
                  <Linked text={st.title} />
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <div
      // Its own little panel just under the card (it used to tuck under the card's rounded edge, which looked
      // like the two overlapped; owner, asked 3 times). Steps stay in their own order, done or not, with no "Next" tag.
      className={`steps-tray relative mx-2 px-3 pb-2.5 pt-3 ${isAdventure ? "steps-tray-adv" : "rounded-2xl"}`}
      onClick={(e) => e.stopPropagation()}
      // A scroll unrolled from under the card: parchment, a gilded hairline inside the edge.
      style={
        isAdventure
          ? undefined
          : { background: "var(--t-card)", border: "1px solid var(--t-card-border)", boxShadow: "0 4px 10px rgba(60,40,10,.12)" }
      }
    >
      <div className="relative z-[1] flex flex-col">
        {steps && steps.length > 0 && (
          // How far along: a gilded bar that fills as you tick. Not shown at 0% (owner: "demotivating").
          <div className="mb-2 flex items-center gap-2.5 px-2">
            <span className={isAdventure ? "font-display text-[16px]" : "text-[12px] font-bold uppercase tracking-wide"} style={{ color: isAdventure ? "#6b4a12" : soft }}>
              Sub-quests
            </span>
            {/* No bar or "0% done" until one is under way (UI standards: no 0%); "3 sub-quests" says what's there. */}
            {pct > 0 ? (
              <span className="relative h-[8px] flex-1 overflow-hidden rounded-full" style={{ background: "rgba(90,64,20,.14)", boxShadow: "inset 0 1px 2px rgba(0,0,0,.2), 0 1px 0 rgba(255,255,255,.6)" }}>
                <span className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ease-out" style={{ width: `${pct}%`, background: "linear-gradient(90deg,#c99a3a,#f2d27e)", boxShadow: "0 0 6px rgba(242,210,126,.6)" }} />
              </span>
            ) : (
              <span className="flex-1" />
            )}
            <span className="text-[12px] tabular-nums" style={{ color: soft }}>
              {pct > 0 ? `${pct}% done · ` : ""}
              {progressWords(doneCount, live.length)}
            </span>
              </>
            ) : (
              <span className="text-[12px]" style={{ color: soft }}>{progressWords(doneCount, live.length)}</span>
            )}
          </div>
        )}
        {steps === null && !error && (
          <p className="m-0 px-1 text-[13px] italic" style={{ color: soft }}>
            Unrolling the steps…
          </p>
        )}
        {steps && <div className="max-h-[320px] overflow-y-auto overscroll-contain pr-0.5">{renderList(null, 0)}</div>}
        {error && (
          <p role="alert" className="m-0 text-[13px]" style={{ color: "var(--t-warn)" }}>
            {error}
          </p>
        )}
        <div className="mt-1.5 flex items-center gap-2.5 px-1 text-[13px]">
          {pop !== null && (
            <span aria-live="polite" className="xp-pop font-bold" style={{ color: "var(--t-xp)" }}>
              +{pop} XP
            </span>
          )}
          {allDone && (
            <button type="button" onClick={onComplete} className={`reveal h-8 rounded-full px-3 text-[13px] font-semibold ${isAdventure ? "one-thing-primary" : ""}`} style={isAdventure ? undefined : { background: "linear-gradient(180deg,#8fae7a,#6f8f5c)", color: "#fbf6e8", border: "1px solid #56703f" }}>
              All done · complete it
            </button>
          )}
          <button type="button" onClick={onEdit} className="ml-auto flex h-7 items-center gap-1 rounded-full px-2 text-[12.5px] font-semibold" style={{ color: soft }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M4 20h4L19 9l-4-4L4 16v4z" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
            </svg>
            Edit sub-quests
          </button>
        </div>
      </div>
    </div>
  );
}

/** A group's progress: a small gilded ring that closes as its steps are done. */
function GroupRing({ done, total, isAdventure }: { done: number; total: number; isAdventure: boolean }) {
  const r = 7.5;
  const c = 2 * Math.PI * r;
  const f = total ? done / total : 0;
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden className="shrink-0">
      <circle cx="10" cy="10" r={r} fill="none" stroke={isAdventure ? "rgba(139,112,64,.3)" : "var(--t-card-border)"} strokeWidth="2.5" />
      <circle cx="10" cy="10" r={r} fill="none" stroke={isAdventure ? "#c99a3a" : "var(--t-good)"} strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${c * f} ${c}`} transform="rotate(-90 10 10)" style={{ transition: "stroke-dasharray 400ms ease-out" }} />
      {f === 1 && <path d="M6.5 10.2l2.3 2.3 4.7-4.9" stroke={isAdventure ? "#6b4a12" : "var(--t-good)"} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}
