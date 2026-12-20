import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

const signupSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(256),
});

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "إنشاء الحساب يحتاج ربط Supabase في إعدادات المشروع." }, { status: 503 });
  }
  const payload = signupSchema.safeParse(await request.json().catch(() => null));
  if (!payload.success) return NextResponse.json({ error: "أدخل بريدًا صحيحًا وكلمة سر من 8 أحرف على الأقل." }, { status: 400 });

  const supabase = await createClient();
  const callbackUrl = new URL("/auth/callback", request.url);
  const { data, error } = await supabase.auth.signUp({
    ...payload.data,
    options: { emailRedirectTo: callbackUrl.toString() },
  });

  if (error || !data.user) {
    return NextResponse.json({ error: "تعذر إنشاء الحساب. تأكد من بياناتك أو جرّب بريدًا آخر." }, { status: 400 });
  }

  // A successful signup may create an authenticated session when email confirmation
  // is disabled. Do not leave unlinked users signed in; only members can access OUR WORLD.
  if (data.session) await supabase.auth.signOut();

  return NextResponse.json({
    message: "تم إنشاء الحساب. افحص بريدك لتأكيده؛ وبعدها يلزم ربطه بإحدى هويتي رؤوف أو آسيا قبل دخول المساحة الخاصة.",
  }, { status: 201 });
}
