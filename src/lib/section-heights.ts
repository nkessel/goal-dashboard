/**
 * How tall each section of a screen was last time, on this device (Arch 2A, architecture plan step L).
 * A screen draws its frame at once and each section streams in behind a stand-in of exactly its last
 * height, so nothing below moves when it fills. Kept in one small cookie (the server draws the stand-ins):
 * `sh=today.stats:182,today.board:930`.
 */
export const SECTION_HEIGHTS_COOKIE = "sh";

export function parseSectionHeights(raw: string | undefined | null): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw) return out;
  let text = raw;
  try {
    text = decodeURIComponent(raw);
  } catch {
    /* already plain */
  }
  for (const part of text.split(",")) {
    const i = part.lastIndexOf(":");
    if (i < 1) continue;
    const n = Number(part.slice(i + 1));
    if (Number.isFinite(n) && n >= 0 && n < 20000) out[part.slice(0, i)] = Math.round(n);
  }
  return out;
}

export function formatSectionHeights(h: Record<string, number>): string {
  return Object.entries(h)
    .slice(0, 30)
    .map(([k, v]) => `${k}:${Math.round(v)}`)
    .join(",");
}
