"use client";

import { MagicCalendarIcon, PrioritizeIcon } from "@/components/ui/Icons";
import { PrioritizeTool, CreateSheet } from "@/components/layout/LazyParts";
import { openPlanMyDay } from "@/components/calendar/PlanMyDay";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useAppRouter as useRouter } from "@/lib/use-app-router";
import { createPortal } from "react-dom";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  type CollisionDetection,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragMoveEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Task } from "@/lib/data/types";
import { reorderTasksAction, toggleManualPriorityAction } from "@/app/actions";
import { TaskRow } from "./TaskRow";
import { GoldRule, Leaf, QuestShield } from "@/components/ui/Ornaments";
import { SectionStack } from "./SectionStack";
import { readTodayLayout, saveTodayLayout, serverTodayLayout, subscribeTodayLayout, type TodayPart } from "@/lib/today-layout";
import { DEFAULT_DUE_HOURS, dueWindowLabel, saveDueHours } from "@/lib/due-soon";
import { DueWindowPicker } from "./DueWindowPicker";
import { useOfflineDone } from "@/lib/offline";
import { quietSave } from "@/lib/settle-later";
import { settleOptimisticQuests, takeOptimisticFailure, useOptimisticQuests, type OptimisticQuest } from "@/lib/optimistic-quests";
import { Fold } from "@/components/ui/Fold";
import { CloseIcon } from "@/components/ui/Icons";
import { FocusQuestions, FocusQuestionsButton } from "@/components/tasks/FocusQuestions";
import { dropOnCalendarAt, hoverCalendarAt, leaveCalendars, type Carried } from "@/lib/schedule-carry";
import { peekTodayCalendar } from "@/components/today/TodayWithCalendar";
import { sensorOptions, SORTABLE_KEYS } from "@/lib/drag-sensors";

/** Where the finger or mouse is during a dnd-kit drag: where it started plus how far it has moved. */
function pointOf(e: { activatorEvent: Event | null; delta: { x: number; y: number } }): { x: number; y: number } | null {
  const a = e.activatorEvent as (MouseEvent & TouchEvent) | null;
  if (!a) return null;
  const t = a.touches?.[0] ?? a.changedTouches?.[0];
  const x0 = t ? t.clientX : a.clientX;
  const y0 = t ? t.clientY : a.clientY;
  if (typeof x0 !== "number" || typeof y0 !== "number") return null;
  return { x: x0 + e.delta.x, y: y0 + e.delta.y };
}
const carryOf = (t: { id: string; title: string; estimate_minutes?: number | null }): Carried => ({ id: t.id, title: t.title, minutes: Math.max(15, t.estimate_minutes ?? 30) });

/** A just-created quest, drawn like the rest while it saves (blank checkbox until its portrait is ready). */
function asTask(q: OptimisticQuest): TaskWithCategory {
  const now = new Date().toISOString();
  return {
    id: q.tempId,
    title: q.title,
    description: q.description,
    xp_value: q.xp,
    estimate_minutes: q.estimate,
    importance: 0,
    urgency: 0,
    icon_key: q.iconUrl,
    icon_source: q.iconUrl ? "library" : "monster",
    is_tiny: Boolean(q.tiny),
    status: "open",
    is_manual_priority: q.placement === "today",
    in_additional: true,
    is_on_calendar: false,
    scheduled_start: null,
    scheduled_end: null,
    due_at: null,
    progress: 0,
    reschedule_count: 0,
    created_at: now,
    updated_at: now,
  } as unknown as TaskWithCategory;
}

/** Stand-ins can't be opened or dragged until they're real. */
function PendingQuest({ q, theme }: { q: OptimisticQuest; theme: "calm" | "adventure" }) {
  return (
    <li className="pointer-events-none list-none opacity-90" aria-busy="true">
      <ul className="m-0 list-none p-0">
        <TaskRow task={asTask(q)} theme={theme} />
      </ul>
    </li>
  );
}

type ListName = "priority" | "other";
const PRIORITY_ZONE = "zone:priority";
const OTHER_ZONE = "zone:other";

/** A task plus its board title for the card's pill (typed locally: the data layer is server-only). */
type TaskWithCategory = Task & { categoryLabel?: string | null };

function sameOrder(a: TaskWithCategory[], b: TaskWithCategory[]) {
  return a.length === b.length && a.every((t, i) => t.id === b[i]?.id);
}
function sameIdSet(a: TaskWithCategory[], b: TaskWithCategory[]) {
  if (a.length !== b.length) return false;
  const ids = new Set(a.map((t) => t.id));
  return b.every((t) => ids.has(t.id));
}

/** One draggable quest card: mouse drags after a short move, touch after a short press (so scrolling still works). */
function SortableQuest({
  task,
  theme,
  behind,
  disabled = false,
  listMoves,
}: {
  task: TaskWithCategory;
  theme: "calm" | "adventure";
  behind?: TaskWithCategory;
  listMoves?: React.ComponentProps<typeof TaskRow>["listMoves"];
  /** Cards in a closed drawer can't be dragged or dropped onto. */
  disabled?: boolean;
}) {
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: task.id, disabled });
  return (
    <TaskRow
      task={task}
      theme={theme}
      categoryLabel={task.categoryLabel}
      behind={behind}
      listMoves={listMoves}
      sortable={{
        setNodeRef,
        attributes: attributes as unknown as React.HTMLAttributes<HTMLElement>,
        listeners,
        isDragging,
        style: { transform: CSS.Translate.toString(transform), transition },
      }}
    />
  );
}

