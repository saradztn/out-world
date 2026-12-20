import { NextResponse } from "next/server";
import { letterSchema } from "@/lib/schemas";
import { getRequestMember } from "@/lib/auth/current-member";
import { jsonError } from "@/lib/utils/http";

export async function GET() {
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const { data, error } = await supabase.from("saved_letters")
    .select("id,owner_id,title,content,visibility,share_status,consented_by,created_at,updated_at")
    .order("updated_at", { ascending: false }).limit(200);
  if (error) return jsonError("ما قدرناش نجيبو الرسائل.", 500);
  return NextResponse.json({ letters: data ?? [] });
}

export async function POST(request: Request) {
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const parsed = letterSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("زيد عنوان ومحتوى للرسالة.", 400);
  if (parsed.data.visibility === "shared" && parsed.data.consent !== true) {
    return jsonError("لازم تأكد موافقتك قبل ما تنشئ رسالة مشتركة.", 400);
  }
  const { data: allowed, error: limitError } = await supabase.rpc("consume_user_rate_limit", { p_bucket: "write", p_limit: 40, p_window_seconds: 60 });
  if (limitError) return jsonError("خدمة الرسائل تحتاج تطبيق تحديث قاعدة البيانات.", 503);
  if (!allowed) return jsonError("كتبت بزاف في وقت قصير، استنى شوية.", 429);

  const shared = parsed.data.visibility === "shared";
  const { data, error } = await supabase.from("saved_letters").insert({
    owner_id: member.user_id,
    title: parsed.data.title,
    content: parsed.data.content,
    visibility: shared ? "shared" : "private",
    share_status: shared ? "pending" : "private",
    consented_by: [member.user_id],
  }).select("id,owner_id,title,content,visibility,share_status,consented_by,created_at,updated_at").single();
  if (error || !data) return jsonError("ما قدرناش نحفظو الرسالة.", 500);
  return NextResponse.json({ letter: data }, { status: 201 });
}
