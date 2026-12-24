import { NextResponse } from "next/server";
import { addJournalEntryAction } from "@/app/actions";
import { guessFeedbackScreens } from "@/lib/feedback-screens";
import { supabaseAdmin } from "@/lib/supabase/server";
import { auth } from "@/auth";
import { isAdmin } from "@/lib/data/feedback";
import { startBuild } from "@/lib/data/live-builds";

/**
 * Sending feedback goes through this plain endpoint rather than a server
 * action, so a tab left open across an app update can still send.
 */
export async function POST(req: Request) {
  try {
    const { body, kind, xp, images, page, context, live } = (await req.json()) as { body?: string; kind?: string; xp?: number; images?: string[]; page?: string; context?: string; live?: boolean };
    // What was on screen, in words: plain text only, kept short.
    const seen = typeof context === "string" ? context.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 240) : "";
    const where = typeof page === "string" && /^\/[\w\-/?=&%.]*$/.test(page) ? `\n\n— sent from ${page.slice(0, 120)}${seen ? ` (${seen})` : ""}` : "";
    const res = await addJournalEntryAction(String(body ?? "") + (String(body ?? "").trim() ? where : ""), null, kind ?? "feedback", Number(xp ?? 1), Array.isArray(images) ? images : []);
    // Which screen it's about, so notes can be read screen by screen (a guess; fixed by hand later).
    if ((kind ?? "feedback") === "feedback" && res.id) {
      const screens = guessFeedbackScreens(typeof page === "string" ? page : null, seen);
      if (screens.length) await supabaseAdmin().from("journal_entries").update({ screens }).eq("id", res.id).eq("kind", "feedback").then(() => {}, () => {});
    }
    // "Build it now" (owner, Live 1A): the note starts a live build of its own. Only the app's owner can.
    let build: Awaited<ReturnType<typeof startBuild>> | null = null;
    let buildError: string | null = null;
    if (live && (kind ?? "feedback") === "feedback" && res.id) {
      const me = ((await auth())?.user as { id?: string } | undefined)?.id ?? null;
      if (me && (await isAdmin(me))) {
        try {
          build = await startBuild(me, res.id);
        } catch (e) {
          buildError = e instanceof Error ? e.message : "Couldn't start the build.";
        }
      } else buildError = "Only the app's owner can build a note right away. It's saved for the next update.";
    }
    return NextResponse.json({ ok: true, id: res.id, xpAwarded: res.xpAwarded, build, buildError });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "Couldn't send it." }, { status: 400 });
  }
}
