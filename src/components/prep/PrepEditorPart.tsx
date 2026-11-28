"use client";

import { useRef, useState } from "react";
import { BackpackIcon } from "@/components/settings/BackpackIcon";
import { Fold } from "@/components/ui/Fold";
import { findPrep, linkPrep, unlinkPrep, type PrepKind } from "@/lib/prep-lists";
import { newPrepList } from "@/lib/prep-new";
import { getPrepLists, setPrepLists, usePrepLists } from "@/lib/prep-store";

const pill = "flex h-8 shrink-0 items-center whitespace-nowrap rounded-full px-3 text-[13px] font-semibold";

/**
 * The "Prep list" part of the quest editor (under More) and of the habit editor (owner, Nov 28: PL-2A). The packing
 * lists as pills (the quest's or habit's own one in gold), a dashed "+ New list" that is named right in the row (it is
 * made in Packing lists too) and "Unlink". One list per quest or habit; the same list can serve several.
 * `flat` shows it without its own header (inside the quest editor's More pill panel, which is already open).
 */
export function PrepEditorPart({ kind, id, title, flat = false }: { kind: PrepKind; id: string | null; title: string; flat?: boolean }) {
  const lists = usePrepLists();
  const hit = id ? findPrep(lists, kind, id) : null;
  const [open, setOpen] = useState(false);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const shown = flat || open;

  function pick(listId: string) {
    const cur = getPrepLists();
    if (cur && id) setPrepLists(linkPrep(cur, listId, kind, id, title));
  }
  function unlink() {
    const cur = getPrepLists();
    if (cur && id) setPrepLists(unlinkPrep(cur, kind, id));
  }
  // Enter and the blur that follows it are one naming.
  const naming1 = useRef(false);
  function create(raw: string) {
    if (naming1.current) return;
    naming1.current = true;
    setTimeout(() => (naming1.current = false), 0);
    setNaming(false);
    setName("");
    const nm = raw.replace(/\s+/g, " ").trim().slice(0, 40);
    const cur = getPrepLists();
    if (!nm || !cur || !id) return;
    const made = newPrepList(nm);
    setPrepLists(linkPrep([...cur, made], made.id, kind, id, title));
  }

  const body = !id ? (
    <p className="m-0 text-[13.5px]" style={{ color: "var(--t-ink-soft)" }}>
      Save it first, then pick its prep list here.
    </p>
  ) : !lists ? (
    <p className="m-0 text-[13.5px]" style={{ color: "var(--t-ink-soft)" }}>
      Opening your lists…
    </p>
  ) : (
    <div className="flex flex-col gap-1.5">
      <div role="radiogroup" aria-label="Prep list" className="flex flex-wrap items-center gap-1.5">
        {lists.map((l) => {
          const on = hit?.list.id === l.id;
          return (
            <button key={l.id} type="button" role="radio" aria-checked={on} onClick={() => (on ? unlink() : pick(l.id))} className={pill} style={on ? { background: "var(--t-gold)", color: "#2a1c10", border: "1px solid #8a6116" } : { border: "1px solid #b39a6a", color: "var(--t-ink)", background: "rgba(255,250,238,.5)" }}>
              {l.name}
            </button>
          );
        })}
        {naming ? (
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => create(name)}
            onKeyDown={(e) => {
              if (e.key === "Enter") create(name);
              if (e.key === "Escape") (setNaming(false), setName(""));
            }}
            placeholder="Name it…"
            maxLength={40}
            aria-label="New prep list's name"
            autoComplete="off"
            className="bare-input h-8 w-36 shrink-0 rounded-full px-3 text-[16px]"
            style={{ border: "1px dashed #a88a3f", color: "var(--t-ink)" }}
          />
        ) : (
          <button type="button" onClick={() => setNaming(true)} className={pill} style={{ border: "1px dashed #a88a3f", color: "var(--t-ink-soft)" }}>
            + New list
          </button>
        )}
      </div>
      {hit && (
        <button type="button" onClick={unlink} className="h-8 self-start text-[13px] underline underline-offset-2" style={{ color: "var(--t-ink-soft)" }}>
          Unlink
        </button>
      )}
    </div>
  );

  if (flat) return <div data-prep-part>{body}</div>;
  return (
    <div data-prep-part className="relative z-[1] flex basis-full flex-col">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex min-h-10 w-full items-center gap-2 rounded-lg px-1 text-left text-[14.5px] font-semibold">
        <BackpackIcon size={18} />
        <span className="shrink-0">Prep list</span>
        <span className="min-w-0 flex-1 truncate text-[13.5px] font-normal" style={{ color: "var(--t-ink-soft)" }}>
          {hit ? `· ${hit.list.name}` : ""}
        </span>
        <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden className="shrink-0 transition-transform duration-200" style={{ transform: shown ? "rotate(180deg)" : undefined, color: "var(--t-ink-soft)" }}>
          <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <Fold open={shown}>
        <div className="pb-1 pl-1 pt-0.5">{body}</div>
      </Fold>
    </div>
  );
}
