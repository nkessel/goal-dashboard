"use client";

import { useEffect, useState } from "react";

type Group = "you" | "building" | "claude" | "later" | "live" | "closed";
type Note = { id: string; body: string; at: string; group?: Group };

/** Who's next on each note, waiting on you first (owner's pick, Live 8A). */
const GROUPS: { key: Group; label: string; hint: string }[] = [
  { key: "you", label: "Waiting on you", hint: "Built or mocked up, waiting on your OK or your answer" },
  { key: "building", label: "Being built", hint: "Being built right now" },
  { key: "claude", label: "Waiting on Claude", hint: "Not built yet" },
  { key: "later", label: "Ideas for later", hint: "Saved in your future ideas" },
  { key: "live", label: "Live", hint: "In the app now" },
  { key: "closed", label: "Closed", hint: "Already covered by another note, or no longer needed" },
];

/** Strip the "— sent from /page" line the app adds, for editing; it's put back on save. */
const split = (b: string) => {
  const m = /\n\n— sent from [^\n]*$/.exec(b);
  return m ? { text: b.slice(0, m.index), tail: m[0] } : { text: b, tail: "" };
};

/**
 * Your latest notes, to read again or change (owner, Nov 3). Tap one to edit its words; Save puts them back.
 */
export function RecentNotes({ isAdventure, draft, onBack, onSaved }: { isAdventure: boolean; /** An edit saved: the same "Feedback submitted" card as a new note (owner, Dec 4). */ onSaved?: () => void; /** The note being written now: shown on top, a tap goes back to it (owner, Nov 9). */ draft?: string; onBack: () => void }) {
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [shut, setShut] = useState<Record<string, boolean>>({});
  useEffect(() => {
    fetch("/api/feedback/recent")
      .then((r) => (r.ok ? r.json() : { notes: [] }))
      .then((j: { notes?: Note[] }) => setNotes(j.notes ?? []))
      .catch(() => setNotes([]));
  }, []);
  const ink = isAdventure ? "#2a1c10" : "var(--t-ink)";
  const soft = "var(--t-ink-soft)";
  async function save(n: Note) {
    setBusy(true);
    setMsg(null);
    const body = text.trim() + split(n.body).tail;
    try {
      const r = await fetch("/api/feedback/recent", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ noteId: n.id, body }) });
      const j = (await r.json()) as { ok?: boolean; error?: string };
      if (!j.ok) throw new Error(j.error ?? "Couldn't save.");
      setNotes((l) => (l ?? []).map((x) => (x.id === n.id ? { ...x, body } : x)));
      setEditing(null);
      setMsg("✓ Saved");
      onSaved?.();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1.5 px-3.5 pb-2 pt-0.5">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} className="flex h-8 items-center gap-1 rounded-full px-2 text-[13px] font-semibold hover:bg-black/5" style={{ color: soft }}>
          ‹ Back to writing
        </button>
        <span className="ml-auto text-[12.5px]" style={{ color: soft }} aria-live="polite">
          {msg}
        </span>
      </div>
      {draft?.trim() && (
        <button type="button" onClick={onBack} className="flex flex-col items-start rounded-xl border border-dashed px-2.5 py-1.5 text-left" style={{ borderColor: "#b08a3e" }} title="Back to this note">
          <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: soft }}>
            Writing now
          </span>
          <span className="line-clamp-3 whitespace-pre-line text-[14px] italic leading-snug" style={{ color: ink }}>
            {draft}
          </span>
        </button>
      )}
      {notes === null ? (
        <p className="m-0 text-[13.5px] italic" style={{ color: soft }}>
          Finding your notes…
        </p>
      ) : notes.length === 0 ? (
        <p className="m-0 text-[13.5px] italic" style={{ color: soft }}>
          No notes yet.
        </p>
      ) : (
        GROUPS.map((g) => {
          const list = notes.filter((n) => (n.group ?? "claude") === g.key);
          if (!list.length) return null;
          // Waiting on you starts open; the rest start folded, each showing how many it holds.
          const isOpen = shut[g.key] === undefined ? g.key === "you" || g.key === "building" : !shut[g.key];
          return (
            <section key={g.key} className="flex flex-col">
              <button
                type="button"
                onClick={() => setShut((m) => ({ ...m, [g.key]: isOpen }))}
                aria-expanded={isOpen}
                title={g.hint}
                className="flex min-h-9 items-center gap-1.5 rounded-lg px-1 text-left text-[14px] font-semibold hover:bg-black/[.04]"
                style={{ color: ink }}
              >
                {g.key === "you" && <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: "#b5452c" }} />}
                <span>{g.label}</span>
                <span className="font-normal tabular-nums" style={{ color: soft }}>
                  ({list.length})
                </span>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden className="ml-auto transition-transform duration-200" style={{ transform: isOpen ? "rotate(90deg)" : undefined, color: soft }}>
                  <path d="M9 5l7 7-7 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <div className="drawer-body" data-open={isOpen ? "true" : "false"}>
                <div className="drawer-inner">
        <ul className="m-0 flex list-none flex-col gap-2 p-0 pb-1.5 pt-0.5">
          {list.map((n) => {
            const { text: words } = split(n.body);
            const open = editing === n.id;
            return (
              <li key={n.id} className="due-in rounded-2xl rounded-bl-md px-3 py-2" style={{ border: `1px solid ${open ? "#8a6116" : "rgba(139,112,64,.4)"}`, background: open ? "rgba(255,250,235,.75)" : "linear-gradient(180deg, rgba(242,222,170,.75), rgba(226,200,140,.6))", boxShadow: "0 1px 3px rgba(60,40,10,.15)" }}>
                {open ? (
                  <div className="flex flex-col gap-1.5">
                    <textarea
                      autoFocus
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.key === "Enter" || e.key.toLowerCase() === "s") && (e.ctrlKey || e.metaKey)) {
                          e.preventDefault();
                          void save(n);
                        }
                        if (e.key === "Escape") (e.stopPropagation(), setEditing(null));
                      }}
                      rows={4}
                      aria-label="Edit this note"
                      className="w-full resize-y rounded-lg border px-2.5 py-1.5 text-[16px] leading-relaxed"
                      style={{ borderColor: "var(--t-panel-border)", color: ink }}
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button type="button" onClick={() => setEditing(null)} className="h-8 px-2 text-[13px] underline" style={{ color: soft }}>
                        Cancel
                      </button>
                      <button type="button" disabled={busy || !text.trim()} onClick={() => void save(n)} className="h-8 rounded-full px-4 text-[13.5px] font-bold disabled:opacity-50" style={{ background: "var(--t-gold)", color: "#2a1c10" }}>
                        {busy ? "Saving…" : "Save"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button type="button" onClick={() => (setEditing(n.id), setText(words), setMsg(null))} className="flex w-full flex-col items-start text-left" title="Edit this note">
                    <span className="line-clamp-2 text-[14px] leading-snug" style={{ color: ink }}>
                      {words}
                    </span>
                    <span className="text-[11.5px]" style={{ color: soft }}>
                      {new Date(n.at).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} · tap to edit
                    </span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
                </div>
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
