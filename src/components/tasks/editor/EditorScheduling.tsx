"use client";

import { useState } from "react";
import { Fold } from "@/components/ui/Fold";
import { CloseIcon } from "@/components/ui/Icons";
import { DateField } from "@/components/ui/DateField";
import { TimeRangePick } from "@/components/ui/TimeRangePick";
import { TimeToken } from "@/components/xp/NightFields";
import { MiniCalendar } from "@/components/calendar/MiniCalendar";
import { minutesOf, rangeWords } from "@/lib/auto-schedule";
import { WindowBar } from "@/components/ui/WindowBar";
import { saveCalCardLook, saveQuestWindow, useCalCardLook, useQuestWindow } from "@/lib/use-quest-cal";
import { addDaysYmd, ymd } from "@/lib/when";
import type { Task } from "@/lib/data/types";
import { EarlyBonusFields } from "../EarlyBonusFields";
import { slotWords } from "./dates";
import { applyWhenChoice, editorWhenFace, isRange, WHEN_RANGES, type WhenChoice } from "./when-state";
import type { useQuestScheduling } from "./use-quest-scheduling";

type Slot = { start: string; end: string };
type Early = { xp: number | null; coins: number | null; perDay: number | null; minDays?: number | null; by?: string | null };

const SOFT = "var(--t-ink-soft)";
const rule: React.CSSProperties = { borderColor: "rgba(139,112,64,.22)" };
const lit = (on: boolean) => (on ? "true" : undefined);
const pickCls = "qe-fact h-8 rounded-full px-2.5 text-[13px] font-semibold";
const linkCls = "text-[12.5px] font-semibold underline underline-offset-2";

function earlyWords(e: Early): string {
  if (e.xp === null) return "Automatic";
  if (!e.xp && !e.coins && !e.perDay) return "None";
  return [e.xp ? `${e.xp} XP` : "", e.coins ? `${e.coins} coin${e.coins === 1 ? "" : "s"}` : "", e.perDay ? `+${e.perDay} a day` : ""].filter(Boolean).join(" · ");
}

/**
 * The quest's When pill's panel (When 2, layout 5c, owner Nov 18): one "Complete by" question. Each date
 * is Flexible (a goal the auto-scheduler aims for; it never reads late) or Fixed (it has to be done by then).
 * Under it, only what applies: the early bonus (Fixed only), the time of day, and a time on the calendar.
 * Same picks and words as the import card's When panel (`imports/triage/AttrPills.tsx`).
 *
 * The values stay with the dialog, which saves and drafts them as before: a Fixed date is the due date,
 * a Flexible one is "plan within N days" (the list to schedule, `sched.rateWithin`). "Pick a time" opens the
 * mini calendar in place (When 3). WH-n and MC-n comments match the review codes.
 */
