"use client";

import { useState } from "react";
import type { ImportCard, Tier } from "@/lib/data/import-cards";
import { IconScale } from "@/components/tasks/IconScale";
import { CloseIcon, PebbleIcon, RockIcon, SandIcon } from "@/components/ui/Icons";
import type { Attrs } from "./types";

export const TIER_LIST: { key: Tier; one: string; many: string; Icon: (p: { size?: number }) => React.ReactNode }[] = [
  { key: "rock", one: "Rock", many: "Rocks", Icon: RockIcon },
  { key: "pebble", one: "Pebble", many: "Pebbles", Icon: PebbleIcon },
  { key: "sand", one: "Sand", many: "Sand", Icon: SandIcon },
];

/** What gets a rock, pebble or sand: anything that lands on the scheduling list (not habits, rewards or what is already done). */
export const tiered = (k: ImportCard["kind"]) => k !== "habit" && k !== "reward" && k !== "done";

const GOLD_ON: React.CSSProperties = { background: "radial-gradient(circle at 35% 25%, #fff0bd, #e2bb5c 70%, #c9a04a)", boxShadow: "0 0 10px rgba(242,210,126,.5)" };

/**
 * Rock · Pebble · Sand on an import card (owner, Dec 6; Rocks 2A): one row, tap one and it lights gold,
 * tap it again to unsort it. Rocks are scheduled first, pebbles second, sand around everything else (Rocks 4B:
 * its own tag, importance untouched).
 */
export function TierRow({ tier, onPick, small = false }: { tier: Tier | null | undefined; onPick: (t: Tier | null) => void; small?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Rock, pebble or sand" className="flex gap-[3px] rounded-full p-[3px]" style={{ border: "1.5px solid #b39a6a", background: "rgba(255,250,238,.7)" }} data-import-tier>
      {TIER_LIST.map(({ key, one, Icon }) => {
        const on = tier === key;
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onPick(on ? null : key)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full font-semibold transition-[background,box-shadow] duration-200 ${small ? "h-8 text-[13.5px]" : "h-10 text-[15px]"}`}
            style={{ color: "#2a1c10", ...(on ? GOLD_ON : {}) }}
          >
            <Icon size={small ? 16 : 18} />
            {one}
          </button>
        );
      })}
    </div>
  );
}

type MeterKey = "importance" | "effort" | "energy";
const METERS: { key: MeterKey; add: string; label: string; icon: string; hint?: string }[] = [
  { key: "importance", add: "+ Importance", label: "Importance", icon: "/design/ui-trophy.svg" },
  { key: "effort", add: "+ Effort", label: "Effort", icon: "/design/ui-muscle.svg", hint: "How hard it is — how much it takes out of you" },
  { key: "energy", add: "+ Energy gained", label: "Energy gained", icon: "/design/ui-bolt.png", hint: "How much energy finishing it gives you" },
];

/**
 * Under the Rock · Pebble · Sand row (owner, Dec 6, on Rocks 4: "a button that adds a horizontal importance
 * meter, and then another button to add effort, then another with energy gained"). Each button adds its meter
 * (the quest editor's icon scale); × takes it off again.
 */
export function AddMeters({ attrs, onAttrs, small = false }: { attrs: Attrs; onAttrs: (a: Attrs) => void; small?: boolean }) {
  // Meters added this visit stay while they're at 0; ones with a value always show.
  const [added, setAdded] = useState<MeterKey[]>([]);
  const shown = METERS.filter((m) => (attrs[m.key] ?? 0) > 0 || added.includes(m.key));
  const left = METERS.filter((m) => !shown.includes(m));
  return (
    <div className="flex flex-col gap-1.5">
      {shown.map((m) => (
        <div key={m.key} className="card-pop-in flex items-center gap-1">
          <span className="min-w-0 flex-1">
            <IconScale label={m.label} icon={m.icon} hint={m.hint} value={attrs[m.key] ?? 0} onChange={(v) => onAttrs({ ...attrs, [m.key]: v })} />
          </span>
          <button type="button" aria-label={`Remove ${m.label}`} onClick={() => (setAdded((a) => a.filter((k) => k !== m.key)), onAttrs({ ...attrs, [m.key]: 0 }))} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full" style={{ color: "#7a6440" }}>
            <CloseIcon size={12} />
          </button>
        </div>
      ))}
      {left.length > 0 && (
        <div className="flex flex-wrap justify-center gap-1.5">
          {left.map((m) => (
            <button key={m.key} type="button" onClick={() => {
                setAdded((a) => [...a, m.key]);
                if (!(attrs[m.key] ?? 0)) onAttrs({ ...attrs, [m.key]: 3 });
              }} className={`rounded-full px-3 font-semibold ${small ? "h-7 text-[12.5px]" : "h-8 text-[13.5px]"}`} style={{ border: "1.5px dashed #b39a6a", color: "#5a4526" }}>
              {m.add}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
