"use client";

import { createClient } from "@/lib/supabase/client";

const GUEST_SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000;

export async function ensureGuestSession() {
  let supabase: ReturnType<typeof createClient>;
  try { supabase = createClient(); }
  catch { throw new Error("الغرف تحتاج ربط Supabase مرة واحدة قبل المشاهدة."); }

  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw new Error("تعذر استعادة جلسة المشاهدة.");
  if (session?.user) {
    const createdAt = Date.parse(session.user.created_at);
    if (!Number.isFinite(createdAt) || Date.now() - createdAt < GUEST_SESSION_MAX_AGE_MS) return { supabase, user: session.user };
    await supabase.auth.signOut();
  }

  const { data, error } = await supabase.auth.signInAnonymously();
  if (error || !data.user) throw new Error("تعذر بدء جلسة ضيف. تأكد من تفعيل Anonymous Sign-ins في Supabase.");
  return { supabase, user: data.user };
}
