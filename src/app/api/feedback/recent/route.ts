import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { supabaseAdmin } from "@/lib/supabase/server";
import { buildsForNotes } from "@/lib/data/live-builds";

async function me(): Promise<string | null> {
  const s = await auth();
  return (s?.user as { id?: string } | undefined)?.id ?? null;
}

/**
 * Your latest sent feedback notes (owner, Nov 3: "a list of your latest notes so you can edit them"), each with
 * who's next on it, so the list can group them (owner's pick, Live 8A: "idk which ones are waiting on me").
 */
export async function GET() {
  const id = await me();
  if (!id) return NextResponse.json({ notes: [] }, { status: 401 });
  const { data } = await supabaseAdmin()
    .from("journal_entries")
    .select("id, body, created_at, kind, plan_status, review_status, auto_shipped_at")
    .eq("owner_id", id)
    .in("kind", ["feedback", "refill", "future"])
    .order("created_at", { ascending: false })
    .limit(60);
  const rows = (data ?? []) as { id: string; body: string; created_at: string; kind: string; plan_status: string | null; review_status: string | null; auto_shipped_at: string | null }[];
  const builds = await buildsForNotes(id, rows.map((n) => n.id)).catch(() => new Map<string, string>());
  return NextResponse.json({
    notes: rows.map((n) => ({ id: n.id, body: n.body, at: n.created_at, group: groupOf(n, builds.get(n.id)) })),
  });
}

type Group = "you" | "building" | "claude" | "later" | "live" | "closed";
function groupOf(n: { kind: string; plan_status: string | null; review_status: string | null; auto_shipped_at: string | null }, build?: string): Group {
  if (build === "asking") return "you";
  if (build === "queued" || build === "running") return "building";
  if (n.auto_shipped_at || n.plan_status === "done" || build === "done") return "live";
  if (n.plan_status === "obsolete" || n.plan_status === "duplicate" || n.review_status === "skipped") return "closed";
  if (n.plan_status === "review" || n.plan_status === "talk") return "you";
  if (n.kind === "future") return "later";
  return "claude";
}

/** Change a note you sent (its words only). */
export async function PATCH(req: Request) {
  const id = await me();
  if (!id) return NextResponse.json({ ok: false }, { status: 401 });
  const { noteId, body } = ((await req.json().catch(() => ({}))) as { noteId?: string; body?: string }) ?? {};
  const text = String(body ?? "").trim().slice(0, 20000);
  if (!noteId || !/^[0-9a-f-]{36}$/i.test(noteId) || !text) return NextResponse.json({ ok: false, error: "Nothing to save." }, { status: 400 });
  const { data, error } = await supabaseAdmin().from("journal_entries").update({ body: text }).eq("id", noteId).eq("owner_id", id).select("id");
  if (error || !data?.length) return NextResponse.json({ ok: false, error: error?.message ?? "That note isn't yours." }, { status: 400 });
  return NextResponse.json({ ok: true });
}
