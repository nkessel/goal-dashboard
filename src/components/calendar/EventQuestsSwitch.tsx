"use client";

import { useEffect, useState, useTransition } from "react";
import { useAppRouter as useRouter } from "@/lib/use-app-router";
import { eventQuestsSettingAction, setEventQuestCalendarAction } from "@/app/actions";

/**
 * Calendar events as quests, per calendar (EQ-1B, owner Nov 28): each row of the calendars list has a
 * switch that turns that calendar's upcoming events into quests (owner, Nov 18: "make calendar events in
 * the future (past ones are unaffected) into quests"). XP follows the event's length (owner, Nov 19;
 * `lib/event-quest-xp.ts`). Only the main calendar is on until he switches another (or it) himself; a
 * setting saved before EQ-1B (one switch, main calendar only) carries over.
 *
 * Returns the calendars switched on (null while loading) and a setter.
 */
export function useEventQuestCalendars(mainId: string | null) {
  const router = useRouter();
  const [saved, setSaved] = useState<{ on: boolean; calendars: string[] | null } | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => {
    let live = true;
    eventQuestsSettingAction()
      .then((r) => live && setSaved(r))
      .catch(() => live && setSaved({ on: false, calendars: [] }));
    return () => {
      live = false;
    };
  }, []);
  const ids = saved === null ? null : (saved.calendars ?? (saved.on && mainId ? [mainId] : []));
  const set = (calendarId: string, on: boolean) => {
    if (!mainId || ids === null) return;
    start(async () => {
      const before = saved;
      setSaved({ on: true, calendars: on ? [...ids.filter((x) => x !== calendarId), calendarId] : ids.filter((x) => x !== calendarId) });
      try {
        const r = await setEventQuestCalendarAction(calendarId, on, mainId);
        setSaved({ on: r.calendars.length > 0, calendars: r.calendars });
        router.refresh();
      } catch {
        setSaved(before);
      }
    });
  };
  return { ids, set, pending };
}

/** The small gold switch at the right of a calendar's row (the app's `role="switch"`, as in Today's calendar settings). */
export function EventQuestsSwitch({ name, on, disabled, onChange }: { name: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`Turn ${name} events into quests`}
      title={on ? "Its upcoming events become quests" : "Turn its events into quests"}
      disabled={disabled}
      onClick={() => onChange(!on)}
      data-event-quests
      className="flex h-10 w-11 shrink-0 touch-manipulation items-center justify-center disabled:opacity-50"
    >
      <span aria-hidden className="relative h-5 w-9 rounded-full transition-colors duration-200" style={{ background: on ? "#a88a3f" : "rgba(120,100,70,.35)" }}>
        <span className="absolute top-0.5 h-4 w-4 rounded-full transition-[left] duration-200" style={{ left: on ? 18 : 2, background: on ? "#f6dc8e" : "#cfc6ae" }} />
      </span>
    </button>
  );
}
