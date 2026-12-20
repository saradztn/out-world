import { geminiStream } from "@/lib/ai/providers/gemini";
import { groqStream } from "@/lib/ai/providers/groq";
import type { ChatGenerationInput, ProviderConfig } from "@/lib/ai/types";

export function providerStream(config: ProviderConfig, input: ChatGenerationInput, signal: AbortSignal) {
  return config.provider === "groq"
    ? groqStream(config, input, signal)
    : geminiStream(config, input, signal);
}
