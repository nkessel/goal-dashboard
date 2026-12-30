"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cardPaletteAction, inventoryPhotoAction, setCardPaletteAction, type CalCardLook } from "@/app/actions";
import { Fold } from "@/components/ui/Fold";
import { colourLayer, wheelColour, wheelSpot, type GradientDir } from "@/lib/card-look";
import type { Task } from "@/lib/data/types";
import { saveCalCardLook, useCalCardLook } from "@/lib/use-quest-cal";
import { questArt } from "./CalendarTaskChip";

/** The board editor's colours (owner, Nov 12: a calendar quest card's own background, a colour or a picture). */
const COLORS = ["#fde8d0", "#dcefe0", "#e0e7fb", "#fbe0e6", "#fff4c2"];
const WHEEL = "conic-gradient(#e06666, #f6b26b, #ffd966, #93c47d, #6fa8dc, #8e7cc3, #c27ba0, #e06666)";
const GOLD = "#a88a3f";

/** `part` shows only the colours (the quest editor's + Color) or only the pictures (its portrait editor; owner, Nov 20). */
export function CardLookPicker({ task, part }: { task: Task; part?: "colour" | "picture" }) {
  const look = useCalCardLook(task.id);
  const art = questArt(task);
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = (l: CalCardLook | null) => void saveCalCardLook(task.id, l).catch((e) => setErr(e instanceof Error ? e.message : "Couldn't save that."));
  // A new colour or picture keeps the quest Tentative (Tentative 1B) and where it shows (Colour 1B).
  const set = (l: { color?: string; image?: string } | null) =>
    save(l || look?.tentative ? { ...(l ?? {}), ...(l && look?.calOnly ? { calOnly: true } : {}), ...(l?.color && look?.color ? { ...(look.alpha ? { alpha: look.alpha } : {}), ...(look.color2 && look.dir ? { color2: look.color2, dir: look.dir } : {}) } : {}), ...(look?.tentative ? { tentative: true } : {}) } : null);
  const photo = !!look?.image && look.image !== "portrait";
  return (
    <div className="flex flex-col gap-2" data-card-look>
      {part !== "picture" && <ColourPart look={look} set={set} save={save} />}
      {part !== "colour" && (
      <>
      <span className="text-[13px] font-semibold" style={{ color: "var(--t-ink-soft)" }}>
        {part === "picture" ? "As the card's background" : "Picture"}
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        {art && (
          <button type="button" onClick={() => set(look?.image === "portrait" ? null : { image: "portrait" })} aria-pressed={look?.image === "portrait"} className="qe-fact flex h-8 items-center gap-1.5 rounded-full pl-1 pr-2.5 text-[13px] font-semibold" data-open={look?.image === "portrait" ? "true" : undefined}>
            {/* eslint-disable-next-line @next/next/no-img-element -- the quest's own portrait */}
            <img src={art} alt="" className="h-6 w-6 rounded-full object-cover" />
            Its portrait
          </button>
        )}
        <button type="button" disabled={busy} onClick={() => file.current?.click()} className="qe-fact flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-semibold" data-open={photo ? "true" : undefined}>
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- the chosen photo
            <img src={look!.image} alt="" className="-ml-1.5 h-6 w-6 rounded-full object-cover" />
          ) : (
            <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z" /><circle cx="12" cy="13.5" r="3.5" /></svg>
          )}
          {busy ? "Adding…" : photo ? "Another photo" : "My photo"}
        </button>
        <input
          ref={file}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            setBusy(true);
            setErr(null);
            try {
              const fd = new FormData();
              fd.set("file", f);
              fd.set("mode", "photo");
              const url = await inventoryPhotoAction(fd);
              set({ image: url });
            } catch (er) {
              setErr(er instanceof Error ? er.message : "Couldn't add that photo.");
            } finally {
              setBusy(false);
            }
          }}
        />
      </div>
      </>
      )}
      {err && (
        <p className="m-0 text-[12.5px]" style={{ color: "var(--t-warn)" }}>
          {err}
        </p>
      )}
    </div>
  );
}

// His own palette (Colour 1B: "there should be an option to add it to the palette"), shared by every picker.
let palette: string[] | null = null;
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => (listeners.add(f), () => void listeners.delete(f));
const EMPTY: string[] = [];
function loadPalette() {
  if (palette) return;
  palette = [];
  void cardPaletteAction().then((p) => ((palette = p), listeners.forEach((f) => f()))).catch(() => (palette = null));
}
function savePalette(next: string[]) {
  palette = next;
  listeners.forEach((f) => f());
  return setCardPaletteAction(next);
}

