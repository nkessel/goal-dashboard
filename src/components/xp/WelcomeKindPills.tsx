"use client";

import { patchFx, type FxSettings } from "@/lib/celebration-fx";

const SOFT = "#6b5631";
const CHIP = { border: "1.5px solid #b39a6a", background: "rgba(255,250,238,.75)", color: "#3d2f18" } as const;
const CHIP_ON = { border: "1.5px solid #4a3913", background: "radial-gradient(circle at 35% 30%, #f6dc8e, #d9b45f 55%, #a88a3f)", color: "#2a1c10" } as const;
const set = (patch: Partial<FxSettings>) => patchFx(patch);

/** Which welcome screen opens (owner, Dec 4, note b96cfa9d): the same three choices as Settings › Welcome Screen. */
const KINDS = [["full", "Full"], ["toucan", "The toucan's question"], ["off", "Off"]] as const;
export type Kind = (typeof KINDS)[number][0];
export const kindOf = (fx: Pick<FxSettings, "welcomeMode">): Kind => (fx.welcomeMode === "full" || fx.welcomeMode === "toucan" ? fx.welcomeMode : "off");
export const KIND_LABEL: Record<Kind, string> = { full: "Full", toucan: "The toucan's question", off: "Off" };

/** The three pills, and a quiet line when the pick is not the screen you're on (WK-3A). */
export function WelcomeKindPills({ fx, here }: { fx: Pick<FxSettings, "welcomeMode">; here: Kind }) {
  const now = kindOf(fx);
  return (
    <div className="flex flex-col gap-1" data-welcome-kind>
      <div className="flex flex-wrap items-center gap-1.5">
        {KINDS.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={k === now} onClick={() => set({ welcomeMode: k })} className="flex h-8 items-center rounded-full px-3 text-[12.5px] font-semibold" style={k === now ? CHIP_ON : CHIP}>
            {label}
          </button>
        ))}
      </div>
      {now !== here && (
        <p className="reveal m-0 text-[12px]" style={{ color: SOFT }}>
          {now === "off" ? "From your next visit, no welcome screen. Turn it back on in Settings › Welcome Screen." : `From your next visit, ${now === "full" ? "the full welcome screen" : "the toucan\u2019s question"}.`}
        </p>
      )}
    </div>
  );
}

