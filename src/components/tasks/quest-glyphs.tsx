/** Quest menu glyphs, kept apart from `QuestActionMenu` so a quest card can show them without loading the menu. */
/** Cards stacked one behind another. */
export function StackGlyph({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="4" y="9" width="16" height="11" rx="2.2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M6.5 6h11M9 3h6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** Snooze: a little clock with "z"s. */
export function SnoozeGlyph({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="10" cy="13" r="7" stroke="currentColor" strokeWidth="1.8" />
      <path d="M10 9.5V13l2.2 1.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M15.5 3h4l-4 4h4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
