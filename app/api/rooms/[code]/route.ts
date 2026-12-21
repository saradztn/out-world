import { createClient } from "@/lib/supabase/server";
import { apiError } from "@/lib/watch/http";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^\d{8}$/.test(code)) return apiError("رمز الغرفة غير صالح.", 400);
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return apiError("جلسة الضيف غير جاهزة.", 401);
    const { data: room, error: roomError } = await supabase.from("watch_rooms").select("*").eq("room_code", code).maybeSingle();
    if (roomError || !room) return apiError("ما لقيناش الغرفة. ادخل الرمز أو أنشئ غرفة جديدة.", 404);
    if (new Date(room.expires_at).getTime() <= Date.now()) return apiError("انتهت صلاحية هذه الغرفة.", 410);
    const { data: participants, error: participantsError } = await supabase.from("watch_room_participants").select("user_id,display_name,role,is_ready,is_buffering,last_seen_at,joined_at").eq("room_id", room.id).order("joined_at");
    if (participantsError) return apiError("تعذر تحميل المشاركين.", 403);
    const { data: messages } = await supabase.from("watch_room_messages").select("id,room_id,sender_id,display_name,content,created_at").eq("room_id", room.id).order("created_at", { ascending: false }).limit(80);
    return Response.json({ room, participants: participants ?? [], messages: messages?.reverse() ?? [], userId: user.id });
  } catch {
    return apiError("الغرفة غير متاحة حالياً. تأكد من إعداد قاعدة البيانات.", 503);
  }
}
