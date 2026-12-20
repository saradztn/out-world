import type { SupabaseClient } from "@supabase/supabase-js";
import type { AsiaPersonality } from "@/lib/ai/personality";

export async function loadAsiaPersonality(supabase: SupabaseClient): Promise<AsiaPersonality | null> {
  const { data } = await supabase
    .from("personality_profiles")
    .select("personality_data,communication_style,favorite_phrases")
    .eq("persona_id", "asia")
    .maybeSingle();
  if (!data) return null;
  return {
    personality_data: (data.personality_data ?? {}) as Record<string, unknown>,
    communication_style: String(data.communication_style ?? ""),
    favorite_phrases: Array.isArray(data.favorite_phrases) ? data.favorite_phrases.map(String) : [],
  };
}
