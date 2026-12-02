"use client";

import { setTodayCalLook, useTodayCalLook } from "@/lib/today-cal-look";

/** Today's calendar's view settings (behind its gear): the time now by the red line (CH-2E), on to start. */
export function TodayCalendarSettings({ isAdventure }: { isAdventure: boolean }) {
  const look = useTodayCalLook();
  const on = look.timeNow;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => setTodayCalLook({ timeNow: !on })}
      className="flex min-h-10 w-full items-center justify-between gap-3 text-left text-[14px]"
      style={{ color: "var(--t-ink)" }}
    >
      <span className={isAdventure ? "font-display text-[15px]" : "font-semibold"}>Time now by the red line</span>
      <span className="relative h-5 w-9 shrink-0 rounded-full transition-colors" style={{ background: on ? "#a88a3f" : "rgba(120,100,70,.35)" }}>
        <span className="absolute top-0.5 h-4 w-4 rounded-full transition-[left]" style={{ left: on ? 18 : 2, background: on ? "#f6dc8e" : "#cfc6ae" }} />
      </span>
    </button>
  );
}
