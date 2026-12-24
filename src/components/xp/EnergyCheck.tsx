"use client";

import { FaceRating } from "@/components/ui/FaceRating";

import { saveNightToo } from "./save-night";
import { snapTo, useSliderStep } from "@/lib/use-slider-step";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore, useTransition, useRef } from "react";
import { createPortal } from "react-dom";
import { splitEvents, splitOn } from "@/lib/event-split";
import { TrackedEvents } from "@/components/insights/TrackedEvents";
import { saveOrQueue } from "@/lib/offline";
import { addCheckNoteAction, addJournalEntryAction, addToTopOfTodayAction, deleteCheckNoteAction, updateCheckNoteAction, createQuestAction, listTakeoffQuestsAction, saveNightAction, setCheckMetricsAction, wheelOfTimeAction } from "@/app/actions";
import { EMPTY_NIGHT, NightFields, nightIsEmpty, type NightDraft, MoonIcon, SunIcon, TimeToken } from "./NightFields";
import { SleepFeel, sleepTone } from "./SleepFeel";
import { DateField } from "@/components/ui/DateField";
import { shiftDay } from "@/lib/wheel-of-time";
import { DRAFT_COOKIE, draftCookieValue, type CheckInInit } from "@/lib/checkin-init";
import { BoltIcon, CloseIcon } from "@/components/ui/Icons";
import { QuestMonogram } from "@/components/tasks/QuestMonogram";
import { useEscape } from "@/lib/use-escape";
import { eveningDayKey } from "@/components/evening/evening-clock";
import { Fold, useClosing } from "@/components/ui/Fold";

type Takeoff = Awaited<ReturnType<typeof listTakeoffQuestsAction>>[number];

const LOW = 3.5;
/** From 7pm the Power-ups button no longer offers itself. */
const QUIET_FROM_HOUR = 19;

const hiddenKey = () => `powerups-hidden:${eveningDayKey()}`;
const subscribeMinute = (cb: () => void) => {
  const t = setInterval(cb, 30_000);
  window.addEventListener("storage", cb);
  return () => {
    clearInterval(t);
    window.removeEventListener("storage", cb);
  };
};
/** Whether the Power-ups button may show itself right now (client only). */
function readMayOffer(): boolean {
  const h = new Date().getHours();
  // Quiet in the evening (7pm until the day turns over at 5:30am).
  if (h >= QUIET_FROM_HOUR || h < 5 || (h === 5 && new Date().getMinutes() < 30)) return false;
  try {
    return window.localStorage.getItem(hiddenKey()) !== "1";
  } catch {
    return true;
  }
}

