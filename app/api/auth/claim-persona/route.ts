import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

const claimSchema = z.object({ personaId: z.enum(["raouf", "asia"]) });

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "إنشاء الهوية يحتاج إعداد Supabase." }, { status: 503 });
  }
  const payload = claimSchema.safeParse(await request.json().catch(() => null));
  if (!payload.success) return NextResponse.json({ error: "اختر رؤوف أو آسيا فقط." }, { status: 400 });

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "انتهت الجلسة؛ سجّل الدخول من جديد." }, { status: 401 });

  const { error } = await supabase.rpc("claim_member_persona", { p_persona_id: payload.data.personaId });
  if (error) {
    if (error.message.includes("identity_unavailable")) {
      return NextResponse.json({ error: "هذه الهوية مرتبطة بحساب آخر. اختر الهوية الأخرى." }, { status: 409 });
    }
    if (error.message.includes("identity_already_selected")) {
      return NextResponse.json({ error: "هذا الحساب مرتبط بهوية أخرى ولا يمكن تغييرها." }, { status: 409 });
    }
    return NextResponse.json({ error: "شغّل تحديث SQL الخاص بهويتي رؤوف وآسيا في Supabase ثم جرّب مجددًا." }, { status: 503 });
  }

  return NextResponse.json({ ok: true });
}
