import { createClient } from "@/lib/supabase/server";
import { apiError, friendlyDatabaseError } from "@/lib/watch/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { displayName?: string; theme?: string } | null;
  const displayName = typeof body?.displayName === "string" ? body.displayName.trim().slice(0, 24) : "";
  if (!displayName) return apiError("اختار اسم العرض أولاً.");
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return apiError("جلسة الضيف غير جاهزة.", 401);
    const { data, error } = await supabase.rpc("create_watch_room", { p_display_name: displayName, p_theme: body?.theme ?? "midnight" });
    if (error || !data) return apiError(friendlyDatabaseError(error?.message ?? ""), 503);
    return Response.json({ room: data });
  } catch {
    return apiError("تعذر الاتصال بالغرفة. تأكد من إعداد Supabase ثم جرّب مجدداً.", 503);
  }
}
