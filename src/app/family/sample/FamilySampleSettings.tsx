"use client";

import { FamilyScreensSettings } from "@/components/settings/FamilyScreensSettings";

/** Settings › Family board on its own, for the sample page's screenshot. */
export function FamilySampleSettings() {
  return (
    <main style={{ minHeight: "100dvh", background: "#fbfaf7", padding: 20, display: "grid", placeItems: "start center" }}>
      <section
        style={{ width: "min(520px,100%)", background: "#fff", border: "1px solid #ebe6dc", borderRadius: 16, padding: 16, ["--t-ink" as string]: "#2c2b27", ["--t-ink-soft" as string]: "#807a6d", ["--t-accent" as string]: "#4f7a45" }}
      >
        <h2 style={{ margin: "0 0 10px", fontSize: 18 }}>Settings › Family board</h2>
        <FamilyScreensSettings isAdventure={false} />
      </section>
    </main>
  );
}
