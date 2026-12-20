import type { PersonaId } from "@/types/app";

export type ProviderName = "groq" | "gemini";
export type ProviderSlot = "groq_1" | "gemini_1" | "gemini_2" | "gemini_3" | "groq_2";
export type ChatRole = "user" | "assistant";

export interface HistoryTurn {
  role: ChatRole;
  content: string;
}

export interface ChatGenerationInput {
  systemPrompt: string;
  history: HistoryTurn[];
  message: string;
}

export interface ProviderConfig {
  slot: ProviderSlot;
  provider: ProviderName;
  model: string;
  key: string;
}

export interface AttemptLog {
  slot: ProviderSlot;
  provider: ProviderName;
  model: string;
  status: "success" | "failed" | "partial" | "skipped";
  latency_ms: number;
  error_code: string | null;
}

export interface GenerationResult {
  text: string;
  partial: boolean;
  slot: ProviderSlot;
  provider: ProviderName;
  model: string;
  latency_ms: number;
  attempts: AttemptLog[];
}

export interface CurrentUserContext {
  displayName: string;
  personaId: PersonaId;
  profile: {
    birthday_day: number | null;
    birthday_month: number | null;
    birthday_year: number | null;
    location_label: string | null;
    profile_data: Record<string, unknown>;
  } | null;
}
