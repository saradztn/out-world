import type { ProviderSlot } from "@/lib/ai/types";

export class ProviderError extends Error {
  readonly retryable: boolean;
  readonly status: number | null;
  readonly code: string;
  readonly slot: ProviderSlot;

  constructor(input: { message: string; retryable: boolean; status: number | null; code: string; slot: ProviderSlot }) {
    super(input.message);
    this.name = "ProviderError";
    this.retryable = input.retryable;
    this.status = input.status;
    this.code = input.code;
    this.slot = input.slot;
  }
}

export function classifyHttpError(status: number) {
  // Retry transient transport/server failures only. Auth, permission, missing-model,
  // and malformed-request responses need configuration or request changes, not failover.
  if (status === 408 || status === 429 || (status >= 500 && status <= 599)) return { retryable: true, code: `http_${status}` };
  return { retryable: false, code: `http_${status}` };
}
