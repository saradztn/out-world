import { createClient } from "@/lib/supabase/server";
import { apiError, friendlyDatabaseError } from "@/lib/watch/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { code?: string; displayName?: string } | null;
  const code = typeof body?.code === "string" ? body.code.replace(/\s/g, "") : "";
  const displayName = typeof body?.displayName === "string" ? body.displayName.trim().slice(0, 24) : "";
  if (!/^\d{8}$/.test(code)) return apiError("اكتب رمز الغرفة المكوّن من 8 أرقام.");
  if (!displayName) return apiError("اختار اسم العرض أولاً.");
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return apiError("جلسة الضيف غير جاهزة.", 401);
    const { data, error } = await supabase.rpc("join_watch_room", { p_room_code: code, p_display_name: displayName });
    if (error || !data) {
      const message = error?.message ?? "";
      return apiError(friendlyDatabaseError(message), message.includes("room_full") ? 409 : 404);
    }
    if (data.error === "rate_limited") return apiError("حاولت رموز بزاف في وقت قصير؛ استنى دقيقة ثم جرّب.", 429);
    return Response.json({ room: data });
  } catch {
    return apiError("تعذر الاتصال بالغرفة. جرّب مرة أخرى.", 503);
  }
}
