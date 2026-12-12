"use client";

import { setTodayCalLook, useTodayCalLook, type TodayCalLook } from "@/lib/today-cal-look";

/**
 * Today's calendar's view settings (behind its gear): the time now by the red line (CH-2E), on to start; and
 * the date in the panel's title (CH-1J) instead of the slim date bar (CH-1K), off to start (CH-1S).
 */
export function TodayCalendarSettings({ isAdventure }: { isAdventure: boolean }) {
  const look = useTodayCalLook();
  return (
    <>
      <LookSwitch isAdventure={isAdventure} look={look} field="timeNow" label="Time now by the red line" />
      <LookSwitch isAdventure={isAdventure} look={look} field="dateInTitle" label="Date in the title" />
    </>
  );
}

function LookSwitch({ isAdventure, look, field, label }: { isAdventure: boolean; look: TodayCalLook; field: keyof TodayCalLook; label: string }) {
  const on = look[field];
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => setTodayCalLook({ [field]: !on })}
      className="flex min-h-10 w-full items-center justify-between gap-3 text-left text-[14px]"
      style={{ color: "var(--t-ink)" }}
    >
      <span className={isAdventure ? "font-display text-[15px]" : "font-semibold"}>{label}</span>
      <span className="relative h-5 w-9 shrink-0 rounded-full transition-colors" style={{ background: on ? "#a88a3f" : "rgba(120,100,70,.35)" }}>
        <span className="absolute top-0.5 h-4 w-4 rounded-full transition-[left]" style={{ left: on ? 18 : 2, background: on ? "#f6dc8e" : "#cfc6ae" }} />
      </span>
    </button>
  );
}
