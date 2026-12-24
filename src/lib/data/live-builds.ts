import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import { fireRun } from "@/lib/data/feedback-run";

/**
 * Live builds (owner, Dec 18: "put in a feedback in the app, and then see the ai terminal work on it in
 * real time, and the user can use it with the change"; his picks Live 1 to 9, Dec 23). A note sent with
 * "Build it now" gets a row in feedback_builds; the owner's Claude Code scheduled task builds it, reporting
 * each step through live_build_report (see docs/LIVE-BUILDS.md); the feedback box reads it here.
 */

export type BuildStatus = "queued" | "running" | "asking" | "done" | "failed" | "stopped";
export type AskOption = { code: string; label: string; note?: string; image?: string };
export type BuildAsk = {
  /** look: "This could look a few ways" (Show mockups / Build it). mockups: pick one. match: it's already built, mocked up or live. */
  kind: "look" | "mockups" | "match";
  text: string;
  options?: AskOption[];
  match?: { title: string; state: "built" | "mockup" | "live"; where?: string; images?: { url: string; label: string }[]; review_url?: string };
};
export type BuildAnswer = { choice: "mockups" | "build" | "ok" | "not-same" | "pick" | "note"; code?: string; note?: string; at: string };
export type LiveBuild = {
  id: string;
  noteId: string | null;
  status: BuildStatus;
  steps: string[];
  step: number;
  explain: string | null;
  ask: BuildAsk | null;
  answer: BuildAnswer | null;
  result: string | null;
  kind: "fix" | "design" | null;
  undoOf: string | null;
  stopRequested: boolean;
  createdAt: string;
  finishedAt: string | null;
  /** The note's first words, for the box's title line. */
  note: string | null;
  /** Builds ahead of this one, while it waits its turn. */
  ahead: number;
};

const COLS = "id, note_id, status, steps, step, explain, ask, answer, result, kind, undo_of, stop_requested, created_at, finished_at";
type Row = {
  id: string;
  note_id: string | null;
  status: BuildStatus;
  steps: string[] | null;
  step: number | null;
  explain: string | null;
  ask: BuildAsk | null;
  answer: BuildAnswer | null;
  result: string | null;
  kind: "fix" | "design" | null;
  undo_of: string | null;
  stop_requested: boolean | null;
  created_at: string;
  finished_at: string | null;
};
const OPEN: BuildStatus[] = ["queued", "running", "asking"];

const firstWords = (body: string | null | undefined) => {
  const t = (body ?? "").split(/\n\n— sent from /)[0].replace(/\s+/g, " ").trim();
  return t ? (t.length > 90 ? `${t.slice(0, 88).trimEnd()}…` : t) : null;
};

async function shape(r: Row): Promise<LiveBuild> {
  const db = supabaseAdmin();
  const [note, ahead] = await Promise.all([
    r.note_id ? db.from("journal_entries").select("body").eq("id", r.note_id).maybeSingle<{ body: string }>() : Promise.resolve({ data: null }),
    r.status === "queued"
      ? db.from("feedback_builds").select("id", { count: "exact", head: true }).in("status", OPEN).lt("created_at", r.created_at)
      : Promise.resolve({ count: 0 }),
  ]);
  return {
    id: r.id,
    noteId: r.note_id,
    status: r.status,
    steps: r.steps?.length ? r.steps : ["Read your note", "Found the screen", "Making the change", "Checking it on a phone", "Going live"],
    step: r.step ?? 0,
    explain: r.explain,
    ask: r.ask,
    answer: r.answer,
    result: r.result,
    kind: r.kind,
    undoOf: r.undo_of,
    stopRequested: !!r.stop_requested,
    createdAt: r.created_at,
    finishedAt: r.finished_at,
    note: firstWords((note.data as { body?: string } | null)?.body),
    ahead: ("count" in ahead ? ahead.count : 0) ?? 0,
  };
}

/** One of the owner's builds. */
export async function getBuild(ownerId: string, id: string): Promise<LiveBuild | null> {
  const { data } = await supabaseAdmin().from("feedback_builds").select(COLS).eq("id", id).eq("owner_id", ownerId).maybeSingle<Row>();
  return data ? shape(data) : null;
}

