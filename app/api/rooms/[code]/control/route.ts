import { createClient } from "@/lib/supabase/server";
import { apiError, friendlyDatabaseError } from "@/lib/watch/http";
import type { WatchAction } from "@/lib/watch/types";

export const runtime = "nodejs";
const actions = new Set<WatchAction>(["play", "pause", "seek", "rate", "buffering", "ready", "disconnect", "video", "ended", "setting"]);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const videoPattern = /^[A-Za-z0-9_-]{11}$/;

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const body = await request.json().catch(() => null) as { eventId?: string; action?: WatchAction; position?: number; rate?: number; videoId?: string } | null;
  if (!/^\d{8}$/.test(code) || !body || !uuidPattern.test(body.eventId ?? "") || !actions.has(body.action as WatchAction)) return apiError("الطلب غير صالح.", 400);
  if (body.position !== undefined && (!Number.isFinite(body.position) || body.position < 0)) return apiError("موضع الفيديو غير صالح.", 400);
  if (body.rate !== undefined && (!Number.isFinite(body.rate) || body.rate < 0.25 || body.rate > 2)) return apiError("سرعة التشغيل غير مدعومة.", 400);
  if (body.action === "video" && !videoPattern.test(body.videoId ?? "")) return apiError("رابط YouTube غير صالح.", 400);
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return apiError("جلسة الضيف غير جاهزة.", 401);
    const { data: room, error: roomError } = await supabase.from("watch_rooms").select("id").eq("room_code", code).maybeSingle();
    if (roomError || !room) return apiError("الغرفة غير موجودة أو انتهت صلاحيتها.", 404);
    const { data, error } = await supabase.rpc("watch_room_control", {
      p_room_id: room.id,
      p_event_id: body.eventId,
      p_action: body.action,
      p_position: body.position ?? null,
      p_rate: body.rate ?? null,
      p_video_id: body.videoId ?? null,
    });
    if (error || !data) return apiError(friendlyDatabaseError(error?.message ?? ""), error?.code === "42501" ? 403 : 409);
    return Response.json({ room: data, eventId: body.eventId });
  } catch {
    return apiError("تعذر مزامنة المشاهدة. تحقق من الاتصال ثم حاول مجدداً.", 503);
  }
}
