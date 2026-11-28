"use client";

import { useSyncExternalStore } from "react";

/**
 * The meditation timer (owner, Nov 28: MT-1A, MT-7A): a stopwatch per habit that counts up, kept in this browser so a
 * running sit survives a reload (as focus-timer.ts does for Engage Quest) and carries over between the card and full
 * screen. It never keeps the screen awake (OX-2B). Bells (MX-3A) ring from here, once, however many views show the sit.
 */
export type SitState = {
  /** Seconds banked before the current run. */
  elapsed: number;
  /** When the current run started (ms), or null while paused. */
  runStart: number | null;
  /** Ring a bell every this many minutes; null = none. Set when the sit starts. */
  every: number | null;
  /** How many of those bells have rung. */
  rung: number;
};

const KEY = "sit-timers";
let state: Record<string, SitState> = {};
let loaded = false;
const listeners = new Set<() => void>();
let ticker: number | undefined;

function emit() {
  listeners.forEach((l) => l());
}

function persist() {
  try {
    if (Object.keys(state).length === 0) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable */
  }
}

function parse(raw: string | null): Record<string, SitState> {
  try {
    const v = JSON.parse(raw ?? "{}") as Record<string, Partial<SitState>>;
    const out: Record<string, SitState> = {};
    for (const [k, s] of Object.entries(v)) {
      if (!s || typeof s.elapsed !== "number") continue;
      out[k] = { elapsed: s.elapsed, runStart: typeof s.runStart === "number" ? s.runStart : null, every: typeof s.every === "number" && s.every > 0 ? s.every : null, rung: typeof s.rung === "number" ? s.rung : 0 };
    }
    return out;
  } catch {
    return {};
  }
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    state = parse(window.localStorage.getItem(KEY));
  } catch {
    /* storage unavailable */
  }
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    state = parse(e.newValue);
    emit();
  });
  keepTicking();
}

export function sitSpent(s: SitState | undefined, now: number) {
  if (!s) return 0;
  return s.elapsed + (s.runStart !== null ? Math.max(0, now - s.runStart) / 1000 : 0);
}

function put(id: string, next: SitState | null) {
  const copy = { ...state };
  if (next) copy[id] = next;
  else delete copy[id];
  state = copy;
  persist();
  emit();
  keepTicking();
}

/** One interval for the whole app: rings the repeating bell of any running sit. */
function keepTicking() {
  if (typeof window === "undefined") return;
  const any = Object.values(state).some((s) => s.runStart !== null && s.every);
  if (any && ticker === undefined) {
    ticker = window.setInterval(() => {
      const now = Date.now();
      for (const [id, s] of Object.entries(state)) {
        if (s.runStart === null || !s.every) continue;
        const due = Math.floor(sitSpent(s, now) / (s.every * 60));
        if (due > s.rung) {
          ringBell();
          put(id, { ...s, rung: due });
        }
      }
    }, 500);
  } else if (!any && ticker !== undefined) {
    window.clearInterval(ticker);
    ticker = undefined;
  }
}

export function getSit(id: string): SitState | undefined {
  load();
  return state[id];
}

/** Begin (or resume) a sit. Call it from a tap: the first bell needs one to be allowed to sound. */
export function startSit(id: string, cfg: { bellStart: boolean; every: number | null }) {
  load();
  const now = Date.now();
  const cur = state[id];
  unlockAudio();
  if (!cur) {
    if (cfg.bellStart) ringBell();
    put(id, { elapsed: 0, runStart: now, every: cfg.every && cfg.every > 0 ? cfg.every : null, rung: 0 });
  } else if (cur.runStart === null) put(id, { ...cur, runStart: now });
}

export function pauseSit(id: string) {
  load();
  const cur = state[id];
  if (cur && cur.runStart !== null) put(id, { ...cur, elapsed: sitSpent(cur, Date.now()), runStart: null });
}

/** Forget the sit (saved, or reset). */
export function clearSit(id: string) {
  load();
  if (state[id]) put(id, null);
}

export function useSit(id: string): SitState | undefined {
  return useSyncExternalStore(
    (l) => {
      load();
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => (loaded ? state[id] : undefined),
    () => undefined
  );
}

// A soft bell, made with Web Audio (no sound file): a sine with a quiet fifth above it, ringing out.
let audio: AudioContext | null = null;
function unlockAudio() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    audio ??= new AC();
    if (audio.state === "suspended") void audio.resume();
  } catch {
    /* no audio */
  }
}
export function ringBell() {
  try {
    unlockAudio();
    if (!audio) return;
    const t = audio.currentTime;
    for (const [freq, gain, len] of [[528, 0.16, 3.2], [792, 0.05, 2.2], [1320, 0.02, 1.2]] as const) {
      const osc = audio.createOscillator();
      const g = audio.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      osc.connect(g).connect(audio.destination);
      osc.start(t);
      osc.stop(t + len + 0.05);
    }
  } catch {
    /* no audio */
  }
}