/** "01:15" → "1:15 AM". */
function hm12(t: string) {
  const [h, m] = t.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return t;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

function clock(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/** Ideas offered when adding something else to track. */
const METRIC_IDEAS = ["Mood", "Focus", "Calm", "Motivation", "Sleep", "Pain"];
const MAX_METRICS = 6;
const EXPANDED_KEY = "checkin-expanded";

/** After 5pm the check-in also asks, optionally, how the day was (1–10). */
const DAY_METRIC = "My day";
const noopSub = () => () => {};
const afterFive = () => new Date().getHours() >= 17;

const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

/**
 * Check-in under the boss line: energy 1–10 in tenths. The caret before
 * Energy opens the other things being tracked (mood, focus, anything): a
 * list of sliders, then a row of [Edit metrics] · Add new check-in metric ·
 * Submit check-in. Closed, Save stores energy alone. After saving, the caret
 * shows (or hides) what was saved. At 3.5 or below, a Power-ups link offers
 * light quests to drop straight onto the top of Today's Quests.
 */
export function EnergyCheck({
  today,
  todayAt = null,
  metrics: initialMetrics = [],
  metricsToday = {},
  full = false,
  notesToday = [],
  onSaved,
  noSleep = false,
  sleepLink = true,
  addNights = false,
  simple = false,
  submit,
  init,
  sleepButton = false,
}: {
  /** Insights (owner, Dec 6 CK-4): all of last night folds behind one "Sleep check-in" button. */
  sleepButton?: boolean;
  /** What the server already knows (draft cookie, last night still to log), so the first paint is final. */
  init?: CheckInInit;
  /** Hands the screen around it a way to save what's entered (e.g. the welcome screen's Complete check-in); the save runs `after` once saved, or straight away if nothing was entered. */
  submit?: (save: (after: () => void) => void) => void;
  /** The welcome screen's check-in: no Edit check-in, and no caret when it opens in full. */
  simple?: boolean;
  /** A link to the sleep and wake log in Insights, for other nights. */
  sleepLink?: boolean;
  /** Instead of the link, a button that adds rows for other nights' sleep and wake times right here. */
  addNights?: boolean;
  /** Leave out last night's sleep times. */
  noSleep?: boolean;
  /** Called once a check-in is saved (the welcome-back popup closes then). */
  onSaved?: () => void;
  /** Today's write-in events and #tags. */
  notesToday?: { id: string; body: string; at?: string }[];
  /** The Insights screen's full check-in: every metric shown, no link back to Insights. */
  full?: boolean;
  /** Today's latest check-in, if any. */
  today: number | null;
  /** When it was saved (ISO). */
  todayAt?: string | null;
  /** Other things tracked, in order. */
  metrics?: string[];
  /** Today's latest reading of each. */
  metricsToday?: Record<string, number>;
}) {
  const initDraft = init?.draft ?? null;
  const [value, setRawValue] = useState(initDraft?.energy ?? today ?? 5.5);
  // A new check-in starts with nothing set: Energy sits faded like the others until moved.
  const [energySet, setEnergySet] = useState(initDraft?.energy != null);
  const setValue = (n: number) => {
    setRawValue(n);
    setEnergySet(true);
  };
  const sliderStep = useSliderStep();
  const [saved, setSaved] = useState<number | null>(today);
  const [savedAt, setSavedAt] = useState<string | null>(todayAt);
  const [metrics, setMetrics] = useState<string[]>(initialMetrics);
  const evening = useSyncExternalStore(noopSub, afterFive, () => false);
  // The metrics shown and saved here: yours, plus "My day" in the evening.
  const rows = evening && !metrics.some((m) => m.toLowerCase() === DAY_METRIC.toLowerCase()) ? [...metrics, DAY_METRIC] : metrics;
  // A new check-in starts blank: only metrics moved this time are saved and shown.
  const [vals, setVals] = useState<Record<string, number>>(initDraft?.vals ?? {});
  const [savedVals, setSavedVals] = useState<Record<string, number>>(metricsToday);
  const [expanded, setExpanded] = useState(full);
  // Other nights' sleep and wake, added a row at a time (keyed by the morning after).
  const [otherNights, setOtherNights] = useState<{ id: number; day: string; bed: string; wake: string }[]>([]);
  const setNight2 = (i: number, patch: Partial<{ day: string; bed: string; wake: string }>) => setOtherNights((o) => o.map((n, j) => (j === i ? { ...n, ...patch } : n)));
  const [notes, setNotes] = useState(notesToday);
  // Events and #tags written since the screen opened — the only ones the open bar shows.
  const [sessionIds, setSessionIds] = useState<Set<string>>(new Set());
  const [peek, setPeek] = useState(false);
  const [noting, setNoting] = useState(false);
  const [journaling, setJournaling] = useState(false);
  const [journalText, setJournalText] = useState(initDraft?.journal ?? "");
  // How you feel, on the journal too (owner, Nov 18: "a smiley emotion picker for the journal here too").
  const [journalFace, setJournalFace] = useState<number | null>(initDraft?.face ?? null);
  const [journalSaved, setJournalSaved] = useState(false);
  const [supping, setSupping] = useState(false);
  const [supp, setSupp] = useState({ name: "", dose: "", time: "" });
  const [suppSaved, setSuppSaved] = useState<string | null>(null);
  const [recentSupps, setRecentSupps] = useState<{ name: string; dose: string }[]>([]);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- browser storage is only readable after hydration
      setRecentSupps(JSON.parse(window.localStorage.getItem("recent-supplements") || "[]"));
    } catch {
      /* storage unavailable */
    }
  }, []);
  const rememberSupp = (name: string, dose: string) => {
    const next = [{ name, dose }, ...recentSupps.filter((r) => !(r.name.toLowerCase() === name.toLowerCase() && r.dose === dose))].slice(0, 8);
    setRecentSupps(next);
    try {
      window.localStorage.setItem("recent-supplements", JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
  };
  const [noteText, setNoteText] = useState("");
  // How the event felt, on five faces (owner, Nov 13); shown on the Insights chart.
  const [noteFace, setNoteFace] = useState<number | null>(null);
  // #tags typed in the box become pills as soon as a space follows them.
  const [pendingTags, setPendingTags] = useState<string[]>([]);
  function typeNote(v: string) {
    const m = v.match(/(^|\s)#([\p{L}\p{N}_-]{1,24})\s$/u);
    if (m) {
      const tag = m[2].toLowerCase();
      setPendingTags((t) => (t.includes(tag) ? t : [...t, tag]));
      setNoteText(v.slice(0, v.length - m[0].length + m[1].length));
      return;
    }
    setNoteText(v);
  }
  function saveNote(body: string, tone: number | null = null) {
    const temp = { id: `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, body };
    setNotes((n) => [...n, temp]);
    setSessionIds((s) => new Set(s).add(temp.id));
    addCheckNoteAction(body, null, false, tone)
      .then((saved) => {
        setSessionIds((s) => new Set(s).add(saved.id));
        setNotes((n) => n.map((x) => (x.id === temp.id ? { id: saved.id, body: saved.body } : x)));
      })
      .catch((e) => {
        setNotes((n) => n.filter((x) => x.id !== temp.id));
        setError(e instanceof Error ? e.message : "Couldn't save that.");
      });
  }
  /** Each tag is its own pill; any words are their own event. */
  function addNote() {
    let text = noteText.trim();
    const tags = [...pendingTags];
    // A last "#tag" without a trailing space still counts as a tag.
    text = text.replace(/(^|\s)#([\p{L}\p{N}_-]{1,24})(?=\s|$)/gu, (_, sp: string, t: string) => {
      if (!tags.includes(t.toLowerCase())) tags.push(t.toLowerCase());
      return sp;
    }).replace(/\s+/g, " ").trim();
    if (!text && !tags.length) return setNoting(false);
    // "a, b; c" is three events (Insights › Events can keep it as one).
    for (const w of splitEvents(text, splitOn())) saveNote(w, noteFace);
    setNoteFace(null);
    for (const t of tags) if (!notes.some((n) => n.body.toLowerCase() === `#${t}`)) saveNote(`#${t}`);
    setNoteText("");
    setPendingTags([]);
    setNoting(false);
  }
  function dropNote(id: string) {
    setNotes((n) => n.filter((x) => x.id !== id));
    if (!id.startsWith("temp-")) void deleteCheckNoteAction(id).catch(() => {});
  }
  // A pressed event opens in place: change its words, or delete it (owner, Nov 9: "no need to show delete button by default").
  const [editingNote, setEditingNote] = useState<string | null>(null);
  function renameNote(id: string, text: string) {
    const t = text.trim();
    setEditingNote(null);
    if (!t) return;
    setNotes((n) => n.map((x) => (x.id === id ? { ...x, body: t } : x)));
    if (!id.startsWith("temp-")) void updateCheckNoteAction(id, { text: t }).catch(() => {});
  }
  const [adding, setAdding] = useState(false);
  const [editingList, setEditingList] = useState(false);
  // Arrived from "Edit check-in" on Today: open the editing straight away.
  useEffect(() => {
    if (!full) return;
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the URL is only readable after hydration
      if (new URLSearchParams(window.location.search).get("edit") === "checkin") setEditingList(true);
    } catch {
      /* no URL */
    }
  }, [full]);
  const [newMetric, setNewMetric] = useState("");
  const mayOffer = useSyncExternalStore(subscribeMinute, readMayOffer, () => false);
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  const [editing, setEditing] = useState(saved === null);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startSaving] = useTransition();
  // The Wheel of Time: the day's first check-in also asks about last night.
  const initBase = init?.wheel ? { ...EMPTY_NIGHT, effort: init.wheel.pressed.effort, hindrances: init.wheel.pressed.hindrances } : EMPTY_NIGHT;
  const [wheel, setWheel] = useState<{ effort: string[]; hindrances: string[] } | null>(init?.wheel ? { effort: init.wheel.effort, hindrances: init.wheel.hindrances } : null);
  const [night, setNight] = useState<NightDraft>(initBase);
  // What the stone wheel already logged for last night; only changes to it count as input.
  const [nightBase, setNightBase] = useState(JSON.stringify(initBase));
  useEffect(() => {
    if (today !== null || init) return;
    let live = true;
    wheelOfTimeAction()
      .then((w) => {
        if (!live || w.loggedToday) return;
        setWheel({ effort: w.effort, hindrances: w.hindrances });
        const base = { ...EMPTY_NIGHT, effort: w.pressed.effort, hindrances: w.pressed.hindrances };
        setNightBase(JSON.stringify(base));
        setNight((n) => (nightIsEmpty(n) ? base : n));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [today, init]);

  // Open or closed is remembered on this device.
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- browser storage is only readable after hydration
      if (window.localStorage.getItem(EXPANDED_KEY) === "1") setExpanded(true);
    } catch {
      /* storage unavailable */
    }
  }, []);
  function setOpen(v: boolean) {
    setExpanded(v);
    if (!v) {
      setAdding(false);
      setEditingList(false);
    }
    try {
      window.localStorage.setItem(EXPANDED_KEY, v ? "1" : "0");
    } catch {
      /* storage unavailable */
    }
  }

  // A check-in you started is kept on this device until you submit it, so leaving the screen loses nothing
  // (owner, Nov 12 and 18: "partial check-ins should be saved when leaving a screen"; "save a check-in as a draft").
  // Where the server draws the screen (`init`), the draft lives in a cookie so the first paint already has it;
  // elsewhere (the welcome screen) it stays in this browser's storage and is read after load.
  const DRAFT_KEY = "checkin-draft";
  const [draftBack, setDraftBack] = useState(!!initDraft);
  const draftLoaded = useRef(!!init);
  useEffect(() => {
    if (draftLoaded.current) return;
    draftLoaded.current = true;
    try {
      const d = JSON.parse(window.localStorage.getItem(DRAFT_KEY) ?? "null") as { day: string; energy: number | null; vals: Record<string, number>; journal: string; face: number | null } | null;
      const day = new Date().toDateString();
      if (!d || d.day !== day) return;
      /* eslint-disable react-hooks/set-state-in-effect -- the draft is only readable in the browser */
      if (d.energy !== null) {
        setRawValue(d.energy);
        setEnergySet(true);
      }
      if (d.vals && Object.keys(d.vals).length) setVals(d.vals);
      if (d.journal) setJournalText(d.journal);
      if (d.face !== null && d.face !== undefined) setJournalFace(d.face);
      setDraftBack(true);
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch {
      /* storage unavailable */
    }
  }, []);
  useEffect(() => {
    if (!draftLoaded.current) return;
    const empty = !energySet && !Object.keys(vals).length && !journalText.trim() && journalFace === null;
    if (init) {
      try {
        if (empty) document.cookie = `${DRAFT_COOKIE}=; path=/; max-age=0; samesite=lax`;
        else document.cookie = `${DRAFT_COOKIE}=${draftCookieValue({ day: init.dayKey, energy: energySet ? value : null, vals, journal: journalText, face: journalFace })}; path=/; max-age=172800; samesite=lax`;
      } catch {
        /* cookies unavailable */
      }
      return;
    }
    try {
      if (empty) window.localStorage.removeItem(DRAFT_KEY);
      else window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ day: new Date().toDateString(), energy: energySet ? value : null, vals, journal: journalText, face: journalFace }));
    } catch {
      /* storage unavailable */
    }
  }, [energySet, value, vals, journalText, journalFace, init]);
  const clearDraft = () => {
    setEnergySet(false);
    setVals({});
    setJournalText("");
    setJournalFace(null);
    setDraftBack(false);
  };

  const nightTouched = !!wheel && !noSleep && JSON.stringify(night) !== nightBase;
  // How the night felt and a line about it, under last night's times (owner, Nov 21, 24 and 25).
  const [sleepQuality, setSleepQuality] = useState<number | null>(null);
  const [sleepNote, setSleepNote] = useState("");
  const sleepFeelSet = !!wheel && !noSleep && (sleepQuality !== null || sleepNote.trim() !== "");
  const sleepDirty = nightTouched || sleepFeelSet;
  const [sleepSaved, setSleepSaved] = useState(false);
  const [sleepOpen, setSleepOpen] = useState(false);
  // What's in for last night, said under the closed Sleep check-in button.
  const sleepSummary = night.bed && night.wake ? `${hm12(night.bed)} → ${hm12(night.wake)}${sleepQuality ? ` · ${["", "Bad", "Poor", "OK", "Good", "Great"][sleepQuality] ?? ""}` : ""}` : null;
  /** Last night's times, factors, face and note (whatever was entered), saved as their own entry. */
  async function saveSleepParts() {
    if (nightTouched) await saveNightToo(night);
    if (sleepFeelSet && sleepQuality !== null) await saveOrQueue("saveCheckIn", { energy: null, metrics: [{ metric: "Sleep quality", level: sleepQuality * 2 }], at: new Date().toISOString() });
    if (sleepFeelSet && sleepNote.trim()) await saveOrQueue("logEvent", { title: "😴 Sleep note", details: sleepNote.trim().slice(0, 400), tone: sleepTone(sleepQuality), at: new Date().toISOString() });
    if (sleepDirty) {
      setWheel(null);
      setNight(EMPTY_NIGHT);
      setSleepQuality(null);
      setSleepNote("");
    }
  }
  // Its own button saves the sleep apart from the mood check-in (owner, Nov 25).
  function saveSleep() {
    if (!sleepDirty) return;
    setError(null);
    startSaving(async () => {
      try {
        await saveSleepParts();
        setSleepSaved(true);
        setTimeout(() => setSleepSaved(false), 2600);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't save your sleep.");
      }
    });
  }
  function save(after?: () => void) {
    setError(null);
    const all = expanded ? rows.filter((m) => vals[m] !== undefined).map((m) => ({ metric: m, level: vals[m] })) : [];
    // Last night's sleep alone is enough to save.
    if (!energySet && !all.length && !sleepDirty && !nightsFilled.length) return after?.();
    startSaving(async () => {
      try {
        // Other nights only change their times; anything else logged for them stays.
        for (const n of nightsFilled) await saveNightAction({ day: n.day, bed: n.bed || null, wake: n.wake || null, effort: [], hindrances: [], keep: true });
        if (nightsFilled.length) setOtherNights([]);
        await saveSleepParts();
        if (energySet || all.length) {
          const out = await saveOrQueue("saveCheckIn", { energy: energySet ? value : null, metrics: all, at: new Date().toISOString() });
          if (out.queued) {
            if (energySet) setSaved(value);
            setSavedAt(new Date().toISOString());
          } else {
            const res = out.result;
            if (res.energy) setSaved(res.energy.level);
            setSavedAt(res.energy?.created_at ?? new Date().toISOString());
          }
        }
        setEnergySet(false);
        setDraftBack(false);
        setSavedVals(Object.fromEntries(all.map((r) => [r.metric, r.level])));
        setVals({});
        setEditing(false);
        setPeek(false);
        setAdding(false);
        setEditingList(false);
        onSaved?.();
        after?.();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't save.");
      }
    });
  }

  function saveMetrics(next: string[], prev: string[]) {
    setMetrics(next);
    setError(null);
    startSaving(async () => {
      try {
        setMetrics(await setCheckMetricsAction(next));
      } catch (e) {
        setMetrics(prev);
        setError(e instanceof Error ? e.message : "Couldn't save that.");
      }
    });
  }
  function addMetric(label: string) {
    const l = label.replace(/\s+/g, " ").trim().slice(0, 24);
    if (!l || l.toLowerCase() === "energy" || metrics.some((m) => m.toLowerCase() === l.toLowerCase())) {
      setNewMetric("");
      setAdding(false);
      return;
    }
    saveMetrics([...metrics, l], metrics);
    setNewMetric("");
    setAdding(false);
  }
  const removeMetric = (m: string) => saveMetrics(metrics.filter((x) => x !== m), metrics);

  const shown = editing ? value : (saved ?? value);
  // Something to save: energy moved, another metric moved, or last night logged.
  function addNight() {
    // Each new row starts a night earlier than the earliest one so far.
    const today = eveningDayKey();
    const earliest = otherNights.reduce((m, n) => (n.day < m ? n.day : m), wheel && !noSleep ? today : shiftDay(today, 1));
    setOtherNights((o) => [...o, { id: (o.at(-1)?.id ?? 0) + 1, day: shiftDay(earliest, -1), bed: "", wake: "" }]);
  }
  const nightsFilled = otherNights.filter((n) => n.day && (n.bed || n.wake));
  const canSave = energySet || Object.keys(vals).length > 0 || sleepDirty || nightsFilled.length > 0;
  // Only after a saved check-in at 3.5 or below — and not once hidden for today, or in the evening.
  const low = !editing && saved !== null && saved <= LOW && mayOffer;

  function hideForToday() {
    try {
      window.localStorage.setItem(hiddenKey(), "1");
    } catch {
      /* storage unavailable */
    }
    window.dispatchEvent(new StorageEvent("storage"));
  }
  const hue = Math.round(((shown - 1) / 9) * 110); // red → green
  const ideas = METRIC_IDEAS.filter((i) => !metrics.some((m) => m.toLowerCase() === i.toLowerCase()));
  const savedExtras = rows.filter((m) => savedVals[m] !== undefined);

  /** The caret before "Energy": opens the other metrics (or, once saved, what was saved). */
  const caret = (
    <button
      type="button"
      onClick={() => setOpen(!expanded)}
      aria-expanded={expanded}
      aria-controls="checkin-more"
      aria-label={expanded ? "Hide the other check-ins" : "Show the other check-ins"}
      title={expanded ? "Hide the other check-ins" : "Other check-ins"}
      className="-ml-1 flex h-8 w-6 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
    >
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden className="transition-transform duration-200" style={{ transform: expanded ? "rotate(90deg)" : undefined }}>
        <path d="M9 5.5l6.5 6.5L9 18.5" stroke="var(--t-gold)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );

  const label = "w-[78px] shrink-0 truncate text-[14.5px] font-semibold";
  const chipsFor = (list: typeof notes) => list.length > 0 && (
    <ul className="m-0 flex list-none flex-wrap justify-center gap-1.5 p-0">
      {list.map((n) =>
        editingNote === n.id ? (
          <li key={n.id} className="reveal flex w-full flex-wrap items-center justify-center gap-1.5">
            <form
              className="flex min-w-0 flex-1 items-center gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                renameNote(n.id, String(new FormData(e.currentTarget).get("t") ?? ""));
              }}
            >
              <input name="t" autoFocus defaultValue={n.body} maxLength={400} aria-label="Edit this event" onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), setEditingNote(null))} className="bare-input fail-reason min-w-0 flex-1 text-[16px]" style={{ color: "var(--t-cream)" }} />
              <button type="submit" className="h-8 rounded-full px-3 text-[13px] font-bold" style={{ background: "linear-gradient(180deg,#f2d58a,#d9b45f)", color: "#2a1c10" }}>
                Save
              </button>
            </form>
            <button type="button" onClick={() => (setEditingNote(null), dropNote(n.id))} className="h-8 rounded-full px-3 text-[13px] font-semibold" style={{ border: "1px solid rgba(240,120,90,.7)", color: "#ffb4a0" }}>
              Delete
            </button>
            <button type="button" onClick={() => setEditingNote(null)} className="h-8 px-1 text-[13px] underline underline-offset-2" style={{ color: "var(--ec-soft, rgba(239,230,204,.7))" }}>
              Cancel
            </button>
          </li>
        ) : (
        <li key={n.id}>
          <button
            type="button"
            onClick={() => setEditingNote(n.id)}
            title="Tap to change or delete"
            className="flex h-7 max-w-full items-center gap-1 rounded-full px-2.5 text-[13px]"
            style={
              /^#\S+$/.test(n.body)
                ? { background: "#e9d49a", border: "1px solid #8a6116", color: "#2a1c10", fontWeight: 600 }
                : { background: "rgba(242,210,126,.14)", border: "1px solid var(--ec-line, rgba(217,180,95,.45))", color: "var(--t-cream)" }
            }
          >
          <span className="truncate">
            {/* A chip shows the first line; the whole event (with its line breaks) is in Insights › Events. */}
            {n.body.split("\n")[0].split(/(#[\p{L}\p{N}_-]+)/u).map((part, i) =>
              part.startsWith("#") ? (
                <b key={i} style={{ color: /^#\S+$/.test(n.body) ? "#2a1c10" : "var(--ec-gold, #f2d27e)" }}>
                  {part}
                </b>
              ) : (
                part
              )
            )}
          </span>
          </button>
        </li>
        )
      )}
    </ul>
  );
  // The open bar shows only what was written just now, not the last check-in's tags.
  const noteChips = chipsFor(notes.filter((n) => sessionIds.has(n.id)));
  const lastSeals = (
    <ul className="m-0 flex list-none flex-wrap justify-center gap-1.5 p-0">
      {saved !== null && (
        <li className="flex h-8 items-center gap-1.5 rounded-full px-3 text-[13.5px]" style={{ background: "var(--ec-chip, rgba(0,0,0,.28))", border: "1px solid var(--ec-line, rgba(217,180,95,.45))", color: "var(--t-cream)" }}>
          Energy
          <b className="font-display text-[17px] tabular-nums" style={{ color: `hsl(${Math.round(((saved - 1) / 9) * 110)} 70% var(--ec-l, 68%))` }}>
            {fmt(saved)}
          </b>
        </li>
      )}
      {rows.filter((m) => savedVals[m] !== undefined).map((m) => (
        <li key={m} className="flex h-8 items-center gap-1.5 rounded-full px-3 text-[13.5px]" style={{ background: "var(--ec-chip, rgba(0,0,0,.28))", border: "1px solid var(--ec-line, rgba(217,180,95,.45))", color: "var(--t-cream)" }}>
          {m}
          <b className="font-display text-[17px] tabular-nums" style={{ color: "var(--ec-value, #f2d58a)" }}>
            {fmt(savedVals[m])}
          </b>
        </li>
      ))}
    </ul>
  );
  const noteInput = noting ? (
    <div className="reveal flex w-full flex-col gap-1.5">
    <div className="flex w-full items-center gap-1.5">
      <div className="flex min-h-9 min-w-0 flex-1 flex-wrap items-center gap-1 rounded-lg border px-1.5 py-1" style={{ background: "rgba(255,250,238,.92)", borderColor: "#b39a6a" }}>
        {pendingTags.map((t) => (
          <span key={t} className="flex h-6 items-center gap-0.5 rounded-full pl-2 pr-0.5 text-[13px] font-semibold" style={{ background: "#e9d49a", border: "1px solid #8a6116", color: "#2a1c10" }}>
            #{t}
            <button type="button" onClick={() => setPendingTags((x) => x.filter((y) => y !== t))} aria-label={`Remove #${t}`} className="flex h-5 w-5 items-center justify-center rounded-full text-[13px] leading-none hover:bg-black/10">
              <CloseIcon size={9} />
            </button>
          </span>
        ))}
        <input
          autoFocus
          value={noteText}
          onChange={(e) => typeNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") addNote();
            if (e.key === "Escape") setNoting(false);
            if (e.key === "Backspace" && !noteText && pendingTags.length) setPendingTags((t) => t.slice(0, -1));
          }}
          maxLength={200}
          placeholder=""
          aria-label="Event or #tags"
          className="bare-input h-7 min-w-[120px] flex-1 bg-transparent px-1 text-[15px] focus:outline-none"
          style={{ color: "#2a1c10" }}
        />
      </div>
      <button type="button" onClick={addNote} disabled={!noteText.trim() && !pendingTags.length} className="h-9 shrink-0 rounded-full px-3.5 text-[13.5px] font-bold disabled:opacity-50" style={{ background: "var(--t-gold)", color: "#2a1c10" }}>
        Add
      </button>
      <button type="button" onClick={() => setNoting(false)} aria-label="Cancel" className="flex h-9 w-8 shrink-0 items-center justify-center text-[18px] leading-none" style={{ color: "var(--ec-soft, rgba(239,230,204,.75))" }}>
        <CloseIcon size={11} />
      </button>
    </div>
    <FaceRating value={noteFace} onChange={setNoteFace} label="How it felt" compact light />
    {/* Tracked events (anti-habits): one tap logs it now (owner, Nov 4). */}
    <TrackedEvents />
    </div>
  ) : null;
  // On the welcome screen each slider has its own − and + right beside it, for an exact value.
  // Not moved yet: greyed, so it's plain it hasn't been set (owner, Nov 21 and Nov 25).
  const slider = (v: number, onChange: (n: number) => void, aria: string, color: string, unset = false) =>
    simple ? (
      <span className="flex min-w-0 flex-1 items-center gap-1">
        <button type="button" onClick={() => onChange(Math.max(1, Math.round((v - sliderStep) * 10) / 10))} aria-label={`${aria}: less`} className="ec-step relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[15px] leading-none">
          −
        </button>
        {rawSlider(v, onChange, aria, color, unset)}
        <button type="button" onClick={() => onChange(Math.min(10, Math.round((v + sliderStep) * 10) / 10))} aria-label={`${aria}: more`} className="ec-step relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[15px] leading-none">
          +
        </button>
      </span>
    ) : (
      rawSlider(v, onChange, aria, color, unset)
    );
  const rawSlider = (v: number, onChange: (n: number) => void, aria: string, color: string, unset = false) => (
    <input
      data-unset={unset ? "true" : "false"}
      type="range"
      min={1}
      max={10}
      step={sliderStep}
      value={v}
      onChange={(e) => onChange(Math.round(snapTo(Number(e.target.value), sliderStep) * 10) / 10)}
      aria-label={aria}
      className="energy-range min-w-0 flex-1"
      style={{ "--energy-pct": `${((v - 1) / 9) * 100}%`, "--energy-color": color } as React.CSSProperties}
    />
  );

  // The latest save, for the screen around it.
  useEffect(() => {
    submit?.((after) => save(after));
  });
  return (
    <div className={`mx-auto flex w-full items-start gap-2 px-1 ${full ? "max-w-[640px]" : "max-w-[420px]"}`}>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {editing ? (
          <>
            {/* Last night arrives a moment after the page: it slides in rather than shoving everything down. */}
            {/* Last night only on the day's first check-in (owner, Nov 18); the Sleep log below has it any time. */}
            {!noSleep && !(savedAt && new Date(savedAt).toDateString() === new Date().toDateString()) && (
              <>
              {sleepButton && (
                <div className="flex flex-col items-center gap-1 py-1">
                  <button
                    type="button"
                    onClick={() => setSleepOpen((v) => !v)}
                    aria-expanded={sleepOpen}
                    data-sleep-checkin
                    className="hover-glow font-display flex h-11 items-center gap-2.5 rounded-full px-6 text-[17px] font-semibold tracking-[.04em]"
                    style={{ background: "linear-gradient(180deg,#24384f,#16253a)", border: "1.4px solid #8a6116", color: "#f6e7bd", boxShadow: `inset 0 1px 0 rgba(255,236,180,.35), 0 0 0 ${sleepOpen ? 4 : 3}px rgba(217,180,95,${sleepOpen ? 0.55 : 0.32}), 0 6px 14px rgba(0,0,0,.25)` }}
                  >
                    <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden fill="#f3d98a" stroke="#d9b45f" strokeWidth="1">
                      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
                    </svg>
                    Sleep check-in
                  </button>
                  {!sleepOpen && sleepSummary && (
                    <span className="fade-in text-[12.5px]" style={{ color: "var(--ec-soft, rgba(239,230,204,.75))" }}>
                      {sleepSummary}
                    </span>
                  )}
                </div>
              )}
              <Fold open={!!wheel && (!sleepButton || sleepOpen)} eager>
                <div className="flex flex-col gap-2">
                  {/* The sleep faces sit inside the sleep card (owner, Nov 26). */}
                  <NightFields value={night} onChange={setNight} effort={wheel?.effort ?? []} hindrances={wheel?.hindrances ?? []}>
                    <SleepFeel quality={sleepQuality} onQuality={setSleepQuality} note={sleepNote} onNote={setSleepNote} />
                  </NightFields>
                  <Fold open={sleepDirty || sleepButton}>
                    <div className="flex justify-center gap-2">
                      {sleepDirty && (
                        <button type="button" onClick={() => (saveSleep(), setSleepOpen(false))} disabled={isSaving} className="hover-glow h-8 rounded-full px-4 text-[13px] font-bold disabled:opacity-60" style={{ background: "var(--t-gold)", color: "#2a1c10" }}>
                          {isSaving ? "Saving…" : "Save sleep"}
                        </button>
                      )}
                      {sleepButton && !sleepDirty && (
                        <button type="button" onClick={() => setSleepOpen(false)} className="h-8 rounded-full px-4 text-[13px] font-semibold" style={{ border: "1px solid var(--ec-line, rgba(217,180,95,.5))", color: "var(--t-cream)" }}>
                          Done
                        </button>
                      )}
                    </div>
                  </Fold>
                </div>
              </Fold>
              </>
            )}
            <Fold open={sleepSaved}>
              <span className="confirm-pop block text-center text-[12.5px] font-semibold" style={{ color: "var(--ec-gold, #f2d27e)" }}>
                ✓ Sleep saved
              </span>
            </Fold>
            <div className="flex items-center gap-2">
              {/* The welcome screen's check-in is always open, so no caret there. */}
              {!(simple && full) && caret}
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <span className={`${label} transition-opacity`} style={{ color: "var(--t-cream)", opacity: energySet ? 1 : 0.6 }}>
                  Energy
                </span>
                {slider(value, setValue, "Energy level, 1 to 10", `hsl(${hue} 60% 48%)`, !energySet)}
                <span className="w-9 shrink-0 text-right font-display text-[18px] tabular-nums transition-opacity" style={{ color: `hsl(${hue} 70% var(--ec-l, 68%))`, opacity: energySet ? 1 : 0.6 }}>
                  {energySet ? fmt(value) : "–"}
                </span>
              </span>
              {/* Same width open or closed, so the slider never jumps. (On the welcome screen its own button saves.) */}
              {!simple && <button
                type="button"
                onClick={() => save()}
                disabled={isSaving || expanded || !canSave}
                aria-hidden={expanded || !canSave}
                tabIndex={expanded || !canSave ? -1 : 0}
                className="hover-glow h-8 w-[58px] shrink-0 rounded-full text-[13px] font-bold disabled:opacity-60"
                style={{ background: "var(--t-gold)", color: "#2a1c10", visibility: expanded || !canSave ? "hidden" : "visible" }}
              >
                {isSaving ? "…" : "Save"}
              </button>}
            </div>

            <Fold open={!!expanded}>
              <div id="checkin-more" className="flex flex-col gap-1.5 pb-0.5">
                {rows.map((m) => {
                  const set = vals[m] !== undefined;
                  const v = vals[m] ?? 5.5;
                  return (
                    // Untouched metrics aren't saved (their name, value and slider sit greyed); moving one counts it.
                    <div key={m} className="flex items-center gap-2">
                      {!(simple && full) && <span aria-hidden className="w-5 shrink-0" />}
                      <span className={`${label} transition-opacity`} style={{ color: "var(--t-cream)", opacity: set ? 1 : 0.6 }} title={m === DAY_METRIC ? "How was your day? (optional)" : m}>
                        {simple ? m.charAt(0).toUpperCase() + m.slice(1) : m}
                      </span>
                      {slider(v, (n) => setVals((o) => ({ ...o, [m]: n })), m === DAY_METRIC ? "How was your day, 1 to 10 (optional)" : `${m}, 1 to 10`, "#c9a24a", !set)}
                      <span className="w-9 shrink-0 text-right font-display text-[18px] tabular-nums transition-opacity" style={{ color: "var(--ec-value, #f2d58a)", opacity: set ? 1 : 0.6 }}>
                        {set ? fmt(v) : "–"}
                      </span>
                      {editingList && metrics.includes(m) ? (
                        <button
                          type="button"
                          onClick={() => removeMetric(m)}
                          aria-label={`Stop tracking ${m}`}
                          title={`Stop tracking ${m} (past check-ins are kept)`}
                          className="h-8 w-[58px] shrink-0 rounded-full text-[12.5px] font-semibold"
                          style={{ border: "1px solid rgba(243,179,159,.6)", color: "#f3b39f" }}
                        >
                          Remove
                        </button>
                      ) : simple ? null : (
                        <span aria-hidden className="w-[58px] shrink-0" />
                      )}
                    </div>
                  );
                })}

                {/* Beneath the metrics: add another, or log an event / #tag. */}
                {!adding && !noting && !journaling && !supping && (
                  <div className="flex flex-wrap items-center gap-2">
                    {!(simple && full) && <span aria-hidden className="w-5 shrink-0" />}
                    {metrics.length < MAX_METRICS && (
                      <button
                        type="button"
                        onClick={() => setAdding(true)}
                        className="hover-glow flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-[13px] font-semibold"
                        style={{ border: "1px solid rgba(217,180,95,.6)", color: "var(--t-cream)" }}
                        title="Add a new check-in metric"
                      >
                        <span aria-hidden style={{ color: "var(--t-gold)" }}>+</span> metric
                      </button>
                    )}
                    {/* Why the ratings are what they are, in your own words (owner, Nov 3): saved to the journal. */}
                    <button
                      type="button"
                      onClick={() => (setJournaling(true), setJournalSaved(false))}
                      className="flex h-7 items-center gap-1 rounded-full px-2.5 text-[13px] font-semibold"
                      style={{ border: "1px solid rgba(217,180,95,.6)", color: "var(--t-cream)" }}
                      title="Write why you gave these ratings (saved to your journal)"
                    >
                      <span aria-hidden style={{ color: "var(--t-gold)" }}>✎</span> Journal
                    </button>
                    {/* A check-in started earlier and kept: said quietly on this line, so nothing below moves. */}
                    {draftBack && (
                      <span className="fade-in flex items-center gap-1.5 text-[12.5px]" style={{ color: "var(--ec-soft, rgba(239,230,204,.75))" }} data-checkin-draft>
                        {journalText.trim() ? "Journal kept from earlier ·" : "Kept from earlier ·"}
                        <button type="button" onClick={clearDraft} className="underline underline-offset-2">
                          Start fresh
                        </button>
                      </span>
                    )}
                    {suppSaved && <span className="confirm-pop text-[12.5px]" style={{ color: "var(--ec-gold, #f2d27e)" }}>✓ {suppSaved}</span>}
                    {/* Past entries one tap away once it's saved (owner, Nov 20 [61806de0]): a small word, like Edit. It stays (fades in,
                        not out) so the link can still be tapped; opening the Journal again clears it. */}
                    {journalSaved && (
                      <span className="fade-in flex items-baseline gap-2 text-[12.5px]" style={{ color: "var(--ec-gold, #f2d27e)" }}>
                        ✓ In your journal
                        <Link href="/journal" className="underline decoration-[#c9a24a] underline-offset-[3px]" style={{ color: "var(--t-cream)", opacity: 0.85 }}>
                          See all
                        </Link>
                      </span>
                    )}
                  </div>
                )}
                <Fold open={supping}>
                  <div className="flex flex-col gap-1.5 rounded-xl p-2" style={{ background: "rgba(0,0,0,.22)", border: "1px solid var(--ec-line, rgba(217,180,95,.3))" }}>
                    {recentSupps.length > 0 && (
                      <span className="flex flex-wrap gap-1">
                        {recentSupps.map((r) => (
                          <button key={`${r.name}|${r.dose}`} type="button" onClick={() => setSupp((v) => ({ ...v, name: r.name, dose: r.dose }))} className="h-7 rounded-full px-2.5 text-[12.5px]" style={{ border: "1px solid rgba(217,180,95,.5)", color: "var(--t-cream)", background: supp.name === r.name && supp.dose === r.dose ? "rgba(217,180,95,.3)" : undefined }}>
                            💊 {r.name}
                            {r.dose ? ` · ${r.dose}` : ""}
                          </button>
                        ))}
                      </span>
                    )}
                    <span className="flex flex-wrap items-center gap-1.5">
                      <input value={supp.name} onChange={(e) => setSupp((v) => ({ ...v, name: e.target.value.slice(0, 40) }))} placeholder="Supplement" aria-label="Supplement name" className="h-9 min-w-0 flex-[2_1_120px] rounded-lg border px-2.5 text-[16px] sm:text-[14px]" style={{ background: "rgba(255,250,238,.92)", borderColor: "#b39a6a", color: "#2a1c10" }} />
                      <input value={supp.dose} onChange={(e) => setSupp((v) => ({ ...v, dose: e.target.value.slice(0, 20) }))} placeholder="Dose (e.g. 200mg)" aria-label="Dose" className="h-9 min-w-0 flex-[1_1_90px] rounded-lg border px-2.5 text-[16px] sm:text-[14px]" style={{ background: "rgba(255,250,238,.92)", borderColor: "#b39a6a", color: "#2a1c10" }} />
                      <input type="time" value={supp.time} onChange={(e) => setSupp((v) => ({ ...v, time: e.target.value }))} aria-label="Time taken" className="time-field h-9 w-[110px] rounded-lg px-2 text-[16px] sm:text-[14px]" />
                    </span>
                    <span className="flex items-center justify-end gap-2">
                      <button type="button" onClick={() => setSupping(false)} className="h-8 rounded-full px-3 text-[13px]" style={{ color: "var(--ec-soft, rgba(239,230,204,.75))" }}>
                        Close
                      </button>
                      <button
                        type="button"
                        disabled={!supp.name.trim()}
                        onClick={() => {
                          const name = supp.name.trim();
                          const dose = supp.dose.trim();
                          const [hh, mm] = (supp.time || "").split(":").map(Number);
                          const at = new Date();
                          if (Number.isFinite(hh) && Number.isFinite(mm)) at.setHours(hh, mm, 0, 0);
                          if (at.getTime() > Date.now() + 60_000) at.setDate(at.getDate() - 1);
                          addCheckNoteAction(`💊 ${name}${dose ? ` ${dose}` : ""} #supplement`, at.toISOString())
                            .then(() => {
                              rememberSupp(name, dose);
                              setSupping(false);
                              setSuppSaved(`${name} logged`);
                            })
                            .catch(() => setSuppSaved(null));
                        }}
                        className="h-8 rounded-full px-3.5 text-[13.5px] font-bold disabled:opacity-50"
                        style={{ background: "var(--t-gold)", color: "#2a1c10" }}
                      >
                        Log it
                      </button>
                    </span>
                  </div>
                </Fold>
                <Fold open={journaling}>
                  {/* The journal: how you feel on five faces, your words written on the card (no white box), and the
                      event / #tag and supplement buttons inside it (owner, Nov 18). */}
                  <div className="flex flex-col gap-2 rounded-xl px-2.5 py-2" style={{ background: "rgba(217,180,95,.08)", border: "1px solid var(--ec-line, rgba(217,180,95,.3))" }} data-checkin-journal>
                    <textarea
                      value={journalText}
                      onChange={(e) => setJournalText(e.target.value.slice(0, 4000))}
                      rows={3}
                      placeholder="What's alive in you right now?"
                      aria-label="Journal about this check-in"
                      className="bare-input w-full resize-none px-1 py-1 text-[16px] leading-snug outline-none focus:outline-none focus-visible:outline-none sm:text-[15px]"
                      style={{ background: "transparent", border: 0, borderBottom: "1.5px solid rgba(217,180,95,.55)", borderRadius: 0, boxShadow: "none", color: "var(--t-cream)" }}
                    />
                    <span className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setNoting(true)}
                        className="flex h-7 items-center gap-1 rounded-full px-2.5 text-[13px] font-semibold"
                        style={{ border: "1px solid rgba(217,180,95,.6)", color: "var(--t-cream)" }}
                        title="Write in something that happened, or a #tag"
                      >
                        <span aria-hidden style={{ color: "var(--t-gold)" }}>+</span> Tag / event
                      </button>
                    {/* A supplement taken: name, dose and time, logged as an event (owner, Nov 3). */}
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        setSupp((v) => ({ ...v, time: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` }));
                        setSupping(true);
                        setSuppSaved(null);
                      }}
                      className="flex h-7 items-center gap-1 rounded-full px-2.5 text-[13px] font-semibold"
                      style={{ border: "1px solid rgba(217,180,95,.6)", color: "var(--t-cream)" }}
                      title="Log a supplement you took: name, dose and time"
                      aria-label="Log a supplement"
                    >
                      <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none"><rect x="3.5" y="8.5" width="17" height="7" rx="3.5" transform="rotate(-35 12 12)" stroke="currentColor" strokeWidth="1.8" /><path d="M10.2 9.6l4.2 4.8" stroke="currentColor" strokeWidth="1.8" /></svg>
                      <span>Supplement</span>
                    </button>
                    </span>
                    {/* The faces sit under the event buttons, above Save (owner, Nov 20). */}
                    <FaceRating value={journalFace} onChange={(v) => setJournalFace(v)} label="How you feel" light />
                    <span className="flex items-center justify-end gap-2">
                        <button type="button" onClick={() => setJournaling(false)} className="h-8 rounded-full px-3 text-[13px]" style={{ color: "var(--ec-soft, rgba(239,230,204,.75))" }}>
                          Close
                        </button>
                        <button
                          type="button"
                          disabled={!journalText.trim() && journalFace === null}
                          onClick={() => {
                            const text = journalText.trim() || "(how I felt)";
                            addJournalEntryAction(`Check-in: ${text}`, journalFace === null ? null : journalFace + 3)
                              .then(() => {
                                setJournalText("");
                                setJournalFace(null);
                                setJournaling(false);
                                setJournalSaved(true);
                              })
                              .catch(() => setJournalSaved(false));
                          }}
                          className="h-8 rounded-full px-3.5 text-[13.5px] font-bold disabled:opacity-50"
                          style={{ background: "var(--t-gold)", color: "#2a1c10" }}
                        >
                          Save to journal
                        </button>
                    </span>
                  </div>
                </Fold>

                <Fold open={!!adding}>
                  <div className="flex flex-col gap-1.5 rounded-xl p-2" style={{ background: "rgba(0,0,0,.22)", border: "1px solid var(--ec-line, rgba(217,180,95,.3))" }}>
                    <div className="flex items-center gap-1.5">
                      <input
                        autoFocus
                        value={newMetric}
                        onChange={(e) => setNewMetric(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") addMetric(newMetric);
                          if (e.key === "Escape") setAdding(false);
                        }}
                        maxLength={24}
                        placeholder="What else? (e.g. Mood)"
                        aria-label="New check-in metric"
                        className="h-9 min-w-0 flex-1 rounded-lg border px-2.5 text-[16px]"
                        style={{ background: "rgba(255,250,238,.92)", borderColor: "#b39a6a", color: "#2a1c10" }}
                      />
                      <button
                        type="button"
                        onClick={() => addMetric(newMetric)}
                        disabled={!newMetric.trim()}
                        className="h-9 shrink-0 rounded-full px-3.5 text-[13.5px] font-bold disabled:opacity-50"
                        style={{ background: "var(--t-gold)", color: "#2a1c10" }}
                      >
                        Add
                      </button>
                      <button type="button" onClick={() => setAdding(false)} aria-label="Cancel" className="flex h-9 w-8 shrink-0 items-center justify-center text-[18px] leading-none" style={{ color: "var(--ec-soft, rgba(239,230,204,.75))" }}>
                        <CloseIcon size={11} />
                      </button>
                    </div>
                    {ideas.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {ideas.map((i) => (
                          <button key={i} type="button" onClick={() => addMetric(i)} className="h-8 rounded-full px-3 text-[13.5px] font-semibold" style={{ border: "1px solid rgba(217,180,95,.55)", color: "var(--t-cream)" }}>
                            + {i}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </Fold>

                {noteChips}
                {noteInput}
                {addNights && (
                  <>
                    {otherNights.map((n, i) => (
                      <div key={n.id} className="reveal flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-xl px-2 py-1.5" style={{ background: "rgba(0,0,0,.18)", border: "1px solid var(--ec-line, rgba(217,180,95,.3))" }}>
                        <span className="flex items-center gap-1.5 text-[14px] font-semibold" style={{ color: "var(--t-cream)" }}>
                          Morning of
                          <DateField value={n.day} onChange={(v) => v && setNight2(i, { day: v })} max={eveningDayKey()} ariaLabel="The morning after the night" className="night-time font-display" />
                        </span>
                        <TimeToken value={n.bed} onChange={(v) => setNight2(i, { bed: v })} label="Sleep time" icon={<MoonIcon />} kind="bed" compact />
                        <TimeToken value={n.wake} onChange={(v) => setNight2(i, { wake: v })} label="Wake time" icon={<SunIcon />} kind="wake" compact />
                        <button type="button" onClick={() => setOtherNights((o) => o.filter((x) => x.id !== n.id))} aria-label="Remove this night" className="ml-auto flex h-8 w-8 items-center justify-center text-[18px] leading-none" style={{ color: "var(--ec-soft, rgba(239,230,204,.75))" }}>
                          <CloseIcon size={11} />
                        </button>
                      </div>
                    ))}
                    <button type="button" onClick={addNight} className="flex h-8 items-center gap-1 self-center rounded-full px-3 text-[13px] font-semibold" style={{ border: "1px solid rgba(217,180,95,.6)", color: "var(--t-cream)" }}>
                      <span aria-hidden style={{ color: "var(--t-gold)" }}>+</span> Add sleep &amp; wake times
                    </button>
                  </>
                )}
                {/* No "Log sleep & wake times for other nights" link (owner, Nov 3). */}
                {false && sleepLink && !addNights && (
                  <Link href="/insights#sleep-log" className="self-center text-[13px] underline decoration-[rgba(217,180,95,.5)] underline-offset-[3px] hover:decoration-current" style={{ color: "var(--ec-soft, rgba(239,230,204,.8))" }}>
                    <span aria-hidden style={{ color: "var(--t-gold)" }}>☾</span> Log sleep &amp; wake times for other nights
                  </Link>
                )}
                {/* Edit check-in · Submit check-in */}
                <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 pt-0.5">
                  {/* The welcome screen keeps to the essentials: metrics are edited in Insights. */}
                  {simple ? null : full ? (
                    metrics.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setEditingList((v) => !v)}
                        aria-pressed={editingList}
                        className="h-8 rounded-full px-2.5 text-[13.5px] underline-offset-2 hover:underline"
                        style={{ color: "var(--ec-soft, rgba(239,230,204,.75))" }}
                      >
                        {editingList ? "Done editing" : "Edit check-in"}
                      </button>
                    )
                  ) : (
                    <Link href="/insights?edit=checkin" className="flex h-8 items-center rounded-full px-2.5 text-[13.5px] underline-offset-2 hover:underline" style={{ color: "var(--ec-soft, rgba(239,230,204,.75))" }}>
                      Edit check-in
                    </Link>
                  )}
                  {/* Only once something has been entered (the welcome screen saves from its own button). */}
                  {canSave && !simple && (
                    <button
                      type="button"
                      onClick={() => save()}
                      disabled={isSaving}
                      className="fade-in hover-glow h-8 rounded-full px-4 text-[13.5px] font-bold disabled:opacity-60"
                      style={{ background: "var(--t-gold)", color: "#2a1c10" }}
                    >
                      {isSaving ? "…" : "Submit check-in"}
                    </button>
                  )}
                </div>
              </div>
            </Fold>
            {!expanded && noteChips}
            {!expanded && noteInput}
            {mounted && savedAt && saved !== null && (
              <div className="flex flex-col items-center gap-1.5 pt-0.5">
                <div className="flex flex-wrap items-center justify-center gap-x-3 text-[12.5px]" style={{ color: "var(--t-cream)" }}>
                  <button type="button" onClick={() => setPeek((v) => !v)} aria-expanded={peek} className="underline-offset-2 hover:underline" style={{ opacity: 0.75 }}>
                    Last check-in at {clock(savedAt)} {peek ? "▾" : "▸"}
                  </button>
                  {!expanded && !noting && (
                    <button type="button" onClick={() => setNoting(true)} className="underline underline-offset-2" style={{ color: "var(--t-gold)" }}>
                      + Event or #tag
                    </button>
                  )}
                </div>
                {peek && (
                  <div className="fade-in flex flex-col items-center gap-1.5">
                    {lastSeals}
                    {chipsFor(notes.filter((n) => !sessionIds.has(n.id)))}
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center gap-1.5">
            {/* What you checked in with, as small seals of value. */}
            <ul className="m-0 flex list-none flex-wrap justify-center gap-1.5 p-0">
              <li className="flex h-8 items-center gap-1.5 rounded-full px-3 text-[13.5px]" style={{ background: "var(--ec-chip, rgba(0,0,0,.28))", border: "1px solid var(--ec-line, rgba(217,180,95,.45))", color: "var(--t-cream)" }}>
                Energy
                <b className="font-display text-[17px] tabular-nums" style={{ color: `hsl(${hue} 70% var(--ec-l, 68%))` }}>
                  {fmt(saved!)}
                </b>
              </li>
              {savedExtras.map((m) => (
                <li key={m} className="flex h-8 items-center gap-1.5 rounded-full px-3 text-[13.5px]" style={{ background: "var(--ec-chip, rgba(0,0,0,.28))", border: "1px solid var(--ec-line, rgba(217,180,95,.45))", color: "var(--t-cream)" }}>
                  {m}
                  <b className="font-display text-[17px] tabular-nums" style={{ color: "var(--ec-value, #f2d58a)" }}>
                    {fmt(savedVals[m])}
                  </b>
                </li>
              ))}
            </ul>
            {/* Only what came with this check-in: written in the half hour before it, or since. */}
            {chipsFor(notes.filter((n) => sessionIds.has(n.id) || !("at" in n) || !n.at || !savedAt || new Date(n.at).getTime() >= new Date(savedAt).getTime() - 30 * 60_000))}
            {noteInput}
            {/* After a check-in: Edit it, or a new one behind its own button (owner, Nov 18: "check in again" was too faint;
                no "+ event/tag" by a finished check-in, an "Edit check-in" button instead). */}
            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 text-[13px]" style={{ color: "var(--t-cream)" }}>
              {/* Edit is a small word to the right of the confirmation (owner, Nov 20), not a button of its own. */}
              <span className="flex w-full items-baseline justify-center gap-2.5">
                {mounted && savedAt && <span className="font-semibold">✓ Checked in at {clock(savedAt)}</span>}
                {full ? (
                  <button type="button" aria-label="Edit check-in" onClick={() => window.dispatchEvent(new CustomEvent("checkin-edit-latest"))} className="min-h-8 px-1 text-[13px] underline decoration-[#c9a24a] underline-offset-[3px]" style={{ color: "var(--t-cream)", opacity: 0.85 }}>
                    Edit
                  </button>
                ) : (
                  <Link href="/insights#edit-checkin" aria-label="Edit check-in" className="flex min-h-8 items-center px-1 text-[13px] underline decoration-[#c9a24a] underline-offset-[3px]" style={{ color: "var(--t-cream)", opacity: 0.85 }}>
                    Edit
                  </Link>
                )}
              </span>
              <button type="button" onClick={() => setEditing(true)} className="hover-glow h-8 rounded-full px-3.5 text-[13.5px] font-bold" style={{ background: "var(--t-gold)", color: "#2a1c10" }}>
                Check in again
              </button>
            </div>
          </div>
        )}
        {error && (
          <span className="text-[12.5px] font-semibold" style={{ color: "#f3b39f" }}>
            {error}
          </span>
        )}
      </div>
      {low && (
        // A quiet text link: light quests to get going.
        <button
          type="button"
          onClick={() => setPicking(true)}
          title="Light quests to get going"
          className="mt-1.5 shrink-0 cursor-pointer whitespace-nowrap text-[13px] underline underline-offset-2"
          style={{ color: "var(--t-gold)" }}
        >
          Power-ups
        </button>
      )}
      {picking && (
        <TakeoffSheet
          onClose={() => setPicking(false)}
          onHide={() => {
            setPicking(false);
            hideForToday();
          }}
        />
      )}
    </div>
  );
}

/** Power-ups and light quests, each with "Add to today" (to the top of Today's Quests). */
function TakeoffSheet({ onClose: closeNow, onHide }: { onClose: () => void; onHide?: () => void }) {
  const { closing, close: onClose } = useClosing(closeNow);
  useEscape(onClose);
  const [rows, setRows] = useState<Takeoff[] | null>(null);
  const [added, setAdded] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [naming, setNaming] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newMinutes, setNewMinutes] = useState(5);
  const [loadKey, setLoadKey] = useState(0);
  useEffect(() => {
    listTakeoffQuestsAction()
      .then(setRows)
      .catch((e) => {
        setRows([]);
        setError(e instanceof Error ? e.message : "Couldn't load them.");
      });
  }, [loadKey]);

  function create() {
    const title = newTitle.trim();
    if (!title) return;
    setError(null);
    startTransition(async () => {
      try {
        await createQuestAction({ title, importance: 0, urgency: 0, xpValue: 10, estimateMinutes: newMinutes, effort: 1 });
        setNewTitle("");
        setNaming(false);
        setLoadKey((k) => k + 1);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't add it.");
      }
    });
  }

  function add(id: string) {
    setError(null);
    setAdded((s) => new Set(s).add(id));
    startTransition(async () => {
      try {
        await addToTopOfTodayAction(id);
      } catch (e) {
        setAdded((s) => {
          const n = new Set(s);
          n.delete(id);
          return n;
        });
        setError(e instanceof Error ? e.message : "Couldn't add it.");
      }
    });
  }

  return createPortal(
    <div className={`${closing ? "overlay-fade-out pointer-events-none" : "overlay-fade-in"} fixed inset-0 z-[52] flex items-end justify-center sm:items-center sm:p-4`} style={{ background: "var(--t-overlay)" }} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Power-ups"
        onClick={(e) => e.stopPropagation()}
        className="create-sheet-in parchment parchment-framed flex max-h-[80svh] w-full max-w-md flex-col gap-2 rounded-t-3xl p-4 pb-[max(16px,env(safe-area-inset-bottom))] sm:rounded-3xl"
        style={{ color: "var(--t-ink)" }}
      >
        <div className="relative z-[1] flex items-center gap-2">
          <BoltIcon size={22} />
          <h3 className="font-display m-0 flex-1 text-[20px]">Power-ups to get going</h3>
          {onHide && (
            <button type="button" onClick={onHide} className="text-[12.5px] underline underline-offset-2" style={{ color: "var(--t-ink-soft)" }} title="Stop offering power-ups today">
              Not today
            </button>
          )}
          <button
            type="button"
            onClick={() => setNaming((v) => !v)}
            aria-label="New power-up"
            aria-expanded={naming}
            title="New power-up"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[22px] leading-none"
            style={{ border: "1.5px solid #a88a3f", color: "#8a6116", transform: naming ? "rotate(45deg)" : undefined, transition: "transform 150ms" }}
          >
            +
          </button>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center text-2xl leading-none" style={{ color: "var(--t-ink-soft)" }}>
            <CloseIcon size={14} />
          </button>
        </div>
        {naming && (
          <div className="relative z-[1] flex flex-col gap-2 rounded-xl p-2.5" style={{ background: "rgba(120,90,40,.1)", border: "1px solid rgba(139,112,64,.35)" }}>
            <input
              autoFocus
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && create()}
              placeholder="A quick win (e.g. Clear the kitchen counter)"
              aria-label="New power-up"
              className="h-10 rounded-lg border px-3 text-[16px]"
              style={{ borderColor: "#b39a6a" }}
            />
            <div className="flex items-center gap-1.5">
              {[2, 5, 10, 15].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setNewMinutes(m)}
                  className="h-8 rounded-full px-2.5 text-[13px] font-semibold tabular-nums"
                  style={newMinutes === m ? { background: "rgba(217,180,95,.6)", border: "1px solid #5a4520" } : { border: "1px solid #b39a6a" }}
                >
                  {m}m
                </button>
              ))}
              <button
                type="button"
                onClick={create}
                disabled={!newTitle.trim()}
                className="ml-auto h-9 rounded-full px-4 text-[14px] font-bold disabled:opacity-50"
                style={{ background: "var(--t-gold)", color: "#2a1c10" }}
              >
                Add
              </button>
            </div>
          </div>
        )}
        <p className="relative z-[1] m-0 text-[13.5px]" style={{ color: "var(--t-ink-soft)" }}>
          Low energy is fine. Pick one small win; it goes to the top of Today&apos;s Quests.
        </p>
        <ul className="relative z-[1] m-0 flex min-h-0 list-none flex-col overflow-y-auto p-0">
          {rows === null && <li className="py-3 text-[14px] italic" style={{ color: "var(--t-ink-soft)" }}>Loading…</li>}
          {rows?.length === 0 && !error && <li className="py-3 text-[14px] italic" style={{ color: "var(--t-ink-soft)" }}>No light quests yet. Quick ones, easy ones, and ones rated for an energy boost show up here.</li>}
          {rows?.map((t) => {
            const art = (t.icon_source === "ai" || t.icon_source === "library") && t.icon_key ? t.icon_key : null;
            const isAdded = added.has(t.id) || t.is_manual_priority;
            return (
              <li key={t.id} className="flex min-h-14 items-center gap-3 border-t py-2 first:border-t-0" style={{ borderColor: "rgba(139,112,64,.3)" }}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full" style={{ border: "2px solid #8a6c2c", background: "#f3e6c8" }}>
                  {art ? (
                    // eslint-disable-next-line @next/next/no-img-element -- quest portrait
                    <img src={art} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <QuestMonogram id={t.id} title={t.title} size={40} />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15.5px] font-semibold leading-snug">
                    {t.title}
                  </span>
                  <span className="block text-[12.5px]" style={{ color: "var(--t-ink-soft)" }}>
                    {[t.energy_gain > 0 ? `Gives energy ${"⚡".repeat(t.energy_gain)}` : null, t.estimate_minutes != null ? `${t.estimate_minutes}m` : null, `+${t.xp_value} XP`].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={isAdded}
                  onClick={() => add(t.id)}
                  className="h-9 shrink-0 rounded-full px-3 text-[13px] font-bold disabled:opacity-70"
                  style={isAdded ? { color: "var(--t-ink-soft)" } : { background: "var(--t-gold)", color: "#2a1c10" }}
                >
                  {isAdded ? "Added ✓" : "Add to today"}
                </button>
              </li>
            );
          })}
        </ul>
        {error && (
          <p className="relative z-[1] m-0 text-[13.5px] font-semibold" style={{ color: "var(--t-warn)" }}>
            {error}
          </p>
        )}
      </div>
    </div>,
    document.body
  );
}
