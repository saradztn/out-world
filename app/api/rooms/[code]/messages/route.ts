import { createClient } from "@/lib/supabase/server";
import { apiError } from "@/lib/watch/http";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const body = await request.json().catch(() => null) as { content?: string } | null;
  const content = typeof body?.content === "string" ? body.content.trim() : "";
  if (!/^\d{8}$/.test(code) || !content || content.length > 500) return apiError("اكتب رسالة قصيرة (حتى 500 حرف).");
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return apiError("جلسة الضيف غير جاهزة.", 401);
    const { data: room } = await supabase.from("watch_rooms").select("id").eq("room_code", code).maybeSingle();
    if (!room) return apiError("الغرفة غير موجودة.", 404);
    const { data, error } = await supabase.rpc("send_watch_room_message", { p_room_id: room.id, p_content: content });
    if (error || !data) return apiError("تعذر إرسال الرسالة.", error?.code === "42501" ? 403 : 400);
    if (data.error === "rate_limited") return apiError("بعثت رسائل بزاف بسرعة؛ استنى دقيقة وجرب.", 429);
    return Response.json({ message: data });
  } catch {
    return apiError("تعذر إرسال الرسالة الآن.", 503);
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const id = new URL(request.url).searchParams.get("id");
  if (!/^\d{8}$/.test(code) || !id) return apiError("الرسالة غير محددة.");
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return apiError("جلسة الضيف غير جاهزة.", 401);
    const { data: room } = await supabase.from("watch_rooms").select("id").eq("room_code", code).maybeSingle();
    if (!room) return apiError("الغرفة غير موجودة.", 404);
    const { error } = await supabase.from("watch_room_messages").delete().eq("id", id).eq("room_id", room.id).eq("sender_id", user.id);
    if (error) return apiError("تعذر حذف الرسالة.", 400);
    return Response.json({ ok: true });
  } catch {
    return apiError("تعذر حذف الرسالة الآن.", 503);
  }
}
