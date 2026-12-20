import { ProviderError, classifyHttpError } from "@/lib/ai/errors";
import { readSseText } from "@/lib/ai/sse";
import type { ChatGenerationInput, ProviderConfig } from "@/lib/ai/types";

export async function* geminiStream(
  config: ProviderConfig,
  input: ChatGenerationInput,
  signal: AbortSignal,
): AsyncGenerator<string> {
  const model = config.model.replace(/^models\//, "");
  const contents = [
    ...input.history.map((turn) => ({ role: turn.role === "assistant" ? "model" : "user", parts: [{ text: turn.content }] })),
    { role: "user", parts: [{ text: input.message }] },
  ];
  let response: Response;
  try {
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
      method: "POST",
      headers: { "x-goog-api-key": config.key, "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: input.systemPrompt }] },
        contents,
        generationConfig: { temperature: 0.82, maxOutputTokens: 800 },
      }),
    });
  } catch (error) {
    throw new ProviderError({
      message: "Gemini network request failed.", retryable: true, status: null,
      code: error instanceof Error && error.name === "AbortError" ? "timeout" : "network_error", slot: config.slot,
    });
  }

  if (!response.ok) {
    const classification = classifyHttpError(response.status);
    try { await response.body?.cancel(); } catch { /* response ended */ }
    throw new ProviderError({
      message: "Gemini rejected the request.", retryable: classification.retryable,
      status: response.status, code: classification.code, slot: config.slot,
    });
  }
  if (!response.body) throw new ProviderError({ message: "Gemini stream was empty.", retryable: true, status: 502, code: "empty_stream", slot: config.slot });

  const parse = (payload: unknown) => {
    if (!payload || typeof payload !== "object") return [];
    const candidates = (payload as { candidates?: Array<{ content?: { parts?: Array<{ text?: unknown }> } }> }).candidates;
    return (candidates?.[0]?.content?.parts ?? []).flatMap((part) => typeof part.text === "string" ? [part.text] : []);
  };
  yield* readSseText(response.body, config.slot, parse);
}
