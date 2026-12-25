import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { supabaseAdmin } from "@/lib/supabase/server";

type Mark = { at?: string; kind?: string; name?: string | null; path?: string; ms?: number | null; done?: number | null; server?: number | null; device?: string };

const KINDS = new Set(["load", "screen", "tap", "vital"]);
const BUILD = (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7) || null;

/** Load and tap times from the owner's own phone (`SpeedTrail`), in small batches. Timings and screen paths only. */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ ok: false }, { status: 401 });
  let rows: Mark[] = [];
  try {
    const body = (await req.json()) as { marks?: Mark[] };
    rows = Array.isArray(body.marks) ? body.marks.slice(0, 200) : [];
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const s = (v: unknown, n: number) => String(v ?? "").slice(0, n);
  const ms = (v: unknown) => (v == null || !Number.isFinite(Number(v)) ? null : Math.max(0, Math.min(600_000, Math.round(Number(v)))));
  const clean = rows
    .filter((r) => r && typeof r.at === "string" && !Number.isNaN(Date.parse(r.at)) && KINDS.has(String(r.kind)))
    .map((r) => ({
      owner_id: session.user!.id,
      at: new Date(r.at!).toISOString(),
      kind: String(r.kind),
      name: s(r.name, 20) || null,
      path: s(r.path, 200) || "/",
      ms: ms(r.ms),
      done_ms: ms(r.done),
      server_ms: ms(r.server),
      device: s(r.device, 40) || null,
      build: BUILD,
    }));
  if (clean.length) {
    const { error } = await supabaseAdmin().from("speed_marks").insert(clean);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, n: clean.length });
}
