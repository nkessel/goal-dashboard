"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Speak a note instead of typing it (owner's pick, Live 6C): tap the mic, talk, tap again. The recording is
 * written out on the server and added to the end of the note. Hidden where the browser can't record.
 */
export function Dictate({ onText }: { onText: (text: string) => void }) {
  const [state, setState] = useState<"idle" | "rec" | "busy">("idle");
  const [err, setErr] = useState<string | null>(null);
  const [can, setCan] = useState(false);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- whether this browser can record is only known here
    setCan(typeof window !== "undefined" && typeof window.MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia);
    return () => rec.current?.stream.getTracks().forEach((t) => t.stop());
  }, []);
  if (!can) return null;

  async function start() {
    setErr(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported?.(t));
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      chunks.current = [];
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        void send(new Blob(chunks.current, { type: r.mimeType || type || "audio/webm" }));
      };
      r.start();
      rec.current = r;
      setState("rec");
    } catch {
      setErr("The microphone isn't allowed.");
    }
  }
  async function send(blob: Blob) {
    setState("busy");
    try {
      const fd = new FormData();
      fd.append("audio", blob, blob.type.includes("mp4") ? "note.m4a" : "note.webm");
      const r = await fetch("/api/feedback/transcribe", { method: "POST", body: fd });
      const j = (await r.json().catch(() => ({ ok: false }))) as { ok: boolean; text?: string; error?: string };
      if (j.ok && j.text?.trim()) onText(j.text.trim());
      else setErr(j.error ?? "Couldn't hear that. Try again?");
    } catch {
      setErr("Couldn't send the recording.");
    } finally {
      setState("idle");
    }
  }
  const label = state === "rec" ? "Stop and write it out" : state === "busy" ? "Writing it out…" : "Speak your note";
  return (
    <>
      {err && (
        <span className="text-[12.5px]" style={{ color: "var(--t-warn)" }} role="alert">
          {err}
        </span>
      )}
      <button
        type="button"
        onClick={() => (state === "rec" ? rec.current?.stop() : state === "idle" ? void start() : undefined)}
        disabled={state === "busy"}
        title={label}
        aria-label={label}
        aria-pressed={state === "rec"}
        className="relative flex h-8 w-8 items-center justify-center rounded-full hover:bg-black/[.06] disabled:opacity-60"
        style={{ color: state === "rec" ? "#b5452c" : "var(--t-ink-soft)", background: state === "rec" ? "rgba(181,69,44,.12)" : undefined }}
      >
        {state === "busy" ? (
          <span aria-hidden className="live-spin h-4 w-4 rounded-full border-2" style={{ borderColor: "#8a6116", borderTopColor: "transparent" }} />
        ) : (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
            <rect x="9" y="3" width="6" height="11" rx="3" stroke="currentColor" strokeWidth="2" fill={state === "rec" ? "currentColor" : "none"} />
            <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        )}
      </button>
    </>
  );
}
