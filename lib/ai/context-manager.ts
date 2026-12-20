import type { SupabaseClient } from "@supabase/supabase-js";
import type { CurrentUserContext, HistoryTurn } from "@/lib/ai/types";
import type { RelevantMemory } from "@/lib/ai/personality";

interface MemoryCandidate {
  title: string;
  content: string;
  category?: string;
  scope: "private" | "shared";
  created_at?: string;
  updated_at?: string;
}

const stopWords = new Set([
  "واش", "هذا", "هذي", "اللي", "من", "في", "على", "مع", "أنا", "انت", "انتي", "كان", "كنت", "هي", "هو",
  "the", "and", "for", "with", "that", "this", "from", "you", "your", "are", "was", "have", "what",
]);

function terms(value: string) {
  return value
    .toLocaleLowerCase("ar")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1 && !stopWords.has(token));
}

export function rankRelevantMemories(query: string, candidates: MemoryCandidate[], limit = 6): RelevantMemory[] {
  const queryTerms = [...new Set(terms(query))];
  if (!queryTerms.length) return [];
  const ranked = candidates.map((item) => {
    const titleTerms = new Set(terms(item.title));
    const bodyTerms = new Set(terms(`${item.content} ${item.category ?? ""}`));
    let score = 0;
    for (const term of queryTerms) {
      if (titleTerms.has(term)) score += 3;
      if (bodyTerms.has(term)) score += 1;
    }
    return { item, score };
  }).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score);
  return ranked.slice(0, limit).map(({ item }) => ({ scope: item.scope, title: item.title, content: item.content, category: item.category }));
}

export async function loadRelevantMemories(supabase: SupabaseClient, ownerId: string, query: string) {
  const [privateResult, sharedResult] = await Promise.all([
    supabase.from("memories").select("title,content,category,created_at,updated_at").eq("owner_id", ownerId).eq("enabled", true).order("updated_at", { ascending: false }).limit(80),
    supabase.from("shared_memories").select("title,content,created_by,approved_by,disabled_by,status,created_at,updated_at").eq("status", "approved").order("updated_at", { ascending: false }).limit(60),
  ]);
  const sharedRows = (sharedResult.data ?? []) as unknown as Array<{
    title: string;
    content: string;
    approved_by?: string[];
    disabled_by?: string[];
    status?: string;
    created_at?: string;
    updated_at?: string;
  }>;
  const candidates: MemoryCandidate[] = [
    ...((privateResult.data ?? []) as Array<Omit<MemoryCandidate, "scope">>).map((item) => ({ ...item, scope: "private" as const })),
    ...sharedRows
      .filter((item) => item.status === "approved" && (item.approved_by?.length ?? 0) >= 2 && !(item.disabled_by ?? []).includes(ownerId))
      .map((item) => ({ ...item, scope: "shared" as const })),
  ];
  return rankRelevantMemories(query, candidates);
}

export async function loadRecentHistory(
  supabase: SupabaseClient,
  conversationId: string,
  beforeCreatedAt?: string,
  limit = 12,
): Promise<HistoryTurn[]> {
  let query = supabase.from("messages")
    .select("sender_type,content,created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (beforeCreatedAt) query = query.lt("created_at", beforeCreatedAt);
  const { data } = await query;
  return (data ?? []).reverse().flatMap((item) => {
    if (item.sender_type !== "user" && item.sender_type !== "assistant") return [];
    return [{ role: item.sender_type as HistoryTurn["role"], content: String(item.content).slice(0, 6000) }];
  });
}

export async function loadCurrentUserContext(
  supabase: SupabaseClient,
  input: { ownerId: string; displayName: string; personaId: CurrentUserContext["personaId"] },
): Promise<CurrentUserContext> {
  const { data } = await supabase
    .from("profiles")
    .select("birthday_day,birthday_month,birthday_year,location_label,profile_data")
    .eq("user_id", input.ownerId)
    .maybeSingle();
  return {
    displayName: input.displayName,
    personaId: input.personaId,
    profile: data ? data as CurrentUserContext["profile"] : null,
  };
}

export async function loadWritingExamples(supabase: SupabaseClient, ownerId: string) {
  const { data } = await supabase.from("writing_examples").select("sample,consented").eq("owner_id", ownerId).eq("consented", true).order("created_at", { ascending: false }).limit(4);
  return (data ?? []).map((row) => String(row.sample).slice(0, 360));
}