const ring = (on: boolean) => ({ borderColor: on ? GOLD : "rgba(139,112,64,.35)", borderWidth: on ? 2 : 1 });
const SOFT = "var(--t-ink-soft)";
const DIRS: [GradientDir | "none", string, string][] = [["none", "None", "No gradient"], ["r", "→", "Left to right"], ["b", "↓", "Top to bottom"], ["br", "↘", "Corner to corner"]];

/**
 * Colour 1B (owner, Dec 28 call): today's swatches stay; tapping the colour wheel opens, in place, where it
 * shows (above the wheel), the wheel with Transparency, a gradient, and "Add to palette".
 */
function ColourPart({ look, set, save }: { look: CalCardLook | null; set: (l: { color?: string } | null) => void; save: (l: CalCardLook | null) => void }) {
  const mine = useSyncExternalStore(subscribe, () => palette ?? EMPTY, () => EMPTY);
  const [open, setOpen] = useState(false);
  const [second, setSecond] = useState(false);
  const [alphaDraft, setAlphaDraft] = useState<number | null>(null);
  useEffect(() => loadPalette(), []);
  const swatches = [...COLORS, ...mine.filter((c) => !COLORS.includes(c))];
  const custom = !!look?.color && !swatches.includes(look.color);
  const colour = look?.color ?? null;
  const patch = (p: Partial<CalCardLook>) => save({ ...(look ?? {}), ...p });
  const alpha = alphaDraft ?? look?.alpha ?? 0;
  const commitAlpha = () => {
    if (alphaDraft === null) return;
    patch({ alpha: alphaDraft || undefined });
    setAlphaDraft(null);
  };
  const editing = second ? (look?.color2 ?? null) : colour;
  const pickWheel = (c: string) => (second ? patch({ color2: c, dir: look?.dir ?? "r" }) : colour ? patch({ color: c }) : set({ color: c }));
  const inPalette = !!colour && (COLORS.includes(colour) || mine.includes(colour));
  return (
    <>
      <span className="text-[13px] font-semibold" style={{ color: SOFT }}>
        Colour
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={() => set(null)} aria-label="Parchment (as it was)" title="Parchment" className="h-7 w-7 rounded-full border" style={{ background: "linear-gradient(180deg, #fbf3dc, #eedcb3)", ...ring(!look?.color && !look?.image) }} />
        {swatches.map((c) => (
          <button key={c} type="button" onClick={() => set({ color: c })} aria-label={c} className="h-7 w-7 rounded-full border" style={{ background: c, ...ring(colour === c && !look?.image) }} />
        ))}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label="Colour wheel"
          title="Colour wheel"
          className="h-7 w-7 rounded-full border"
          style={{ background: custom ? colour! : WHEEL, ...ring(open || (custom && !look?.image)) }}
        />
      </div>
      <Fold open={open}>
        <div className="flex flex-col gap-2.5 pt-1 text-[13px] font-semibold" style={{ color: SOFT }}>
          <Seg label="Shows on" value={look?.calOnly ? "cal" : "both"} options={[["both", "Card and calendar"], ["cal", "Calendar only"]]} onPick={(v) => patch({ calOnly: v === "cal" || undefined })} />
          <div className="flex items-center gap-4">
            <Wheel value={editing} onPick={pickWheel} />
            <div className="flex min-w-0 flex-1 flex-col gap-2.5">
              <label className="flex flex-col gap-1.5">
                <span className="flex justify-between">
                  Transparency<span>{alpha ? `${alpha}%` : "Solid"}</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={90}
                  step={5}
                  value={alpha}
                  disabled={!colour}
                  onChange={(e) => setAlphaDraft(Number(e.target.value))}
                  onPointerUp={commitAlpha}
                  onKeyUp={commitAlpha}
                  onBlur={commitAlpha}
                  className="w-full accent-[#a88a3f]"
                  aria-label="Transparency"
                />
              </label>
              <button
                type="button"
                disabled={!colour || inPalette}
                onClick={() => colour && void savePalette([...mine, colour]).catch(() => undefined)}
                className="qe-fact h-8 self-start rounded-full px-2.5 text-[12.5px] font-semibold disabled:opacity-50"
              >
                {inPalette ? "In your palette" : "+ Add to palette"}
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            Gradient
            <span className="ml-auto flex items-center gap-2">
              <span role="radiogroup" aria-label="Gradient" className="flex rounded-full p-0.5" style={{ background: "rgba(120,90,40,.12)" }}>
                {DIRS.map(([v, text, name]) => {
                  const on = (look?.color2 && look.dir ? look.dir : "none") === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={name}
                      disabled={!colour}
                      onClick={() => {
                        if (v === "none") {
                          setSecond(false);
                          return patch({ color2: undefined, dir: undefined });
                        }
                        patch({ dir: v, color2: look?.color2 ?? "#6fa8dc" });
                      }}
                      className="h-7 min-w-8 rounded-full px-2.5 text-[12.5px] font-semibold"
                      style={on ? { background: "var(--t-gold)", color: "#2a1c10" } : { color: "#6b5631" }}
                    >
                      {text}
                    </button>
                  );
                })}
              </span>
              {/* Room kept for the two colours, so the choices don't jump when a gradient is picked. */}
              {!(look?.color2 && look.dir) && <span aria-hidden className="w-[52px]" />}
              {look?.color2 && look.dir && (
                <span className="fade-in flex items-center gap-1" role="radiogroup" aria-label="The wheel changes">
                  <button type="button" role="radio" aria-checked={!second} aria-label="First colour" onClick={() => setSecond(false)} className="h-6 w-6 rounded-full border" style={{ background: colour ?? undefined, ...ring(!second) }} />
                  <button type="button" role="radio" aria-checked={second} aria-label="Second colour" onClick={() => setSecond(true)} className="h-6 w-6 rounded-full border" style={{ background: look.color2, ...ring(second) }} />
                </span>
              )}
            </span>
          </div>
          {colour && <span aria-hidden className="block h-3 rounded-full" style={{ backgroundImage: `${colourLayer({ ...look, alpha }, [0.8, 0.9])}, linear-gradient(180deg, #fbf3dc, #eedcb3)`, border: "1px solid rgba(139,112,64,.3)" }} />}
        </div>
      </Fold>
    </>
  );
}

