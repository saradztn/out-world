import { ProviderError, classifyHttpError } from "@/lib/ai/errors";
import { readSseText } from "@/lib/ai/sse";
import type { ChatGenerationInput, ProviderConfig } from "@/lib/ai/types";

export async function* groqStream(
  config: ProviderConfig,
  input: ChatGenerationInput,
  signal: AbortSignal,
): AsyncGenerator<string> {
  const messages = [
    { role: "system", content: input.systemPrompt },
    ...input.history.map((turn) => ({ role: turn.role === "assistant" ? "assistant" : "user", content: turn.content })),
    { role: "user", content: input.message },
  ];
  let response: Response;
  try {
    response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${config.key}`, "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({ model: config.model, messages, temperature: 0.82, max_completion_tokens: 800, stream: true }),
    });
  } catch (error) {
    throw new ProviderError({
      message: "Groq network request failed.", retryable: true, status: null,
      code: error instanceof Error && error.name === "AbortError" ? "timeout" : "network_error", slot: config.slot,
    });
  }

  if (!response.ok) {
    const classification = classifyHttpError(response.status);
    try { await response.body?.cancel(); } catch { /* response ended */ }
    throw new ProviderError({
      message: "Groq rejected the request.", retryable: classification.retryable,
      status: response.status, code: classification.code, slot: config.slot,
    });
  }
  if (!response.body) throw new ProviderError({ message: "Groq stream was empty.", retryable: true, status: 502, code: "empty_stream", slot: config.slot });

  const parse = (payload: unknown) => {
    if (!payload || typeof payload !== "object") return [];
    const choices = (payload as { choices?: Array<{ delta?: { content?: unknown } }> }).choices;
    const content = choices?.[0]?.delta?.content;
    return typeof content === "string" ? [content] : [];
  };
  yield* readSseText(response.body, config.slot, parse);
}
