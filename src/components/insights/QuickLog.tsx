"use client";

import { useCallback, useRef, useState } from "react";
import { useAppRouter as useRouter } from "@/lib/use-app-router";
import { deleteCheckNoteAction, saveTrackedEventsAction, saveTrackedIconsAction } from "@/app/actions";
import { saveOrQueue } from "@/lib/offline";
import { useLongPress } from "@/lib/use-long-press";
import { Fold } from "@/components/ui/Fold";
import { FeltInline } from "@/components/ui/FeltAsk";
import { TimeWheels } from "@/components/ui/TimeWheels";
import { EVENT_ICON_KEYS, EVENT_ICON_NAMES, EventIcon, LEAF_EVENT, eventLabel, guessIcon, type EventIconKey } from "./EventIcons";

type Note = { id: string; body: string; at?: string };
type Logged = { id: string | null; name: string; at: string };

const INK = "#3b2a14";
const SOFT = "#6b5631";
const LEAF = "cannabis";

function clock(iso: string, zone?: string) {
  // In the app's time zone, the same on the server and in the browser (no hydration mismatch).
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone });
}
/** A note's body belongs to a tracked event when it says its name (cannabis keeps its old "🍃 Cannabis"). */
function matches(body: string, name: string) {
  const b = body.trim().toLowerCase();
  return name === LEAF ? b === LEAF_EVENT.toLowerCase() || b === LEAF : b === name.toLowerCase();
}

/**
 * The check-in's one-tap row (owner, Dec 6, CK-1..3): each tracked event is a round button with its own icon at the
 * top of Check in. A tap slides open "Now / Earlier…" right under it; once logged today it wears a gold halo with a ✓
 * and the time. Hold (or right-click) to change its icon or stop tracking it; + adds one, its icon picked there.
 */
