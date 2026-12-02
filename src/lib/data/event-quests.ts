import "server-only";
import { setQuestCardLook } from "./tasks";
import { writeExtra } from "@/lib/data/extras";
import { eventQuestXp } from "@/lib/event-quest-xp";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { GoogleCalendarEvent, GoogleCalendarInfo } from "@/lib/google-calendar";
import type { Task } from "@/lib/data/types";
import { isTentativeTitle } from "@/lib/tentative";
import { lookFor, type SeriesEntry } from "@/lib/series-look";

/**
 * Calendar events into quests (owner, Nov 18: "an option to automatically make calendar events in the
 * future (past ones are unaffected) into quests"; Nov 19: "XP in proportion to the time of the event, and
 * coins in the same ratio").
 *
 * Settings in `life_wheel.eventQuests`: `{ on, since, calendars }`. Each upcoming timed event on a calendar
 * switched on (per calendar, EQ-1B; the main one by default) that isn't a quest yet becomes one, linked to its event (moving the quest moves the event,
 * as with "Make it a quest"). Events that started before now, all-day events, maybes ([bracketed], or
 * answered Maybe) and invitations not answered yet are left alone. XP follows the event's length
 * (`eventQuestXp`) unless the series has a saved look; coins follow XP like any quest's (`coinsForXp`). Every event made into a quest (by hand or automatically) is
 * remembered in `eventQuests.made` so a quest you remove or delete is never made again.
 *
 * A repeating event's quests share one series (`life_wheel.questSeries[taskId] = "g:<recurring id>"`) and
 * take the series' saved look (portrait, XP, coins, board, card colour) for their day.
 */

/**
 * `calendars` (EQ-1B, owner Nov 28): which calendars turn their events into quests, each with when it was
 * switched on (events before then stay as they are). Saved before EQ-1B it's missing, and `on` stands for
 * the main calendar alone, from `since`.
 */
export type EventQuestSettings = { on: boolean; since?: string; made?: Record<string, string>; calendars?: Record<string, string> };

export function readEventQuestSettings(extras: Record<string, unknown>): EventQuestSettings {
  const raw = extras.eventQuests as Partial<EventQuestSettings> | undefined;
  const cals = raw?.calendars && typeof raw.calendars === "object" && !Array.isArray(raw.calendars) ? raw.calendars : undefined;
  return {
    on: !!raw?.on,
    since: typeof raw?.since === "string" ? raw.since : undefined,
    made: raw?.made && typeof raw.made === "object" ? raw.made : {},
    ...(cals ? { calendars: cals } : {}),
  };
}

/** The calendars whose upcoming events become quests, each with the time it was switched on. */
export function eventQuestCalendars(settings: EventQuestSettings, mainId: string): Record<string, string> {
  if (settings.calendars) return settings.calendars;
  return settings.on ? { [mainId]: settings.since ?? new Date(0).toISOString() } : {};
}

/** Keep the record of events made into quests short: drop ones whose day is long past. */
function pruneMade(made: Record<string, string>): Record<string, string> {
  const keys = Object.keys(made);
  if (keys.length <= 1500) return made;
  return Object.fromEntries(keys.slice(-1200).map((k) => [k, made[k]]));
}

const dayOf = (iso: string) => {
  // The owner's day in New York, where the app's days are kept; good enough for a look that starts on a day.
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
};

/**
 * Make quests from the upcoming events in `events` (already fetched for the page). Returns the new quests,
 * ready to draw in place of their events. Quietly does nothing when the setting is off.
 */
