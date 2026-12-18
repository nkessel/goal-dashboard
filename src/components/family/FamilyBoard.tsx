"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { completeTaskAction, reopenTaskAction } from "@/app/actions/quests";
import { setTaskPrivateAction, addQuestToSharedBoardAction } from "@/app/actions/social";
import { addFamilyTodoAction } from "@/app/actions/family";
import { FAMILY_SCREENS, shownScreens, useFamilyScreens, type FamilyScreenKey } from "@/lib/family-screens";
import type { FamilyMeals, FamilyPhoto, KitchenItem } from "@/lib/family-data";
import { EXTRAS_CSS, KitchenScreen, MealsScreen, PhotosScreen, Slideshow } from "./FamilyExtras";

export type FamilyItem = { id: string; title: string; owner: string; start: string | null; end: string | null; due: string | null; done: boolean; private: boolean };
export type FamilyPerson = { id: string; me: boolean; name: string; todos: FamilyItem[]; events: FamilyItem[]; meals: FamilyMeals; kitchen: KitchenItem[]; photos: FamilyPhoto[] };

/** After this long with no touch, a board with the Photos screen on shows the slideshow. */
const IDLE_MS = 5 * 60_000;
export type FamilyList = { id: string; title: string; owner: string; items: { id: string; title: string }[] };

/** A colour per person (owner, Dec 17: "I like colors for people"), in party order, you first. */
const COLORS = ["#6f9a63", "#d0825a", "#7c84c9", "#c9a23e", "#4f9fa3", "#c46f8c", "#8d7bb8"];

/** Where you were on the board (screen and whose tasks), kept per device. */
const VIEW_KEY = "family-view";
const REFRESH_MS = 60_000;

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(":00", "");

/**
 * The family board: a clean, bright task manager with no coins, XP or character.
 * Everyone keeps their own quests and sees each other's shared ones; you tick off,
 * add and make private only your own. Screens and their order come from Settings › Family board.
 */
