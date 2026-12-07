/**
 * Icons for tracked events (owner, Dec 6 CK-3): each event has its own, picked when it's added, and the same icon
 * shows wherever the event does (the quick row, today's strip, the event log). Each is flat, in one colour of its own
 * (owner: "Pot leaf should pass as a pot leaf icon, and the drop should be blue").
 */
export type EventIconKey = "leaf" | "drop" | "pill" | "cup" | "glass" | "smoke" | "moon" | "heart" | "flame" | "bolt" | "phone" | "star";

export const EVENT_ICON_KEYS: EventIconKey[] = ["leaf", "drop", "pill", "cup", "glass", "smoke", "moon", "heart", "flame", "bolt", "phone", "star"];

export const EVENT_ICON_NAMES: Record<EventIconKey, string> = {
  leaf: "Leaf",
  drop: "Drop",
  pill: "Pill",
  cup: "Cup",
  glass: "Glass",
  smoke: "Smoke",
  moon: "Moon",
  heart: "Heart",
  flame: "Flame",
  bolt: "Bolt",
  phone: "Phone",
  star: "Star",
};

/** The body a cannabis log is saved with (kept from the old leaf button, so earlier logs still match). */
export const LEAF_EVENT = "🍃 Cannabis";

/** A first guess at an event's icon from its name, until one is picked. */
export function guessIcon(name: string): EventIconKey {
  const n = name.toLowerCase();
  if (/cannabis|weed|pot|thc|marijuana|🍃/.test(n)) return "leaf";
  if (/ejacul|orgasm|semen/.test(n)) return "drop";
  if (/medic|pill|dose|supplement|vitamin/.test(n)) return "pill";
  if (/coffee|caffeine|tea/.test(n)) return "cup";
  if (/alcohol|wine|beer|drink/.test(n)) return "glass";
  if (/smok|vape|cigar|nicotine/.test(n)) return "smoke";
  if (/sleep|nap|bed/.test(n)) return "moon";
  if (/phone|scroll|screen|social/.test(n)) return "phone";
  if (/anger|angry|fight/.test(n)) return "flame";
  return "star";
}

/** An event's name as shown: its first letter capital, without the leaf's emoji. */
export function eventLabel(name: string) {
  const t = name.replace(LEAF_EVENT, "Cannabis").replace(/^🍃\s*/, "");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const LEAFLET = "M0 0L-.9-2.4-.45-2.5-1.25-4.9-.7-5-1.45-7.5-.85-7.6-1.4-9.9-.7-10 0-12.6.7-10 1.4-9.9.85-7.6 1.45-7.5.7-5 1.25-4.9.45-2.5.9-2.4Z";

export function EventIcon({ icon, size = 22 }: { icon: EventIconKey; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", "aria-hidden": true } as const;
  switch (icon) {
    case "leaf":
      return (
        <svg {...common}>
          <path d="M12 16V22.5" stroke="#245a22" strokeWidth="1.3" strokeLinecap="round" />
          <g fill="#3f9a3a" stroke="#1f5a1e" strokeWidth=".45" strokeLinejoin="round" transform="translate(12 16.4)">
            {(
              [
                [-100, 0.42],
                [100, 0.42],
                [-62, 0.72],
                [62, 0.72],
                [-30, 0.92],
                [30, 0.92],
                [0, 1.05],
              ] as const
            ).map(([deg, k]) => (
              <path key={deg} d={LEAFLET} transform={`rotate(${deg}) scale(${k})`} />
            ))}
          </g>
        </svg>
      );
    case "drop":
      return (
        <svg {...common}>
          <path d="M12 3c3.2 4.4 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 2.8-6.6 6-11z" fill="#4f8fd6" stroke="#1f4f8f" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M9.2 14.2a3 3 0 0 0 2.4 3" fill="none" stroke="#dcebfb" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
    case "pill":
      return (
        <svg {...common}>
          <g transform="rotate(-40 12 12)">
            <rect x="4.5" y="8.5" width="15" height="7" rx="3.5" fill="#f4ecdc" stroke="#7a4a8f" strokeWidth="1.4" />
            <path d="M12 8.5h4a3.5 3.5 0 0 1 0 7h-4z" fill="#a173b8" stroke="#7a4a8f" strokeWidth="1.4" />
          </g>
        </svg>
      );
    case "cup":
      return (
        <svg {...common} fill="none" stroke="#7a4a24" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z" fill="#c9965e" />
          <path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3.5c-.6 1 .6 1.6 0 2.6M12 3.5c-.6 1 .6 1.6 0 2.6" />
        </svg>
      );
    case "glass":
      return (
        <svg {...common} fill="none" stroke="#7a1f34" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7 3h10l-.6 5.2a4.4 4.4 0 0 1-8.8 0z" fill="#b8475e" />
          <path d="M12 12.6V20M8.5 20.5h7" />
        </svg>
      );
    case "smoke":
      return (
        <svg {...common} fill="none" stroke="#5f6670" strokeWidth="1.5" strokeLinecap="round">
          <rect x="3" y="14" width="15" height="3.5" rx=".8" fill="#e8e4dc" />
          <path d="M18 14v3.5" stroke="#c0571f" strokeWidth="2" />
          <path d="M19.5 11.5c0-1.6-2-1.6-2-3.2s2-1.6 2-3.2" />
        </svg>
      );
    case "moon":
      return (
        <svg {...common}>
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="#6f84c8" stroke="#3c4f8f" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      );
    case "heart":
      return (
        <svg {...common}>
          <path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" fill="#d4566a" stroke="#8f2a3a" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      );
    case "flame":
      return (
        <svg {...common}>
          <path d="M12 21a6 6 0 0 1-6-6c0-4 3.5-5.5 3-10 3 1.5 4 4 4 6 1-1 1.5-2.2 1.5-3.5C17 9.5 18 12.3 18 15a6 6 0 0 1-6 6z" fill="#e8823a" stroke="#a24a14" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      );
    case "bolt":
      return (
        <svg {...common}>
          <path d="M13.5 2.5 5 13.5h6l-1.5 8 8.5-11h-6z" fill="#e8c23a" stroke="#9a7614" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      );
    case "phone":
      return (
        <svg {...common}>
          <rect x="7" y="2.5" width="10" height="19" rx="2.2" fill="#d6dbe3" stroke="#4a5566" strokeWidth="1.4" />
          <path d="M10.5 18.5h3" stroke="#4a5566" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <path d="M12 2.8l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.6l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z" fill="#e8c766" stroke="#9a7614" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
  }
}
