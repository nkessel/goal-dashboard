"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SettingsGear } from "@/components/ui/SettingsGear";
import { ExpandIcon } from "@/components/ui/Icons";
import { fromFeedback } from "@/lib/from-feedback";
import { useTodayCalLook } from "@/lib/today-cal-look";
import { daySummary, useWeatherRange } from "@/lib/use-weather";
import { formatLocal } from "@/lib/calendar-dates";

const KEY = "today-cal-shown";
const EVENT = "today-cal-shown";
const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
};
function readShown() {
  try {
    return window.localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
}
function saveShown(on: boolean) {
  try {
    window.localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    /* storage unavailable */
  }
  window.dispatchEvent(new Event(EVENT));
}

// Slid out on a phone, it stays out until you close it, also when you switch apps and come back (owner, Nov 25):
// iPhone can reload the page in the background, so the choice is kept in this browser.
const PEEK_KEY = "today-cal-peek";
function readPeek() {
  try {
    return window.localStorage.getItem(PEEK_KEY) === "1";
  } catch {
    return false;
  }
}
function savePeek(on: boolean) {
  try {
    window.localStorage.setItem(PEEK_KEY, on ? "1" : "0");
  } catch {
    /* storage unavailable */
  }
}

/** Slide Today's day calendar out on a phone (a quest card dragged to the screen's right edge asks for it). */
export function peekTodayCalendar() {
  window.dispatchEvent(new Event("today-cal-peek"));
}

const TITLE_INK = { color: "var(--t-cream, var(--t-ink))", textShadow: "0 1px 2px rgba(0,0,0,.45)" } as const;

/**
 * The day shown, as the panel's title (CH-1J): weekday and date centered, the day's high just left of it. While
 * the forecast loads its place is kept, so the date doesn't move when it comes.
 */
function TitleDate({ dayKey }: { dayKey: string }) {
  const weather = useWeatherRange(dayKey, dayKey);
  const w = weather ? daySummary(weather[dayKey]) : null;
  const waiting = weather === null;
  const [y, m, d] = dayKey.split("-").map(Number);
  const day = new Date(y, m - 1, d);
  return (
    <h2 data-title-date className="m-0 flex items-baseline justify-center gap-1.5 whitespace-nowrap font-normal">
      <span className="sr-only">Today&rsquo;s calendar: </span>
      {w ? (
        <span className="text-[12px] font-semibold tabular-nums" style={{ ...TITLE_INK, opacity: 0.85 }} title={`High ${w.hi}°, low ${w.lo}°, ${w.rain}% chance of rain`}>
          {w.hi}°
        </span>
      ) : (
        waiting && (
          <span aria-hidden className="invisible text-[12px] font-semibold tabular-nums">
            00°
          </span>
        )
      )}
      <span className="font-display text-[17px]" style={TITLE_INK}>
        {formatLocal(day, { weekday: "short" })} {day.getDate()}
      </span>
    </h2>
  );
}

/**
 * Today with its day calendar beside it (owner, Nov 12: "the calendar next to the today screen so the user can
 * see their day and just drag items into the calendar"). Wider screens: side by side, the calendar sticking
 * while Today scrolls; its – folds it to the edge tab. Phones: a gilded tab on the right edge slides it out
 * over the right of the screen (dragging a card to that edge opens it too); tapping outside slides it away.
 */
export function TodayWithCalendar({ calendar, dayKey, children }: { calendar: React.ReactNode; dayKey: string; children: React.ReactNode }) {
  const look = useTodayCalLook();
  const shown = useSyncExternalStore(subscribe, readShown, () => true);
  const [peek, setPeekState] = useState(false);
  const setPeek = (on: boolean) => {
    setPeekState(on);
    savePeek(on);
  };
  // Back as you left it (phones only: on wider screens it sits beside Today anyway).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser storage is only readable after hydration
    if (readPeek() && !window.matchMedia("(min-width: 768px)").matches) setPeekState(true);
  }, []);
  // Which day the calendar shows (it tells us when it is panned to another day).
  const [day, setDay] = useState<{ onToday: boolean; dayKey: string | null }>({ onToday: true, dayKey: null });
  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent<{ onToday: boolean; dayKey?: string }>).detail;
      setDay({ onToday: d.onToday, dayKey: d.dayKey ?? null });
    };
    window.addEventListener("today-cal-day", h);
    return () => window.removeEventListener("today-cal-day", h);
  }, []);
  const onToday = day.onToday;
  const shownKey = (onToday ? dayKey : day.dayKey) ?? dayKey;
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const open = () => (setPeekState(true), savePeek(true));
    window.addEventListener("today-cal-peek", open);
    return () => window.removeEventListener("today-cal-peek", open);
  }, []);
  // Phones: a tap outside the slid-out calendar puts it away (not while a card is being dragged).
  useEffect(() => {
    if (!peek) return;
    const away = (e: PointerEvent) => {
      if (fromFeedback(e) || document.body.hasAttribute("data-quest-drag")) return;
      const t = e.target as Element | null;
      if (panel.current?.contains(t) || t?.closest?.("[data-today-cal-tab], [role=menu], [role=dialog], [aria-modal]")) return;
      setPeekState(false);
      savePeek(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [peek]);

  return (
    <div className="md:flex md:items-start md:gap-5">
      <div className={`min-w-0 flex-1 md:max-w-xl ${shown ? "" : "md:mx-auto"}`}>{children}</div>
      <aside
        ref={panel}
        data-today-cal
        data-peek={peek ? "true" : undefined}
        aria-label="Today's calendar"
        className={`today-cal fixed right-0 z-[44] flex w-[min(82vw,340px)] flex-col md:sticky md:right-auto md:top-14 md:z-[5] md:h-[calc(100dvh-4.5rem-var(--app-nav-h,0px))] md:w-[300px] md:shrink-0 lg:w-[360px] xl:w-[400px] ${shown ? "" : "md:hidden"}`}
      >
        {/* Two looks (CH-1S, behind the gear): the title on the left (CH-1K, the slim date bar below), or the day's
            date centered as the title with a plain expand mark (CH-1J). Either way, any day but today puts a
            "Back to today" pill in the upper left (CH-6I). The row keeps its height in both. */}
        <div className={`${look.dateInTitle ? "grid grid-cols-[minmax(max-content,1fr)_auto_minmax(max-content,1fr)] gap-1.5" : "flex gap-2"} min-h-7 items-center px-1 pb-1.5`}>
          {onToday ? (
            look.dateInTitle ? (
              <span />
            ) : (
            <h2 className="m-0 min-w-0 flex-1 truncate font-display text-[17px]" style={TITLE_INK}>
              Today&rsquo;s calendar
            </h2>
            )
          ) : (
            <span className={look.dateInTitle ? "flex" : "min-w-0 flex-1"}>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("today-cal-back"))}
                className="back-today hover-glow flex h-[26px] items-center whitespace-nowrap rounded-full px-3 font-display text-[14px]"
                style={{ background: "rgba(10,12,32,.6)", border: "1.5px solid rgba(217,180,95,.45)", color: "var(--t-cream, #f4ead0)" }}
              >
                Back to today
              </button>
            </span>
          )}
          {look.dateInTitle && <TitleDate dayKey={shownKey} />}
          <span className={look.dateInTitle ? "flex items-center justify-end gap-1" : "contents"}>
          {look.dateInTitle ? (
            <Link
              href="/calendar?view=day"
              onClick={() => savePeek(false)}
              aria-label="Open calendar"
              title="Open the full calendar"
              className="flex h-7 w-7 shrink-0 items-center justify-center"
              style={{ color: "var(--t-gold)" }}
            >
              <ExpandIcon size={16} />
            </Link>
          ) : (
          <Link
            href="/calendar?view=day"
            onClick={() => savePeek(false)}
            className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold"
            style={{ border: "1px solid rgba(217,180,95,.65)", color: "var(--t-gold)" }}
          >
            Open calendar
          </Link>
          )}
          <SettingsGear to="today-calendar" label="Today's calendar settings" tone="plain" size={28} />
          <button
            type="button"
            onClick={() => (setPeek(false), window.matchMedia("(min-width: 768px)").matches && saveShown(false))}
            aria-label="Close the calendar"
            title="Slide it away"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
            style={{ border: "1px solid rgba(217,180,95,.5)", color: "var(--t-gold)" }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          </span>
        </div>
        <div data-cal-scroller className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-2xl" style={{ boxShadow: "0 8px 22px rgba(0,0,0,.35)" }}>
          {calendar}
        </div>
      </aside>
      {/* The edge tab: always on phones (when the calendar is away), on wider screens once it's folded. */}
      <button
        type="button"
        data-today-cal-tab
        onClick={() => (shown ? setPeek(true) : (saveShown(true), setPeek(true)))}
        aria-label="Show today's calendar"
        title="Today's calendar: drag a quest card onto a time"
        className={`today-cal-tab bring-tab fixed right-0 top-[38%] z-[43] flex w-8 flex-col items-center gap-1 rounded-l-xl py-3 ${peek ? "pointer-events-none opacity-0" : ""} ${shown ? "md:hidden" : ""}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- calendar glyph */}
        <img src="/design/ui-calendar.png" alt="" width={16} height={16} className="h-4 w-4" />
        <span className="font-display text-[12px] font-semibold [writing-mode:vertical-rl]">Calendar</span>
      </button>
    </div>
  );
}
