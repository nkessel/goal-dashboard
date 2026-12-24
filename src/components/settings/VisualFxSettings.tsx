"use client";

import { LOADING_LOOKS, popupBackdropCss, popupBackdropWords, setVisualFx, useVisualFx, VISUAL_FX_DEFAULTS, type VisualFx } from "@/lib/visual-fx";
import { LoadingArt, LoadingTip } from "@/components/ui/NavLoader";
import { EveningButtonPreview } from "@/components/evening/BeginEveningButton";

const EVENING: { k: "eveningStarShimmer" | "eveningStarTwinkle" | "eveningBorderShimmer"; label: string }[] = [
  { k: "eveningStarShimmer", label: "Stars shimmer (a wave of light across them)" },
  { k: "eveningStarTwinkle", label: "Stars twinkle" },
  { k: "eveningBorderShimmer", label: "Border shimmers" },
];

/** Short words for what's set, shown on each folded group's title while it's closed. */
const listOf = (on: string[], none: string) => (on.length ? on.join(" · ") : none);
export function EveningButtonValue() {
  const fx = useVisualFx();
  return <>{listOf(EVENING.filter(({ k }) => fx[k]).map(({ label }) => label.split(" (")[0]), "No effects")}</>;
}
export function VictoriesValue() {
  const fx = useVisualFx();
  return <>{listOf(VICTORIES.filter(({ k }) => fx[k]).map(({ label }) => label), "Just its title")}</>;
}
export function LoadingValue() {
  const fx = useVisualFx();
  const on = LOADING_LOOKS.filter((l) => fx.loadingLooks.includes(l.key));
  const looks = on.length > 1 ? `${on.length} looks, at random` : on[0]?.label;
  return <>{fx.loadingTips ? `${looks} · wise words` : looks}</>;
}

/** Evening Routine button effects, with a live preview. Saved on this device. */
export function EveningButtonFxSettings() {
  const fx = useVisualFx();
  return (
    <div className="flex flex-col gap-2.5" style={{ color: "var(--t-ink)" }}>
      <EveningButtonPreview fx={fx} />
      {EVENING.map(({ k, label }) => (
        <label key={k} className="flex min-h-9 items-center gap-2.5 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-[var(--t-gold-deep)]" checked={fx[k]} onChange={() => setVisualFx({ [k]: !fx[k] })} />
          {label}
        </label>
      ))}
      <button
        type="button"
        onClick={() => setVisualFx(Object.fromEntries(EVENING.map(({ k }) => [k, VISUAL_FX_DEFAULTS[k]])))}
        className="hover-glow h-10 w-fit rounded-lg px-4 text-sm font-medium"
        style={{ border: "1.5px solid var(--t-card-border)", color: "var(--t-ink)" }}
      >
        Reset
      </button>
    </div>
  );
}

const VICTORIES: { k: keyof VisualFx; label: string }[] = [
  { k: "victoriesShowXp", label: "Today's XP" },
  { k: "victoriesShowCount", label: "How many victories" },
  { k: "victoriesShowCoins", label: "Coins earned today" },
  { k: "victoriesShowLatest", label: "The latest victory" },
];

/** What Victories Today shows in its header while it's closed. */
export function VictoriesHeaderSettings() {
  const fx = useVisualFx();
  return (
    <div className="flex flex-col gap-1.5" style={{ color: "var(--t-ink)" }}>
      {VICTORIES.map(({ k, label }) => (
        <label key={k} className="flex min-h-9 items-center gap-2.5 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-[var(--t-gold-deep)]" checked={!!fx[k]} onChange={() => setVisualFx({ [k]: !fx[k] })} />
          {label}
        </label>
      ))}
    </div>
  );
}

