import { createClient } from "@/lib/supabase/server";
import { apiError } from "@/lib/watch/http";

export const runtime = "nodejs";

export async function POST(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^\d{8}$/.test(code)) return apiError("رمز الغرفة غير صالح.", 400);
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return apiError("جلسة الضيف غير جاهزة.", 401);
    const { data: room } = await supabase.from("watch_rooms").select("id").eq("room_code", code).maybeSingle();
    if (!room) return apiError("الغرفة غير موجودة أو انتهت صلاحيتها.", 404);
    const { data, error } = await supabase.rpc("touch_watch_room_participant", { p_room_id: room.id });
    if (error || !data) return apiError("انتهت عضويتك في الغرفة؛ أعد الانضمام.", 403);
    return Response.json({ ok: true });
  } catch {
    return apiError("تعذر تحديث اتصال الغرفة.", 503);
  }
}
