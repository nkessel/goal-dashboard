"use client";

import Link from "next/link";
import { FAMILY_SCREENS, saveFamilyScreens, useFamilyScreens, type FamilyScreenKey } from "@/lib/family-screens";
import { DragList } from "./DragList";

/** Settings › Family board: every board screen, on or off, in your order (the board opens on the top one). */
export function FamilyScreensSettings({ isAdventure }: { isAdventure: boolean }) {
  const s = useFamilyScreens();
  const def = (k: string) => FAMILY_SCREENS.find((x) => x.key === k)!;
  function toggle(k: FamilyScreenKey) {
    saveFamilyScreens({ ...s, off: s.off.includes(k) ? s.off.filter((x) => x !== k) : [...s.off, k] });
  }
  return (
    <div className="flex flex-col gap-2" style={{ color: "var(--t-ink)" }}>
      <Link href="/family" className="self-start text-sm font-semibold underline underline-offset-2" style={{ color: isAdventure ? "var(--t-gold)" : "var(--t-accent)" }}>
        Open the family board ›
      </Link>
      <p className="m-0 text-xs" style={{ color: "var(--t-ink-soft)" }}>
        Drag screens into your order (hold on a phone). The board opens on the top one. Saved on this device.
      </p>
      <DragList
        id="family-screens"
        ids={s.order}
        onReorder={(order) => saveFamilyScreens({ ...s, order: order as FamilyScreenKey[] })}
        row={(k) => {
          const d = def(k);
          return {
            label: (
              <span>
                {d.label}
                <span className="ml-2 text-xs" style={{ color: "var(--t-ink-soft)" }}>
                  {d.hint}
                </span>
              </span>
            ),
            toggle: d.ready ? { hidden: s.off.includes(d.key), onToggle: () => toggle(d.key) } : null,
          };
        }}
      />
    </div>
  );
}