export function EditorScheduling({ task, doingNow, isAdventure, labelCls, fieldStyle, chipBorder, dueDate, setDueDate, dueTime, setDueTime, early, onEarlyChange, fixedSchedule, shownSlot, slot, setSlot, initialSlot, estimate, title, timeWindow, sched }: {
  task: Task | null;
  doingNow: boolean;
  isAdventure: boolean;
  labelCls: string;
  fieldStyle: React.CSSProperties;
  chipBorder: string;
  dueDate: string;
  setDueDate: (v: string) => void;
  dueTime: string;
  setDueTime: (v: string) => void;
  early: Early;
  onEarlyChange: (v: Early) => void;
  fixedSchedule: boolean;
  shownSlot: Slot | null;
  slot: Slot | null;
  setSlot: (s: Slot | null) => void;
  initialSlot: Slot | null;
  estimate: string;
  title: string;
  timeWindow: ReturnType<typeof useQuestWindow>;
  sched: ReturnType<typeof useQuestScheduling>;
}) {
  const { schedNote, whenOpen, setWhenOpen, addingSession, sessionNote, pickWhen, takeOffCalendar, planDays, rateWithin } = sched;
  const fields = { dueDate, dueTime, planDays };
  const fixed = !!dueDate;
  const set = dueDate !== "" || planDays !== null;
  // Picking: the quick picks and the Flexible · Fixed switch. Once set, they fold into one pill (tap it to change).
  const [picking, setPicking] = useState(!set);
  const [other, setOther] = useState(false);
  const [earlyOpen, setEarlyOpen] = useState(false);
  // Another session, while it's being picked on the mini calendar (added only on its button).
  const [extra, setExtra] = useState<Slot | null>(null);
  const [timeOpen, setTimeOpen] = useState(false);
  const [wantMode, setWantMode] = useState<"any" | "window" | "exact" | null>(null);
  // The clock is read once, when the panel opens (and again on each tap), never on every draw.
  const [now] = useState(() => new Date());
  const today = ymd(now);
  const choose = (c: WhenChoice) => {
    const next = applyWhenChoice(fields, c, new Date());
    if (next.dueDate !== dueDate) setDueDate(next.dueDate);
    if (next.dueTime !== dueTime) setDueTime(next.dueTime);
    if (next.planDays !== planDays) rateWithin(next.planDays);
    if (c.kind === "clear") {
      setPicking(true);
      setOther(false);
    }
  };
  const dayOf = fixed ? dueDate : planDays != null && !isRange(planDays) ? addDaysYmd(today, planDays) : null;
  const days = [
    { label: "Today", day: today },
    { label: "Tomorrow", day: addDaysYmd(today, 1) },
  ];
  const otherDay = dayOf && !days.some((d) => d.day === dayOf) ? dayOf : null;
  const face = editorWhenFace(fields, null, now);
  // The list's own "On the list" / "Off the list" words would repeat the line under the panel; errors still show.
  const note = schedNote && !/^(On|Off) the list/.test(schedNote) ? schedNote : null;

  const completeBy = (
    <div className="flex flex-col gap-2" data-when-panel>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={`${labelCls} shrink-0`}>Complete by</span>
        {picking || !set ? (
          <>
            {days.map((q) => (
              <button key={q.label} type="button" aria-pressed={dayOf === q.day} onClick={() => (dayOf === q.day ? choose({ kind: "clear" }) : choose({ kind: "day", day: q.day }))} className={pickCls} data-open={lit(dayOf === q.day)}>
                {q.label}
              </button>
            ))}
            {WHEN_RANGES.map((r) => {
              const on = !fixed && planDays === r.days;
              return (
                <button key={r.label} type="button" aria-pressed={on} onClick={() => (on ? choose({ kind: "clear" }) : choose({ kind: "range", days: r.days }))} className={pickCls} data-open={lit(on)}>
                  {r.label}
                </button>
              );
            })}
            <button type="button" aria-expanded={other} onClick={() => setOther((v) => !v)} className={pickCls} data-open={lit(other || !!otherDay)}>
              {otherDay ? face.words.replace(/^(By|Around) /, "") : "Other…"}
            </button>
          </>
        ) : (
          // WH-2: once set, the picks fold into one pill: dashed for Flexible, solid gold for Fixed, and a ×.
          <span className="inline-flex items-center gap-0.5">
            <button type="button" onClick={() => setPicking(true)} aria-label={`Change the date: ${face.words}`} className="qe-fact flex h-8 items-center rounded-full px-3 text-[13px] font-semibold" data-open={lit(fixed)} data-when-face style={{ borderStyle: fixed ? "solid" : "dashed", color: face.late ? "#a8321e" : undefined }}>
              {face.words}
            </button>
            <button type="button" onClick={() => choose({ kind: "clear" })} aria-label="No date" title="No date" className="flex h-8 w-6 items-center justify-center" style={{ color: SOFT }}>
              <CloseIcon size={10} />
            </button>
          </span>
        )}
      </div>
      <Fold open={other && (picking || !set)}>
        <div className="flex items-center gap-2 pb-0.5">
          <span className={`${labelCls} shrink-0`}>On or by</span>
          <DateField value={dayOf ?? ""} min={today} onChange={(d) => (d ? choose({ kind: "day", day: d }) : choose({ kind: "clear" }), setOther(false))} ariaLabel="Complete by date" placeholder="Pick a day" className="h-8 min-w-0 flex-1 rounded-lg border px-2 text-[15px]" style={fieldStyle} />
        </div>
      </Fold>
      {/* The owner's two words (Nov 18), shown while picking once there's a date. */}
      <Fold open={set && picking}>
        <div className="flex flex-wrap items-center gap-2" data-when-firm>
          <span className="text-[13px]" style={{ color: SOFT }}>
            This date is
          </span>
          <span className="inline-flex h-8 overflow-hidden rounded-full text-[12.5px] font-semibold" style={{ border: "1px solid rgba(139,112,64,.55)" }} role="group" aria-label="Flexible or fixed">
            {[
              { f: false, label: "Flexible" },
              { f: true, label: "Fixed" },
            ].map((o) => (
              <button key={o.label} type="button" aria-pressed={fixed === o.f} onClick={() => choose({ kind: "firm", firm: o.f })} className="px-3" style={{ background: fixed === o.f ? "rgba(217,180,95,.55)" : "transparent", color: fixed === o.f ? "var(--t-ink)" : SOFT }}>
                {o.label}
              </button>
            ))}
          </span>
          <span className="min-w-0 flex-1 text-[12px] leading-snug" style={{ color: SOFT }}>
            {fixed ? "Has to be done by then." : "A goal: it can slide if your week fills up."}
          </span>
          {/* WH-3: a Fixed date can have a time it's due by. */}
          {fixed && <TimeToken value={dueTime} onChange={setDueTime} label="Due by (optional)" kind="any" compact placeholder="by a time" quiet />}
          <button type="button" onClick={() => (setPicking(false), setOther(false))} className={linkCls} style={{ color: SOFT }}>
            Done
          </button>
        </div>
      </Fold>
      {/* WH-4 / WH-3A: the early bonus, Fixed only: one pill that opens in place (tap to change, no pencil). */}
      {fixed && (
        <div className="flex flex-col gap-1.5" data-when-early>
          <span className="flex min-h-8 flex-wrap items-center gap-1.5 text-[13px]">
            <span className="font-semibold" style={{ color: "var(--t-ink)" }}>
              Early bonus
            </span>
            <button type="button" onClick={() => setEarlyOpen((v) => !v)} aria-expanded={earlyOpen} aria-label={`Early bonus: ${earlyWords(early)}. Change it`} className="qe-fact flex h-8 items-center rounded-full px-3 text-[13px] font-semibold" data-open={lit(earlyOpen)}>
              {earlyWords(early)}
            </button>
          </span>
          <Fold open={earlyOpen}>
            <div className="pb-1">
              <EarlyBonusFields value={early} onChange={onEarlyChange} chipBorder={chipBorder} />
            </div>
          </Fold>
        </div>
      )}
    </div>
  );

  if (doingNow) return completeBy;

  const rangeSet = !!(timeWindow?.from || timeWindow?.to);
  const timeMode: "any" | "window" | "exact" = shownSlot ? "exact" : rangeSet && wantMode !== "exact" ? "window" : (wantMode ?? "any");
  const timeFace = shownSlot ? slotWords(shownSlot) : rangeSet ? rangeWords(minutesOf(timeWindow?.from), minutesOf(timeWindow?.to)) : timeMode === "window" ? "A window" : timeMode === "exact" ? "Exact time" : "Any time";
  const chooseTime = (k: "any" | "window" | "exact") => {
    setWantMode(k);
    if (k !== "exact" && shownSlot) takeOffCalendar();
    if (k !== "window" && rangeSet && task) void saveQuestWindow(task.id, null);
    if (k === "exact" && !shownSlot) setWhenOpen("move");
    if (k !== "exact" && whenOpen === "move") setWhenOpen(null);
    if (k === "any") setTimeOpen(false);
  };
  return (
    <>
      {completeBy}
      <div className="flex flex-col gap-2 border-t pt-2" style={rule}>
        {/* WH-8A: one "Time" pill replaces Time of day and Pick a time: Any time · A window · Exact time. */}
        {!fixedSchedule && (
          <div className="flex flex-col gap-1.5" data-when-time>
            <span className="flex min-h-8 flex-wrap items-center gap-1.5 text-[13px]">
              <span className="font-semibold" style={{ color: "var(--t-ink)" }}>
                Time
              </span>
              <button type="button" onClick={() => setTimeOpen((v) => !v)} aria-expanded={timeOpen} aria-label={`Time: ${timeFace}. Change it`} className="qe-fact flex h-8 items-center rounded-full px-3 text-[13px] font-semibold tabular-nums" data-open={lit(timeOpen || timeMode !== "any")}>
                {timeFace}
              </button>
              {timeMode !== "any" && (
                <button type="button" onClick={() => chooseTime("any")} aria-label="Any time" title="Any time" className="flex h-8 w-6 items-center justify-center" style={{ color: SOFT }}>
                  <CloseIcon size={10} />
                </button>
              )}
            </span>
            <Fold open={timeOpen}>
              <div className="flex flex-col gap-2 pb-1">
                <span className="inline-flex h-8 w-fit overflow-hidden rounded-full text-[12.5px] font-semibold" style={{ border: "1px solid rgba(139,112,64,.55)" }} role="group" aria-label="Time">
                  {([["any", "Any time"], ["window", "A window"], ["exact", "Exact time"]] as const).map(([k, label]) => (
                    <button key={k} type="button" aria-pressed={timeMode === k} onClick={() => chooseTime(k)} className="px-3" style={{ background: timeMode === k ? "rgba(217,180,95,.55)" : "transparent", color: timeMode === k ? "var(--t-ink)" : SOFT }}>
                      {label}
                    </button>
                  ))}
                </span>
                {task && timeMode === "window" && (
                  <TimeRangePick small value={{ from: timeWindow?.from ?? "", to: timeWindow?.to ?? "" }} onChange={(v) => void saveQuestWindow(task.id, v.from || v.to ? { ...(v.from ? { from: v.from } : {}), ...(v.to ? { to: v.to } : {}), ...(v.from && v.to && timeWindow?.bestFrom && timeWindow.bestTo && timeWindow.bestFrom >= v.from && timeWindow.bestTo <= v.to ? { bestFrom: timeWindow.bestFrom, bestTo: timeWindow.bestTo } : {}) } : null)} startWord="After" />
                )}
                {/* FL-2A: with both ends set, one bar: gold can be done, green best. */}
                {task && timeMode === "window" && timeWindow?.from && timeWindow.to && (
                  <WindowBar value={{ from: timeWindow.from, to: timeWindow.to, bestFrom: timeWindow.bestFrom, bestTo: timeWindow.bestTo }} onChange={(v) => void saveQuestWindow(task.id, v)} />
                )}
                {timeMode === "exact" && !shownSlot && <span className="text-[12px]" style={{ color: SOFT }}>Pick the spot below.</span>}
              </div>
            </Fold>
          </div>
        )}
        {/* An exact time on the calendar: change it, undo, or take it off (the pill's ×). */}
        <div className="flex min-h-8 flex-wrap items-center gap-x-2 gap-y-1" data-when-slot>
          {shownSlot && !fixedSchedule && (
            <>
              <button type="button" onClick={() => setWhenOpen((o) => (o === "move" ? null : "move"))} aria-expanded={whenOpen === "move"} className={linkCls} style={{ color: SOFT }}>
                Change
              </button>
              {slot && slot !== initialSlot && (
                <button type="button" onClick={() => (setSlot(initialSlot), setWhenOpen(null))} className={linkCls} style={{ color: SOFT }}>
                  Undo
                </button>
              )}
            </>
          )}
          {shownSlot && fixedSchedule && (
            <span className="text-[13px] tabular-nums" style={{ color: "var(--t-ink)" }}>
              On your calendar {slotWords(shownSlot)}
            </span>
          )}
        {/* A quest already on the calendar can get another session (it ran long; more of it tomorrow). */}
          {task && initialSlot && slot === initialSlot && !fixedSchedule && (
            <button type="button" onClick={() => setWhenOpen((o) => (o === "more" ? null : "more"))} aria-expanded={whenOpen === "more"} className="qe-fact flex h-8 items-center rounded-full px-3 text-[12.5px] font-semibold" data-open={lit(whenOpen === "more")}>
              ＋ Another session
            </button>
          )}
        </div>
        {sessionNote && (
          <span className="text-[12.5px]" style={{ color: SOFT }} role="status">
            {sessionNote}
          </span>
        )}
        {/* When 3: the real calendar, small, in place (MC-n codes on the review page). It writes nothing: a
            picked time is the quest's slot (saved with the quest, as before); another session is added on its button. */}
        <Fold open={whenOpen !== null}>
          {whenOpen !== null && (
            <div className="flex flex-col gap-2 pt-1">
              <MiniCalendar
                key={whenOpen}
                title={title.trim() || "This quest"}
                minutes={Math.max(15, Number(estimate) || 30)}
                value={whenOpen === "move" ? slot : extra}
                onChange={(s) => (whenOpen === "move" ? setSlot(s) : setExtra(s))}
                taskId={task?.id ?? null}
                hideStart={whenOpen === "move" ? (initialSlot?.start ?? null) : null}
                dueAt={dueDate ? new Date(`${dueDate}T${dueTime || "23:59"}`).toISOString() : null}
                theme={isAdventure ? "adventure" : "calm"}
              />
              <div className="flex justify-end gap-2">
                {whenOpen === "more" ? (
                  <button type="button" disabled={!extra || addingSession} onClick={() => extra && pickWhen(extra)} className="qe-fact h-8 rounded-full px-3 text-[12.5px] font-semibold disabled:opacity-50" data-open="true">
                    {addingSession ? "Adding…" : "Add this session"}
                  </button>
                ) : (
                  <button type="button" onClick={() => setWhenOpen(null)} className="qe-fact h-8 rounded-full px-3 text-[12.5px] font-semibold" data-open={slot ? "true" : undefined}>
                    Done
                  </button>
                )}
              </div>
            </div>
          )}
        </Fold>
        {/* WH-7: say what happens, as the import card does: a date alone waits on the auto-scheduler's list. */}
        {set && !shownSlot && (
          <span className="text-[12px] leading-snug" style={{ color: SOFT }} data-when-lands>
            {fixed ? "On the auto-scheduler's list, to be placed before it's due." : "On the auto-scheduler's list, aiming for that."} Not on your calendar until you Auto-schedule it or pick a time.
          </span>
        )}
        {note && (
          <span className="text-[12px]" style={{ color: SOFT }} role="status">
            {note}
          </span>
        )}
        {/* Only once it has a time on the calendar: a maybe needs a slot to be a maybe in (owner, Dec 28 call). */}
        {task?.id && (shownSlot || slot) && <TentativeSwitch taskId={task.id} isAdventure={isAdventure} />}
      </div>
    </>
  );
}

