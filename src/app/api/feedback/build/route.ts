import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { isAdmin } from "@/lib/data/feedback";
import { answerBuild, currentBuild, getBuild, startBuild, stopBuild, type BuildAnswer } from "@/lib/data/live-builds";

/** Live builds from the feedback box (docs/LIVE-BUILDS.md). Only the app's owner can start or answer one. */
async function owner(): Promise<string | null> {
  const s = await auth();
  const id = (s?.user as { id?: string } | undefined)?.id ?? null;
  return id && (await isAdmin(id)) ? id : null;
}
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

/** ?id=… one build (the box reads it every couple of seconds); no id: whether you can build, and the build to show. */
export async function GET(req: Request) {
  const me = await owner();
  if (!me) return NextResponse.json({ canBuild: false, build: null });
  const id = new URL(req.url).searchParams.get("id");
  const build = isId(id) ? await getBuild(me, id) : await currentBuild(me);
  return NextResponse.json({ canBuild: true, build }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const me = await owner();
  if (!me) return NextResponse.json({ ok: false, error: "Only the app's owner can start a build." }, { status: 403 });
  const b = ((await req.json().catch(() => ({}))) ?? {}) as { action?: string; id?: string; noteId?: string; choice?: BuildAnswer["choice"]; code?: string; note?: string };
  try {
    if (b.action === "answer" && isId(b.id) && b.choice) return NextResponse.json({ ok: true, build: await answerBuild(me, b.id, { choice: b.choice, code: b.code, note: b.note }) });
    if (b.action === "stop" && isId(b.id)) return NextResponse.json({ ok: true, build: await stopBuild(me, b.id) });
    if (b.action === "undo" && isId(b.id)) {
      const was = await getBuild(me, b.id);
      if (!was || was.status !== "done") throw new Error("Only a finished build can be undone.");
      return NextResponse.json({ ok: true, build: await startBuild(me, was.noteId, was.id) });
    }
    if (b.action === "start" && isId(b.noteId)) return NextResponse.json({ ok: true, build: await startBuild(me, b.noteId) });
    return NextResponse.json({ ok: false, error: "Unknown request." }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "Couldn't do that." }, { status: 400 });
  }
}
