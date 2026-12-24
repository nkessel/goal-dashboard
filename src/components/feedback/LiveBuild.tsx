"use client";

import { useEffect, useRef, useState } from "react";
import { ToucanArt } from "@/components/toucan/ToucanArt";
import type { AskOption, BuildAnswer, LiveBuild } from "@/lib/data/live-builds";

/**
 * A live build in the feedback box (owner's picks, Dec 23): the box turns into the build (Live 2A), shows
 * plain steps with the toucan's explanation under them, which folds away (3D), asks "Show mockups" or
 * "Build it" when it's unsure how something should look (4D), offers what's already built or mocked up
 * with See it (7A, 9A), and ends live with Reload and Undo. Minimized, it's a bubble by the feedback button.
 */

export const LIVE_KEY = "feedback-live-build";
const EXPLAIN_KEY = "feedback-live-explain";
const OPEN_STATES = ["queued", "running", "asking"];

type Fetched = { canBuild: boolean; build: LiveBuild | null };

export async function fetchBuild(id?: string | null): Promise<Fetched> {
  const r = await fetch(`/api/feedback/build${id ? `?id=${id}` : ""}`, { cache: "no-store" });
  if (!r.ok) return { canBuild: false, build: null };
  return (await r.json()) as Fetched;
}

async function act(body: Record<string, unknown>): Promise<LiveBuild | null> {
  const r = await fetch("/api/feedback/build", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = (await r.json().catch(() => ({ ok: false, error: "Couldn't send that." }))) as { ok: boolean; build?: LiveBuild | null; error?: string };
  if (!j.ok) throw new Error(j.error ?? "Couldn't send that.");
  return j.build ?? null;
}

/** Reads the build every couple of seconds while it's under way, less often once it's done. */
export function useLiveBuild(id: string | null, initial: LiveBuild | null) {
  const [build, setBuild] = useState<LiveBuild | null>(initial);
  const [now, setNow] = useState(0);
  if (initial && initial.id !== build?.id && initial.id === id) setBuild(initial);
  const open = !!build && OPEN_STATES.includes(build.status);
  useEffect(() => {
    if (!id) return;
    let alive = true;
    let t: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const j = await fetchBuild(id);
        if (alive && j.build) setBuild(j.build);
      } catch {
        /* offline for a moment: try again next time */
      }
      if (alive) setNow(Date.now());
      if (alive) t = setTimeout(tick, document.visibilityState === "visible" ? (open ? 2000 : 15000) : 20000);
    };
    void tick();
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [id, open]);
  return { build, setBuild, now };
}

const ago = (iso: string, now: number) => {
  if (!now) return "";
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  return m < 1 ? "just now" : m === 1 ? "1 min ago" : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
};

export function titleOf(b: LiveBuild): string {
  if (b.status === "queued") return b.undoOf ? "Undo waits its turn" : "Waiting its turn";
  if (b.status === "running") return b.undoOf ? "Taking it back" : "Building your note";
  if (b.status === "asking") return b.ask?.kind === "match" ? (b.ask.match?.state === "live" ? "Already live" : "Already waiting on you") : b.ask?.kind === "mockups" ? "Pick a look" : "A quick question";
  if (b.status === "done") return b.undoOf ? "Taken back" : "It's live";
  if (b.status === "stopped") return "Stopped";
  return "It didn't work";
}

/** The bubble's words, minimized (Live 2A). */
export function bubbleOf(b: LiveBuild): string {
  if (b.status === "asking") return "A question for you";
  if (b.status === "queued") return "Waiting its turn";
  if (b.status === "running") return `Building · ${Math.min(b.step + 1, b.steps.length)} of ${b.steps.length}`;
  if (b.status === "done") return b.undoOf ? "Taken back" : "It's live";
  return b.status === "stopped" ? "Stopped" : "Didn't work";
}

