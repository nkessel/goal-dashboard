/**
 * A quest card's own colour (Colour 1B, owner Dec 28): one colour or a gradient of two, with a transparency,
 * shown on the card and the calendar or only on the calendar. Pure: used by the calendar chip, the Today card
 * and the quest editor's Color drawer, so they paint the same.
 */
export type GradientDir = "r" | "b" | "br";
export type ColourLook = { color?: string; color2?: string; dir?: GradientDir; /** 0–90, how see-through. */ alpha?: number; calOnly?: boolean };

const CSS_DIR: Record<GradientDir, string> = { r: "to right", b: "to bottom", br: "to bottom right" };

function withAlpha(hex: string, a: number) {
  return `${hex}${Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, "0")}`;
}

/**
 * The colour layer for a card, or null when it has no colour. `strength` is the card's own opacity for a
 * plain colour (the calendar's .8 → .9, Today's .72 → .82), scaled down by the chosen transparency.
 */
export function colourLayer(look: ColourLook | null | undefined, strength: [number, number]): string | null {
  if (!look?.color) return null;
  const keep = 1 - Math.max(0, Math.min(90, look.alpha ?? 0)) / 100;
  const a = withAlpha(look.color, strength[0] * keep);
  if (look.color2 && look.dir) return `linear-gradient(${CSS_DIR[look.dir]}, ${a}, ${withAlpha(look.color2, strength[1] * keep)})`;
  return `linear-gradient(${a}, ${withAlpha(look.color, strength[1] * keep)})`;
}

/** Hue (0–360) and saturation (0–1) on the wheel to a colour: white in the middle, full colour at the rim. */
export function wheelColour(hue: number, sat: number): string {
  const s = Math.max(0, Math.min(1, sat));
  const l = 1 - s * 0.45;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x] : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x];
  const h2 = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${h2(r)}${h2(g)}${h2(b)}`;
}

/** Where a colour sits on that wheel (for its marker). */
export function wheelSpot(hex: string): { hue: number; sat: number } {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let hue = 0;
  if (d) hue = max === r ? 60 * (((g - b) / d) % 6) : max === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
  if (hue < 0) hue += 360;
  const l = (max + min) / 2;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  // Invert wheelColour's lightness rule: l = 1 - sat·0.45, so sat follows from lightness where the colour is on the wheel.
  return { hue, sat: Math.max(0, Math.min(1, s ? (1 - l) / 0.45 : 0)) };
}
