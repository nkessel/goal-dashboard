"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { removeFamilyPhotoAction, saveFamilyMealAction, saveKitchenAction } from "@/app/actions/family";
import type { FamilyMeals, FamilyPhoto, KitchenItem, KitchenStatus } from "@/lib/family-data";

export type ExtrasPerson = { id: string; me: boolean; name: string; meals: FamilyMeals; kitchen: KitchenItem[]; photos: FamilyPhoto[] };
type Say = (text: string) => void;

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Dinners for the week: each person writes their own line per day, inline. */
export function MealsScreen({ people, days, color, say }: { people: ExtrasPerson[]; days: Date[]; color: Map<string, string>; say: Say }) {
  const me = people.find((p) => p.me);
  const [mine, setMine] = useState<FamilyMeals>(me?.meals ?? {});
  const [, start] = useTransition();
  function save(day: string, text: string) {
    const prev = mine[day] ?? "";
    if (text.trim() === prev) return;
    setMine((m) => ({ ...m, [day]: text.trim() }));
    start(async () => {
      try {
        await saveFamilyMealAction(day, text);
        say(text.trim() ? "Saved" : "Cleared");
      } catch {
        setMine((m) => ({ ...m, [day]: prev }));
        say("Didn't save, try again");
      }
    });
  }
  return (
    <div className="fb-meals">
      {days.map((d, i) => {
        const k = iso(d);
        const others = people.filter((p) => !p.me && p.meals[k]);
        return (
          <section key={k} className={`fb-meal${i === 0 ? " today" : ""}`}>
            <h3 className="fb-dh">
              <small>{i === 0 ? "Today" : d.toLocaleDateString([], { weekday: "short" })}</small>
              {d.getDate()}
            </h3>
            {others.map((p) => (
              <p key={p.id} className="fb-mline" style={{ ["--c" as string]: color.get(p.id) }}>
                <span className="fb-dot" />
                <span>
                  {p.meals[k]}
                  <small>{p.name}</small>
                </span>
              </p>
            ))}
            {me && (
              <input
                key={`${k}-${mine[k] ?? ""}`}
                className="fb-minput"
                style={{ ["--c" as string]: color.get(me.id) }}
                defaultValue={mine[k] ?? ""}
                placeholder="What's for dinner?"
                aria-label={`Your dinner, ${d.toLocaleDateString([], { weekday: "long" })}`}
                maxLength={80}
                enterKeyHint="done"
                onBlur={(e) => save(k, e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
              />
            )}
          </section>
        );
      })}
    </div>
  );
}

const NEXT: Record<KitchenStatus, KitchenStatus> = { plenty: "low", low: "out", out: "plenty" };
const WORD: Record<KitchenStatus, string> = { plenty: "Plenty", low: "Running low", out: "Out" };

/** What's in the fridge and pantry: tap an item to move it Plenty → Running low → Out. */
export function KitchenScreen({ people, color, say }: { people: ExtrasPerson[]; color: Map<string, string>; say: Say }) {
  const me = people.find((p) => p.me);
  const [mine, setMine] = useState<KitchenItem[]>(me?.kitchen ?? []);
  const [v, setV] = useState("");
  const [, start] = useTransition();
  function commit(next: KitchenItem[], word: string) {
    const prev = mine;
    setMine(next);
    start(async () => {
      try {
        await saveKitchenAction(next);
        say(word);
      } catch {
        setMine(prev);
        say("Didn't save, try again");
      }
    });
  }
  const order = (a: KitchenItem, b: KitchenItem) => ["out", "low", "plenty"].indexOf(a.status) - ["out", "low", "plenty"].indexOf(b.status) || a.name.localeCompare(b.name);
  const others = people.filter((p) => !p.me && p.kitchen.length);
  return (
    <div className="fb-lists">
      {me && (
        <section className="fb-col" style={{ ["--c" as string]: color.get(me.id) }}>
          <h3 className="fb-ch">Your kitchen</h3>
          {mine.length === 0 && <p className="fb-empty">Add what you keep in the fridge and pantry.</p>}
          {[...mine].sort(order).map((it) => (
            <div key={it.id} className={`fb-task fb-k-${it.status}`}>
              <button type="button" className="fb-kbtn" onClick={() => commit(mine.map((x) => (x.id === it.id ? { ...x, status: NEXT[x.status] } : x)), WORD[NEXT[it.status]])} aria-label={`${it.name}: ${WORD[it.status]}. Tap to change.`}>
                <span className="fb-tt">{it.name}</span>
                <span className="fb-kst">{WORD[it.status]}</span>
              </button>
              <button type="button" className="fb-x" aria-label={`Remove ${it.name}`} onClick={() => commit(mine.filter((x) => x.id !== it.id), "Removed")}>
                ×
              </button>
            </div>
          ))}
          <form
            className="fb-add"
            onSubmit={(e) => {
              e.preventDefault();
              const name = v.trim();
              if (!name) return;
              commit([...mine, { id: crypto.randomUUID(), name: name.slice(0, 60), status: "plenty" }], "Added");
              setV("");
            }}
          >
            <span aria-hidden>+</span>
            <input value={v} onChange={(e) => setV(e.target.value)} placeholder="Add an item" aria-label="Add a kitchen item" enterKeyHint="done" />
          </form>
        </section>
      )}
      {others.map((p) => (
        <section key={p.id} className="fb-col" style={{ ["--c" as string]: color.get(p.id) }}>
          <h3 className="fb-ch">{p.name}&rsquo;s kitchen</h3>
          {[...p.kitchen].sort(order).map((it) => (
            <div key={it.id} className={`fb-task fb-k-${it.status}`}>
              <span className="fb-tt">{it.name}</span>
              <span className="fb-kst">{WORD[it.status]}</span>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

const photoUrl = (id: string) => `/api/family/photos/${id}`;

/** Everyone's photos, one after another, with the time over them. */
export function Slideshow({ photos, now, onClose }: { photos: FamilyPhoto[]; now: Date | null; onClose?: () => void }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (photos.length < 2) return;
    const t = setInterval(() => setI((n) => (n + 1) % photos.length), 9000);
    return () => clearInterval(t);
  }, [photos.length]);
  const cur = photos.length ? photos[i % photos.length] : null;
  return (
    <div className={`fb-show${onClose ? " full" : ""}`} onClick={onClose} role={onClose ? "button" : undefined} aria-label={onClose ? "Back to the board" : undefined}>
      {photos.map((p, n) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={p.id} src={p.src ?? photoUrl(p.id)} alt="" className={n === i % photos.length ? "on" : ""} loading={n === 0 ? "eager" : "lazy"} />
      ))}
      {!cur && <p className="fb-show-empty">Add photos below and they show here.</p>}
      {now && (
        <div className="fb-show-time">
          {now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
          <small>{now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</small>
        </div>
      )}
    </div>
  );
}

/** The Photos screen: the slideshow, and your own photos to add or take off. */
export function PhotosScreen({ people, now, say }: { people: ExtrasPerson[]; now: Date | null; say: Say }) {
  const router = useRouter();
  const me = people.find((p) => p.me);
  const all = people.flatMap((p) => p.photos);
  const [busy, setBusy] = useState(false);
  const [, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    let added = 0;
    for (const f of Array.from(files)) {
      const form = new FormData();
      form.set("file", f);
      const res = await fetch("/api/family/photos", { method: "POST", body: form }).then((r) => r.json()).catch(() => ({ ok: false, error: "Didn't upload, try again" }));
      if (res.ok) added++;
      else say(res.error ?? "Didn't upload, try again");
    }
    setBusy(false);
    if (input.current) input.current.value = "";
    if (added) {
      say(added === 1 ? "Photo added" : `${added} photos added`);
      router.refresh();
    }
  }
  return (
    <div className="fb-photos">
      <Slideshow photos={all} now={now} />
      {me && (
        <section className="fb-col">
          <h3 className="fb-ch">Your photos</h3>
          <p className="fb-empty">Only you and the people in your party see them. The board shows them after five quiet minutes.</p>
          <div className="fb-thumbs">
            {me.photos.map((p) => (
              <span key={p.id} className="fb-thumb">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.src ?? photoUrl(p.id)} alt={p.name} loading="lazy" />
                <button
                  type="button"
                  aria-label={`Remove ${p.name}`}
                  onClick={() =>
                    start(async () => {
                      try {
                        await removeFamilyPhotoAction(p.id);
                        say("Removed");
                        router.refresh();
                      } catch {
                        say("Didn't remove, try again");
                      }
                    })
                  }
                >
                  ×
                </button>
              </span>
            ))}
            <label className={`fb-thumb fb-addphoto${busy ? " busy" : ""}`}>
              <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => upload(e.target.files)} disabled={busy} />
              {busy ? "Adding…" : "+ Add photos"}
            </label>
          </div>
        </section>
      )}
    </div>
  );
}

export const EXTRAS_CSS = `
.fb-meals{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(150px,1fr);gap:10px;overflow-x:auto;padding-bottom:6px;scroll-snap-type:x mandatory}
.fb-meal{scroll-snap-align:start;display:flex;flex-direction:column;gap:6px;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:10px;min-height:180px}
.fb-meal.today{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}
.fb-mline{margin:0;display:flex;gap:8px;align-items:flex-start;font-size:14.5px;font-weight:700;padding:8px 10px;border-radius:11px;background:color-mix(in srgb,var(--c) 12%,#fff)}
.fb-mline .fb-dot{margin-top:5px}
.fb-mline small{display:block;font-size:11.5px;font-weight:600;color:var(--soft)}
.fb-minput{min-height:44px;border:1px dashed color-mix(in srgb,var(--c) 50%,var(--line));border-radius:11px;padding:0 10px;font-family:inherit;font-weight:700;font-size:14.5px;color:var(--ink);background:color-mix(in srgb,var(--c) 7%,#fff);outline:none}
.fb-minput:focus{border-style:solid;border-color:var(--c)}
.fb-kbtn{flex:1;min-width:0;display:flex;align-items:center;gap:8px;min-height:40px;border:0;background:none;font:inherit;color:inherit;text-align:left;cursor:pointer;padding:0}
.fb-kst{flex:none;font-size:12px;font-weight:800;padding:3px 9px;border-radius:999px;background:#e9f2e5;color:#3f6a33}
.fb-k-low .fb-kst{background:#fbefd9;color:#8a5a10}
.fb-k-out .fb-kst{background:#f9e1dc;color:#9a3a2a}
.fb-k-out .fb-tt{color:var(--soft)}
.fb-x{flex:none;width:36px;height:36px;border:0;background:none;color:#b9b2a4;font-size:20px;border-radius:9px;cursor:pointer}
.fb-x:hover{color:var(--ink)}
.fb-photos{display:flex;flex-direction:column;gap:14px}
.fb-show{position:relative;aspect-ratio:16/9;width:100%;margin:0 auto;max-height:min(56dvh,620px);border-radius:18px;overflow:hidden;background:#1f1e1b}
.fb-show.full{position:fixed;inset:0;max-height:none;aspect-ratio:auto;border-radius:0;z-index:60;cursor:pointer;animation:fbfade .6s ease}
.fb-show img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity 1.2s ease}
.fb-show img.on{opacity:1}
.fb-show-empty{position:absolute;inset:0;display:grid;place-items:center;margin:0;color:#ffffffb3;font-weight:700}
.fb-show-time{position:absolute;left:0;right:0;bottom:0;padding:40px clamp(16px,3vw,32px) clamp(14px,3vw,28px);background:linear-gradient(transparent,rgba(0,0,0,.5));color:#fff;font-size:clamp(28px,6vw,64px);font-weight:800;letter-spacing:-.02em}
.fb-show-time small{display:block;font-size:clamp(14px,2vw,22px);font-weight:600;opacity:.9;letter-spacing:0}
.fb-thumbs{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px}
.fb-thumb{position:relative;aspect-ratio:1;border-radius:12px;overflow:hidden;background:#eee}
.fb-thumb img{width:100%;height:100%;object-fit:cover}
.fb-thumb button{position:absolute;top:4px;right:4px;width:32px;height:32px;border:0;border-radius:50%;background:rgba(0,0,0,.55);color:#fff;font-size:18px;cursor:pointer}
.fb-addphoto{display:grid;place-items:center;border:1.5px dashed var(--line);background:var(--card);font-size:13.5px;font-weight:700;color:var(--soft);cursor:pointer;text-align:center;padding:6px}
.fb-addphoto.busy{cursor:progress}
@keyframes fbfade{from{opacity:0}to{opacity:1}}
`;
