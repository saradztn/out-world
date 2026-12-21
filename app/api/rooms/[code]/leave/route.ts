import { createClient } from "@/lib/supabase/server";
import { apiError } from "@/lib/watch/http";

export const runtime = "nodejs";

export async function POST(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^\d{8}$/.test(code)) return apiError("رمز الغرفة غير صالح.");
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return apiError("جلسة الضيف غير جاهزة.", 401);
    const { data: room } = await supabase.from("watch_rooms").select("id").eq("room_code", code).maybeSingle();
    if (!room) return Response.json({ closed: true });
    const { data, error } = await supabase.rpc("leave_watch_room", { p_room_id: room.id });
    if (error) return apiError("تعذر مغادرة الغرفة بأمان.", 403);
    return Response.json(data);
  } catch {
    return apiError("تعذر مغادرة الغرفة الآن.", 503);
  }
}
