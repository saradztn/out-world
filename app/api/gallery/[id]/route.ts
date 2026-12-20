import { NextResponse } from "next/server";
import { getRequestMember } from "@/lib/auth/current-member";
import { jsonError } from "@/lib/utils/http";

type Context = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, context: Context) {
  const { id } = await context.params;
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const { data: item } = await supabase.from("gallery_items").select("id,storage_path").eq("id", id).eq("owner_id", member.user_id).maybeSingle();
  if (!item) return jsonError("الصورة ما لقيناهاش.", 404);
  const { error: storageError } = await supabase.storage.from("private-gallery").remove([item.storage_path]);
  if (storageError) return jsonError("ما قدرناش نمسحوا الصورة من التخزين.", 500);
  const { error } = await supabase.from("gallery_items").delete().eq("id", id).eq("owner_id", member.user_id);
  if (error) return jsonError("ما قدرناش نمسحوا معلومات الصورة.", 500);
  return NextResponse.json({ ok: true });
}
