import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(256),
});

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "الدخول ما زال يحتاج ربط Supabase في إعدادات المشروع." }, { status: 503 });
  }
  const payload = loginSchema.safeParse(await request.json().catch(() => null));
  if (!payload.success) return NextResponse.json({ error: "تأكد من البريد وكلمة السر." }, { status: 400 });

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(payload.data);
  if (error || !data.user) {
    return NextResponse.json({ error: "البريد أو كلمة السر ماشي صحيحين." }, { status: 401 });
  }

  const { data: member, error: memberError } = await supabase
    .from("members")
    .select("user_id, persona_id, display_name")
    .eq("user_id", data.user.id)
    .maybeSingle();

  if (memberError) {
    return NextResponse.json({ error: "قاعدة الحسابات تحتاج تشغيل تحديث SQL مرة واحدة." }, { status: 503 });
  }

  if (!member || (member.persona_id !== "raouf" && member.persona_id !== "asia")) {
    return NextResponse.json({ requiresPersona: true });
  }

  return NextResponse.json({ member: { display_name: member.display_name, persona_id: member.persona_id } });
}
