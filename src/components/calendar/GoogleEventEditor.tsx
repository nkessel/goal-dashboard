"use client";

import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useAppRouter as useRouter } from "@/lib/use-app-router";
import type { GoogleCalendarEvent } from "@/lib/google-calendar";
import { updateGoogleEventAction } from "@/app/actions";
import { cleanEventDescription } from "@/lib/event-text";
import { useEscape } from "@/lib/use-escape";
import { CloseIcon } from "@/components/ui/Icons";
import { PillTrays } from "@/components/ui/PillTrays";
import { EditorHeader } from "@/components/tasks/editor/EditorHeader";
import { AutoGrowText } from "@/components/tasks/editor/AutoGrowText";
import { FactCaret, PinGlyph } from "@/components/tasks/editor/glyphs";
import { fieldStyleFor } from "@/components/tasks/editor/style";
import { slotWords } from "@/components/tasks/editor/dates";
import { MiniCalendar } from "./MiniCalendar";

type Slot = { start: string; end: string };

/**
 * His own Google event, edited in the quest editor's frame (owner, Dec 2, TK-3 A: "in the same editor as quests;
 * Save writes the change to Google Calendar"). The same dialog, header, title field, description box, quick-detail
 * pills and trays as `QuestEditorDialog`, with only what an event has: its title, the When pill (the small calendar,
 * where a tap picks the day and time and dragging its foot sets the end), the Location pill and the description.
 * No portrait, XP, coins, board, sub-quests or stats (left out, not greyed). Save sends only what changed.
 * Opened from the event's popup (`GoogleEventChip`), for events that are his to change and not all-day.
 */
