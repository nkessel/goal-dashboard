"use client";

import type { CalUi } from "@/lib/cal-ui";
import Link from "next/link";
import { useAppRouter as useRouter } from "@/lib/use-app-router";
import { useState } from "react";
import type { Task } from "@/lib/data/types";
import type { ScheduledStep } from "./SubQuestBlock";
import type { GoogleCalendarEvent } from "@/lib/google-calendar";
import { addDays, formatDateParam, formatLocal, isSameDay, parseDateParam, startOfWeek } from "@/lib/calendar-dates";
import { WeekView } from "./WeekView";
import { useNowMinute } from "@/lib/use-now-minute";
import type { CardShow } from "./CalendarLayers";
import type { DailyLayer, EssentialsLook, HabitLook } from "./CalendarLayers";

/** One day: a strip to hop between this week's days, then that day's time grid. */
export function DayView({
  dateKey,
  tasks,
  steps,
  events = [],
  theme = "calm",
  portraits = false,
  card,
  wideKeys,
  buffer = 0,
  daily,
  essentials,
  habitLook,
  ui,
}: {
  ui?: CalUi;
  daily?: DailyLayer;
  essentials?: EssentialsLook;
  habitLook?: HabitLook;
  dateKey: string;
  tasks: Task[];
  steps?: ScheduledStep[];
  events?: GoogleCalendarEvent[];
  theme?: "calm" | "adventure";
  portraits?: boolean;
  card?: CardShow;
  /** The days around it too, so the day scrolls seamlessly into the next. */
  wideKeys?: string[];
  buffer?: number;
}) {
  const isAdventure = theme === "adventure";
  const date = parseDateParam(dateKey);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(date), i));
  const nowMinute = useNowMinute();
  const now = nowMinute ? new Date(nowMinute * 60_000) : null;
  const router = useRouter();
  // The tapped day lights up at once, while the server draws it ("Clicking a date up top is really slow and
  // laggy", Nov 6). Kept only for the day it was tapped from, so the new page's own date takes over.
  const [picked, setPicked] = useState<{ from: string; key: string } | null>(null);
  const pickedKey = picked && picked.from === dateKey ? picked.key : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-between px-1">
        {weekDays.map((day) => {
          const key = formatDateParam(day);
          const href = `/calendar?view=day&date=${key}`;
          const selected = pickedKey ? pickedKey === key : isSameDay(day, date);
          const isToday = !!now && isSameDay(day, now);
          return (
            // prefetch off (a link to this same screen loops otherwise); a finger or the mouse arriving fetches it once.
            <Link
              key={key}
              prefetch={false}
              href={href}
              onPointerEnter={() => router.prefetch(href)}
              onPointerDown={() => {
                router.prefetch(href);
                if (key !== dateKey) setPicked({ from: dateKey, key });
              }}
              aria-current={selected ? "date" : undefined}
              className="flex flex-col items-center gap-1"
            >
              <span
                className="text-[11.5px]"
                style={{
                  color: selected ? (isAdventure ? "var(--t-gold)" : "var(--t-accent)") : isAdventure ? "var(--t-cream)" : "var(--t-ink-soft)",
                  fontWeight: selected ? 700 : 400,
                  opacity: isAdventure && !selected ? 0.7 : 1,
                }}
              >
                {formatLocal(day, { weekday: "narrow" })}
              </span>
              <span
                className="flex h-8 w-8 items-center justify-center rounded-full text-[14px] tabular-nums transition-colors duration-150"
                style={{
                  background: selected ? (isAdventure ? "var(--t-gold)" : "var(--t-accent)") : "transparent",
                  border: isToday && !selected ? `1.5px solid ${isAdventure ? "var(--t-gold)" : "var(--t-accent)"}` : undefined,
                  color: selected ? (isAdventure ? "#2a1c10" : "#fff") : isAdventure ? "var(--t-cream)" : "var(--t-ink)",
                  fontWeight: selected ? 700 : 400,
                }}
              >
                {day.getDate()}
              </span>
            </Link>
          );
        })}
      </div>
      <WeekView dayKeys={wideKeys ?? [dateKey]} visible={1} buffer={wideKeys ? buffer : 0} tasks={tasks} steps={steps} events={events} theme={theme} portraits={portraits} card={card} daily={daily} essentials={essentials} habitLook={habitLook} ui={ui} />
    </div>
  );
}