/** The build to show when the box opens: one still under way, or one that finished in the last hour. */
export async function currentBuild(ownerId: string): Promise<LiveBuild | null> {
  const db = supabaseAdmin();
  const { data: open } = await db.from("feedback_builds").select(COLS).eq("owner_id", ownerId).in("status", OPEN).order("created_at", { ascending: true }).limit(1).maybeSingle<Row>();
  if (open) return shape(open);
  const since = new Date(Date.now() - 60 * 60_000).toISOString();
  const { data: recent } = await db.from("feedback_builds").select(COLS).eq("owner_id", ownerId).gte("finished_at", since).order("finished_at", { ascending: false }).limit(1).maybeSingle<Row>();
  return recent ? shape(recent) : null;
}

/**
 * Start a build for a note (or an undo of an earlier build). One build runs at a time: while another is
 * under way this one waits its turn, and the run picks it up when it finishes (docs/LIVE-BUILDS.md).
 */
export async function startBuild(ownerId: string, noteId: string | null, undoOf: string | null = null): Promise<LiveBuild> {
  const db = supabaseAdmin();
  const { count: busy } = await db.from("feedback_builds").select("id", { count: "exact", head: true }).in("status", ["running", "asking"]);
  const { data, error } = await db
    .from("feedback_builds")
    .insert({ owner_id: ownerId, note_id: noteId, undo_of: undoOf, ...(undoOf ? { steps: ["Read what to undo", "Taking the change back", "Checking it on a phone", "Going live"] } : {}) })
    .select(`${COLS}, report_token`)
    .single<Row & { report_token: string }>();
  if (error || !data) throw new Error(`Couldn't start the build: ${error?.message ?? "no row"}`);
  if (!busy) {
    try {
      await fireRun(`Live build ${data.id} (token ${data.report_token}). Follow docs/LIVE-BUILDS.md for this one build.`, true);
    } catch (e) {
      // It stays queued; the hourly check picks it up.
      await db.from("feedback_build_events").insert({ build_id: data.id, kind: "status", text: `not started yet: ${e instanceof Error ? e.message : "unknown"}` });
    }
  }
  return shape(data);
}

/** The owner's answer to the build's question. */
export async function answerBuild(ownerId: string, id: string, answer: Omit<BuildAnswer, "at">): Promise<LiveBuild | null> {
  const choices = ["mockups", "build", "ok", "not-same", "pick", "note"];
  if (!choices.includes(answer.choice)) throw new Error("Unknown choice.");
  const clean: BuildAnswer = {
    choice: answer.choice,
    ...(answer.code ? { code: String(answer.code).slice(0, 40) } : {}),
    ...(answer.note ? { note: String(answer.note).slice(0, 2000) } : {}),
    at: new Date().toISOString(),
  };
  const db = supabaseAdmin();
  const { data, error } = await db.from("feedback_builds").update({ answer: clean, updated_at: clean.at }).eq("id", id).eq("owner_id", ownerId).eq("status", "asking").select(COLS).maybeSingle<Row>();
  if (error) throw new Error(`Couldn't send that: ${error.message}`);
  if (!data) return getBuild(ownerId, id);
  await db.from("feedback_build_events").insert({ build_id: id, kind: "answer", text: `${clean.choice}${clean.code ? ` ${clean.code}` : ""}` });
  return shape(data);
}

/** Stop: a build that hasn't started simply ends; a running one stops at its next step. */
export async function stopBuild(ownerId: string, id: string): Promise<LiveBuild | null> {
  const db = supabaseAdmin();
  const now = new Date().toISOString();
  await db.from("feedback_builds").update({ status: "stopped", finished_at: now, updated_at: now, stop_requested: true }).eq("id", id).eq("owner_id", ownerId).eq("status", "queued");
  await db.from("feedback_builds").update({ stop_requested: true, updated_at: now }).eq("id", id).eq("owner_id", ownerId).in("status", ["running", "asking"]);
  return getBuild(ownerId, id);
}

/** Where each of these notes stands with live builds: the latest build per note. */
export async function buildsForNotes(ownerId: string, noteIds: string[]): Promise<Map<string, BuildStatus>> {
  const out = new Map<string, BuildStatus>();
  if (!noteIds.length) return out;
  const { data } = await supabaseAdmin().from("feedback_builds").select("note_id, status, created_at").eq("owner_id", ownerId).in("note_id", noteIds).order("created_at", { ascending: true });
  for (const r of (data ?? []) as { note_id: string; status: BuildStatus }[]) out.set(r.note_id, r.status);
  return out;
}
