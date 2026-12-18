import { auth } from "@/auth";
import { supabaseAdmin } from "@/lib/supabase/server";
import { isPartyMember } from "@/lib/data/sharing";
import { readExtras } from "@/app/actions/_shared";
import { cleanPhotos, PHOTOS_KEY } from "@/lib/family-data";

/** A family slideshow photo: only to its owner and their party, and only while it's on their slideshow. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  const viewer = session?.user?.id;
  if (!viewer) return new Response("Sign in to see this photo.", { status: 401 });
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const db = supabaseAdmin();
  const { data } = await db.from("attachments").select("owner_id, mime, data").eq("id", id).maybeSingle<{ owner_id: string; mime: string; data: string | null }>();
  if (!data?.data) return new Response("Not found", { status: 404 });
  if (!(await isPartyMember(viewer, data.owner_id))) return new Response("Not found", { status: 404 });
  if (!cleanPhotos((await readExtras(data.owner_id))[PHOTOS_KEY]).some((p) => p.id === id)) return new Response("Not found", { status: 404 });
  const hex = data.data.startsWith("\\x") ? data.data.slice(2) : data.data;
  return new Response(new Uint8Array(Buffer.from(hex, "hex")), {
    headers: { "Content-Type": data.mime || "image/webp", "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" },
  });
}