const DUE_FOLD_KEY = "due-soon-folded";
const DUE_HIDDEN_KEY = "due-soon-hidden";
function readHidden(): string[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(DUE_HIDDEN_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/**
 * What's due within the reach you choose (24 hrs to a custom number of days,
 * shown on the right of the title), plus anything missed this past week,
 * above everything else on Today. What's due next comes first; past due goes
 * last. It fills itself from due dates (nothing to drag here) and empties as
 * you finish. Tap its title to fold it away (it still says how many are
 * inside); Edit lets you × a quest out of it for good, or tick quests to add
 * them to Today's Quests together. "Add all to today" adds every one at once.
 */
function DueSoonBand({ tasks, hours: shownHours, theme, lockedBehind, onHide }: { tasks: TaskWithCategory[]; hours: number; theme: "calm" | "adventure"; lockedBehind: Map<string, TaskWithCategory>; /** Hide the whole band (brought back from Today's gear). */ onHide?: () => void }) {
  const isAdventure = theme === "adventure";
  const router = useRouter();
  const [folded, setFolded] = useState(false);
  const [hidden, setHidden] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState(false);
  const [reachEl, setReachEl] = useState<HTMLButtonElement | null>(null);
  // The reach just picked, until the page refills with it.
  const [hours, setHours] = useState(shownHours);
  const [refilling, startRefill] = useTransition();
  const [adding, startAdding] = useTransition();
  const [ticked, setTicked] = useState<string[]>([]);
  // Added to today, until the page refills without them: they leave the band at once.
  const [moved, setMoved] = useState<string[]>([]);

  const [seenHours, setSeenHours] = useState(shownHours);
  if (seenHours !== shownHours) {
    setSeenHours(shownHours);
    setHours(shownHours);
  }
  // Both live in this browser, so read them after hydration.
  useEffect(() => {
    let f = false;
    try {
      f = window.localStorage.getItem(DUE_FOLD_KEY) === "1";
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFolded(f);
    setHidden(readHidden());
  }, []);
  const fold = (v: boolean) => {
    setFolded(v);
    if (v) setEditing(false);
    try {
      window.localStorage.setItem(DUE_FOLD_KEY, v ? "1" : "0");
    } catch {}
  };
  const snooze = (id: string) => {
    const next = [...new Set([...readHidden(), id])].slice(-300);
    setHidden(next);
    try {
      window.localStorage.setItem(DUE_HIDDEN_KEY, JSON.stringify(next));
    } catch {}
  };
  const pick = (h: number) => {
    setPicking(false);
    if (h === hours) return;
    setHours(h);
    saveDueHours(h);
    startRefill(() => router.refresh());
  };
  const closePicker = useCallback(() => setPicking(false), []);
  const shown = tasks.filter((t) => !hidden.includes(t.id) && !moved.includes(t.id));
  const notToday = shown.filter((t) => !t.is_manual_priority && t.status !== "completed");
  const tickedNow = ticked.filter((id) => notToday.some((t) => t.id === id));
  const addToToday = (ids: string[]) => {
    if (!ids.length) return;
    startAdding(async () => {
      setMoved((m) => [...m, ...ids]);
      // One redraw for the lot, not one per quest.
      for (const id of ids) await toggleManualPriorityAction(id, true, true);
      setTicked([]);
      setEditing(false);
      router.refresh();
    });
  };
  const tick = (id: string) => setTicked((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));
  const ink = isAdventure ? "#ffd9b8" : "var(--t-ink)";
  const border = isAdventure ? "rgba(240,150,90,.55)" : "var(--t-card-border)";
  const reach = dueWindowLabel(hours);
  const open = !folded;
  // Nothing left in it (all added to today or taken out): it steps aside.
  if (!shown.length) return null;
  return (
    // The same drawer as Additional Quests: the whole bar opens and closes it, and the tray slides.
    <section aria-label="Due soon" className="mb-3" data-tour="due-soon">
      <div className="relative">
        <button
          type="button"
          onClick={() => fold(open)}
          aria-expanded={open}
          className={`drawer-header relative flex min-h-[58px] w-full items-center justify-center px-24 py-2.5 transition-[border-radius] duration-200 ${open ? "rounded-t-2xl" : "rounded-2xl"}`}
          style={
            isAdventure
              ? {
                  background: "linear-gradient(180deg, #5a3320 0%, #43241a 55%, #361c14 100%)",
                  border: "2px solid #8d7642",
                  // Open, the bar and its tray are one piece: no line between them.
                  borderBottomColor: open ? "transparent" : "#8d7642",
                  boxShadow: open ? "inset 0 0 0 1px rgba(242,210,126,.18), inset 0 1px 0 rgba(255,235,180,.16)" : "inset 0 0 0 1px rgba(242,210,126,.18), inset 0 1px 0 rgba(255,235,180,.16), inset 0 -8px 16px rgba(0,0,0,.25), 0 4px 12px rgba(0,0,0,.35)",
                }
              : { background: "var(--t-warn-bg)", border: "1px solid var(--t-card-border)" }
          }
        >
          <span className={`flex items-center gap-2.5 whitespace-nowrap ${isAdventure ? "font-display text-[21px]" : "text-sm font-extrabold"}`} style={{ color: isAdventure ? "var(--t-cream)" : "var(--t-ink)" }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden style={{ color: isAdventure ? "var(--t-gold)" : undefined }}>
              <path d="M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Due soon
            <span className="text-[15px]" style={{ color: isAdventure ? "var(--t-gold)" : "var(--t-ink-soft)", fontWeight: 400 }}>
              ({shown.length})
            </span>
          </span>
        </button>
        {/* On the bar but not part of its tap: Edit on the left (while open), the reach and the chevron on the right. */}
        {open && shown.length > 0 && (
          <button type="button" onClick={() => { setEditing((v) => !v); setTicked([]); }} aria-pressed={editing} className="fade-in absolute left-3 top-1/2 h-8 -translate-y-1/2 rounded-full px-3 text-[13px] font-semibold" style={{ border: `1px solid ${border}`, color: ink, background: editing ? "rgba(242,210,126,.2)" : "rgba(0,0,0,.12)" }}>
            {editing ? "Done" : "Edit"}
          </button>
        )}
        <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
          <button
            type="button"
            ref={setReachEl}
            onClick={() => setPicking((v) => !v)}
            aria-expanded={picking}
            aria-haspopup="dialog"
            aria-label={`Counting quests due in the next ${reach}. Change`}
            className={`flex h-8 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[12.5px] font-semibold ${refilling ? "opacity-60" : ""}`}
            style={{ border: `1px solid ${border}`, color: ink, background: "rgba(0,0,0,.12)" }}
          >
            {reach}
          </button>
          <button type="button" onClick={() => fold(open)} aria-label={open ? "Close Due soon" : "Open Due soon"} tabIndex={-1} className="flex h-8 w-6 items-center justify-center">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden className="transition-transform duration-300" style={{ transform: open ? "rotate(180deg)" : undefined }}>
              <path d="M5.5 9l6.5 6.5L18.5 9" stroke={isAdventure ? "var(--t-cream)" : "var(--t-ink-soft)"} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {/* Opens over everything (anchored to the chip): inside the bar it was drawn underneath Daily Habits (owner's recording, Nov 1). */}
          {picking && <DueWindowPicker hours={hours} onPick={pick} onClose={closePicker} ink={ink} isAdventure={isAdventure} anchor={reachEl} />}
        </div>
      </div>
      <div className="drawer-body" data-open={open ? "true" : "false"}>
        <div className="drawer-inner">
          <div className="quest-tray rounded-b-2xl px-2 pb-3 pt-3" style={{ background: isAdventure ? "linear-gradient(180deg, #2a1712, rgba(14,12,8,.92) 40px, rgba(10,13,8,.85))" : "var(--t-bg)", border: isAdventure ? "2px solid #8d7642" : "1px solid var(--t-card-border)", borderTop: "none", boxShadow: "inset 0 -6px 10px -6px rgba(0,0,0,.55)" }} inert={!open}>
            {/* At the top: everything here onto Today in one tap (or just the ticked ones while editing). */}
            {notToday.length > 0 && (
              <div className="mb-2.5 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={adding}
                  onClick={() => addToToday(editing && tickedNow.length ? tickedNow : notToday.map((t) => t.id))}
                  className="h-8 rounded-full px-4 text-[13.5px] font-bold disabled:opacity-60"
                  style={{ background: "radial-gradient(circle at 35% 30%, #f6dc8e, #d9b45f 55%, #a88a3f)", border: "1.5px solid #4a3913", color: "#2a1c10", boxShadow: "0 2px 6px rgba(0,0,0,.3)" }}
                >
                  {adding ? "Adding…" : editing && tickedNow.length ? `Add ${tickedNow.length} to today` : "Add all to today"}
                </button>
              </div>
            )}
            <Fold open={!!editing}>
              <p className="m-0 mb-2 text-center text-[12.5px]" style={{ color: ink, opacity: 0.85 }}>
                ○ picks quests to add to today; × takes one out of Due soon for good (it stays on its board).{" "}
                {onHide && (
                  <button type="button" onClick={onHide} className="underline underline-offset-2" style={{ color: ink }}>
                    Hide Due soon
                  </button>
                )}
              </p>
            </Fold>
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {shown.map((task) =>
                editing ? (
                  <li key={task.id} className="fade-in flex items-center gap-1.5">
                    <ul className="m-0 min-w-0 flex-1 list-none p-0">
                      <TaskRow task={task} theme={theme} categoryLabel={task.categoryLabel} behind={lockedBehind.get(task.id)} />
                    </ul>
                    {/* A slim column on the right, so the card keeps its width: pick (round, like every check here), then ×. */}
                    <span className="flex shrink-0 flex-col items-center gap-1.5">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={tickedNow.includes(task.id)}
                        onClick={() => tick(task.id)}
                        aria-label={`Add “${task.title}” to today`}
                        title="Pick for today"
                        className="flex h-8 w-8 items-center justify-center rounded-full"
                        style={
                          tickedNow.includes(task.id)
                            ? { background: "radial-gradient(circle at 35% 30%, #f6dc8e, #d9b45f 55%, #a88a3f)", border: "1.5px solid #4a3913", color: "#2a1c10" }
                            : { border: "1.5px solid rgba(217,180,95,.75)", background: "rgba(0,0,0,.18)", color: "transparent" }
                        }
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
                          <path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>
                      <button type="button" onClick={() => snooze(task.id)} aria-label={`Take “${task.title}” out of Due soon for good`} title="Out of Due soon" className="flex h-8 w-8 items-center justify-center rounded-full text-[18px] leading-none" style={{ border: "1.5px solid rgba(240,150,90,.6)", color: ink, background: "rgba(0,0,0,.18)" }}>
                        <CloseIcon size={11} />
                      </button>
                    </span>
                  </li>
                ) : (
                  <TaskRow key={task.id} task={task} theme={theme} categoryLabel={task.categoryLabel} behind={lockedBehind.get(task.id)} onOutOfDue={() => snooze(task.id)} />
                )
              )}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

/** A drop target with no cards in it (an empty list, or a closed drawer's header). */
function Zone({ id, children, className, style }: { id: string; children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div ref={setNodeRef} className={className} style={{ ...style, ...(isOver ? { boxShadow: "0 0 0 2px rgba(242,210,126,.75)" } : null) }}>
      {children}
    </div>
  );
}

/**
 * Today's Quests (pinned, up to 3) and the Additional Quests drawer. Cards
 * drag within and between the two with dnd-kit — mouse, touch (press and
 * hold) or keyboard — and the others slide aside smoothly. Dropping into the
 * other list pins/unpins; any new order is saved when the drag ends.
 *
 * The lists follow the server props except while a drag (or its save) is in
 * flight, when a local copy takes over until fresh props catch up.
 */
export function TodayTaskBoard({
  dueTasks = [],
  dueHours = DEFAULT_DUE_HOURS,
  priorityTasks,
  otherTasks,
  theme = "calm",
  between,
  habitsInToday,
}: {
  /** Due within `dueHours` (or just missed): shown above everything, due next first and past due last, until done. */
  dueTasks?: TaskWithCategory[];
  /** How far ahead Due soon looks, in hours. */
  dueHours?: number;
  priorityTasks: TaskWithCategory[];
  otherTasks: TaskWithCategory[];
  theme?: "calm" | "adventure";
  /** Daily habits: a section of its own, above Today's Quests unless moved. */
  between?: React.ReactNode;
  /** The habits in today's plan, as cards inside Today's Quests (owner, Nov 14). */
  habitsInToday?: React.ReactNode;
}) {
  // Today's arrangement (order and hidden parts), set from Today's gear.
  const layout = useSyncExternalStore(subscribeTodayLayout, readTodayLayout, serverTodayLayout);
  const [localPriority, setLocalPriority] = useState<TaskWithCategory[] | null>(null);
  const [localOther, setLocalOther] = useState<TaskWithCategory[] | null>(null);
  const [seenPriorityTasks, setSeenPriorityTasks] = useState(priorityTasks);
  const [seenOtherTasks, setSeenOtherTasks] = useState(otherTasks);
  const [activeId, setActiveId] = useState<string | null>(null);
  // The dragged card is over Today's calendar: it shrinks a little, and letting go places it there.
  const [overCal, setOverCal] = useState(false);
  const [startList, setStartList] = useState<ListName | null>(null);
  const [otherOpen, setOtherOpen] = useState(false);
  const [todayOpen, setTodayOpen] = useState(true);
  const [focusOpen, setFocusOpen] = useState(false);
  const [dragError, setDragError] = useState<string | null>(null);
  // A quick move from a card's menu: drop the local copy on the next fresh props.
  const [softLocal, setSoftLocal] = useState(false);
  const [adding, setAdding] = useState(false);
  const [prioritizing, setPrioritizing] = useState(false);
  // A short note after a quick move (e.g. a snooze), with Undo.
  const [notice, setNotice] = useState<{ id: number; text: string; undo?: () => Promise<void> } | null>(null);
  const [, startTransition] = useTransition();
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice((n) => (n?.id === notice.id ? null : n)), 7000);
    return () => clearTimeout(t);
  }, [notice]);
  const isAdventure = theme === "adventure";

  // A reward still locked behind an open prerequisite is drawn stacked behind it, not as its own card.
  const openIds = new Set([...dueTasks, ...priorityTasks, ...otherTasks].map((t) => t.id));
  const isLocked = (t: TaskWithCategory) => !!t.locked_by_task_id && openIds.has(t.locked_by_task_id);
  const lockedBehind = new Map<string, TaskWithCategory>();
  for (const t of [...dueTasks, ...priorityTasks, ...otherTasks]) if (isLocked(t)) lockedBehind.set(t.locked_by_task_id!, t);
  // Ticked off offline and not synced yet: gone from the lists already (the screen may be a kept copy).
  const doneOffline = useOfflineDone();
  const due = dueTasks.filter((t) => !isLocked(t) && !doneOffline.has(t.id));
  const priority = (localPriority ?? priorityTasks).filter((t) => !isLocked(t) && !doneOffline.has(t.id));
  const other = (localOther ?? otherTasks).filter((t) => !isLocked(t) && !doneOffline.has(t.id));
  // Quests just created elsewhere, until the real ones arrive.
  const pendingAll = useOptimisticQuests();
  const pending = pendingAll.filter((q) => !q.realId || !openIds.has(q.realId));
  useEffect(() => {
    if (pendingAll.length) settleOptimisticQuests(openIds);
    const f = takeOptimisticFailure();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- surfacing a background save failure
    if (f) setDragError(f);
  });

  // Fresh server props win once they match what we saved (or changed elsewhere).
  if (priorityTasks !== seenPriorityTasks || otherTasks !== seenOtherTasks) {
    setSeenPriorityTasks(priorityTasks);
    setSeenOtherTasks(otherTasks);
    if (softLocal && !activeId) {
      setSoftLocal(false);
      setLocalPriority(null);
      setLocalOther(null);
    } else {
      // A kept local order (after a drag) keeps its order but always takes the fresh quests: an edit
      // (title, tiny, description) showed stale on the card until a reload otherwise (owner, Nov 30).
      const fresh = new Map([...priorityTasks, ...otherTasks].map((t) => [t.id, t]));
      const freshen = (l: TaskWithCategory[]) => l.map((t) => fresh.get(t.id) ?? t);
      if (priorityTasks !== seenPriorityTasks && localPriority && !activeId && (!sameIdSet(localPriority, priorityTasks) || sameOrder(localPriority, priorityTasks))) setLocalPriority(null);
      else if (localPriority) setLocalPriority(freshen(localPriority));
      if (otherTasks !== seenOtherTasks && localOther && !activeId && (!sameIdSet(localOther, otherTasks) || sameOrder(localOther, otherTasks))) setLocalOther(null);
      else if (localOther) setLocalOther(freshen(localOther));
    }
  }

  /** Move a card between the lists (or off them) at once, ahead of the save. One object per card that
   * lasts across redraws (it reads the lists as they are when called), so a card whose quest didn't change
   * skips redrawing when Today refreshes (`TaskRow` is memoized). */
  const latestLists = useRef({ priority, other });
  useLayoutEffect(() => {
    latestLists.current = { priority, other };
  });
  const [movesById] = useState(() => new Map<string, NonNullable<React.ComponentProps<typeof TaskRow>["listMoves"]>>());
  function listMovesFor(id: string) {
    const kept = movesById.get(id);
    if (kept) return kept;
    const made = {
      move: (to: ListName | null) => {
        const { priority, other } = latestLists.current;
        const task = [...priority, ...other].find((t) => t.id === id);
        if (!task) return;
        const nextPriority = priority.filter((t) => t.id !== id);
        const nextOther = other.filter((t) => t.id !== id);
        if (to === "priority") nextPriority.push(task);
        if (to === "other") nextOther.unshift(task);
        setDragError(null);
        setSoftLocal(true);
        setLocalPriority(nextPriority);
        setLocalOther(nextOther);
      },
      revert: (message: string) => {
        setSoftLocal(false);
        setLocalPriority(null);
        setLocalOther(null);
        setDragError(message);
      },
      notify: (n: { text: string; undo?: () => Promise<void> }) => setNotice({ id: Date.now(), ...n }),
    };
    movesById.set(id, made);
    return made;
  }

  const sensors = useSensors(
    useSensor(MouseSensor, sensorOptions({ activationConstraint: { distance: 6 } })),
    useSensor(TouchSensor, sensorOptions({ activationConstraint: { delay: 220, tolerance: 8 } })),
    useSensor(KeyboardSensor, SORTABLE_KEYS)
  );

  // The pointer over a section header (e.g. the closed Additional Quests bar)
  // wins outright, so a card can be dropped straight onto it.
  // Over Today's calendar the card is over neither list: no list collisions, so the
  // live move between the lists can't flip back and forth as the cards shift under
  // the pointer (React #185 in the tablet UI check, Nov 22 and 23).
  const collision: CollisionDetection = (args) => {
    if (overCal) return [];
    const zones = pointerWithin({ ...args, droppableContainers: args.droppableContainers.filter((c) => c.id === OTHER_ZONE || c.id === PRIORITY_ZONE) });
    const header = zones.find((z) => z.id === OTHER_ZONE);
    if (header) return [header];
    const cards = closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => c.id !== OTHER_ZONE && c.id !== PRIORITY_ZONE) });
    return cards.length ? cards : zones;
  };

  const listOf = (id: string | null | undefined): ListName | null => {
    if (!id) return null;
    if (id === PRIORITY_ZONE) return "priority";
    if (id === OTHER_ZONE) return "other";
    if (priority.some((t) => t.id === id)) return "priority";
    if (other.some((t) => t.id === id)) return "other";
    return null;
  };

  function onDragStart(e: DragStartEvent) {
    // A long press may have begun a text selection on iPhone: clear it so it can't fight the drag.
    window.getSelection()?.removeAllRanges();
    const id = String(e.active.id);
    setActiveId(id);
    setStartList(listOf(id));
    setLocalPriority(priority);
    setLocalOther(other);
    setSoftLocal(false);
    setDragError(null);
    document.body.setAttribute("data-quest-drag", "1");
  }

  // Over Today's calendar (beside Today, or slid out on a phone): it shows where the card would land.
  function onDragMove(e: DragMoveEvent) {
    const p = pointOf(e);
    const task = [...priority, ...other].find((t) => t.id === String(e.active.id));
    if (!p || !task) return;
    if (window.innerWidth < 768 && p.x > window.innerWidth - 44) peekTodayCalendar();
    const over = hoverCalendarAt(p.x, p.y, carryOf(task));
    if (over !== overCal) setOverCal(over);
  }

  // Moving between the two lists happens live, while hovering.
  function onDragOver(e: DragOverEvent) {
    const id = String(e.active.id);
    const from = listOf(id);
    const to = listOf(e.over ? String(e.over.id) : null);
    if (!from || !to || from === to) return;
    const source = from === "priority" ? priority : other;
    const target = to === "priority" ? priority : other;
    const task = source.find((t) => t.id === id);
    if (!task) return;
    const overIndex = e.over ? target.findIndex((t) => t.id === String(e.over!.id)) : -1;
    const insertAt = overIndex === -1 ? target.length : overIndex;
    const nextTarget = [...target];
    nextTarget.splice(insertAt, 0, task);
    const nextSource = source.filter((t) => t.id !== id);
    if (from === "priority") {
      setLocalPriority(nextSource);
      setLocalOther(nextTarget);
    } else {
      setLocalOther(nextSource);
      setLocalPriority(nextTarget);
    }
  }

  function onDragEnd(e: DragEndEvent) {
    const id = String(e.active.id);
    document.body.removeAttribute("data-quest-drag");
    setOverCal(false);
    // Let go over the calendar: it goes there (the lists stay as they were).
    const p = pointOf(e);
    const dragged = [...priority, ...other].find((t) => t.id === id);
    if (p && dragged && dropOnCalendarAt(p.x, p.y, carryOf(dragged))) {
      setActiveId(null);
      setStartList(null);
      setLocalPriority(null);
      setLocalOther(null);
      return;
    }
    const list = listOf(id);
    let nextPriority = priority;
    let nextOther = other;
    if (list && e.over) {
      const items = list === "priority" ? priority : other;
      const from = items.findIndex((t) => t.id === id);
      const to = items.findIndex((t) => t.id === String(e.over!.id));
      if (from !== -1 && to !== -1 && from !== to) {
        const moved = arrayMove(items, from, to);
        if (list === "priority") nextPriority = moved;
        else nextOther = moved;
      }
    }
    setLocalPriority(nextPriority);
    setLocalOther(nextOther);
    setActiveId(null);
    const crossed = list && startList && list !== startList;
    setStartList(null);
    if (!list) return;

    startTransition(async () => {
      try {
        // The cards already sit where they were dropped: save quietly, the screen settles once you pause (`lib/settle-later.ts`).
        await quietSave(async () => {
          if (crossed) await toggleManualPriorityAction(id, list === "priority", true);
          await Promise.all([reorderTasksAction(nextPriority.map((t) => t.id), true), reorderTasksAction(nextOther.map((t) => t.id), true)]);
        });
      } catch (err) {
        setDragError(err instanceof Error ? err.message : "Couldn't move that quest — try again.");
        setLocalPriority(null);
        setLocalOther(null);
      }
    });
  }

  function onDragCancel() {
    document.body.removeAttribute("data-quest-drag");
    setOverCal(false);
    leaveCalendars();
    setActiveId(null);
    setStartList(null);
    setLocalPriority(null);
    setLocalOther(null);
  }

  const active = activeId ? [...priority, ...other].find((t) => t.id === activeId) : null;
  const sectionStyle: React.CSSProperties = isAdventure
    ? { background: "rgba(14,18,10,.28)", border: "1px solid rgba(217,180,95,.2)", boxShadow: "inset 0 1px 0 rgba(255,240,200,.05)" }
    : { background: "var(--t-bg)", border: "1px solid var(--t-card-border)" };

  return (
    <DndContext id="dnd-TodayTaskBoard" sensors={sensors} collisionDetection={collision} onDragStart={onDragStart} onDragMove={onDragMove} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={onDragCancel}>
      {/* Its parts follow Today's arrangement (gear on Today): order and which show. */}
      {!layout.hidden.includes("due") && due.length > 0 && <DueSoonBand tasks={due} hours={dueHours} theme={theme} lockedBehind={lockedBehind} onHide={() => saveTodayLayout({ ...layout, hidden: [...layout.hidden, "due"] })} />}
      {/* Daily Habits, Today's Quests and Additional Quests: drag a closed one to reorder. */}
      <SectionStack
        storageKey="today-section-order"
        defaultOrder={["habits", "today", "other"]}
        order={layout.order.filter((k) => k === "habits" || k === "today" || k === "other")}
        onOrder={(next) => {
          // Their new order among themselves, in the same places in the whole of Today.
          const slots = layout.order.map((k, i) => (next.includes(k) ? i : -1)).filter((i) => i >= 0);
          const order = [...layout.order];
          const moved = [...(next as TodayPart[]), ...layout.order.filter((k) => (k === "habits" || k === "today" || k === "other") && !next.includes(k))];
          slots.forEach((at, j) => (order[at] = moved[j]));
          saveTodayLayout({ ...layout, order });
        }}
        sections={[
          {
            id: "today",
            node: (
              <section className="flex flex-col gap-3 rounded-3xl px-2.5 pb-3 pt-3 sm:px-3" style={sectionStyle}>
                <div className="today-head relative" data-tour="today-quests">
                {isAdventure ? (
                  <div className={`flex items-center gap-2 px-1 ${todayOpen ? "max-sm:pl-[40px] max-sm:pr-[40px]" : ""}`}>
                    <span className="hidden flex-1 sm:flex">
                      <GoldRule dir="left" />
                    </span>
                    <span className="flex-1 sm:hidden" />
                    <span className={todayOpen ? "max-sm:hidden" : ""}>
                      <Leaf flip />
                    </span>
                    <h2 className="font-display m-0 whitespace-nowrap pb-[3px] text-[23px] leading-[1.3] sm:text-[27px]" style={{ color: "var(--t-cream)", textShadow: "0 2px 8px rgba(0,0,0,.45)" }}>
                      <button type="button" onClick={() => setTodayOpen((v) => !v)} aria-expanded={todayOpen} className="cursor-pointer select-none">
                        Today&apos;s Quests
                      </button>
                    </h2>
                    {/* On phones the ✨ and + sit where the right leaf would be (they overlapped it): the leaf steps aside while they show. */}
                    <span className={todayOpen ? "max-sm:hidden" : ""}>
                      <Leaf />
                    </span>
                    <span className="hidden flex-1 sm:flex">
                      <GoldRule dir="right" />
                    </span>
                    <span className="flex-1 sm:hidden" />
                  </div>
                ) : (
                  <div className="flex items-center justify-center gap-2.5">
                    <h2 className="text-lg font-extrabold" style={{ color: "var(--t-ink)" }}>
                      <button type="button" onClick={() => setTodayOpen((v) => !v)} aria-expanded={todayOpen}>
                        Today&apos;s Focus
                      </button>
                    </h2>
                  </div>
                )}
                {/* Focusing questions (owner, Nov 4): a lantern left of the title. */}
                <span className="today-head-actions absolute left-0.5 top-1/2 flex -translate-y-1/2 items-center" data-open={todayOpen || focusOpen ? "true" : "false"}>
                  <FocusQuestionsButton open={focusOpen} onToggle={() => setFocusOpen((v) => !v)} />
                </span>
                {/* A new quest straight into Today's Quests: on hover (always while the section is open on touch screens). Prioritize and Auto-schedule wait behind the compass (owner, Nov 12). */}
                <span className="today-head-actions absolute right-0.5 top-1/2 flex -translate-y-1/2 items-center gap-1.5" data-open={todayOpen ? "true" : "false"}>
                  <button type="button" onClick={() => setAdding(true)} aria-label="Add a quest to Today's Quests" title="Add a quest to Today" className="today-head-btn flex h-8 w-8 items-center justify-center rounded-full">
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
                      <path d="M7 1.5v11M1.5 7h11" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                    </svg>
                  </button>
                </span>
                </div>
                <FocusQuestions open={focusOpen}>
                  <button type="button" onClick={() => setPrioritizing(true)} className="today-head-btn flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-semibold">
                    <PrioritizeIcon size={15} /> Prioritize
                  </button>
                  <button type="button" onClick={openPlanMyDay} className="today-head-btn flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-semibold">
                    <MagicCalendarIcon size={15} /> Auto-schedule
                  </button>
                </FocusQuestions>
                {prioritizing && <PrioritizeTool day="today" theme={theme} onClose={() => setPrioritizing(false)} />}
                {adding && <CreateSheet kinds={["quest"]} initial="quest" pinToToday theme={theme} onClose={() => setAdding(false)} />}

                {dragError && (
                  <p className="text-xs" style={{ color: "var(--t-warn)" }}>
                    {dragError}
                  </p>
                )}

                <div className="drawer-body" data-open={todayOpen ? "true" : "false"}>
                  <div className="drawer-inner -mx-1 px-1">
                    <Zone id={PRIORITY_ZONE} className="rounded-2xl">
                      <SortableContext id="priority" items={priority.map((t) => t.id)} strategy={verticalListSortingStrategy}>
                        <ul className="flex min-h-[40px] flex-col gap-3 pb-0.5 pt-0.5">
                          {/* eslint-disable-next-line react-hooks/refs -- listMovesFor's callbacks read the ref only when called, never while drawing */}
                          {priority.map((task) => (
                            <SortableQuest key={task.id} task={task} theme={theme} behind={lockedBehind.get(task.id)} disabled={!todayOpen} listMoves={listMovesFor(task.id)} />
                          ))}
                          {pending
                            .filter((q) => q.placement === "today")
                            .map((q) => (
                              <PendingQuest key={q.tempId} q={q} theme={theme} />
                            ))}
                        </ul>
                      </SortableContext>
                      {priority.length === 0 && !habitsInToday && (
                        <p className="-mt-8 px-2 pb-1 text-center text-[14.5px]" style={{ color: isAdventure ? "var(--t-cream)" : "var(--t-ink-soft)", opacity: 0.75 }}>
                          Drag a quest up here, or add one below.
                        </p>
                      )}
                    </Zone>
                    {habitsInToday && <div className="mt-3">{habitsInToday}</div>}
                    <button
                      type="button"
                      onClick={() => setAdding(true)}
                      className="habit-add mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-dashed text-[14.5px]"
                      style={{ borderColor: isAdventure ? "rgba(217,180,95,.4)" : "var(--t-card-border)", color: isAdventure ? "var(--t-cream)" : "var(--t-ink-soft)" }}
                    >
                      <span aria-hidden className="text-[18px] leading-none" style={{ color: "var(--t-gold)" }}>
                        +
                      </span>
                      Add a quest to today
                    </button>
                  </div>
                </div>
                {!todayOpen && priority.length > 0 && (
                  <button type="button" onClick={() => setTodayOpen(true)} className="-mt-1.5 flex items-center justify-center gap-1 self-center rounded-full px-3 py-1 text-[13.5px] font-semibold" style={{ color: isAdventure ? "var(--t-cream)" : "var(--t-ink-soft)", opacity: 0.85 }}>
                    Show {priority.length} {priority.length === 1 ? "quest" : "quests"}
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
                      <path d="M5.5 9l6.5 6.5L18.5 9" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                )}
              </section>
            ),
          },
          ...(between ? [{ id: "habits", node: between }] : []),
          {
            id: "other",
            node: (
              <section>
                <Zone id={OTHER_ZONE} className="rounded-2xl">
                  <button
                    type="button"
                    data-quest-dropzone="other"
                    data-tour="additional-quests"
                    aria-expanded={otherOpen}
                    onClick={() => setOtherOpen((v) => !v)}
                    className={`drawer-header relative flex min-h-[58px] w-full items-center justify-center px-4 py-2.5 transition-[border-radius] duration-200 ${otherOpen ? "rounded-t-2xl" : "rounded-2xl"}`}
                    style={
                      isAdventure
                        ? {
                            background: "linear-gradient(180deg, #34412f 0%, #263022 55%, #1f281c 100%)",
                            border: "2px solid #8d7642",
                            borderBottomColor: otherOpen ? "transparent" : "#8d7642",
                            boxShadow: otherOpen ? "inset 0 0 0 1px rgba(242,210,126,.18), inset 0 1px 0 rgba(255,235,180,.16)" : "inset 0 0 0 1px rgba(242,210,126,.18), inset 0 1px 0 rgba(255,235,180,.16), inset 0 -8px 16px rgba(0,0,0,.25), 0 4px 12px rgba(0,0,0,.35)",
                          }
                        : { background: "var(--t-card)", border: "1px solid var(--t-card-border)" }
                    }
                  >
                    <span className={`flex items-center gap-3 ${isAdventure ? "font-display text-[21px]" : "text-sm"}`} style={{ color: isAdventure ? "var(--t-cream)" : "var(--t-ink)" }}>
                      {isAdventure && <QuestShield size={30} />}
                      {isAdventure ? "Additional Quests" : "More tasks"}
                      <span className="text-[15px]" style={{ color: isAdventure ? "var(--t-gold)" : "var(--t-ink-soft)", fontWeight: 400 }}>
                        ({other.length})
                      </span>
                    </span>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="absolute right-5 transition-transform duration-300" style={{ transform: otherOpen ? "rotate(180deg)" : undefined }}>
                      <path d="M5.5 9l6.5 6.5L18.5 9" stroke={isAdventure ? "var(--t-cream)" : "var(--t-ink-soft)"} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </Zone>
                <div className="drawer-body" data-open={otherOpen ? "true" : "false"}>
                  <div className="drawer-inner">
                    <div
                      className="quest-tray max-h-[min(50vh,350px)] overflow-y-auto overscroll-contain rounded-b-2xl px-2 pb-3 pt-3"
                      style={{ background: isAdventure ? "linear-gradient(180deg, #1f281c, rgba(12,15,10,.9) 40px, rgba(10,13,8,.85))" : "var(--t-bg)", border: isAdventure ? "2px solid #8d7642" : "1px solid var(--t-card-border)", borderTop: "none", boxShadow: "inset 0 -6px 10px -6px rgba(0,0,0,.55)" }}
                    >
                      {pending.some((q) => q.placement === "additional") && (
                        <ul className="mb-3 flex flex-col gap-3">
                          {pending
                            .filter((q) => q.placement === "additional")
                            .map((q) => (
                              <PendingQuest key={q.tempId} q={q} theme={theme} />
                            ))}
                        </ul>
                      )}
                      {other.length === 0 ? (
                        <p className="px-1 text-sm" style={{ color: isAdventure ? "var(--t-cream)" : "var(--t-ink-soft)", opacity: 0.7 }}>
                          Nothing here — nice.
                        </p>
                      ) : (
                        <SortableContext id="other" items={other.map((t) => t.id)} strategy={verticalListSortingStrategy}>
                          <ul className="flex flex-col gap-3">
                            {/* eslint-disable-next-line react-hooks/refs -- listMovesFor's callbacks read the ref only when called, never while drawing */}
                            {other.map((task) => (
                              <SortableQuest key={task.id} task={task} theme={theme} behind={lockedBehind.get(task.id)} disabled={!otherOpen} listMoves={listMovesFor(task.id)} />
                            ))}
                          </ul>
                        </SortableContext>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            ),
          },
        ].filter((sec) => !layout.hidden.includes(sec.id as TodayPart))}
      />

      <DragOverlay dropAnimation={overCal ? null : { duration: 220, easing: "cubic-bezier(.2,.8,.2,1)" }}>
        {active ? (
          <ul data-drag-card className="m-0 list-none p-0" style={{ transform: overCal ? "scale(.72)" : "scale(1.02)", transformOrigin: "20% 30%", opacity: overCal ? 0.85 : 1, transition: "transform 180ms cubic-bezier(.2,.8,.2,1), opacity 180ms", filter: "drop-shadow(0 12px 18px rgba(0,0,0,.45))" }}>
            <TaskRow task={active} theme={theme} categoryLabel={active.categoryLabel} />
          </ul>
        ) : null}
      </DragOverlay>

      {notice &&
        createPortal(
          <div
            role="status"
            data-hide-when-typing
            className="card-pop-in fixed bottom-[calc(96px+env(safe-area-inset-bottom))] left-1/2 z-[58] flex w-[min(92vw,420px)] -translate-x-1/2 items-center gap-3 rounded-full py-1.5 pl-4 pr-1.5 shadow-xl"
            style={{ background: "rgba(22,26,44,.95)", border: "1.5px solid rgba(217,180,95,.6)", color: "#f1ead2" }}
          >
            <span className="min-w-0 flex-1 truncate text-[14px]">{notice.text}</span>
            {notice.undo && (
              <button
                type="button"
                onClick={() => {
                  const undo = notice.undo!;
                  setNotice(null);
                  startTransition(async () => {
                    try {
                      await undo();
                    } catch (e) {
                      setDragError(e instanceof Error ? e.message : "Couldn't undo that.");
                    }
                  });
                }}
                className="h-9 shrink-0 rounded-full px-4 text-[14px] font-bold"
                style={{ background: "var(--t-gold)", color: "#2a1c10" }}
              >
                Undo
              </button>
            )}
            <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss" className="flex h-9 w-8 shrink-0 items-center justify-center text-[18px] leading-none" style={{ color: "rgba(241,234,210,.7)" }}>
              <CloseIcon size={11} />
            </button>
          </div>,
          document.body
        )}

    </DndContext>
  );
}
