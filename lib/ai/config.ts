import type { ProviderConfig, ProviderName, ProviderSlot } from "@/lib/ai/types";

const slots: Array<{
  slot: ProviderSlot;
  provider: ProviderName;
  keyEnv: string;
  modelEnv: string;
}> = [
  { slot: "gemini_1", provider: "gemini", keyEnv: "GEMINI_API_KEY_1", modelEnv: "GEMINI_MODEL_1" },
  { slot: "gemini_2", provider: "gemini", keyEnv: "GEMINI_API_KEY_2", modelEnv: "GEMINI_MODEL_2" },
  { slot: "gemini_3", provider: "gemini", keyEnv: "GEMINI_API_KEY_3", modelEnv: "GEMINI_MODEL_3" },
  { slot: "groq_1", provider: "groq", keyEnv: "GROQ_API_KEY_1", modelEnv: "GROQ_MODEL_1" },
  { slot: "groq_2", provider: "groq", keyEnv: "GROQ_API_KEY_2", modelEnv: "GROQ_MODEL_2" },
];

function isPlaceholder(value: string | undefined) {
  return !value || value.trim() === "" || /^(PASTE_|CONFIGURE_|SET_)/i.test(value.trim());
}

export function getProviderConfigs(): ProviderConfig[] {
  return slots.flatMap((item) => {
    const key = process.env[item.keyEnv]?.trim();
    const model = process.env[item.modelEnv]?.trim();
    if (isPlaceholder(key) || isPlaceholder(model)) return [];
    return [{ slot: item.slot, provider: item.provider, key: key!, model: model! }];
  });
}

export function getProviderStatus() {
  return slots.map((item, index) => {
    const key = process.env[item.keyEnv]?.trim();
    const model = process.env[item.modelEnv]?.trim();
    const configured = !isPlaceholder(key) && !isPlaceholder(model);
    return {
      priority: index + 1,
      slot: item.slot,
      provider: item.provider,
      model: isPlaceholder(model) ? null : model,
      configured,
    };
  });
}
