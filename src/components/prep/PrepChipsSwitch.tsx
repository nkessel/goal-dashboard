"use client";

import { usePrepChips, setPrepChips } from "@/lib/prep-chips";

/**
 * "Prep list chips on cards" (owner, Nov 28: PL-8A): the app's gold switch, on by default. It sits behind the Daily
 * Habits gear and the quest cards' settings. Off hides the chips; Engage's "Get ready" fold still shows.
 */
export function PrepChipsSwitch({ isAdventure = true, className = "" }: { isAdventure?: boolean; className?: string }) {
  const on = usePrepChips();
  return (
    <div className={`flex min-h-11 items-center justify-between gap-3 ${className}`}>
      <span className="min-w-0">
        <span className="block text-sm font-semibold" style={{ color: "var(--t-ink)" }}>
          Prep list chips on cards
        </span>
        <span className="block text-xs" style={{ color: "var(--t-ink-soft)" }}>
          “2 to pack” on a quest or habit that has a prep list
        </span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Prep list chips on cards"
        onClick={() => setPrepChips(!on)}
        className="relative block h-7 w-12 shrink-0 rounded-full p-0"
        style={{ background: on ? (isAdventure ? "var(--t-gold)" : "var(--t-accent)") : "rgba(0,0,0,.18)", border: `1px solid ${isAdventure ? "var(--t-panel-border)" : "var(--t-card-border)"}` }}
      >
        <span className="absolute left-[2px] top-1/2 h-[22px] w-[22px] rounded-full bg-white shadow transition-transform duration-200" style={{ transform: `translate(${on ? 20 : 0}px, -50%)` }} />
      </button>
    </div>
  );
}
