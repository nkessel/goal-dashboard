"use client";

import { useState } from "react";
import { DateField } from "@/components/ui/DateField";
import { TimeWheels } from "@/components/ui/TimeWheels";
import { chip, keyOf } from "./types";

export type SnoozeTo = { until: Date; label: string } | { bottom: true };

const BACK: React.CSSProperties = { color: "#6b5631" };

/**
 * How long to snooze an import card (owner, Dec 6, Rocks 7: "1hr, 1day, put at bottom of list, custom"), in
 * both the List bar and one by one. Four even buttons; Custom opens a day and a time in the app's own pickers
 * (the parchment month and the time wheels) with ‹ at the upper left to go back (his note, Dec 7).
 */
export function SnoozeChoices({ onPick, small = false, custom: customIn, onCustom }: { onPick: (to: SnoozeTo) => void; small?: boolean; /** Custom open, when the holder draws the ‹ itself (the List bar). */ custom?: boolean; onCustom?: (on: boolean) => void }) {
  const [customOwn, setCustomOwn] = useState(false);
  const custom = customIn ?? customOwn;
  const setCustom = onCustom ?? setCustomOwn;
  const head = customIn === undefined;
  // Custom starts on tomorrow at 9am.
  const [day, setDay] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return keyOf(d);
  });
  const [mins, setMins] = useState(9 * 60);
  const h = small ? "h-9 text-[13.5px]" : "h-10 text-[14px]";
  const pick = (label: string, ms: number) => onPick({ until: new Date(Date.now() + ms), label });
  const when = () => {
    const [y, m, d] = day.split("-").map(Number);
    return new Date(y, m - 1, d, Math.floor(mins / 60), mins % 60);
  };
  if (custom) {
    const at = when();
    const ok = at.getTime() > new Date().getTime();
    return (
      <div key="custom" className="reveal flex flex-col gap-2" data-snooze-custom>
        {head && (
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setCustom(false)} aria-label="Back to the snooze choices" className="-ml-1.5 flex h-8 w-8 items-center justify-center rounded-full text-[20px] leading-none hover:bg-black/[.06]" style={BACK}>
            ‹
          </button>
          <span className="font-display text-[15px] font-semibold" style={{ color: "#2a1c10" }}>
            Snooze until
          </span>
        </div>
        )}
        <div className="flex items-center justify-center gap-2.5">
          <DateField value={day} onChange={(v) => v && setDay(v)} min={keyOf(new Date())} ariaLabel="Snooze until which day" className="h-10 rounded-full px-3.5 text-[14px] font-semibold" style={chip(false)} />
          <TimeWheels value={mins} onChange={setMins} />
        </div>
        <button
          type="button"
          disabled={!ok}
          onClick={() => onPick({ until: at, label: `until ${at.toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}` })}
          className={`${h} self-end rounded-full px-5 font-semibold disabled:opacity-40`}
          style={{ background: "var(--t-gold)", color: "#2a1c10", border: "1px solid #8a6116" }}
        >
          Snooze
        </button>
      </div>
    );
  }
  return (
    <div key="choices" className="reveal grid grid-cols-2 gap-1.5" data-snooze-choices>
      <button type="button" onClick={() => pick("for an hour", 3_600_000)} className={`${h} rounded-full font-semibold`} style={chip(false)}>
        1hr
      </button>
      <button type="button" onClick={() => pick("for a day", 86_400_000)} className={`${h} rounded-full font-semibold`} style={chip(false)}>
        1day
      </button>
      <button type="button" onClick={() => onPick({ bottom: true })} className={`${h} rounded-full px-2 font-semibold`} style={chip(false)}>
        Put at bottom of list
      </button>
      <button type="button" onClick={() => setCustom(true)} className={`${h} rounded-full font-semibold`} style={chip(false)}>
        Custom
      </button>
    </div>
  );
}
