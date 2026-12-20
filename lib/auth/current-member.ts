import "server-only";

import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import type { Member } from "@/types/app";

export async function getCurrentMember(): Promise<Member | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return null;
  const { data, error } = await supabase
    .from("members")
    .select("user_id, persona_id, display_name, is_admin")
    .eq("user_id", user.id)
    .in("persona_id", ["raouf", "asia"])
    .maybeSingle();
  if (error || !data) return null;
  return data as Member;
}

export async function getRequestMember() {
  if (!isSupabaseConfigured()) return { member: null, supabase: null, user: null };
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { member: null, supabase, user: null };
  const { data } = await supabase
    .from("members")
    .select("user_id, persona_id, display_name, is_admin")
    .eq("user_id", user.id)
    .in("persona_id", ["raouf", "asia"])
    .maybeSingle();
  return { member: (data as Member | null) ?? null, supabase, user };
}