export function GoogleEventEditor({ event, theme = "adventure", onClose }: { event: GoogleCalendarEvent; theme?: "calm" | "adventure"; onClose: () => void }) {
  const isAdventure = theme === "adventure";
  const router = useRouter();
  const fieldStyle = fieldStyleFor(isAdventure);
  const startDescription = cleanEventDescription(event.description) ?? "";
  const startSlot: Slot = { start: event.start, end: event.end };
  const [title, setTitle] = useState(event.title);
  const [description, setDescription] = useState(startDescription);
  const [place, setPlace] = useState(event.location ?? "");
  const [slot, setSlot] = useState<Slot>(startSlot);
  const [open, setOpen] = useState<"when" | "place" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const [phase, setPhase] = useState<"open" | "closing">("open");
  const [confirmLeave, setConfirmLeave] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const moved = slot.start !== startSlot.start || slot.end !== startSlot.end;
  const changed = title.trim() !== event.title || description !== startDescription || place.trim() !== (event.location ?? "") || moved;
  const minutes = Math.max(15, Math.round((new Date(slot.end).getTime() - new Date(slot.start).getTime()) / 60_000));

  function close() {
    if (phase === "closing") return;
    setConfirmLeave(false);
    setPhase("closing");
    setTimeout(onClose, 180);
  }
  /** Changes not saved yet: ask first (keep editing, discard, or save). */
  function requestClose() {
    if (changed && !saving) setConfirmLeave(true);
    else close();
  }
  useEscape(() => (open ? setOpen(null) : requestClose()));

  function save() {
    if (!title.trim() || saving) return;
    if (!changed) return close();
    setError(null);
    startSaving(async () => {
      try {
        await updateGoogleEventAction(event.id, event.calendarId ?? "primary", {
          ...(title.trim() !== event.title ? { title: title.trim() } : {}),
          ...(moved ? { startISO: slot.start, endISO: slot.end } : {}),
          ...(description !== startDescription ? { description } : {}),
          ...(place.trim() !== (event.location ?? "") ? { location: place.trim() || null } : {}),
        });
        router.refresh();
        close();
      } catch (e) {
        setConfirmLeave(false);
        setError(e instanceof Error ? e.message : "Couldn't save it to Google Calendar.");
      }
    });
  }

  // Ctrl/⌘+S and Ctrl/⌘+Enter save, as in the quest editor.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey) || !(e.key === "s" || e.key === "S" || e.key === "Enter")) return;
    if (e.target instanceof Element && e.target.closest("[data-feedback-root]")) return;
    e.preventDefault();
    save();
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const calendarName = event.calendarName || (event.calendarId && event.calendarId !== "primary" ? event.calendarId : "My calendar");

  return createPortal(
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${phase === "closing" ? "overlay-fade-out" : "overlay-fade-in"}`}
      style={{ background: "var(--t-overlay)" }}
      onClick={(e) => {
        e.stopPropagation();
        // A tap outside first just leaves the field you're in; then it asks before closing (when something changed).
        const a = document.activeElement as HTMLElement | null;
        if (a && panelRef.current?.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName)) return a.blur();
        requestClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Edit event"
        data-event-editor
        onClick={(e) => {
          e.stopPropagation();
          if (confirmLeave) setConfirmLeave(false);
        }}
        className={`relative flex max-h-[94dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl parchment parchment-framed shadow-2xl ${phase === "closing" ? "sheet-minimize-out" : "sheet-slide-up-in"}`}
        style={{
          background: isAdventure ? "var(--t-panel)" : "var(--t-card)",
          border: `2px solid ${isAdventure ? "var(--t-panel-border)" : "var(--t-card-border)"}`,
          color: "var(--t-ink)",
        }}
      >
        {confirmLeave && (
          <div role="alertdialog" aria-label="Leave without saving?" className="card-pop-in absolute inset-x-3 bottom-3 z-30 flex flex-wrap items-center gap-2 rounded-xl px-3.5 py-2.5" style={{ background: "rgba(20,14,6,.94)", border: "1px solid rgba(242,210,126,.55)", boxShadow: "0 8px 24px rgba(0,0,0,.45)" }}>
            {/* Its own line on a phone, so the words never wrap word by word beside the buttons. */}
            <span className="w-full min-w-0 text-[14.5px] min-[480px]:w-auto min-[480px]:flex-1" style={{ color: "#f6ecd2" }}>
              Leave without saving?
            </span>
            <span className="ml-auto flex items-center gap-2">
            <button type="button" onClick={() => setConfirmLeave(false)} className="h-9 rounded-full px-2.5 text-[13.5px] underline" style={{ color: "rgba(246,236,210,.8)" }}>
              Keep editing
            </button>
            <button type="button" onClick={close} className="h-9 rounded-full px-2.5 text-[13.5px] underline" style={{ color: "#f0b8a8" }}>
              Discard
            </button>
            <button type="button" autoFocus onClick={save} disabled={saving || !title.trim()} className="h-9 rounded-full px-3.5 text-[13.5px] font-bold disabled:opacity-50" style={{ background: "var(--t-gold)", color: "#2a1c10" }}>
              Save
            </button>
            </span>
          </div>
        )}
        <div className="qe-body relative z-[1] flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-4">
          <EditorHeader
            isAdventure={isAdventure}
            heading={
              <span className="flex min-w-0 items-center gap-1.5">
                Edit event
                <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: event.color ?? "#4f6d3c" }} />
                <span className="truncate text-[13.5px] font-normal">{calendarName}</span>
              </span>
            }
            toolbar={null}
            arranging={false}
            requestClose={requestClose}
          />

          <div className="flex flex-col gap-1.5">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Event title"
              aria-label="Title"
              enterKeyHint="done"
              className="h-10 min-w-0 rounded-lg border px-2.5 text-[16px] font-semibold"
              style={fieldStyle}
            />
            <AutoGrowText value={description} onChange={setDescription} minRows={2} placeholder="Description (optional)" ariaLabel="Description" className="rounded-lg border px-2.5 py-1.5 text-[15px]" style={fieldStyle} />
          </div>

          <PillTrays open={!!open}>
            <div className="contents" role="group" aria-label="Quick details">
              <button type="button" onClick={() => setOpen((o) => (o === "when" ? null : "when"))} aria-expanded={open === "when"} aria-label={`When: ${slotWords(slot)}. Change it`} className="qe-fact flex h-9 items-center gap-1.5 rounded-full px-3 text-[13.5px] font-semibold" style={{ border: "1px solid rgba(139,112,64,.75)" }} data-open={open === "when" ? "true" : undefined}>
                {/* eslint-disable-next-line @next/next/no-img-element -- card glyph */}
                <img src="/design/ui-calendar.png" alt="" width={14} height={14} className="h-3.5 w-3.5 shrink-0" />
                <span className="max-w-[210px] truncate tabular-nums">{slotWords(slot)}</span>
                <FactCaret open={open === "when"} />
              </button>
              <button type="button" onClick={() => setOpen((o) => (o === "place" ? null : "place"))} aria-expanded={open === "place"} aria-label={place.trim() ? `Location: ${place.trim()}` : "Add a location"} className="qe-fact flex h-9 items-center gap-1 rounded-full px-2.5 text-[13.5px] font-semibold" data-open={open === "place" ? "true" : undefined}>
                <PinGlyph />
                <span className="max-w-[150px] truncate">{place.trim() || "Location"}</span>
              </button>
            </div>
            {open === "when" && (
              <div data-pill-tray className="reveal qe-fact-panel pill-tray-box flex flex-col gap-2 rounded-xl p-3">
                {/* The real calendar, small: tap a spot for the day and time, drag the block, drag its foot for the end. */}
                <MiniCalendar title={title.trim() || event.title} minutes={minutes} value={slot} onChange={setSlot} hideEventId={event.id} theme={theme} />
                <div className="flex min-h-8 flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-[13px] tabular-nums" style={{ color: "var(--t-ink)" }}>
                    {slotWords(slot)}
                  </span>
                  {moved && (
                    <button type="button" onClick={() => setSlot(startSlot)} className="text-[12.5px] font-semibold underline underline-offset-2" style={{ color: "var(--t-ink-soft)" }}>
                      Undo
                    </button>
                  )}
                  <button type="button" onClick={() => setOpen(null)} className="qe-fact ml-auto h-8 rounded-full px-3 text-[12.5px] font-semibold" data-open={moved ? "true" : undefined}>
                    Done
                  </button>
                </div>
              </div>
            )}
            {open === "place" && (
              <div data-pill-tray className="reveal qe-fact-panel pill-tray-box flex flex-col gap-2 rounded-xl p-3">
                <div className="flex items-center gap-2">
                  <PinGlyph />
                  <input
                    autoFocus
                    value={place}
                    onChange={(e) => setPlace(e.target.value)}
                    placeholder="Where? (e.g. Natick library)"
                    aria-label="Where it happens"
                    onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), setOpen(null))}
                    className="h-9 min-w-0 flex-1 rounded-lg border px-2 text-[16px]"
                    style={fieldStyle}
                  />
                  {place && (
                    <button type="button" onClick={() => (setPlace(""), setOpen(null))} aria-label="No location" className="h-9 w-7 shrink-0 text-[18px] leading-none" style={{ color: "var(--t-ink-soft)" }}>
                      <CloseIcon size={11} />
                    </button>
                  )}
                </div>
              </div>
            )}
          </PillTrays>

          {error && (
            <p role="alert" className="m-0 text-sm" style={{ color: "var(--t-warn)" }}>
              {error}
            </p>
          )}

          <div className="qe-actions flex items-center justify-end gap-2 pt-1">
            <button type="button" onClick={save} disabled={saving || !title.trim()} data-changed={changed ? "" : undefined} className="qe-save h-10 rounded-full px-5 text-[15px] font-semibold disabled:opacity-50">
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