export function LiveBuildPanel({
  build,
  setBuild,
  now,
  isAdventure,
  onMinimize,
  onClose,
}: {
  build: LiveBuild;
  setBuild: (b: LiveBuild) => void;
  now: number;
  isAdventure: boolean;
  onMinimize: () => void;
  onClose: () => void;
}) {
  const [explainShown, setExplainShown] = useState(true);
  const [seeing, setSeeing] = useState(false);
  const [noting, setNoting] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const loadedPref = useRef(false);
  useEffect(() => {
    if (loadedPref.current) return;
    loadedPref.current = true;
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the fold's last state lives on this device
      if (window.localStorage.getItem(EXPLAIN_KEY) === "hidden") setExplainShown(false);
    } catch {
      /* storage unavailable */
    }
  }, []);
  function toggleExplain() {
    setExplainShown((v) => {
      try {
        window.localStorage.setItem(EXPLAIN_KEY, v ? "hidden" : "shown");
      } catch {
        /* storage unavailable */
      }
      return !v;
    });
  }
  async function run(body: Record<string, unknown>) {
    setBusy(true);
    setErr(null);
    try {
      const b = await act({ id: build.id, ...body });
      if (b) setBuild(b);
      setSeeing(false);
      setNoting(false);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't send that.");
    } finally {
      setBusy(false);
    }
  }
  const answer = (choice: BuildAnswer["choice"], extra: { code?: string; note?: string } = {}) => run({ action: "answer", choice, ...extra });

  const ink = isAdventure ? "#2a1c10" : "var(--t-ink)";
  const soft = "var(--t-ink-soft)";
  const gold = isAdventure ? "#8a6116" : "var(--t-accent)";
  const mainBtn = "hover-glow flex min-h-10 w-full items-center justify-center rounded-full px-4 text-[14.5px] font-bold disabled:opacity-55";
  const mainStyle = isAdventure
    ? { background: "radial-gradient(circle at 35% 30%, #f6dc8e, #d9b45f 55%, #a88a3f)", color: "#2a1c10", border: "1.5px solid #6b4a12" }
    : { background: "var(--t-accent)", color: "#fff" };
  const ghostBtn = "flex min-h-10 w-full items-center justify-center rounded-full px-4 text-[14.5px] font-semibold hover:bg-black/[.04] disabled:opacity-55";
  const ghostStyle = { border: `1.5px solid ${isAdventure ? "#b89a55" : "var(--t-card-border)"}`, color: ink };
  const open = OPEN_STATES.includes(build.status);
  const ask = build.status === "asking" ? build.ask : null;
  const answered = !!build.answer;
  const doneCount = build.status === "done" ? build.steps.length : build.step;

  const iconBtn = "flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-black/5";
  const iconInk = isAdventure ? "#6b4a12" : soft;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative z-[2] flex shrink-0 items-center gap-1 pb-0.5 pl-3.5 pr-1.5 pt-2">
        <span className={`flex min-w-0 flex-1 items-center gap-1.5 py-1 ${isAdventure ? "font-display text-[17px]" : "text-base font-bold"}`} style={{ color: ink }}>
          <StatusMark status={build.status} gold={gold} />
          <span className="truncate" aria-live="polite">
            {titleOf(build)}
          </span>
        </span>
        <button type="button" onClick={onMinimize} aria-label="Minimize" title="Minimize: it keeps going, as a bubble by the feedback button" className={iconBtn} style={{ color: iconInk }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M5 18h14" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          </svg>
        </button>
        <button type="button" onClick={open ? onMinimize : onClose} aria-label={open ? "Close (it keeps going)" : "Close"} title={open ? "Close: it keeps going, as a bubble" : "Close"} className={iconBtn} style={{ color: iconInk }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div className="feedback-scroll relative z-[1] flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-3.5 pb-3">
        <p className="m-0 text-[13px] leading-snug" style={{ color: soft }}>
          {build.status === "queued"
            ? build.ahead > 0
              ? `Starts when the one before it finishes.`
              : "Starting…"
            : build.status === "done" || build.status === "failed" || build.status === "stopped"
              ? build.finishedAt
                ? `Finished ${ago(build.finishedAt, now)}`
                : ""
              : `Started ${ago(build.createdAt, now)}`}
          {build.note && (
            <>
              {" · "}
              <i>“{build.note}”</i>
            </>
          )}
        </p>

        {/* The steps, ticking off (Live 3D). */}
        {build.status !== "done" && (
          <ol className="m-0 flex list-none flex-col gap-1 p-0" aria-label="Steps">
            {build.steps.map((s, i) => {
              const state = i < doneCount ? "done" : i === doneCount && open && build.status !== "queued" ? "now" : "wait";
              return (
                <li key={i} className="due-in flex items-center gap-2 text-[14.5px] leading-tight" style={{ color: state === "wait" ? soft : ink, fontWeight: state === "now" ? 650 : 400, opacity: state === "wait" ? 0.75 : 1 }}>
                  <StepDot state={state} gold={gold} />
                  {s}
                </li>
              );
            })}
          </ol>
        )}

        {/* The toucan's words: what it's doing, in a sentence or two. Folds away (owner: "Hide the explanation"). */}
        {build.explain && (explainShown ? (
          <div className="reveal flex items-start gap-2">
            <span className="mt-0.5 shrink-0" aria-hidden>
              <ToucanArt size={30} />
            </span>
            <p className="m-0 rounded-[4px_14px_14px_14px] px-2.5 py-1.5 text-[14px] leading-snug" style={{ background: isAdventure ? "rgba(255,250,235,.75)" : "var(--t-bg)", border: `1.5px solid ${isAdventure ? "#cdb57a" : "var(--t-card-border)"}`, color: ink }}>
              {build.explain}
            </p>
          </div>
        ) : null)}
        {build.explain && (
          <button type="button" onClick={toggleExplain} className="self-start text-[13px] font-semibold underline underline-offset-[3px]" style={{ color: gold }}>
            {explainShown ? "Hide the explanation" : "Show the explanation"}
          </button>
        )}

        {/* It's unsure how it should look (Live 4D): see mockups first, or just build it. */}
        {ask?.kind === "look" && !answered && (
          <div className="reveal flex flex-col gap-1.5">
            <p className="m-0 text-[14.5px] leading-snug" style={{ color: ink }}>
              {ask.text}
            </p>
            <button type="button" disabled={busy} onClick={() => answer("mockups")} className={mainBtn} style={mainStyle}>
              Show mockups
            </button>
            <button type="button" disabled={busy} onClick={() => answer("build")} className={ghostBtn} style={ghostStyle}>
              Build it
            </button>
          </div>
        )}

        {/* Mockups to pick from: tap one and it builds that. */}
        {ask?.kind === "mockups" && !answered && (
          <div className="reveal flex flex-col gap-1.5">
            <p className="m-0 text-[14.5px] leading-snug" style={{ color: ink }}>
              {ask.text}
            </p>
            <Options options={ask.options ?? []} busy={busy} isAdventure={isAdventure} onPick={(code) => answer("pick", { code })} />
          </div>
        )}

        {/* It's already built, mocked up or live (Live 7A); See it opens it right here (9A). */}
        {ask?.kind === "match" && !answered && (
          <div className="reveal flex flex-col gap-1.5">
            <p className="m-0 text-[14.5px] leading-snug" style={{ color: ink }}>
              {ask.text}
            </p>
            {seeing ? (
              <div className="reveal flex flex-col gap-1.5">
                {ask.match?.state === "mockup" && ask.options?.length ? (
                  <Options options={ask.options} busy={busy} isAdventure={isAdventure} onPick={(code) => answer("pick", { code })} />
                ) : (
                  <>
                    {!!ask.match?.images?.length && (
                      <div className="grid grid-cols-2 gap-1.5">
                        {ask.match.images.slice(0, 4).map((im) => (
                          <a key={im.url} href={im.url} target="_blank" rel="noreferrer" className="flex flex-col gap-0.5 text-center text-[12px] font-semibold" style={{ color: soft }}>
                            {/* eslint-disable-next-line @next/next/no-img-element -- a review screenshot */}
                            <img src={im.url} alt={im.label} className="aspect-[3/4] w-full rounded-lg object-cover object-top" style={{ border: `1.5px solid ${isAdventure ? "#c8ac6a" : "var(--t-card-border)"}` }} />
                            {im.label}
                          </a>
                        ))}
                      </div>
                    )}
                    {ask.match?.state !== "live" && (
                      <button type="button" disabled={busy} onClick={() => answer("ok")} className={mainBtn} style={mainStyle}>
                        OK it, make it live
                      </button>
                    )}
                    {noting ? (
                      <div className="reveal flex flex-col gap-1.5">
                        <textarea
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          autoFocus
                          aria-label="Your note"
                          placeholder="What should change?"
                          className="bare-input min-h-[64px] w-full resize-none border-0 border-b-[1.5px] bg-transparent px-0.5 py-1 text-[16px] leading-snug outline-none"
                          style={{ borderColor: "#b89a55", color: ink }}
                        />
                        <button type="button" disabled={busy || !note.trim()} onClick={() => answer("note", { note: note.trim() })} className={ghostBtn} style={ghostStyle}>
                          Send note
                        </button>
                      </div>
                    ) : (
                      <button type="button" onClick={() => setNoting(true)} className={ghostBtn} style={ghostStyle}>
                        Add a note
                      </button>
                    )}
                  </>
                )}
                {ask.match?.review_url && (
                  <a href={ask.match.review_url} target="_blank" rel="noreferrer" className="self-center text-[13px] font-semibold underline underline-offset-[3px]" style={{ color: gold }}>
                    Open the full review
                  </a>
                )}
              </div>
            ) : (
              <>
                <button type="button" onClick={() => setSeeing(true)} className={mainBtn} style={mainStyle}>
                  See it
                </button>
                {ask.match?.state === "built" && (
                  <button type="button" disabled={busy} onClick={() => answer("ok")} className={ghostBtn} style={ghostStyle}>
                    OK it, make it live
                  </button>
                )}
                <button type="button" disabled={busy} onClick={() => answer("not-same")} className={ghostBtn} style={ghostStyle}>
                  Not the same, build mine
                </button>
              </>
            )}
          </div>
        )}
        {ask && answered && (
          <p className="m-0 text-[13.5px] italic" style={{ color: soft }} role="status">
            Got it. Carrying on…
          </p>
        )}

        {/* Done: it's live (Live 4D). Reload to use it; Undo takes it back. */}
        {build.status === "done" && (
          <div className="reveal flex flex-col gap-1.5">
            {build.result && (
              <p className="m-0 text-[14.5px] leading-snug" style={{ color: ink }}>
                {build.result}
              </p>
            )}
            <button type="button" onClick={() => window.location.reload()} className={mainBtn} style={mainStyle}>
              Reload to use it
            </button>
            {!build.undoOf && (
              <button type="button" disabled={busy} onClick={() => run({ action: "undo" })} className={ghostBtn} style={ghostStyle}>
                Undo this change
              </button>
            )}
          </div>
        )}
        {(build.status === "failed" || build.status === "stopped") && build.result && (
          <p className="m-0 text-[14px] leading-snug" style={{ color: ink }}>
            {build.result}
          </p>
        )}

        {err && (
          <p className="m-0 text-[13px]" style={{ color: "var(--t-warn)" }} role="alert">
            {err}
          </p>
        )}

        {/* Stop sits quietly at the end, and asks on the same line. */}
        {open && !build.stopRequested && (
          <div className="mt-0.5 flex items-center justify-center gap-3 text-[13px]" style={{ color: soft }}>
            {confirmStop ? (
              <>
                <span>Stop this build?</span>
                <button type="button" disabled={busy} onClick={() => (setConfirmStop(false), void run({ action: "stop" }))} className="font-semibold underline underline-offset-[3px]" style={{ color: "var(--t-warn)" }}>
                  Stop
                </button>
                <button type="button" onClick={() => setConfirmStop(false)} className="font-semibold underline underline-offset-[3px]">
                  Keep going
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setConfirmStop(true)} className="underline underline-offset-[3px]">
                Stop building
              </button>
            )}
          </div>
        )}
        {open && build.stopRequested && (
          <p className="m-0 text-center text-[13px] italic" style={{ color: soft }}>
            Stopping after this step…
          </p>
        )}
      </div>
    </div>
  );
}

