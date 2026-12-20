import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestMember } from "@/lib/auth/current-member";
import { defaultPreferences } from "@/lib/theme";
import { isHexColor, themeIds } from "@/lib/schemas";
import { jsonError } from "@/lib/utils/http";

const patchSchema = z.object({
  theme: z.enum(themeIds).optional(),
  mode: z.enum(["light", "dark"]).optional(),
  language: z.enum(["ar", "en"]).optional(),
  settings: z.object({
    accent: z.string().nullable().optional(),
    chatWallpaper: z.enum(["plain", "mist", "petal"]).optional(),
    reduceMotion: z.boolean().optional(),
  }).partial().optional(),
}).strict();

function settingsPatchIsSafe(settings: z.infer<typeof patchSchema>["settings"]) {
  if (!settings) return true;
  if (settings.accent === null) return true;
  return settings.accent === undefined || isHexColor(settings.accent);
}

export async function GET() {
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const { data } = await supabase.from("user_preferences").select("theme, mode, language, settings").eq("user_id", member.user_id).maybeSingle();
  const preferences = data
    ? { ...defaultPreferences, ...data, settings: { ...defaultPreferences.settings, ...(data.settings ?? {}) } }
    : defaultPreferences;
  if (member.persona_id === "raouf") preferences.language = "ar";
  return NextResponse.json({ preferences }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request) {
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !settingsPatchIsSafe(parsed.data?.settings)) return jsonError("الإعدادات اللي دخلتها ما تصلحش.", 400);

  const { data: existing } = await supabase.from("user_preferences").select("theme, mode, language, settings").eq("user_id", member.user_id).maybeSingle();
  const change = member.persona_id === "raouf" ? { ...parsed.data, language: "ar" as const } : parsed.data;
  const merged = {
    ...defaultPreferences,
    ...(existing ?? {}),
    ...change,
    settings: { ...defaultPreferences.settings, ...(existing?.settings ?? {}), ...(change.settings ?? {}) },
  };
  if (parsed.data.settings?.accent === null) delete merged.settings.accent;

  const { error } = await supabase.from("user_preferences").upsert({ user_id: member.user_id, ...merged }, { onConflict: "user_id" });
  if (error) return jsonError("ما قدرناش نحفظو الإعدادات. جرّب مرة أخرى.", 500);
  return NextResponse.json({ preferences: merged });
}
