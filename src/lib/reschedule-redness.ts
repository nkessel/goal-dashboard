/**
 * Reschedule count -> a subtle-to-intense red background tint.
 * Reddens gradually and only after 2 reschedules (owner, Nov 16: "only start
 * reddening something after 2 reschedules", slower again): a faint tint at 3,
 * fully red at 18+. A deep brick red rather than a
 * bright one, so over parchment it reads as red, not pink. Returns undefined
 * at 0 (no tint, task's own color wins).
 */
export function rescheduleRedness(count: number): string | undefined {
  if (count <= 2) return undefined;
  const intensity = Math.min(count - 2, 16) / 16; // 3 -> 1/16 .. 18+ -> 1
  const alpha = 0.08 + intensity * 0.47; // 3 -> ~0.11, 18+ -> 0.55
  return `rgba(168, 22, 18, ${alpha.toFixed(2)})`;
}