/**
 * Tentative 1B (owner, Dec 28, picked on a call): a gold switch in the Due drawer, with the dates. A tentative
 * quest shows on the calendar as a dashed outline with no fill, like an event in [brackets], until it's switched
 * off (confirmed). Kept in the quest's calendar card look (`tasks.card_look`), so repeating copies carry it too.
 */
function TentativeSwitch({ taskId, isAdventure }: { taskId: string; isAdventure: boolean }) {
  const look = useCalCardLook(taskId);
  const on = !!look?.tentative;
  const [err, setErr] = useState<string | null>(null);
  const flip = () => {
    setErr(null);
    const next = { ...(look ?? {}), tentative: !on || undefined };
    if (!next.tentative) delete next.tentative;
    void saveCalCardLook(taskId, next).catch((e) => setErr(e instanceof Error ? e.message : "Couldn't save that."));
  };
  return (
    <div className="flex items-center gap-3 border-t pt-2" style={rule} data-tentative>
      <span className="min-w-0 flex-1">
        <span className="block text-[13.5px] font-semibold" style={{ color: "var(--t-ink)" }}>
          Tentative
        </span>
        <span className="block text-[12px] leading-snug" style={{ color: err ? "#a33" : SOFT }} role={err ? "alert" : undefined}>
          {err ?? "Shows dashed until you confirm it"}
        </span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Tentative"
        onClick={flip}
        className="relative block h-7 w-12 shrink-0 rounded-full p-0 transition-colors duration-200"
        style={{ background: on ? (isAdventure ? "var(--t-gold)" : "var(--t-accent)") : "rgba(0,0,0,.18)", border: `1px solid ${isAdventure ? "var(--t-panel-border)" : "var(--t-card-border)"}` }}
      >
        <span className="absolute left-[2px] top-1/2 h-[22px] w-[22px] rounded-full bg-white shadow transition-transform duration-200" style={{ transform: `translate(${on ? 20 : 0}px, -50%)` }} />
      </button>
    </div>
  );
}
