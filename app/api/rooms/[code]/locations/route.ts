import { createClient } from "@/lib/supabase/server";
import { apiError } from "@/lib/watch/http";

export const runtime = "nodejs";

async function roomContext(code: string) {
  if (!/^\d{8}$/.test(code)) return { error: apiError("رمز الغرفة غير صالح.", 400) };
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: apiError("جلسة الضيف غير جاهزة.", 401) };
  const { data: room, error } = await supabase.from("watch_rooms").select("id,expires_at").eq("room_code", code).maybeSingle();
  if (error || !room) return { error: apiError("الغرفة غير موجودة أو انتهت صلاحيتها.", 404) };
  if (new Date(room.expires_at).getTime() <= Date.now()) return { error: apiError("انتهت صلاحية الغرفة.", 410) };
  return { supabase, user, room };
}

export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  try {
    const context = await roomContext(code);
    if ("error" in context) return context.error;
    const [{ data: participants, error: participantsError }, { data: locations, error: locationsError }] = await Promise.all([
      context.supabase.from("watch_room_participants").select("user_id,display_name,role").eq("room_id", context.room.id).order("joined_at"),
      context.supabase.from("watch_room_locations").select("user_id,latitude,longitude,accuracy_m,updated_at").eq("room_id", context.room.id),
    ]);
    if (participantsError || locationsError) return apiError("تعذر تحميل المواقع؛ تأكد من تطبيق تحديث قاعدة البيانات.", 503);
    return Response.json({ participants: participants ?? [], locations: locations ?? [], userId: context.user.id });
  } catch {
    return apiError("تعذر تحميل مواقع الغرفة.", 503);
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const body = await request.json().catch(() => null) as { latitude?: unknown; longitude?: unknown; accuracy?: unknown } | null;
  if (typeof body?.latitude !== "number" || !Number.isFinite(body.latitude) || body.latitude < -90 || body.latitude > 90 ||
      typeof body.longitude !== "number" || !Number.isFinite(body.longitude) || body.longitude < -180 || body.longitude > 180 ||
      (body.accuracy !== undefined && (typeof body.accuracy !== "number" || !Number.isFinite(body.accuracy) || body.accuracy < 0 || body.accuracy > 50000))) {
    return apiError("إحداثيات الموقع غير صالحة.");
  }
  try {
    const context = await roomContext(code);
    if ("error" in context) return context.error;
    const { error } = await context.supabase.rpc("set_watch_room_location", {
      p_room_id: context.room.id,
      p_latitude: body.latitude,
      p_longitude: body.longitude,
      p_accuracy_m: body.accuracy ?? null,
    });
    if (error) return apiError("تعذر حفظ الموقع. تأكد من تطبيق تحديث قاعدة البيانات.", 503);
    return Response.json({ ok: true });
  } catch {
    return apiError("تعذر حفظ الموقع.", 503);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  try {
    const context = await roomContext(code);
    if ("error" in context) return context.error;
    const { error } = await context.supabase.rpc("delete_watch_room_location", { p_room_id: context.room.id });
    if (error) return apiError("تعذر إيقاف مشاركة الموقع.", 503);
    return Response.json({ ok: true });
  } catch {
    return apiError("تعذر إيقاف مشاركة الموقع.", 503);
  }
}