export function QuickLog({ tracked, icons: initialIcons, today, zone }: { zone?: string; tracked: string[]; icons: Record<string, string>; today: Note[] }) {
  const router = useRouter();
  const [names, setNames] = useState<string[]>(tracked);
  const [icons, setIcons] = useState<Record<string, string>>(initialIcons);
  const [mine, setMine] = useState<Logged[]>([]);
  const [gone, setGone] = useState<string[]>([]);
  const [open, setOpen] = useState<{ name: string; mode: "ask" | "earlier" | "edit"; x: number } | null>(null);
  const [minutes, setMinutes] = useState(0);
  const [adding, setAdding] = useState<{ text: string; icon: EventIconKey | null; x: number } | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [feltNote, setFeltNote] = useState<string | null>(null);
  const closeFelt = useCallback(() => setFeltNote(null), []);
  const rowRef = useRef<HTMLDivElement>(null);

  const all = [LEAF, ...names.filter((n) => n.toLowerCase() !== LEAF)];
  const iconOf = (name: string): EventIconKey => (icons[name.toLowerCase()] as EventIconKey | undefined) ?? guessIcon(name);
  // Today's logs: what the server sent, plus what was logged here since, less what was undone.
  const loggedToday = (name: string): Logged[] => {
    const fromServer = today.filter((n) => matches(n.body, name) && !gone.includes(n.id)).map((n) => ({ id: n.id, name, at: n.at ?? "" }));
    const here = mine.filter((m) => m.name === name && !(m.id && gone.includes(m.id)) && !fromServer.some((s) => s.id === m.id));
    return [...fromServer, ...here].filter((l) => l.at).sort((a, b) => a.at.localeCompare(b.at));
  };

  const place = (el: HTMLElement) => {
    const row = rowRef.current?.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return row ? r.left + r.width / 2 - row.left : 28;
  };

  const log = async (name: string, when?: Date) => {
    const at = (when ?? new Date()).toISOString();
    const title = name === LEAF ? LEAF_EVENT : name;
    setOpen(null);
    const out = await saveOrQueue("logEvent", { title, at }).catch((e) => ({ queued: false as const, result: { ok: false as const, error: e instanceof Error ? e.message : "Couldn't log that." } }));
    if (out.queued) {
      setMine((m) => [...m, { id: null, name, at }]);
      setSaid(`${eventLabel(name)} kept here until you're online`);
      return;
    }
    const r = out.result;
    if (!r.ok) {
      setSaid(r.error);
      return;
    }
    const id = r.note?.id ?? null;
    setMine((m) => [...m, { id, name, at }]);
    setSaid(null);
    if (id) setFeltNote(id);
    router.refresh();
  };
  const undo = (l: Logged) => {
    if (!l.id) return;
    const id = l.id;
    setGone((g) => [...g, id]);
    setOpen(null);
    setFeltNote(null);
    void deleteCheckNoteAction(id).then(() => router.refresh(), () => (setGone((g) => g.filter((x) => x !== id)), setSaid("That didn't undo. Try again?")));
  };
  const setIcon = (name: string, icon: EventIconKey) => {
    const next = { ...icons, [name.toLowerCase()]: icon };
    setIcons(next);
    saveTrackedIconsAction(next).catch(() => setSaid("That icon didn't save. Try again?"));
  };
  const remove = (name: string) => {
    const next = names.filter((n) => n !== name);
    setNames(next);
    setOpen(null);
    saveTrackedEventsAction(next).catch(() => setSaid("That didn't save. Try again?"));
  };
  const add = () => {
    const t = adding?.text.trim() ?? "";
    if (t && !all.some((n) => n.toLowerCase() === t.toLowerCase())) {
      const next = [...names, t];
      setNames(next);
      saveTrackedEventsAction(next).catch(() => setSaid("That didn't save. Try again?"));
      setIcon(t, adding?.icon ?? guessIcon(t));
    }
    setAdding(null);
  };

  const current = open ? loggedToday(open.name) : [];
  const last = current[current.length - 1];
  return (
    <div className="flex flex-col" data-quick-log>
      <div ref={rowRef} className="flex flex-wrap items-start justify-center gap-x-3 gap-y-2 pb-1">
        {all.map((name) => {
          const done = loggedToday(name);
          return (
            <QuickButton
              key={name}
              label={eventLabel(name)}
              icon={iconOf(name)}
              time={done.length ? clock(done[done.length - 1].at, zone) + (done.length > 1 ? ` ×${done.length}` : "") : null}
              active={open?.name === name}
              onTap={(el) => (setAdding(null), setOpen((o) => (o?.name === name && o.mode !== "edit" ? null : { name, mode: "ask", x: place(el) })))}
              onHold={(el) => (setAdding(null), setOpen({ name, mode: "edit", x: place(el) }))}
            />
          );
        })}
        <button
          type="button"
          onClick={(e) => {
            const x = place(e.currentTarget);
            setOpen(null);
            setAdding((a) => (a ? null : { text: "", icon: null, x }));
          }}
          aria-expanded={!!adding}
          className="flex w-[60px] flex-col items-center gap-0.5"
          title="Track something new"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full text-[22px]" style={{ border: "1.4px dashed #a88a3f", color: "#8a6116" }}>
            +
          </span>
          <span className="text-[12px] font-semibold leading-tight" style={{ color: INK }}>
            Add
          </span>
        </button>
      </div>

      {/* Now / Earlier… (owner, Dec 6: "ask whether to log it now or at an earlier time"), right under its button. */}
      <Fold open={!!open}>
        {open && (
          <div className="pill-tray-box mt-2 rounded-xl px-3 py-2.5" style={{ ["--tray-x" as string]: `${open.x}px` }}>
            {open.mode === "edit" ? (
              <div className="flex flex-col gap-2">
                <span className="text-[13px] font-semibold" style={{ color: INK }}>
                  {eventLabel(open.name)}&rsquo;s icon
                </span>
                <IconPicker value={iconOf(open.name)} onPick={(k) => setIcon(open.name, k)} />
                <div className="flex items-center justify-end gap-2">
                  {open.name !== LEAF && (
                    <button type="button" onClick={() => remove(open.name)} className="h-8 rounded-full px-3 text-[13px] font-semibold" style={{ border: "1px solid #9b2c1a", color: "#9b2c1a" }} title="What's logged stays">
                      Stop tracking
                    </button>
                  )}
                  <button type="button" onClick={() => setOpen(null)} className="qe-save h-8 rounded-full px-4 text-[13px] font-semibold">
                    Done
                  </button>
                </div>
              </div>
            ) : open.mode === "earlier" ? (
              <div className="flex flex-wrap items-center justify-center gap-3">
                <TimeWheels value={minutes} onChange={setMinutes} />
                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const at = new Date();
                      const now = at.getHours() * 60 + at.getMinutes();
                      at.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
                      // A time later than now means that time yesterday (nothing is logged in the future).
                      if (minutes > now + 1) at.setDate(at.getDate() - 1);
                      void log(open.name, at);
                    }}
                    className="qe-save h-9 rounded-full px-4 text-[14px] font-semibold"
                  >
                    Log it
                  </button>
                  <button type="button" onClick={() => setOpen({ ...open, mode: "ask" })} className="h-7 text-[13px] underline underline-offset-2" style={{ color: SOFT }}>
                    Back
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 text-[14px] font-semibold" style={{ color: INK }}>
                  Log {eventLabel(open.name)}
                </span>
                {last?.id && (
                  <button type="button" onClick={() => undo(last)} className="h-8 rounded-full px-2.5 text-[13px] underline underline-offset-2" style={{ color: SOFT }}>
                    Undo {clock(last.at, zone)}
                  </button>
                )}
                <button type="button" onClick={() => void log(open.name)} className="hover-glow h-8 rounded-full px-4 text-[13.5px] font-bold" style={{ background: "linear-gradient(180deg,#f6dc8e,#d9b45f)", border: "1px solid #8a6116", color: "#2a1c10" }}>
                  Now
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    setMinutes(d.getHours() * 60 + d.getMinutes());
                    setOpen({ ...open, mode: "earlier" });
                  }}
                  className="h-8 rounded-full px-3 text-[13.5px] font-semibold"
                  style={{ border: "1px solid #a88a3f", color: INK }}
                >
                  Earlier…
                </button>
              </div>
            )}
          </div>
        )}
      </Fold>

      {/* A new tracked event: its name, then its icon (CK-3). */}
      <Fold open={!!adding}>
        {adding && (
          <div className="pill-tray-box mt-2 flex flex-col gap-2 rounded-xl px-3 py-2.5" style={{ ["--tray-x" as string]: `${adding.x}px` }}>
            <input
              autoFocus
              value={adding.text}
              onChange={(e) => setAdding({ ...adding, text: e.target.value.slice(0, 60) })}
              onKeyDown={(e) => {
                if (e.key === "Enter") add();
                if (e.key === "Escape") setAdding(null);
              }}
              placeholder="What do you want to track?"
              aria-label="New tracked event"
              className="bare-input h-9 bg-transparent px-1 text-[16px] focus:outline-none"
              style={{ color: INK, borderBottom: "1px solid #a88a3f" }}
            />
            <span className="text-[12.5px]" style={{ color: SOFT }}>
              Its icon
            </span>
            <IconPicker value={adding.icon ?? guessIcon(adding.text)} onPick={(k) => setAdding({ ...adding, icon: k })} />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAdding(null)} className="h-8 rounded-full px-3 text-[13px]" style={{ color: SOFT }}>
                Cancel
              </button>
              <button type="button" onClick={add} disabled={!adding.text.trim()} className="qe-save h-8 rounded-full px-4 text-[13px] font-semibold disabled:opacity-50">
                Add
              </button>
            </div>
          </div>
        )}
      </Fold>

      {said && (
        <p role="status" className="confirm-pop m-0 mt-1 text-center text-[13px]" style={{ color: SOFT }}>
          {said}
        </p>
      )}
      {feltNote && <FeltInline key={feltNote} target={{ kind: "note", id: feltNote }} onClose={closeFelt} />}
    </div>
  );
}

