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
    const code = error?.code?.toLowerCase() ?? "";
    const detail = error?.message.toLowerCase() ?? "";
    const message =
      code.includes("signup") || detail.includes("signups not allowed")
        ? "التسجيل الجديد معطّل في Supabase. فعّل Allow new users to sign up من إعدادات Auth ثم جرّب مجددًا."
        : code.includes("redirect") || detail.includes("redirect")
          ? "رابط تأكيد البريد غير مسموح. أضف https://raoufandasia.vercel.app/auth/callback إلى Redirect URLs في Supabase."
          : code.includes("weak_password") || detail.includes("password")
            ? "كلمة السر لا تستوفي متطلبات Supabase. اختر كلمة سر أقوى وبطول 8 أحرف على الأقل."
            : code.includes("rate") || detail.includes("rate limit")
              ? "وصلت رسائل التأكيد إلى حد الإرسال المؤقت. انتظر قليلًا ثم أعد المحاولة."
              : code.includes("email") || detail.includes("email")
                ? "تعذر استخدام هذا البريد. تأكد من صحته أو جرّب تسجيل الدخول إذا كان لديك حساب مسبقًا."
                : "تعذر إنشاء الحساب. راجع إعدادات Email وAllow new users to sign up في Supabase ثم جرّب مجددًا.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  // A successful signup may create an authenticated session when email confirmation
  // is disabled. Do not leave unlinked users signed in; only members can access OUR WORLD.
  if (data.session) await supabase.auth.signOut();

  return NextResponse.json({
    message: data.session
      ? "تم إنشاء الحساب. تقدر الآن تدخل بالبريد وكلمة السر."
      : "تم إنشاء الحساب. افحص بريدك لتأكيده، ثم ادخل بالبريد وكلمة السر.",
  }, { status: 201 });
}
