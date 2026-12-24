/**
 * Which parts of the quest editor show straight away, which wait under its
 * "Advanced settings" fold, and in what order (kept per browser, chosen in
 * Settings). A part left in the main list among folded ones still shows,
 * just under the fold's header: that's how tags sit below it by default.
 */
export type EditorPart =
  | "showsIn"
  | "time"
  | "sequence"
  | "scheduling"
  | "steps"
  | "xp"
  | "stats"
  | "tags"
  | "progress"
  | "importance"
  | "urgency"
  | "difficulty"
  | "energy"
  | "board"
  | "standsFor"
  | "alsoOn"
  | "private"
  | "template"
  /** The prep list tied to this quest (things to get ready), under More. */
  | "prep"
  /** "Plot on the Priority Matrix", with "Not actionable yet". */
  | "matrix"
  /** The When pill (due date, plan within, a time on the calendar). */
  | "due"
  /** Where it happens: the Location pill. */
  | "place"
  /** "Add a file" and the card's colour (existing quests). */
  | "file"
  | "color";

// Scheduling opens right under its "Add to calendar" / "Scheduled" button, so it isn't placed on its own.
export const EDITOR_PARTS: { key: EditorPart; label: string }[] = [
  { key: "showsIn", label: "Priority (primary, secondary, backlog)" },
  { key: "time", label: "Time to complete and scheduling" },
  { key: "xp", label: "XP and coins" },
  { key: "sequence", label: "Sub-quests and sequence" },
  { key: "due", label: "When (due date)" },
  { key: "place", label: "Location" },
  { key: "steps", label: "Steps" },
  { key: "board", label: "Board" },
  { key: "stats", label: "Character stats" },
  { key: "progress", label: "Progress" },
  { key: "importance", label: "Importance" },
  { key: "urgency", label: "Urgency" },
  { key: "difficulty", label: "Difficulty" },
  { key: "energy", label: "Energy boost" },
  { key: "matrix", label: "Plot on the Priority Matrix" },
  { key: "template", label: "Save as a template" },
  { key: "prep", label: "Prep list (things to get ready)" },
  // Last under More (owner, Oct 30).
  { key: "tags", label: "Tags" },
  { key: "file", label: "Add a file" },
  { key: "color", label: "Color" },
];
// Stands for and Also on live in the board tray, Private is a lock in the footer: they aren't arranged.

export type EditorLayout = { order: EditorPart[]; folded: EditorPart[]; v?: number };

export const DEFAULT_EDITOR_LAYOUT: EditorLayout = {
  order: EDITOR_PARTS.map((p) => p.key),
  folded: ["stats", "progress", "importance", "urgency", "difficulty", "energy", "matrix", "template", "prep", "tags", "file", "color"],
  v: 6,
};

const KEY = "quest-editor-layout";
const EVENT = "quest-editor-layout";
const known = new Set(EDITOR_PARTS.map((p) => p.key));

function clean(raw: unknown): EditorLayout {
  const r = (raw ?? {}) as Partial<EditorLayout>;
  const order = (Array.isArray(r.order) ? r.order : []).filter((k): k is EditorPart => known.has(k as EditorPart));
  // Parts added since the layout was saved go where they sit by default.
  for (const [i, p] of DEFAULT_EDITOR_LAYOUT.order.entries()) if (!order.includes(p)) order.splice(Math.min(i, order.length), 0, p);
  let folded = Array.isArray(r.folded) ? r.folded.filter((k): k is EditorPart => known.has(k as EditorPart)) : DEFAULT_EDITOR_LAYOUT.folded;
  // Layouts saved before v2: the board comes out of Advanced, and matrix plotting goes in.
  if ((r.v ?? 1) < 2) folded = [...folded.filter((k) => k !== "board"), "matrix"];
  // Before v3: tags go last, under More.
  if ((r.v ?? 1) < 3) {
    const at = order.indexOf("tags");
    if (at >= 0) order.push(...order.splice(at, 1));
    folded = [...folded.filter((k) => k !== "tags"), "tags"];
  }
  // Before v4: Sub-quests and Sequence sit in the quick-details row just before Due (owner, Nov 20), so after XP.
  if ((r.v ?? 1) < 4) {
    const at = order.indexOf("sequence");
    const xpAt = order.indexOf("xp");
    if (at >= 0 && xpAt >= 0 && at < xpAt) order.splice(order.indexOf("xp") + 1, 0, ...order.splice(at, 1));
    folded = folded.filter((k) => k !== "sequence");
  }
  // Before v5: When, Location, Add a file and Color join the layout (owner, Nov 4: the location button wasn't in it); file and colour stay under More.
  if ((r.v ?? 1) < 5) folded = [...folded, "file", "color"];
  // Before v6: the prep list part (owner, Nov 28) sits under More.
  if ((r.v ?? 1) < 6) folded = [...folded.filter((k) => k !== "prep"), "prep"];
  return { order: [...new Set(order)], folded: [...new Set(folded)], v: 6 };
}

let cache: { raw: string | null; value: EditorLayout } | null = null;
export function readEditorLayout(): EditorLayout {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    /* storage unavailable */
  }
  // Same object while nothing changed, so it can feed useSyncExternalStore.
  if (cache && cache.raw === raw) return cache.value;
  let value = DEFAULT_EDITOR_LAYOUT;
  try {
    if (raw) value = clean(JSON.parse(raw));
  } catch {
    /* a broken saved layout falls back to the default */
  }
  cache = { raw, value };
  return value;
}
export const serverEditorLayout = () => DEFAULT_EDITOR_LAYOUT;

export function saveEditorLayout(l: EditorLayout | null) {
  try {
    if (l) localStorage.setItem(KEY, JSON.stringify(clean(l)));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable */
  }
  window.dispatchEvent(new Event(EVENT));
}
export function subscribeEditorLayout(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