export async function makeEventQuests(
  ownerId: string,
  events: GoogleCalendarEvent[],
  calendars: GoogleCalendarInfo[],
  linked: Set<string>
): Promise<Task[]> {
  const db = supabaseAdmin();
  const { data: prof } = await db.from("profiles").select("life_wheel").eq("id", ownerId).maybeSingle<{ life_wheel: Record<string, unknown> | null }>();
  const extras = prof?.life_wheel ?? {};
  const settings = readEventQuestSettings(extras);
  const main = calendars.find((c) => c.primary)?.id ?? "primary";
  const onCals = eventQuestCalendars(settings, main);
  if (!Object.keys(onCals).length) return [];
  const now = Date.now();
  const made = { ...(settings.made ?? {}) };
  // An event without a calendar id is on the main one; "primary" names it too.
  const calOf = (e: GoogleCalendarEvent) => (!e.calendarId || e.calendarId === "primary" ? main : e.calendarId);
  const sinceOf = (id: string) => {
    const at = onCals[id] ?? (id === main ? onCals.primary : undefined);
    return at === undefined ? null : Date.parse(at) || 0;
  };
  const fresh = events.filter(
    (e) =>
      !e.isAllDay &&
      sinceOf(calOf(e)) !== null &&
      Date.parse(e.start) > Math.max(now, (sinceOf(calOf(e)) ?? 0) - 60_000) &&
      !linked.has(e.id) &&
      !made[e.id] &&
      !isTentativeTitle(e.title) &&
      e.response !== "needsAction" &&
      e.response !== "tentative"
  ).slice(0, 40);
  if (!fresh.length) return [];

  const looks = (extras.seriesLooks as Record<string, SeriesEntry[]> | undefined) ?? {};
  const series = { ...((extras.questSeries as Record<string, string> | undefined) ?? {}) };
  const rows = fresh.map((e) => {
    const key = e.recurringEventId ? `g:${e.recurringEventId}` : null;
    const look = key ? lookFor(looks[key], dayOf(e.start)) : null;
    const minutes = Math.max(5, Math.round((Date.parse(e.end) - Date.parse(e.start)) / 60_000));
    return {
      owner_id: ownerId,
      title: e.title.slice(0, 300),
      description: e.description ? e.description.slice(0, 4000) : null,
      importance: 0,
      urgency: 0,
      xp_value: look?.xp ?? eventQuestXp(minutes),
      // Null: coins follow XP at the app's usual rate (1 per 30 XP), unless the series saved its own.
      coin_value: look && look.coins !== undefined ? look.coins : null,
      estimate_minutes: minutes,
      is_on_calendar: true,
      scheduled_start: e.start,
      scheduled_end: e.end,
      google_calendar_event_id: e.id,
      ...(look?.iconKey ? { icon_key: look.iconKey, icon_source: look.iconSource ?? "library" } : {}),
      ...(look?.boardId ? { board_id: look.boardId } : {}),
      ...(look?.color ? { color: look.color } : {}),
    };
  });
  // Skip events another load already made into quests since this page's tasks were read.
  const { data: existing } = await db.from("tasks").select("google_calendar_event_id").eq("owner_id", ownerId).in("google_calendar_event_id", fresh.map((e) => e.id));
  const taken = new Set((existing ?? []).map((r: { google_calendar_event_id: string | null }) => r.google_calendar_event_id));
  const toInsert = rows.filter((r) => !taken.has(r.google_calendar_event_id));
  if (!toInsert.length) return [];
  const { data, error } = await db.from("tasks").insert(toInsert).select("*");
  if (error || !data) {
    console.warn("Couldn't make quests from calendar events:", error?.message);
    return [];
  }
  // Two loads at once (turning the setting on refreshes the page while another load runs) could both make
  // the same events into quests (owner, Dec 1: duplicates of all). Keep the first quest per event (earliest,
  // then lowest id) and remove this load's own copies that lost; the other load does the same.
  const { data: all } = await db
    .from("tasks")
    .select("id, created_at, google_calendar_event_id")
    .eq("owner_id", ownerId)
    .in("google_calendar_event_id", (data as Task[]).map((t) => t.google_calendar_event_id as string));
  const keeper = new Map<string, { id: string; created_at: string }>();
  for (const r of (all ?? []) as { id: string; created_at: string; google_calendar_event_id: string }[]) {
    const k = keeper.get(r.google_calendar_event_id);
    const a = Date.parse(r.created_at), b = k ? Date.parse(k.created_at) : Infinity;
    if (!k || a < b || (a === b && r.id < k.id)) keeper.set(r.google_calendar_event_id, r);
  }
  const lost = (data as Task[]).filter((t) => keeper.get(t.google_calendar_event_id as string)?.id !== t.id).map((t) => t.id);
  if (lost.length) await db.from("tasks").delete().eq("owner_id", ownerId).in("id", lost);
  const tasks = (data as Task[]).filter((t) => !lost.includes(t.id));
  if (!tasks.length) return [];
  const cardLooks = { ...((extras.calCardLooks as Record<string, unknown> | undefined) ?? {}) };
  for (const t of tasks) {
    const e = fresh.find((x) => x.id === t.google_calendar_event_id);
    if (!e) continue;
    made[e.id] = t.id;
    if (e.recurringEventId) {
      const key = `g:${e.recurringEventId}`;
      series[t.id] = key;
      const card = lookFor(looks[key], dayOf(e.start))?.card;
      if (card) {
        cardLooks[t.id] = card;
        await setQuestCardLook(ownerId, t.id, card).catch(() => {}); // the column is read; the old key stays current (D3)
      }
    }
  }
  // Merge into the latest copy (another load may have written meanwhile).
  const { data: cur } = await db.from("profiles").select("life_wheel").eq("id", ownerId).maybeSingle<{ life_wheel: Record<string, unknown> | null }>();
  const latest = cur?.life_wheel ?? {};
  const latestSettings = readEventQuestSettings(latest);
  // One key per save (D0), each merged into the latest copy.
  await writeExtra(ownerId, "eventQuests", { ...latestSettings, made: pruneMade({ ...(latestSettings.made ?? {}), ...made }) });
  if (Object.keys(series).length) await writeExtra(ownerId, "questSeries", { ...((latest.questSeries as Record<string, string> | undefined) ?? {}), ...series });
  if (Object.keys(cardLooks).length) await writeExtra(ownerId, "calCardLooks", { ...((latest.calCardLooks as Record<string, unknown> | undefined) ?? {}), ...cardLooks });
  return tasks;
}