function Options({ options, busy, isAdventure, onPick }: { options: AskOption[]; busy: boolean; isAdventure: boolean; onPick: (code: string) => void }) {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {options.slice(0, 4).map((o) => (
        <button
          key={o.code}
          type="button"
          disabled={busy}
          onClick={() => onPick(o.code)}
          className="flex flex-col items-stretch gap-1 rounded-xl p-1.5 text-left hover:bg-black/[.04] disabled:opacity-55"
          style={{ border: `1.5px solid ${isAdventure ? "#c8ac6a" : "var(--t-card-border)"}` }}
          title={`Build ${o.code}`}
        >
          {o.image && (
            // eslint-disable-next-line @next/next/no-img-element -- a mockup picture
            <img src={o.image} alt="" className="aspect-[3/4] w-full rounded-lg object-cover object-top" />
          )}
          <span className="text-[11px] font-bold" style={{ color: "var(--t-ink-soft)" }}>
            {o.code}
          </span>
          <span className="text-[13.5px] font-semibold leading-tight" style={{ color: "var(--t-ink)" }}>
            {o.label}
          </span>
          {o.note && (
            <span className="text-[12px] leading-snug" style={{ color: "var(--t-ink-soft)" }}>
              {o.note}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/** A round step mark: a gold tick when done, a turning ring for the step under way, an empty ring after. */
function StepDot({ state, gold }: { state: "done" | "now" | "wait"; gold: string }) {
  if (state === "done")
    return (
      <span aria-label="done" className="flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-full" style={{ background: gold }}>
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M5 12.5l4.5 4.5L19 7.5" stroke="#fff8e6" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  if (state === "now") return <span aria-label="under way" className="live-spin h-[17px] w-[17px] shrink-0 rounded-full border-2" style={{ borderColor: gold, borderTopColor: "transparent" }} />;
  return <span aria-label="to do" className="h-[17px] w-[17px] shrink-0 rounded-full border-[1.6px]" style={{ borderColor: "#b89a55" }} />;
}

function StatusMark({ status, gold }: { status: string; gold: string }) {
  if (status === "running" || status === "queued") return <span aria-hidden className="live-spin h-[16px] w-[16px] shrink-0 rounded-full border-2" style={{ borderColor: gold, borderTopColor: "transparent" }} />;
  if (status === "asking")
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0">
        <circle cx="12" cy="12" r="9" stroke={gold} strokeWidth="1.9" />
        <path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.5v.4" stroke={gold} strokeWidth="1.9" strokeLinecap="round" />
        <circle cx="12" cy="16.8" r="1.1" fill={gold} />
      </svg>
    );
  if (status === "done")
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0">
        <path d="M5 12.5l4.5 4.5L19 7.5" stroke={gold} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0">
      <circle cx="12" cy="12" r="9" stroke={gold} strokeWidth="1.9" />
      <path d="M12 7.5v5.5" stroke={gold} strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="12" cy="16.6" r="1.2" fill={gold} />
    </svg>
  );
}
