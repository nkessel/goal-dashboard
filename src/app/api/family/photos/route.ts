import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { supabaseAdmin } from "@/lib/supabase/server";
import { readExtras } from "@/app/actions/_shared";
import { writeExtra } from "@/lib/data/extras";
import { cleanPhotos, PHOTOS_KEY } from "@/lib/family-data";

const MAX = 4 * 1024 * 1024; // under Vercel's request limit

/** Add a photo to your family slideshow: kept privately (attachments), shown only to you and your party. */
export async function POST(req: Request) {
  const session = await auth();
  const ownerId = session?.user?.id;
  if (!ownerId) return NextResponse.json({ ok: false, error: "Sign in first." }, { status: 401 });
  const file = (await req.formData()).get("file");
  if (!(file instanceof File) || !file.type.startsWith("image/")) return NextResponse.json({ ok: false, error: "Pick a photo." }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ ok: false, error: "That photo is over 4 MB." }, { status: 400 });
  const photos = cleanPhotos((await readExtras(ownerId))[PHOTOS_KEY]);
  if (photos.length >= 80) return NextResponse.json({ ok: false, error: "The slideshow holds 80 photos. Remove one first." }, { status: 400 });
  const sharp = (await import("sharp")).default;
  let bytes: Buffer;
  try {
    bytes = await sharp(Buffer.from(await file.arrayBuffer())).rotate().resize(1920, 1920, { fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  } catch {
    return NextResponse.json({ ok: false, error: "Couldn't read that photo." }, { status: 400 });
  }
  const name = (file.name || "Photo").slice(0, 120);
  const db = supabaseAdmin();
  const { data: made, error } = await db
    .from("attachments")
    .insert({ owner_id: ownerId, name, mime: "image/webp", size: bytes.length, data: `\\x${bytes.toString("hex")}` })
    .select("id")
    .single<{ id: string }>();
  if (error || !made) return NextResponse.json({ ok: false, error: "Couldn't keep that photo." }, { status: 500 });
  const { error: e2 } = await writeExtra(ownerId, PHOTOS_KEY, [...photos, { id: made.id, name }]);
  if (e2) {
    await db.from("attachments").delete().eq("id", made.id);
    return NextResponse.json({ ok: false, error: "Couldn't keep that photo." }, { status: 500 });
  }
  revalidatePath("/family");
  return NextResponse.json({ ok: true, photo: { id: made.id, name } });
}
