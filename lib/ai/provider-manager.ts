import { getProviderConfigs } from "@/lib/ai/config";
import { ProviderError } from "@/lib/ai/errors";
import { providerStream } from "@/lib/ai/providers";
import type { AttemptLog, ChatGenerationInput, GenerationResult, ProviderConfig, ProviderSlot } from "@/lib/ai/types";

const circuit = new Map<ProviderSlot, { failures: number; openUntil: number }>();
const ATTEMPT_TIMEOUT_MS = 42_000;

function isOpen(slot: ProviderSlot) {
  const record = circuit.get(slot);
  if (!record || record.openUntil <= Date.now()) return false;
  return true;
}

function recordFailure(slot: ProviderSlot, error: ProviderError) {
  const previous = circuit.get(slot) ?? { failures: 0, openUntil: 0 };
  const failures = previous.failures + 1;
  let duration = 0;
  if (error.status === 401 || error.status === 403) duration = 5 * 60_000;
  else if (error.status === 429) duration = 60_000;
  else if (error.status === 404) duration = 3 * 60_000;
  else if (failures >= 2) duration = 35_000;
  circuit.set(slot, { failures, openUntil: duration ? Date.now() + duration : 0 });
}

function recordSuccess(slot: ProviderSlot) {
  circuit.delete(slot);
}

function isProviderError(error: unknown): error is ProviderError {
  return error instanceof ProviderError;
}

function skippedLog(config: ProviderConfig): AttemptLog {
  return { slot: config.slot, provider: config.provider, model: config.model, status: "skipped", latency_ms: 0, error_code: "circuit_open" };
}

export async function runWithFailover(
  input: ChatGenerationInput,
  onToken: (text: string) => void,
  onAttempt: (attempt: AttemptLog) => void,
): Promise<{ result: GenerationResult | null; attempts: AttemptLog[] }> {
  const configs = getProviderConfigs();
  const attempts: AttemptLog[] = [];

  for (const config of configs) {
    if (isOpen(config.slot)) {
      const item = skippedLog(config);
      attempts.push(item);
      onAttempt(item);
      continue;
    }

    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS);
    let text = "";
    try {
      const stream = providerStream(config, input, controller.signal);
      for await (const piece of stream) {
        if (!piece) continue;
        text += piece;
        onToken(piece);
      }
      if (!text.trim()) {
        throw new ProviderError({ message: "Provider returned no text.", retryable: true, status: 502, code: "empty_response", slot: config.slot });
      }

      const latency = Date.now() - started;
      recordSuccess(config.slot);
      const item: AttemptLog = {
        slot: config.slot,
        provider: config.provider,
        model: config.model,
        status: "success",
        latency_ms: latency,
        error_code: null,
      };
      attempts.push(item);
      onAttempt(item);
      return {
        result: { text, partial: false, slot: config.slot, provider: config.provider, model: config.model, latency_ms: latency, attempts },
        attempts,
      };
    } catch (caught) {
      const error = isProviderError(caught)
        ? caught
        : new ProviderError({
            message: "Provider attempt failed.", retryable: true, status: null,
            code: caught instanceof Error && caught.name === "AbortError" ? "timeout" : "network_error", slot: config.slot,
          });
      recordFailure(config.slot, error);
      const latency = Date.now() - started;
      const partial = Boolean(text.trim());
      const item: AttemptLog = {
        slot: config.slot,
        provider: config.provider,
        model: config.model,
        status: partial ? "partial" : "failed",
        latency_ms: latency,
        error_code: error.code.slice(0, 60),
      };
      attempts.push(item);
      onAttempt(item);

      // Once text reached the browser, never start a second model for the same turn.
      if (partial) {
        return {
          result: { text, partial: true, slot: config.slot, provider: config.provider, model: config.model, latency_ms: latency, attempts },
          attempts,
        };
      }
      if (!error.retryable) break;
    } finally {
      clearTimeout(timer);
    }
  }

  return { result: null, attempts };
}