function Seg({ label, options, value, onPick }: { label: string; options: [string, string][]; value: string; onPick: (v: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {label}
      <span role="radiogroup" aria-label={label} className="ml-auto flex rounded-full p-0.5" style={{ background: "rgba(120,90,40,.12)" }}>
        {options.map(([v, text]) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onPick(v)} className="h-7 rounded-full px-3 text-[12.5px] font-semibold" style={value === v ? { background: "var(--t-gold)", color: "#2a1c10" } : { color: "#6b5631" }}>
            {text}
          </button>
        ))}
      </span>
    </div>
  );
}

const SIZE = 104;
const RIM = "conic-gradient(" + [0, 60, 120, 180, 240, 300, 360].map((h) => wheelColour(h % 360, 1)).join(", ") + ")";

/** A colour wheel: drag around for the hue, in toward the middle for paler. Saves when you let go. */
function Wheel({ value, onPick }: { value: string | null; onPick: (c: string) => void }) {
  const [drag, setDrag] = useState<string | null>(null);
  const shown = drag ?? value;
  const spot = shown ? wheelSpot(shown) : null;
  const r = SIZE / 2;
  const at = (e: React.PointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - b.left - r, dy = e.clientY - b.top - r;
    const hue = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
    return wheelColour(hue, Math.min(1, Math.hypot(dx, dy) / r));
  };
  const key = (e: React.KeyboardEvent) => {
    const s = spot ?? { hue: 0, sat: 0.5 };
    const step: Record<string, [number, number]> = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] };
    const d = step[e.key];
    if (!d) return;
    e.preventDefault();
    onPick(wheelColour((s.hue + d[0] + 360) % 360, Math.max(0, Math.min(1, s.sat + d[1]))));
  };
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Colour wheel"
      aria-valuetext={shown ?? "none"}
      aria-valuemin={0}
      aria-valuemax={360}
      aria-valuenow={Math.round(spot?.hue ?? 0)}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag(at(e));
      }}
      onPointerMove={(e) => drag && setDrag(at(e))}
      onPointerUp={() => {
        if (drag) onPick(drag);
        setDrag(null);
      }}
      onPointerCancel={() => setDrag(null)}
      onKeyDown={key}
      className="relative shrink-0 cursor-crosshair touch-none rounded-full"
      style={{ width: SIZE, height: SIZE, background: `radial-gradient(circle, #fff 0, rgba(255,255,255,0) 100%), ${RIM}`, boxShadow: "0 0 0 2px #a88a3f, 0 2px 6px rgba(60,40,10,.3)" }}
    >
      {spot && (
        <span
          aria-hidden
          className="pointer-events-none absolute rounded-full"
          style={{ width: 18, height: 18, left: r + Math.sin((spot.hue * Math.PI) / 180) * spot.sat * r - 9, top: r - Math.cos((spot.hue * Math.PI) / 180) * spot.sat * r - 9, background: shown!, border: "2.5px solid #fff", boxShadow: "0 0 0 1.5px #6b4a12" }}
        />
      )}
    </div>
  );
}
