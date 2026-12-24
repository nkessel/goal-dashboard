import "server-only";
import { google } from "googleapis";

function calendarClient(accessToken: string) {
  const auth = new google.auth.OAuth2();
  auth.setCredentials({ access_token: accessToken });
  return google.calendar({ version: "v3", auth });
}

export type BusyInterval = { start: Date; end: Date };

/**
 * Busy blocks on the user's primary calendar between timeMin/timeMax.
 * v1 scheduling logic (per spec) treats every gap between these as
 * available — no working-hours/time-of-day preferences yet.
 */
export async function listBusyIntervals(
  accessToken: string,
  timeMin: Date,
  timeMax: Date
): Promise<BusyInterval[]> {
  const calendar = calendarClient(accessToken);
  const res = await calendar.freebusy.query({
    requestBody: {
      timeMin: timeMin.toISOString(),
      timeMax: timeMax.toISOString(),
      items: [{ id: "primary" }],
    },
  });

  const busy = res.data.calendars?.primary?.busy ?? [];
  return busy
    .filter((b) => b.start && b.end)
    .map((b) => ({ start: new Date(b.start!), end: new Date(b.end!) }));
}

/**
 * Creates an event on the user's primary calendar for a scheduled task.
 * Returns the created event's id, stored on tasks.google_calendar_event_id
 * so a future edit/reschedule can update the same event instead of
 * duplicating it (two-way sync groundwork).
 */
export async function createCalendarEvent(
  accessToken: string,
  input: { title: string; description?: string; start: Date; end: Date }
): Promise<string> {
  const calendar = calendarClient(accessToken);
  const res = await calendar.events.insert({
    calendarId: "primary",
    requestBody: {
      summary: input.title,
      description: input.description,
      start: { dateTime: input.start.toISOString() },
      end: { dateTime: input.end.toISOString() },
    },
  });

  if (!res.data.id) throw new Error("Google Calendar did not return an event id");
  return res.data.id;
}

/** Removes an event (a quest taken back off the calendar). */
export async function deleteCalendarEvent(accessToken: string, eventId: string, calendarId = "primary"): Promise<void> {
  const calendar = calendarClient(accessToken);
  await calendar.events.delete({ calendarId, eventId });
}

/**
 * Updates (moves) an existing event — used when a task already has a
 * calendar event and gets rescheduled, so it's a move rather than a
 * duplicate create.
 */
export async function updateCalendarEvent(
  accessToken: string,
  eventId: string,
  input: { start?: Date; end?: Date; title?: string; description?: string | null; location?: string | null },
  calendarId = "primary"
): Promise<void> {
  const calendar = calendarClient(accessToken);
  await calendar.events.patch({
    calendarId,
    eventId,
    requestBody: {
      ...(input.start ? { start: { dateTime: input.start.toISOString() } } : {}),
      ...(input.end ? { end: { dateTime: input.end.toISOString() } } : {}),
      ...(input.title !== undefined ? { summary: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description ?? "" } : {}),
      ...(input.location !== undefined ? { location: input.location ?? "" } : {}),
    },
  });
}

export type GoogleCalendarEvent = {
  id: string;
  title: string;
  description: string | null;
  start: string; // ISO
  end: string; // ISO
  isAllDay: boolean;
  /** Which calendar it's on ("primary" when unknown). */
  calendarId?: string;
  /** That calendar's colour. */
  color?: string | null;
  /** Can be moved and edited from here. */
  editable?: boolean;
  /** An invitation from someone else: your answer so far ("needsAction" = not answered yet). */
  response?: "needsAction" | "tentative" | "accepted" | null;
  /** The calendar's name, for the event popup. */
  calendarName?: string | null;
  location?: string | null;
  /** Who set it up (name, or email). */
  organizer?: string | null;
  /** Guests and their answers (first 25). */
  guests?: { name: string; response: string | null; self?: boolean }[];
  /** A video call link (Meet, Zoom…), when there is one. */
  meetLink?: string | null;
  /** The event in Google Calendar. */
  htmlLink?: string | null;
  /** The series this is one day of (a repeating event), so the whole series can be deleted. */
  recurringEventId?: string | null;
  /** Part of a repeating series. */
  recurring?: boolean;
};

export type RsvpAnswer = "accepted" | "tentative" | "declined";

export type GoogleCalendarInfo = { id: string; name: string; color: string | null; primary: boolean; writable?: boolean; /** You own it (made it yourself); shared ones you can edit are writable but not yours. */ owned?: boolean; /** Ticked in Google's own list (false = a subscription kept but not shown there). */ selected?: boolean };

/** The calendars in the person's Google list (their own, shared ones, holidays…). */
export async function listCalendars(accessToken: string): Promise<GoogleCalendarInfo[]> {
  const calendar = calendarClient(accessToken);
  // Every calendar, subscribed and hidden-in-Google ones too (owner, Nov 3: "all your calendars").
  // Google can answer a page at a time even under maxResults: follow every page (owner, Nov 4: a calendar
  // past the first page, "CSSC Building Use", filled the grid but never appeared in the list to hide it).
  const items: import("googleapis").calendar_v3.Schema$CalendarListEntry[] = [];
  let pageToken: string | undefined;
  for (let i = 0; i < 10; i++) {
    const res: { data: import("googleapis").calendar_v3.Schema$CalendarList } = await calendar.calendarList.list({ maxResults: 250, showHidden: true, pageToken });
    items.push(...(res.data.items ?? []));
    pageToken = res.data.nextPageToken ?? undefined;
    if (!pageToken) break;
  }
  return items
    .filter((c) => c.id && !c.deleted)
    .map((c) => ({ id: c.id!, name: c.summaryOverride || c.summary || c.id!, color: c.backgroundColor ?? null, primary: !!c.primary, writable: c.accessRole === "owner" || c.accessRole === "writer", owned: c.accessRole === "owner", selected: !c.hidden && c.selected !== false }))
    .sort((a, b) => Number(b.primary) - Number(a.primary) || a.name.localeCompare(b.name));
}

