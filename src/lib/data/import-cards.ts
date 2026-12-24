import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import { cleanFileRefs, type FileRef } from "@/lib/file-refs";
import { BOTTOM_SORT } from "@/lib/import-order";

export type Tier = "rock" | "pebble" | "sand";
export const TIERS: Tier[] = ["rock", "pebble", "sand"];

/** Something waiting to be sorted into the app: imported, snoozed or skipped, one card at a time. */
export type ImportCard = {
  id: string;
  created_at: string;
  kind: "quest" | "habit" | "schedule" | "reward" | "project" | "shopping" | "done" | "ritual";
  title: string;
  description: string | null;
  steps: string[];
  repeat: { every?: number; unit?: "day" | "week" | "month" | "year"; times?: number; weekdays?: number[] } | null;
  repeat_text: string | null;
  due_on: string | null;
  minutes: number | null;
  board_hint: string | null;
  source_label: string | null;
  source_text: string | null;
  batch: string | null;
  status: "new" | "snoozed" | "imported" | "skipped";
  snoozed_until: string | null;
  sort: number;
  plan_within_days: number | null;
  /** Rock, pebble or sand (owner, Dec 6): how important it is, so the order it's scheduled in. Null = not sorted yet. */
  tier?: Tier | null;
  /** Which list under Archive (owner, Nov 28): null = Archived, "completed" = Already completed, "missed" = Missed opportunity. */
  archived_as?: "completed" | "missed" | null;
  decided_at?: string | null;
  /** Private files kept with it (they go with it onto the quest). */
  attachments?: FileRef[];
};

const COLS = "id, created_at, kind, title, description, steps, repeat, repeat_text, due_on, minutes, board_hint, source_label, source_text, batch, status, snoozed_until, sort, plan_within_days, attachments, tier, archived_as, decided_at";

function clean(row: Record<string, unknown>): ImportCard {
  const r = row as unknown as ImportCard;
  return { ...r, attachments: cleanFileRefs(row.attachments), steps: Array.isArray(row.steps) ? (row.steps as unknown[]).filter((s): s is string => typeof s === "string" && !!s.trim()).slice(0, 30) : [] };
}

