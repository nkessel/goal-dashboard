import "server-only";
import { createCalendarEvent, deleteCalendarEvent, updateCalendarEvent } from "@/lib/google-calendar";
import { dailyEvents, type DayHold, type SchedulerSettings } from "@/lib/auto-schedule";
import * as ritesData from "@/lib/data/rites";
import { zonedISO } from "@/lib/data/calendar-planner";

type Days = Record<string, Record<string, DayHold>>;

/**
 * HQ-4A (owner, Nov 27): a confirmed hold (a daily event or habit kept at a time for one day) is written to his
 * main Google calendar, and later moves update that event. A hold let float again or skipped takes its event away.
 * Days the browser dropped (older than a week) are left alone. Returns `next` with each hold's `gid`.
 * Never throws: a Google failure keeps the hold in the app only.
 */
export async function syncHoldEvents(ownerId: string, accessToken: string | null, settings: Partial<SchedulerSettings>, prev: Days | undefined, next: Days): Promise<Days> {
  if (!accessToken) return next;
  const out: Days = {};
  const names = new Map(dailyEvents(settings).map((e) => [e.key, `${e.icon} ${e.name}`.trim()]));
  let habits: Map<string, string> | null = null;
  const titleOf = async (key: string) => {
    if (!key.startsWith("h:")) return names.get(key) ?? "Daily event";
    habits ??= new Map(((await ritesData.listRites(ownerId).catch(() => null)) ?? []).map((r) => [`h:${r.id}`, r.title]));
    return habits.get(key) ?? "Habit";
  };
  for (const [day, holds] of Object.entries(next)) {
    const was = prev?.[day] ?? {};
    const dayOut: Record<string, DayHold> = {};
    for (const [key, h] of Object.entries(holds ?? {})) {
      const before = was[key];
      let gid = h.gid ?? before?.gid;
      if (h.off || typeof h.at !== "number") {
        if (gid) await deleteCalendarEvent(accessToken, gid).catch(() => {});
        const { gid: _drop, ...rest } = h;
        void _drop;
        dayOut[key] = rest;
        continue;
      }
      const minutes = Math.max(5, Math.round(h.minutes ?? 30));
      const start = new Date(zonedISO(day, Math.round(h.at)));
      const end = new Date(start.getTime() + minutes * 60_000);
      // Only a hold confirmed or moved now is written: ones kept before HQ-4A, or already past, stay in the app.
      const same = !!before && !before.off && before.at === h.at && before.minutes === h.minutes;
      if (!gid && (same || end.getTime() < Date.now())) {
        dayOut[key] = h;
        continue;
      }
      try {
        if (gid) {
          if (before?.at !== h.at || before?.minutes !== h.minutes || !before?.gid) await updateCalendarEvent(accessToken, gid, { start, end });
        } else {
          gid = await createCalendarEvent(accessToken, { title: await titleOf(key), description: "Kept on the calendar from Goal Dashboard.", start, end });
        }
      } catch {
        // The event was deleted in Google: make a fresh one next time it's confirmed.
        gid = undefined;
      }
      dayOut[key] = gid ? { ...h, gid } : (({ gid: _g, ...rest }) => (void _g, rest))(h);
    }
    // Holds taken off this day (let float again) take their event with them.
    for (const [key, b] of Object.entries(was)) if (b?.gid && !(key in dayOut)) await deleteCalendarEvent(accessToken, b.gid).catch(() => {});
    out[day] = dayOut;
  }
  return out;
}
