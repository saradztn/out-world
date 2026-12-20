import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestMember } from "@/lib/auth/current-member";
import { jsonError } from "@/lib/utils/http";

const metaSchema = z.object({ album: z.string().trim().min(1).max(80).optional(), description: z.string().trim().max(600).optional() });
const MAX_BYTES = 10 * 1024 * 1024;

function detectImage(bytes: Uint8Array): { mime: string; extension: string } | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { mime: "image/jpeg", extension: "jpg" };
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return { mime: "image/png", extension: "png" };
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return { mime: "image/webp", extension: "webp" };
  const gif = bytes.length >= 6 ? String.fromCharCode(...bytes.slice(0, 6)) : "";
  if (gif === "GIF87a" || gif === "GIF89a") return { mime: "image/gif", extension: "gif" };
  return null;
}

export const runtime = "nodejs";

export async function GET() {
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const { data, error } = await supabase.from("gallery_items")
    .select("id,owner_id,storage_path,album,description,created_at")
    .eq("owner_id", member.user_id).order("created_at", { ascending: false }).limit(200);
  if (error) return jsonError("ما قدرناش نجيبو الصور.", 500);
  const rows = data ?? [];
  const signedResult = rows.length
    ? await supabase.storage.from("private-gallery").createSignedUrls(rows.map((item) => item.storage_path), 1800)
    : { data: [], error: null };
  if (signedResult.error || !signedResult.data) return jsonError("ما قدرناش نجهزوا روابط الصور الخاصة.", 503);
  const urlByPath = new Map(signedResult.data.flatMap((item) => item.path && item.signedUrl ? [[item.path, item.signedUrl] as const] : []));
  const items = rows.map((item) => ({ ...item, signed_url: urlByPath.get(item.storage_path) ?? "" }));
  return NextResponse.json({ items }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const { data: allowed, error: limitError } = await supabase.rpc("consume_user_rate_limit", { p_bucket: "gallery_upload", p_limit: 20, p_window_seconds: 3600 });
  if (limitError) return jsonError("خدمة الصور تحتاج تطبيق تحديث قاعدة البيانات.", 503);
  if (!allowed) return jsonError("رفعت صور بزاف اليوم، استنى شوية.", 429);

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return jsonError("اختار صورة أولاً.", 400);
  if (file.size <= 0 || file.size > MAX_BYTES) return jsonError("حجم الصورة لازم يكون أقل من 10 ميغابايت.", 413);
  const meta = metaSchema.safeParse({ album: form?.get("album") ?? undefined, description: form?.get("description") ?? undefined });
  if (!meta.success) return jsonError("معلومات الصورة طويلة بزاف.", 400);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const detected = detectImage(bytes);
  if (!detected) return jsonError("نوع الملف ما يصلحش. استعمل JPG أو PNG أو WebP أو GIF.", 415);
  const storagePath = `${member.user_id}/${crypto.randomUUID()}.${detected.extension}`;
  const { error: uploadError } = await supabase.storage.from("private-gallery").upload(storagePath, bytes, {
    contentType: detected.mime,
    upsert: false,
    cacheControl: "3600",
  });
  if (uploadError) return jsonError("ما قدرناش نرفعوا الصورة.", 500);

  const { data, error } = await supabase.from("gallery_items").insert({
    owner_id: member.user_id,
    storage_path: storagePath,
    album: meta.data.album || "بدون ألبوم",
    description: meta.data.description ?? "",
  }).select("id,owner_id,storage_path,album,description,created_at").single();
  if (error || !data) {
    await supabase.storage.from("private-gallery").remove([storagePath]);
    return jsonError("الصورة ما تحفّظتش، جرّب مرة أخرى.", 500);
  }
  const { data: signed, error: signError } = await supabase.storage.from("private-gallery").createSignedUrl(storagePath, 1800);
  if (signError || !signed?.signedUrl) {
    await supabase.storage.from("private-gallery").remove([storagePath]);
    await supabase.from("gallery_items").delete().eq("id", data.id).eq("owner_id", member.user_id);
    return jsonError("الصورة ترفعت بصح ما قدرناش نجهزوا رابط العرض. جرّب مرة أخرى.", 503);
  }
  return NextResponse.json({ item: { ...data, signed_url: signed.signedUrl } }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}
