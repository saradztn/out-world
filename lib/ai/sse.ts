import { classifyHttpError, ProviderError } from "@/lib/ai/errors";
import type { ProviderSlot } from "@/lib/ai/types";

export async function* readSseText(
  body: ReadableStream<Uint8Array>,
  slot: ProviderSlot,
  parse: (payload: unknown) => string[],
): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";
      for (const block of blocks) {
        const data = block
          .split(/\r?\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trim())
          .join("\n");
        if (!data || data === "[DONE]") continue;
        let payload: unknown;
        try {
          payload = JSON.parse(data);
        } catch {
          continue;
        }
        const maybeError = payload && typeof payload === "object" ? (payload as { error?: { code?: number; message?: string; status?: string } }).error : undefined;
        if (maybeError) {
          const status = typeof maybeError.code === "number" ? maybeError.code : null;
          throw new ProviderError({
            message: "Provider returned an error while streaming.",
            retryable: status !== null && classifyHttpError(status).retryable,
            status,
            code: status ? `stream_http_${status}` : "stream_error",
            slot,
          });
        }
        for (const text of parse(payload)) if (text) yield text;
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      const data = buffer.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim()).join("\n");
      if (data && data !== "[DONE]") {
        try {
          const payload: unknown = JSON.parse(data);
          for (const text of parse(payload)) if (text) yield text;
        } catch {
          // Ignore a truncated trailing event; the manager treats empty output as failure.
        }
      }
    }
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    throw new ProviderError({
      message: "Provider stream failed.",
      retryable: true,
      status: null,
      code: error instanceof Error && error.name === "AbortError" ? "timeout" : "network_error",
      slot,
    });
  } finally {
    try { await reader.cancel(); } catch { /* stream already closed */ }
    reader.releaseLock();
  }
}