/** What shows while the next screen loads, each with a live preview; and quiet preloading. */
export function LoadingSettings() {
  const fx = useVisualFx();
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[12px] opacity-70">Tap as many as you like. With more than one, each wait picks one at random.</p>
      <div role="group" aria-label="While a screen loads" className="grid grid-cols-2 gap-2">
        {LOADING_LOOKS.map((l) => {
          const on = fx.loadingLooks.includes(l.key);
          return (
            <button
              key={l.key}
              type="button"
              aria-pressed={on}
              onClick={() => {
                // Any number can be on; the last one stays (something always shows).
                const next = on ? fx.loadingLooks.filter((k) => k !== l.key) : [...fx.loadingLooks, l.key];
                if (next.length) setVisualFx({ loadingLooks: next });
              }}
              title={l.hint}
              className="flex flex-col items-center gap-1 rounded-xl px-2 py-2.5 text-[13px] font-semibold"
              style={{ border: `1.5px solid ${on ? "var(--t-gold-deep, #8a6116)" : "var(--t-card-border)"}`, background: on ? "rgba(217,180,95,.18)" : "transparent" }}
            >
              <span className="flex h-16 w-full items-center justify-center overflow-hidden">
                {l.key === "bar" ? <span className="block h-[3px] w-3/4 rounded-full" style={{ background: "linear-gradient(90deg,#a88a3f,#d9b45f)" }} /> : <span style={{ scale: l.key === "fireflies" ? 0.6 : l.key === "pages" ? 0.78 : 1 }}><LoadingArt look={l.key} /></span>}
              </span>
              {l.label}
            </button>
          );
        })}
      </div>
      <label className="flex min-h-9 items-center gap-2.5 text-sm">
        <input type="checkbox" className="h-5 w-5 accent-[var(--t-gold-deep)]" checked={fx.loadingTips} onChange={() => setVisualFx({ loadingTips: !fx.loadingTips })} />
        Wise words with it (a line from your welcome screen&apos;s rotation)
      </label>
      {fx.loadingTips && (
        <div className="flex justify-center rounded-xl py-2" style={{ background: "rgba(42,28,16,.12)" }}>
          <LoadingTip line="Small steps, taken again and again, move mountains." />
        </div>
      )}
      <label className="flex min-h-9 items-center gap-2.5 text-sm">
        <input type="checkbox" className="h-5 w-5 accent-[var(--t-gold-deep)]" checked={fx.preload} onChange={() => setVisualFx({ preload: !fx.preload })} />
        Quietly load the screens I visit most while I&apos;m idle, so they open faster
      </label>
    </div>
  );
}

export function PopupBackdropValue() {
  return <>{popupBackdropWords(useVisualFx())}</>;
}

const BACKDROP: { k: "popupDarken" | "popupBlur" | "popupMist"; label: string }[] = [
  { k: "popupDarken", label: "Darken" },
  { k: "popupBlur", label: "Blur" },
  { k: "popupMist", label: "Mist" },
];

/**
 * Behind popups (owner, Dec 23; picks Backdrop 1B and 2A, Dec 24): a slider for each effect, mixed as you like
 * (all the way left is off), with a live preview. Saved on this device; popups' gears link here.
 */
export function PopupBackdropSettings() {
  const fx = useVisualFx();
  const css = popupBackdropCss(fx);
  const changed = BACKDROP.some(({ k }) => fx[k] !== VISUAL_FX_DEFAULTS[k]);
  return (
    <div className="flex flex-col gap-2.5" style={{ color: "var(--t-ink)" }}>
      {/* Live preview: a little screen with a popup over it, drawn with the same mix. */}
      <div aria-hidden className="relative h-[112px] overflow-hidden rounded-xl" style={{ background: "linear-gradient(180deg,#2f3a26,#1f2719)", border: "1px solid rgba(139,112,64,.35)" }}>
        <div className="flex flex-col gap-1.5 p-2.5">
          {["72%", "88%", "60%", "80%"].map((w, i) => (
            <span key={i} className="block h-[16px] rounded-md" style={{ width: w, background: i % 2 ? "rgba(217,180,95,.55)" : "rgba(246,236,210,.75)" }} />
          ))}
        </div>
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{
            backdropFilter: `blur(${css["--popup-blur"]})`,
            WebkitBackdropFilter: `blur(${css["--popup-blur"]})`,
            backgroundColor: `rgba(10,8,4,${css["--popup-dark"]})`,
            backgroundImage: `radial-gradient(ellipse at 50% 55%, rgba(246,236,210,${Number(css["--popup-mist"]) * 0.75}), rgba(226,212,180,${Number(css["--popup-mist"]) * 0.55}))`,
          }}
        >
          <span className="parchment block h-[58px] w-[120px] rounded-xl" style={{ boxShadow: "0 8px 20px rgba(0,0,0,.4)" }} />
        </div>
      </div>
      {BACKDROP.map(({ k, label }) => (
        <label key={k} className="flex min-h-9 items-center gap-3 text-sm">
          <span className="w-[58px] shrink-0">{label}</span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={fx[k]}
            onChange={(e) => setVisualFx({ [k]: Number(e.target.value) })}
            aria-label={`${label} behind popups`}
            className="gilded-range h-8 min-w-0 flex-1"
            style={{ ["--p" as string]: `${fx[k]}%` }}
          />
          <span className="w-[36px] shrink-0 text-right text-[12.5px] tabular-nums" style={{ color: fx[k] ? "var(--t-ink)" : "var(--t-ink-soft)" }}>
            {fx[k] ? `${fx[k]}%` : "Off"}
          </span>
        </label>
      ))}
      <button
        type="button"
        disabled={!changed}
        onClick={() => setVisualFx(Object.fromEntries(BACKDROP.map(({ k }) => [k, VISUAL_FX_DEFAULTS[k]])))}
        className="hover-glow h-9 w-fit rounded-lg px-4 text-sm font-medium disabled:opacity-40"
        style={{ border: "1.5px solid var(--t-card-border)", color: "var(--t-ink)" }}
      >
        Reset
      </button>
    </div>
  );
}