export function FamilyBoard({ people, lists }: { people: FamilyPerson[]; lists: FamilyList[] }) {
  const router = useRouter();
  const [, start] = useTransition();
  const screens = useFamilyScreens();
  const shown = shownScreens(screens);
  const [picked, setPicked] = useState<FamilyScreenKey | null>(null);
  const screen = picked && shown.includes(picked) ? picked : shown[0] ?? "calendar";
  const [dir, setDir] = useState(0);
  const [whoRaw, setWho] = useState<string | null>(null);
  const who = whoRaw && people.some((p) => p.id === whoRaw) ? whoRaw : null;
  const [now, setNow] = useState<Date | null>(null);
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [priv, setPriv] = useState<Record<string, boolean>>({});
  const [pending, setPending] = useState<FamilyItem[]>([]);
  const [pendingList, setPendingList] = useState<Record<string, { id: string; title: string }[]>>({});
  const [toast, setToast] = useState({ text: "", on: false, n: 0 });
  const say = useCallback((text: string) => setToast({ text, on: true, n: Date.now() }), []);
  const setSaved = say;

  function remember(view: { screen?: FamilyScreenKey; who?: string | null }) {
    try {
      const old = JSON.parse(localStorage.getItem(VIEW_KEY) || "{}");
      localStorage.setItem(VIEW_KEY, JSON.stringify({ ...old, ...view }));
    } catch {}
  }
  function pickScreen(k: FamilyScreenKey, el?: HTMLElement) {
    setDir(Math.sign(shown.indexOf(k) - shown.indexOf(screen)));
    setPicked(k);
    remember({ screen: k });
    el?.scrollIntoView({ inline: "nearest", block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  function pickWho(id: string | null) {
    setDir(0);
    setWho(id);
    remember({ who: id });
  }

  useEffect(() => {
    const first = setTimeout(() => {
      setNow(new Date());
      try {
        const v = JSON.parse(localStorage.getItem(VIEW_KEY) || "{}");
        if (typeof v.screen === "string") setPicked(v.screen as FamilyScreenKey);
        if (typeof v.who === "string") setWho(v.who);
      } catch {}
    }, 0);
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  const allPhotos = useMemo(() => people.flatMap((p) => p.photos), [people]);
  const photosOn = shown.includes("photos") && allPhotos.length > 0;
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (!photosOn) return;
    let t = setTimeout(() => setIdle(true), IDLE_MS);
    const wake = () => {
      clearTimeout(t);
      t = setTimeout(() => setIdle(true), IDLE_MS);
    };
    const evs = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    evs.forEach((e) => window.addEventListener(e, wake, { passive: true }));
    return () => {
      clearTimeout(t);
      evs.forEach((e) => window.removeEventListener(e, wake));
    };
  }, [photosOn]);
  useEffect(() => {
    if (!toast.n) return;
    // Keep the words while the note fades, so it never shrinks to an empty pill.
    const t = setTimeout(() => setToast((x) => ({ ...x, on: false })), 1800);
    return () => clearTimeout(t);
  }, [toast.n]);
  // Stay current: what someone adds on their phone reaches the wall screen within a minute.
  useEffect(() => {
    const go = () => {
      if (!document.hidden) router.refresh();
    };
    const t = setInterval(go, REFRESH_MS);
    document.addEventListener("visibilitychange", go);
    window.addEventListener("focus", go);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", go);
      window.removeEventListener("focus", go);
    };
  }, [router]);

  const color = useMemo(() => new Map(people.map((p, i) => [p.id, COLORS[i % COLORS.length]])), [people]);
  const nameOf = useMemo(() => new Map(people.map((p) => [p.id, p.name])), [people]);
  const shownPeople = who ? people.filter((p) => p.id === who) : people;
  const meId = people.find((p) => p.me)?.id ?? "";
  const todosOf = (p: FamilyPerson) => (p.me ? [...p.todos, ...pending.filter((x) => !p.todos.some((t) => t.id === x.id))] : p.todos);
  const today = now ?? new Date();
  const days = Array.from({ length: 7 }, (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + i));
  const events = shownPeople.flatMap((p) => p.events).sort((a, b) => (a.start! < b.start! ? -1 : 1));
  const onDay = (d: Date) => events.filter((e) => e.start && dayKey(new Date(e.start)) === dayKey(d));
  const todoDay = (t: FamilyItem) => {
    const s = t.start ?? t.due;
    const d = s ? new Date(s) : today;
    return d < days[0] ? days[0] : d;
  };

  const isDone = (t: FamilyItem) => done[t.id] ?? t.done;
  const isPriv = (t: FamilyItem) => priv[t.id] ?? t.private;
  function tick(t: FamilyItem) {
    const next = !isDone(t);
    setDone((m) => ({ ...m, [t.id]: next }));
    start(async () => {
      try {
        if (next) {
          const f = new FormData();
          f.set("taskId", t.id);
          await completeTaskAction(f);
        } else await reopenTaskAction(t.id);
        setSaved(next ? "Done" : "Back on the list");
      } catch {
        setDone((m) => ({ ...m, [t.id]: !next }));
        setSaved("Didn't save, try again");
      }
    });
  }
  function togglePrivate(t: FamilyItem) {
    const next = !isPriv(t);
    setPriv((m) => ({ ...m, [t.id]: next }));
    start(async () => {
      try {
        await setTaskPrivateAction(t.id, next);
        setSaved(next ? "Only you can see it" : "Shared with your family");
      } catch {
        setPriv((m) => ({ ...m, [t.id]: !next }));
        setSaved("Didn't save, try again");
      }
    });
  }
  /** A new to-do shows at once and is due today, so the board keeps showing it after the server answers. */
  function add(title: string) {
    const d = new Date();
    const due = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59).toISOString();
    const tmp: FamilyItem = { id: `tmp-${crypto.randomUUID()}`, title, owner: meId, start: null, end: null, due, done: false, private: false };
    setPending((p) => [...p, tmp]);
    start(async () => {
      try {
        const id = await addFamilyTodoAction(title, due);
        setPending((p) => p.map((x) => (x.id === tmp.id ? { ...x, id } : x)));
        setSaved("Added");
        router.refresh();
      } catch {
        setPending((p) => p.filter((x) => x.id !== tmp.id));
        setSaved("Didn't add, try again");
      }
    });
  }
  function addToList(listId: string, title: string) {
    const tmp = { id: `tmp-${crypto.randomUUID()}`, title };
    setPendingList((m) => ({ ...m, [listId]: [...(m[listId] ?? []), tmp] }));
    start(async () => {
      try {
        await addQuestToSharedBoardAction(listId, title);
        setSaved("Added");
        router.refresh();
      } catch {
        setPendingList((m) => ({ ...m, [listId]: (m[listId] ?? []).filter((x) => x.id !== tmp.id) }));
        setSaved("Didn't add, try again");
      }
    });
  }

  const todo = (t: FamilyItem, mine: boolean, showWho?: boolean) => {
    const c = color.get(t.owner)!;
    const d = isDone(t);
    const when = t.start ? timeOf(t.start) : null;
    const fresh = pending.some((x) => x.id === t.id);
    const saving = t.id.startsWith("tmp-");
    return (
      <div key={t.id} className={`fb-task${d ? " done" : ""}${fresh ? " new" : ""}`} style={{ ["--c" as string]: c }}>
        {mine && !saving ? (
          <button type="button" className="fb-ck" role="checkbox" aria-checked={d} aria-label={d ? `Mark ${t.title} not done` : `Mark ${t.title} done`} onClick={() => tick(t)}>
            <Tick />
          </button>
        ) : (
          <span className="fb-ck" aria-hidden>
            <Tick />
          </span>
        )}
        <span className="fb-tt">{t.title}</span>
        {when && <span className="fb-tm">{when}</span>}
        {showWho && (
          <span className="fb-who" title={nameOf.get(t.owner)}>
            {nameOf.get(t.owner)?.[0]}
          </span>
        )}
        {mine && !saving && (
          <button type="button" className={`fb-lock${isPriv(t) ? " on" : ""}`} aria-pressed={isPriv(t)} aria-label={isPriv(t) ? "Private: tap to share with your family" : "Shared: tap to make it private"} onClick={() => togglePrivate(t)}>
            <Lock closed={isPriv(t)} />
          </button>
        )}
      </div>
    );
  };

  const column = (p: FamilyPerson) => (
    <section key={p.id} className="fb-col" style={{ ["--c" as string]: color.get(p.id) }}>
      <h3 className="fb-ch">
        <span className="fb-av">{p.name[0]}</span>
        {p.me ? "You" : p.name}
      </h3>
      {todosOf(p).length === 0 && <p className="fb-empty">Nothing on the list.</p>}
      {todosOf(p).map((t) => todo(t, p.me))}
      {p.me && <AddRow placeholder="Add a to-do" onAdd={add} />}
    </section>
  );

  const event = (e: FamilyItem) => (
    <span key={e.id} className="fb-ev" style={{ ["--c" as string]: color.get(e.owner) }}>
      <i>{e.start ? timeOf(e.start) : ""}</i>
      {e.title}
    </span>
  );

  const label = (k: FamilyScreenKey) => FAMILY_SCREENS.find((s) => s.key === k)!.label;

  return (
    <div className="fb" data-theme="calm">
      <style>{CSS + EXTRAS_CSS}</style>
      <header className="fb-head">
        <div>
          <small>{now ? now.toLocaleDateString([], { weekday: "long" }) : "\u00a0"}</small>
          <h1>{now ? now.toLocaleDateString([], { month: "long", day: "numeric" }) : "\u00a0"}</h1>
        </div>
        <div className="fb-right">
          {now && <span className="fb-clock">{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>}
          <Link href="/settings?open=family-board" className="fb-gear" aria-label="Family board settings">
            <Gear />
          </Link>
        </div>
      </header>

      {!now && (
        <div className="fb-skel" aria-hidden>
          <i />
          <i className="big" />
        </div>
      )}
      {now && shown.length > 1 && (
        <nav className="fb-tabs" aria-label="Screens">
          {shown.map((k) => (
            <button key={k} type="button" aria-pressed={screen === k} onClick={(e) => pickScreen(k, e.currentTarget)}>
              {label(k)}
            </button>
          ))}
        </nav>
      )}

      {now && people.length > 1 && !["lists", "meals", "photos"].includes(screen) && (
        <div className="fb-people" role="group" aria-label="Whose tasks">
          <button type="button" aria-pressed={!who} onClick={() => pickWho(null)}>
            Everyone
          </button>
          {people.map((p) => (
            <button key={p.id} type="button" aria-pressed={who === p.id} onClick={() => pickWho(who === p.id ? null : p.id)}>
              <span className="fb-dot" style={{ ["--c" as string]: color.get(p.id) }} />
              {p.me ? "Me" : p.name}
            </button>
          ))}
        </div>
      )}

      {now && (
      <main key={`${screen}-${who ?? "all"}`} className="fb-main fb-screen" style={{ ["--dir" as string]: dir }}>
        {screen === "calendar" && (
          <div className="fb-cal">
            <aside className="fb-week" aria-label="This week">
              {days.map((d, i) => (
                <div key={i} className={`fb-day${i === 0 ? " today" : ""}`}>
                  <span className="fb-dn">
                    {d.toLocaleDateString([], { weekday: "short" })}
                    <b>{d.getDate()}</b>
                  </span>
                  <span className="fb-evs">
                    {onDay(d).map((e) => event(e))}
                    {onDay(d).length === 0 && <span className="fb-free">Free</span>}
                  </span>
                </div>
              ))}
            </aside>
            <div className="fb-cols">
              {shownPeople.map((p) => column(p))}
            </div>
          </div>
        )}

        {screen === "byday" && (
          <div className="fb-days">
            {days.map((d, i) => {
              const todos = shownPeople.flatMap((p) => todosOf(p).map((t) => ({ t, me: p.me }))).filter(({ t }) => dayKey(todoDay(t)) === dayKey(d));
              return (
                <section key={i} className={`fb-dcol${i === 0 ? " today" : ""}`}>
                  <h3 className="fb-dh">
                    <small>{i === 0 ? "Today" : d.toLocaleDateString([], { weekday: "short" })}</small>
                    {d.getDate()}
                  </h3>
                  {onDay(d).map((e) => event(e))}
                  {todos.map(({ t, me }) => todo(t, me, true))}
                  {onDay(d).length + todos.length === 0 && <p className="fb-empty">Nothing yet.</p>}
                </section>
              );
            })}
          </div>
        )}

        {screen === "week" && (
          <div className="fb-wk">
            {days.map((d, i) => (
              <section key={i} className={`fb-wd${i === 0 ? " today" : ""}`}>
                <h3 className="fb-dh">
                  <small>{d.toLocaleDateString([], { weekday: "short" })}</small>
                  {d.getDate()}
                </h3>
                {onDay(d).map((e) => event(e))}
              </section>
            ))}
          </div>
        )}

        {screen === "lists" && (
          <div className="fb-lists">
            {lists.length === 0 && (
              <p className="fb-empty">
                No shared lists yet. Share a board with your family from its settings and it shows here, for everyone to add to.
              </p>
            )}
            {lists.map((l) => (
              <section key={l.id} className="fb-col" style={{ ["--c" as string]: color.get(l.owner) ?? COLORS[0] }}>
                <h3 className="fb-ch">{l.title}</h3>
                {[...l.items, ...(pendingList[l.id] ?? []).filter((x) => !l.items.some((it) => it.title === x.title))].map((it) => (
                  <div key={it.id} className={`fb-task${it.id.startsWith("tmp-") ? " new" : ""}`}>
                    <span className="fb-dot" />
                    <span className="fb-tt">{it.title}</span>
                  </div>
                ))}
                <AddRow placeholder="Add to the list" onAdd={(title) => addToList(l.id, title)} />
              </section>
            ))}
          </div>
        )}

        {screen === "meals" && <MealsScreen people={people} days={days} color={color} say={setSaved} />}
        {screen === "kitchen" && <KitchenScreen people={shownPeople} color={color} say={setSaved} />}
        {screen === "photos" && <PhotosScreen people={people} now={now} say={setSaved} />}

        {people.length === 1 && (
          <p className="fb-note">
            To see Tiffany&rsquo;s and your parents&rsquo; tasks here, invite them from the <Link href="/feed">Guild Hall</Link>. Each person keeps their own tasks and sees everyone&rsquo;s shared ones.
          </p>
        )}
      </main>
      )}
      {idle && photosOn && <Slideshow photos={allPhotos} now={now} onClose={() => setIdle(false)} />}
      <span className={`fb-saved${toast.on ? " on" : ""}`} role="status" aria-live="polite">
        {toast.text}
      </span>
    </div>
  );
}

function AddRow({ placeholder, onAdd }: { placeholder: string; onAdd: (title: string) => void }) {
  const [v, setV] = useState("");
  return (
    <form
      className="fb-add"
      onSubmit={(e) => {
        e.preventDefault();
        const t = v.trim();
        if (!t) return;
        onAdd(t);
        setV("");
      }}
    >
      <span aria-hidden>+</span>
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} aria-label={placeholder} enterKeyHint="done" />
    </form>
  );
}

const Tick = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);
/** The shackle lifts open or drops shut, so the switch between shared and private is felt, not just seen. */
const Lock = ({ closed }: { closed: boolean }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden data-closed={closed || undefined}>
    <rect x="5" y="11" width="14" height="9" rx="2" />
    <path className="fb-shackle" d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
);
const Gear = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </svg>
);