function QuickButton({ label, icon, time, active, onTap, onHold }: { label: string; icon: EventIconKey; time: string | null; active: boolean; onTap: (el: HTMLElement) => void; onHold: (el: HTMLElement) => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const { handlers, wasLong } = useLongPress(() => ref.current && onHold(ref.current), 520);
  const on = !!time;
  return (
    <button
      ref={ref}
      type="button"
      {...handlers}
      onClick={(e) => {
        if (wasLong()) return;
        onTap(e.currentTarget);
      }}
      aria-label={on ? `${label}, logged ${time}` : `Log ${label}`}
      aria-expanded={active}
      data-quick-event={label}
      data-logged={on ? "" : undefined}
      className="flex w-[60px] touch-manipulation select-none flex-col items-center gap-0.5"
      title="Tap to log · hold to change its icon"
    >
      <span
        className="relative flex h-12 w-12 items-center justify-center rounded-full transition-[box-shadow,background] duration-300"
        style={{
          background: on ? "radial-gradient(circle at 35% 30%, #fff6d8, #f3d98a 80%)" : "radial-gradient(circle at 35% 30%, #fffaf0, #f0e4c4 75%)",
          border: `1px solid ${on ? "#b08a2e" : "#a88a3f"}`,
          boxShadow: on ? "0 0 0 3px #d9b45f, 0 0 14px rgba(217,180,95,.85)" : active ? "0 0 0 2px rgba(217,180,95,.5)" : undefined,
        }}
      >
        <EventIcon icon={icon} size={icon === "leaf" ? 30 : 25} />
        {on && (
          <span aria-hidden className="card-pop-in absolute -bottom-0.5 -right-0.5 flex h-[17px] w-[17px] items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ background: "#2f5d3a", border: "1.5px solid #f4ead0" }}>
            ✓
          </span>
        )}
      </span>
      <span className="max-w-[64px] truncate text-[12px] font-semibold leading-tight" style={{ color: INK }}>
        {label}
      </span>
      <span className="h-[13px] text-[11px] font-semibold leading-none tabular-nums" style={{ color: "#8a6116" }}>
        {time ?? ""}
      </span>
    </button>
  );
}

function IconPicker({ value, onPick }: { value: EventIconKey; onPick: (k: EventIconKey) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Icon">
      {EVENT_ICON_KEYS.map((k) => (
        <button
          key={k}
          type="button"
          role="radio"
          aria-checked={value === k}
          aria-label={EVENT_ICON_NAMES[k]}
          onClick={() => onPick(k)}
          className="flex h-9 w-9 items-center justify-center rounded-full"
          style={{ background: value === k ? "rgba(217,180,95,.35)" : "rgba(255,250,235,.6)", border: `1px solid ${value === k ? "#8a6116" : "rgba(168,138,63,.4)"}`, boxShadow: value === k ? "0 0 0 2px rgba(217,180,95,.45)" : undefined }}
        >
          <EventIcon icon={k} size={20} />
        </button>
      ))}
    </div>
  );
}
