import { NextResponse } from "next/server";
import { auth } from "@/auth";

/**
 * Speaking a note (owner, Live 6C): the feedback box's mic records, and Whisper on the app's Cloudflare
 * Workers AI writes it out. Signed-in people only; at most a few minutes of audio.
 */
const MAX_BYTES = 12 * 1024 * 1024;

async function run(model: string, init: RequestInit): Promise<string | null> {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!account || !token) throw new Error("Speaking isn't set up yet on this server.");
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${model}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const j = (await res.json().catch(() => null)) as { result?: { text?: string } } | null;
  const text = j?.result?.text;
  return typeof text === "string" ? text.trim() : null;
}

export async function POST(req: Request) {
  const s = await auth();
  if (!(s?.user as { id?: string } | undefined)?.id) return NextResponse.json({ ok: false, error: "Sign in first." }, { status: 401 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("audio");
  if (!(file instanceof Blob) || !file.size) return NextResponse.json({ ok: false, error: "Nothing was recorded." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ ok: false, error: "That recording is too long. Try a shorter one." }, { status: 400 });
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    // The newer model first (punctuation, long notes); the original Whisper if it turns the file down.
    const text =
      (await run("@cf/openai/whisper-large-v3-turbo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ audio: Buffer.from(bytes).toString("base64") }) })) ??
      (await run("@cf/openai/whisper", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: bytes }));
    if (text === null) return NextResponse.json({ ok: false, error: "Couldn't write that out. Try again, or type it." }, { status: 502 });
    return NextResponse.json({ ok: true, text });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "Couldn't write that out." }, { status: 500 });
  }
}
