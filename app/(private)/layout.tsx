import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { getCurrentMember } from "@/lib/auth/current-member";
import { createClient } from "@/lib/supabase/server";
import { defaultPreferences } from "@/lib/theme";
import type { UserPreferences } from "@/types/app";

export const dynamic = "force-dynamic";

export default async function PrivateLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const member = await getCurrentMember();
  if (!member) redirect("/login");
  const supabase = await createClient();
  const { data } = await supabase
    .from("user_preferences")
    .select("theme, mode, language, settings")
    .eq("user_id", member.user_id)
    .maybeSingle();
  const preferences = data
    ? ({ ...defaultPreferences, ...data, settings: { ...defaultPreferences.settings, ...(data.settings ?? {}) } } as UserPreferences)
    : defaultPreferences;

  return <AppShell member={member} initialPreferences={preferences}>{children}</AppShell>;
}