const CSS = `
.fb{--ease-in:cubic-bezier(.2,.8,.2,1);--ease-out:cubic-bezier(.4,0,1,1);--settle:cubic-bezier(.34,1.3,.64,1);--bg:#fbfaf7;--card:#fff;--ink:#2c2b27;--soft:#807a6d;--line:#ebe6dc;min-height:100dvh;background:var(--bg);color:var(--ink);font-family:var(--font-manrope),system-ui,sans-serif;padding:max(16px,env(safe-area-inset-top)) clamp(14px,3vw,32px) 40px;display:flex;flex-direction:column;gap:14px}
.fb-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px}
.fb-head small{display:block;font-size:14px;font-weight:600;color:var(--soft)}
.fb-head h1{margin:0;font-size:clamp(26px,4vw,40px);font-weight:800;letter-spacing:-.02em}
.fb-right{display:flex;align-items:center;gap:10px}
.fb-clock{font-size:clamp(20px,3vw,32px);font-weight:800;font-variant-numeric:tabular-nums}
.fb-gear{display:grid;place-items:center;width:44px;height:44px;border-radius:12px;color:var(--soft)}
.fb-gear:hover{background:#0000000a;color:var(--ink)}
.fb-gear svg{width:22px;height:22px}
.fb-tabs,.fb-people{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:0 -2px;padding:2px}
.fb-tabs button,.fb-people button{flex:none;min-height:40px;padding:0 14px;border-radius:999px;border:1px solid var(--line);background:var(--card);font-family:inherit;font-weight:700;font-size:14px;line-height:1;color:var(--ink);display:inline-flex;align-items:center;gap:7px;transition:background .2s,color .2s,border-color .2s,box-shadow .2s}
.fb-tabs button[aria-pressed=true]{background:var(--ink);border-color:var(--ink);color:#fff}
.fb-people button[aria-pressed=true]{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}
.fb-dot{width:10px;height:10px;border-radius:50%;background:var(--c,#bbb);flex:none}
.fb-main{display:flex;flex-direction:column;gap:14px}
.fb-cal{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
@media(min-width:900px){.fb-cal{grid-template-columns:minmax(220px,300px) minmax(0,1fr);align-items:start}}
.fb-week{display:flex;flex-direction:column;gap:6px;order:2}
@media(min-width:900px){.fb-week{order:0}}
.fb-day{display:flex;gap:10px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:10px 12px}
.fb-day.today{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}
.fb-dn{width:38px;flex:none;font-size:12px;font-weight:700;color:var(--soft);text-transform:uppercase;display:flex;flex-direction:column}
.fb-dn b{font-size:20px;color:var(--ink);line-height:1.1}
.fb-evs{display:flex;flex-direction:column;gap:5px;min-width:0;flex:1}
.fb-ev{display:block;font-size:13.5px;font-weight:700;padding:6px 9px;border-radius:9px;background:color-mix(in srgb,var(--c) 16%,#fff);border-left:3px solid var(--c);overflow:hidden;text-overflow:ellipsis}
.fb-ev i{display:block;font-style:normal;font-size:11.5px;font-weight:600;color:var(--soft)}
.fb-free{font-size:13px;color:var(--soft);align-self:center}
.fb-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
.fb-col{display:flex;flex-direction:column;gap:6px;background:color-mix(in srgb,var(--c) 9%,var(--card));border:1px solid color-mix(in srgb,var(--c) 30%,var(--line));border-radius:16px;padding:12px}
.fb-ch{margin:0 0 4px;display:flex;align-items:center;gap:8px;font-size:16px;font-weight:800}
.fb-av{display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:var(--c);color:#fff;font-size:13px;font-weight:800}
.fb-task{display:flex;align-items:center;gap:9px;min-height:44px;background:var(--card);border:1px solid var(--line);border-radius:11px;padding:4px 6px 4px 10px;font-size:14.5px;font-weight:600}
.fb-tt{text-decoration:line-through;text-decoration-color:transparent;transition:color .24s,text-decoration-color .24s}
.fb-task.done .fb-tt{text-decoration-color:currentColor;color:var(--soft)}
.fb-ck{flex:none;display:grid;place-items:center;width:24px;height:24px;border-radius:50%;border:2px solid var(--c,var(--soft));background:none;padding:0;color:#fff;transition:background .2s,transform .15s}
button.fb-ck{cursor:pointer}
button.fb-ck:active{transform:scale(.9)}
.fb-task.done .fb-ck{background:var(--c,var(--soft))}
.fb-ck svg{width:14px;height:14px;opacity:0;transform:scale(.5);transition:opacity .16s var(--ease-out),transform .16s var(--ease-out)}
.fb-task.done .fb-ck svg{opacity:1;transform:none;transition:opacity .18s ease-out,transform .28s var(--settle)}
.fb-ck,.fb-lock{position:relative}
button.fb-ck::before{content:"";position:absolute;inset:-10px}
.fb-lock::before{content:"";position:absolute;inset:-4px}
.fb-days .fb-lock::before,.fb-wk .fb-lock::before{inset:-4px -9px}
.fb-shackle{transform-box:view-box;transform-origin:8px 11px;transform:translateY(-1.5px) rotate(-24deg);transition:transform .22s var(--settle)}
[data-closed] .fb-shackle{transform:none}
.fb-tt{flex:1;min-width:0;overflow-wrap:break-word;hyphens:auto}
.fb-tm{flex:none;font-size:12.5px;font-weight:700;color:var(--soft)}
.fb-who{flex:none;display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:var(--c);color:#fff;font-size:11px;font-weight:800}
.fb-lock{flex:none;display:grid;place-items:center;width:36px;height:36px;border:0;border-radius:9px;background:none;color:#c9c3b6;cursor:pointer}
.fb-lock.on{color:var(--ink)}
.fb-lock{transition:color .2s}
.fb-lock svg{width:17px;height:17px}
.fb-days .fb-lock,.fb-wk .fb-lock{width:26px;margin-right:-4px}
.fb-add{display:flex;align-items:center;gap:8px;min-height:44px;border:1px dashed color-mix(in srgb,var(--c,#999) 45%,var(--line));border-radius:11px;padding:0 10px;color:var(--soft)}
.fb-add span{font-size:20px;font-weight:600}
.fb-add input{flex:1;min-width:0;border:0;background:none;font-family:inherit;font-weight:600;font-size:14.5px;color:var(--ink);outline:none;padding:10px 0}
.fb-empty,.fb-note{margin:0;font-size:13.5px;color:var(--soft)}
.fb-note a{color:var(--ink);font-weight:700}
.fb-days,.fb-wk{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(240px,1fr);gap:10px;overflow-x:auto;padding-bottom:6px;scroll-snap-type:x mandatory}
.fb-wk{grid-auto-columns:minmax(150px,1fr)}
.fb-dcol,.fb-wd{scroll-snap-align:start;display:flex;flex-direction:column;gap:6px;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:10px;min-height:220px}
.fb-dcol.today,.fb-wd.today{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}
.fb-dh{margin:0 0 4px;font-size:22px;font-weight:800;display:flex;flex-direction:column;line-height:1.05}
.fb-dh small{font-size:12px;font-weight:700;color:var(--soft);text-transform:uppercase}
.fb-lists{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;align-items:start}
.fb-saved{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translate(-50%,12px);opacity:0;background:var(--ink);color:#fff;font-size:13.5px;font-weight:700;padding:9px 14px;border-radius:999px;transition:opacity .2s var(--ease-out),transform .2s var(--ease-out);pointer-events:none}
.fb-saved.on{opacity:1;transform:translate(-50%,0);transition:opacity .24s var(--ease-in),transform .28s var(--settle)}
/* Motion (owner, Dec 18: "lightweight animations that make it really beautiful and fun to use"): screens slide in from the side you went, filters fade, new items drop in and settle. */
@keyframes fb-in{from{opacity:0;transform:translateX(calc(var(--dir,0)*14px))}}
@keyframes fb-drop{from{opacity:0;transform:translateY(-10px)}}
.fb-screen{animation:fb-in .26s var(--settle) both}
.fb-task.new{animation:fb-drop .28s var(--settle) both}
.fb-skel{display:flex;flex-direction:column;gap:14px}
.fb-skel i{display:block;height:44px;border-radius:999px;background:#0000000a}
.fb-skel i.big{height:320px;border-radius:16px}
@media(prefers-reduced-motion:reduce){.fb,.fb *{transition-duration:.01ms!important;animation-duration:.01ms!important}}
`;
