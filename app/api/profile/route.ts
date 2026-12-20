import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestMember } from "@/lib/auth/current-member";
import { jsonError } from "@/lib/utils/http";
import type { Profile } from "@/types/app";

const profilePatchSchema = z.object({
  birthday_day: z.number().int().min(1).max(31).nullable().optional(),
  birthday_month: z.number().int().min(1).max(12).nullable().optional(),
  birthday_year: z.number().int().min(1900).max(2100).nullable().optional(),
  location_label: z.string().trim().max(120).nullable().optional(),
  age: z.number().int().min(0).max(120).nullable().optional(),
}).strict();

export async function GET() {
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const { data } = await supabase.from("profiles").select("user_id,birthday_day,birthday_month,birthday_year,location_label,profile_data,updated_at").eq("user_id", member.user_id).maybeSingle();
  return NextResponse.json({ member, profile: (data as Profile | null) ?? null });
}

export async function PATCH(request: Request) {
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const parsed = profilePatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("المعلومات اللي دخلتها ما تصلحش.", 400);
  const { data: existing } = await supabase.from("profiles").select("birthday_day,birthday_month,birthday_year,location_label,profile_data").eq("user_id", member.user_id).maybeSingle();
  const current = existing ?? { birthday_day: null, birthday_month: null, birthday_year: null, location_label: null, profile_data: {} };
  const next = { ...current, ...parsed.data, profile_data: { ...(current.profile_data ?? {}) } };

  if (next.birthday_day !== null && next.birthday_month !== null) {
    const maxDay = new Date(2000, next.birthday_month, 0).getDate();
    if (next.birthday_day > maxDay) return jsonError("تاريخ الميلاد ما يركبش، راجع النهار والشهر.", 400);
  }
  if ((next.birthday_day === null) !== (next.birthday_month === null)) {
    return jsonError("لازم تدخل النهار والشهر مع بعض، ولا تخليهم بجوج فارغين.", 400);
  }
  if (parsed.data.age === null) delete next.profile_data.age;
  else if (parsed.data.age !== undefined) next.profile_data.age = parsed.data.age;

  const payload = {
    user_id: member.user_id,
    birthday_day: next.birthday_day,
    birthday_month: next.birthday_month,
    birthday_year: next.birthday_year,
    location_label: next.location_label,
    profile_data: next.profile_data,
  };
  const { data, error } = await supabase.from("profiles").upsert(payload, { onConflict: "user_id" }).select("user_id,birthday_day,birthday_month,birthday_year,location_label,profile_data,updated_at").single();
  if (error) return jsonError("ما قدرناش نحفظو الملف الشخصي. جرّب مرة أخرى.", 500);
  return NextResponse.json({ profile: data });
}