/**
 * The user's real Google Calendar appointments in a range — read-only,
 * separate from the app's own "pull a task onto the calendar" flow. Lets
 * the Calendar view show what's actually on someone's calendar, not just
 * quests the app scheduled there. All-day events (date-only, no time) are
 * given a start/end spanning the whole day so they still plot sensibly.
 */
export async function listEvents(
  accessToken: string,
  timeMin: Date,
  timeMax: Date,
  source: { id: string; name?: string | null; color?: string | null; writable?: boolean } = { id: "primary", writable: true }
): Promise<GoogleCalendarEvent[]> {
  const calendar = calendarClient(accessToken);
  const res = await calendar.events.list({
    calendarId: source.id,
    timeMin: timeMin.toISOString(),
    timeMax: timeMax.toISOString(),
    singleEvents: true,
    orderBy: "startTime",
    maxResults: 250,
  });

  return (res.data.items ?? [])
    .filter((e) => e.status !== "cancelled" && e.id)
    // Invitations you've said no to don't show.
    .filter((e) => e.attendees?.find((a) => a.self)?.responseStatus !== "declined")
    .map((e): GoogleCalendarEvent | null => {
      const isAllDay = Boolean(e.start?.date && !e.start?.dateTime);
      const start = e.start?.dateTime ?? (e.start?.date ? `${e.start.date}T00:00:00` : undefined);
      const end = e.end?.dateTime ?? (e.end?.date ? `${e.end.date}T23:59:59` : undefined);
      if (!start || !end) return null;
      return {
        id: e.id!,
        title: e.summary || "(No title)",
        description: e.description ?? null,
        start: new Date(start).toISOString(),
        end: new Date(end).toISOString(),
        isAllDay,
        calendarId: source.id,
        color: source.color ?? null,
        // Only the organiser's copy can be changed; invitations stay as they are.
        editable: Boolean(source.writable) && (e.organizer?.self ?? true) && !e.recurringEventId,
        response: (() => {
          const me = e.attendees?.find((a) => a.self);
          if (!me || e.organizer?.self || me.organizer) return null;
          const r = me.responseStatus;
          return r === "accepted" || r === "tentative" ? r : "needsAction";
        })(),
        calendarName: source.name ?? null,
        location: e.location ?? null,
        organizer: e.organizer?.self ? "You" : e.organizer?.displayName || e.organizer?.email || null,
        guests: (e.attendees ?? []).filter((a) => !a.resource).slice(0, 25).map((a) => ({ name: a.self ? "You" : a.displayName || a.email || "Guest", response: a.responseStatus ?? null, ...(a.self ? { self: true } : {}) })),
        meetLink: e.hangoutLink ?? e.conferenceData?.entryPoints?.find((p) => p.entryPointType === "video")?.uri ?? null,
        htmlLink: e.htmlLink ?? null,
        recurringEventId: e.recurringEventId ?? null,
        recurring: !!e.recurringEventId,
      };
    })
    .filter((e): e is GoogleCalendarEvent => e !== null);
}

/** Events from every calendar in the list (up to 20, archived ones skipped), each tagged with its calendar. */
export async function listEventsAllCalendars(accessToken: string, timeMin: Date, timeMax: Date, /** Archived calendars: listed, not loaded. */ skip: string[] = []): Promise<{ calendars: GoogleCalendarInfo[]; events: GoogleCalendarEvent[] }> {
  let calendars: GoogleCalendarInfo[] = [];
  try {
    calendars = await listCalendars(accessToken);
  } catch {
    // Older grants may not cover the calendar list: fall back to the main calendar.
    return { calendars: [{ id: "primary", name: "My calendar", color: null, primary: true }], events: await listEvents(accessToken, timeMin, timeMax) };
  }
  const lists = await Promise.all(calendars.filter((c) => !skip.includes(c.id)).slice(0, 40).map((c) => listEvents(accessToken, timeMin, timeMax, { id: c.id, name: c.name, color: c.color, writable: c.writable }).catch(() => [] as GoogleCalendarEvent[])));
  const primaryId = calendars.find((c) => c.primary)?.id;
  // The same meeting can sit on several calendars; show it once.
  const seen = new Set<string>();
  const events = lists.flat().filter((e) => {
    const k = `${e.title}|${e.start}|${e.end}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  // Every calendar is listed, so any of them can be hidden (it was cut at 12, owner Nov 4: the 13th on, "CSSC Building Use" and others, filled the grid with no way to hide them).
  return { calendars: calendars.map((c) => (c.id === primaryId ? { ...c, id: c.id } : c)), events };
}

/**
 * Answer an invitation (Yes / Maybe / No) as yourself: only your own
 * attendee entry changes, and Google lets the organiser know.
 */
export async function rsvpCalendarEvent(accessToken: string, calendarId: string, eventId: string, answer: RsvpAnswer): Promise<void> {
  const calendar = calendarClient(accessToken);
  const { data } = await calendar.events.get({ calendarId, eventId });
  const attendees = data.attendees ?? [];
  if (!attendees.some((a) => a.self)) throw new Error("You're not on this event's guest list.");
  await calendar.events.patch({
    calendarId,
    eventId,
    sendUpdates: "all",
    requestBody: { attendees: attendees.map((a) => (a.self ? { ...a, responseStatus: answer } : a)) },
  });
}