/** Cards to sort now: new ones, and snoozed ones whose time has come. Before migration 0077, none. */
export async function listWaitingImportCards(ownerId: string, nowIso: string = new Date().toISOString()): Promise<ImportCard[]> {
  const { data, error } = await supabaseAdmin()
    .from("import_cards")
    .select(COLS)
    .eq("owner_id", ownerId)
    .or(`status.eq.new,and(status.eq.snoozed,snoozed_until.lte.${nowIso})`)
    .order("sort", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(300);
  if (error) return [];
  return (data ?? []).map(clean);
}

/** Skipped and still-snoozed cards, to bring back. */
export async function listSetAsideImportCards(ownerId: string, nowIso: string = new Date().toISOString()): Promise<ImportCard[]> {
  const { data, error } = await supabaseAdmin()
    .from("import_cards")
    .select(COLS)
    .eq("owner_id", ownerId)
    .or(`status.eq.skipped,and(status.eq.snoozed,snoozed_until.gt.${nowIso})`)
    .order("decided_at", { ascending: false })
    .limit(200);
  if (error) return [];
  return (data ?? []).map(clean);
}

export async function countWaitingImportCards(ownerId: string, nowIso: string = new Date().toISOString()): Promise<number> {
  const { count, error } = await supabaseAdmin()
    .from("import_cards")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", ownerId)
    .or(`status.eq.new,and(status.eq.snoozed,snoozed_until.lte.${nowIso})`);
  return error ? 0 : (count ?? 0);
}

export async function getImportCard(ownerId: string, id: string): Promise<ImportCard | null> {
  const { data } = await supabaseAdmin().from("import_cards").select(COLS).eq("owner_id", ownerId).eq("id", id).maybeSingle();
  return data ? clean(data) : null;
}

export async function setImportCardStatus(
  ownerId: string,
  id: string,
  patch: { status: ImportCard["status"]; snoozed_until?: string | null; task_id?: string | null; archived_as?: "completed" | "missed" | null }
): Promise<void> {
  const { error } = await supabaseAdmin()
    .from("import_cards")
    .update({ snoozed_until: null, archived_as: null, ...patch, decided_at: patch.status === "new" ? null : new Date().toISOString() })
    .eq("owner_id", ownerId)
    .eq("id", id);
  if (error) throw new Error(`Couldn't update that card: ${error.message}`);
}

/** Change a card before sorting it: its name, notes or kind. */
export async function editImportCard(ownerId: string, id: string, patch: { title?: string; description?: string | null; kind?: ImportCard["kind"]; plan_within_days?: number | null; steps?: string[]; tier?: Tier | null }): Promise<void> {
  const row: Record<string, unknown> = {};
  if (patch.plan_within_days !== undefined) row.plan_within_days = patch.plan_within_days;
  if (patch.title !== undefined) row.title = patch.title;
  if (patch.description !== undefined) row.description = patch.description;
  if (patch.kind !== undefined) row.kind = patch.kind;
  if (patch.steps !== undefined) row.steps = patch.steps;
  if (patch.tier !== undefined) row.tier = patch.tier;
  if (!Object.keys(row).length) return;
  const { error } = await supabaseAdmin().from("import_cards").update(row).eq("owner_id", ownerId).eq("id", id);
  if (error) throw new Error("Couldn't save that change.");
}

/**
 * "Put at bottom of list" (Rocks 7): after every card still waiting. Gives the old place back for Undo.
 * A number puts it back there.
 */
export async function setImportCardSort(ownerId: string, id: string, to: number | "bottom"): Promise<{ prev: number; sort: number }> {
  const db = supabaseAdmin();
  const { data: row } = await db.from("import_cards").select("sort").eq("owner_id", ownerId).eq("id", id).maybeSingle();
  if (!row) throw new Error("That card is gone.");
  let sort = typeof to === "number" ? Math.round(to) : 0;
  if (to === "bottom") {
    const { data: last } = await db.from("import_cards").select("sort").eq("owner_id", ownerId).in("status", ["new", "snoozed"]).order("sort", { ascending: false }).limit(1).maybeSingle();
    sort = Math.max(BOTTOM_SORT, ((last?.sort as number | undefined) ?? 0) + 1);
  }
  const { error } = await db.from("import_cards").update({ sort }).eq("owner_id", ownerId).eq("id", id);
  if (error) throw new Error("Couldn't move that card.");
  return { prev: row.sort as number, sort };
}

/** AR-5 (owner, Nov 28): every waiting card read as a done thing goes on Already completed at once. Returns their ids, for Undo. */
export async function fileWaitingDoneCards(ownerId: string): Promise<string[]> {
  const { data, error } = await supabaseAdmin()
    .from("import_cards")
    .update({ status: "skipped", archived_as: "completed", snoozed_until: null, decided_at: new Date().toISOString() })
    .eq("owner_id", ownerId)
    .eq("status", "new")
    .eq("kind", "done")
    .select("id");
  if (error) throw new Error(`Couldn't file those: ${error.message}`);
  return (data ?? []).map((r) => r.id as string);
}

/** Undo for a bulk filing: back to waiting. */
export async function restoreImportCards(ownerId: string, ids: string[]): Promise<void> {
  if (!ids.length) return;
  const { error } = await supabaseAdmin().from("import_cards").update({ status: "new", archived_as: null, snoozed_until: null, decided_at: null }).eq("owner_id", ownerId).in("id", ids.slice(0, 300));
  if (error) throw new Error(`Couldn't bring those back: ${error.message}`);
}

export async function deleteImportCard(ownerId: string, id: string): Promise<void> {
  const { error } = await supabaseAdmin().from("import_cards").delete().eq("owner_id", ownerId).eq("id", id);
  if (error) throw new Error(`Couldn't delete that card: ${error.message}`);
}

/**
 * "Plan it within…": set the quest's plan-by and put it on the scheduling
 * list, ahead of anything due to be planned later (or with no plan-by).
 */
export async function queueToSchedule(ownerId: string, taskId: string, planBy: string): Promise<void> {
  const db = supabaseAdmin();
  const { error } = await db.from("tasks").update({ plan_by: planBy, schedule_folder: null }).eq("owner_id", ownerId).eq("id", taskId);
  if (error) throw new Error(`Couldn't add it to your list to schedule: ${error.message}`);
  const { listSchedulingList, setSchedulingOrder } = await import("./scheduling");
  const all = (await listSchedulingList(ownerId)).filter((t) => t.id !== taskId);
  const loose = all.filter((t) => !t.schedule_folder);
  const filed = all.filter((t) => t.schedule_folder).map((t) => t.id);
  let at = loose.findIndex((t) => !t.plan_by || t.plan_by > planBy);
  if (at < 0) at = loose.length;
  const ids = loose.map((t) => t.id);
  ids.splice(at, 0, taskId);
  await setSchedulingOrder(ownerId, [...ids, ...filed]);
}
