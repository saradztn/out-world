import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestMember } from "@/lib/auth/current-member";
import { jsonError } from "@/lib/utils/http";

const exampleSchema = z.object({ sample: z.string().trim().min(12).max(1200), consent: z.literal(true) }).strict();

export async function GET() {
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const { data, error } = await supabase.from("writing_examples").select("id,sample,consented,created_at").eq("owner_id", member.user_id).order("created_at", { ascending: false }).limit(30);
  if (error) return jsonError("ما قدرناش نجيبو أمثلة الكتابة.", 500);
  return NextResponse.json({ examples: data ?? [] });
}

export async function POST(request: Request) {
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const parsed = exampleSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("المثال قصير بزاف أو ما وافقتش على استعماله.", 400);
  const { data: allowed, error: limitError } = await supabase.rpc("consume_user_rate_limit", { p_bucket: "write", p_limit: 40, p_window_seconds: 60 });
  if (limitError) return jsonError("خدمة الإعدادات تحتاج تطبيق تحديث قاعدة البيانات.", 503);
  if (!allowed) return jsonError("جرّب بعد شوية.", 429);
  const { data, error } = await supabase.from("writing_examples").insert({ owner_id: member.user_id, sample: parsed.data.sample, consented: true }).select("id,sample,consented,created_at").single();
  if (error || !data) return jsonError("ما قدرناش نحفظو المثال.", 500);
  return NextResponse.json({ example: data }, { status: 201 });
}
