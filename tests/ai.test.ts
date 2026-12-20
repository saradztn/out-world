import { afterEach, describe, expect, it, vi } from "vitest";
import { classifyHttpError } from "@/lib/ai/errors";
import { getProviderConfigs } from "@/lib/ai/config";
import { runWithFailover } from "@/lib/ai/provider-manager";
import { rankRelevantMemories } from "@/lib/ai/context-manager";
import { buildAsiaSystemPrompt, resolveResponseLanguage } from "@/lib/ai/personality";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("OUR WORLD AI safety and routing", () => {
  it("keeps the requested five-provider priority order", () => {
    const entries = [
      ["GROQ_API_KEY_1", "g1"], ["GROQ_MODEL_1", "groq-model-a"],
      ["GEMINI_API_KEY_1", "m1"], ["GEMINI_MODEL_1", "gemini-model-a"],
      ["GEMINI_API_KEY_2", "m2"], ["GEMINI_MODEL_2", "gemini-model-b"],
      ["GEMINI_API_KEY_3", "m3"], ["GEMINI_MODEL_3", "gemini-model-c"],
      ["GROQ_API_KEY_2", "g2"], ["GROQ_MODEL_2", "groq-model-b"],
    ] as const;
    for (const [key, value] of entries) vi.stubEnv(key, value);
    expect(getProviderConfigs().map((item) => item.slot)).toEqual(["gemini_1", "gemini_2", "gemini_3", "groq_1", "groq_2"]);
  });

  it("retries only failures the provider manager is allowed to retry", () => {
    expect(classifyHttpError(408).retryable).toBe(true);
    expect(classifyHttpError(429).retryable).toBe(true);
    expect(classifyHttpError(503).retryable).toBe(true);
    for (const status of [400, 401, 403, 404, 422]) {
      expect(classifyHttpError(status).retryable, `HTTP ${status}`).toBe(false);
    }
  });

  it("sends one successful provider reply and does not repeat it", async () => {
    const entries = [
      ["GROQ_API_KEY_1", "g1"], ["GROQ_MODEL_1", "groq-model-a"],
      ["GEMINI_API_KEY_1", "m1"], ["GEMINI_MODEL_1", "gemini-model-a"],
      ["GEMINI_API_KEY_2", "m2"], ["GEMINI_MODEL_2", "gemini-model-b"],
      ["GEMINI_API_KEY_3", "m3"], ["GEMINI_MODEL_3", "gemini-model-c"],
      ["GROQ_API_KEY_2", "g2"], ["GROQ_MODEL_2", "groq-model-b"],
    ] as const;
    for (const [key, value] of entries) vi.stubEnv(key, value);

    let call = 0;
    vi.stubGlobal("fetch", vi.fn(async () => {
      call += 1;
      if (call <= 4) return new Response("provider unavailable", { status: [429, 500, 503, 408][call - 1] });
      return new Response(
        'data: {"choices":[{"delta":{"content":"واش راك"}}]}\n\ndata: [DONE]\n\n',
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      );
    }));

    const pieces: string[] = [];
    const { result, attempts } = await runWithFailover(
      { systemPrompt: "test", history: [], message: "سلام" },
      (text) => pieces.push(text),
      () => undefined,
    );
    expect(result?.text).toBe("واش راك");
    expect(result?.slot).toBe("groq_2");
    expect(pieces.join("")).toBe("واش راك");
    expect(attempts.map((item) => item.slot)).toEqual(["gemini_1", "gemini_2", "gemini_3", "groq_1", "groq_2"]);
    expect(attempts.at(-1)?.status).toBe("success");
  });

  it("stops after an authentication/permission response instead of trying another provider", async () => {
    vi.stubEnv("GEMINI_API_KEY_2", "m2");
    vi.stubEnv("GEMINI_MODEL_2", "gemini-model-b");
    const fetchMock = vi.fn(async () => new Response("provider credentials rejected", { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);

    const { result, attempts } = await runWithFailover(
      { systemPrompt: "test", history: [], message: "سلام" },
      () => undefined,
      () => undefined,
    );
    expect(result).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(attempts).toHaveLength(1);
    expect(attempts[0]?.error_code).toBe("http_401");
  });

  it("retrieves only memories with lexical relevance", () => {
    const results = rankRelevantMemories("عيد ميلاد آسيا", [
      { scope: "private", title: "عيد ميلاد آسيا", content: "نهار خمسة جانفي" },
      { scope: "shared", title: "صور البحر", content: "نهار صيفي على الشط" },
    ]);
    expect(results).toHaveLength(1);
    expect(results[0]?.title).toBe("عيد ميلاد آسيا");
  });

  it("keeps Raouf's chat in Algerian Darija even if preferences contain English", () => {
    expect(resolveResponseLanguage("raouf", "en")).toBe("ar");
    expect(resolveResponseLanguage("asia", "en")).toBe("en");
    expect(resolveResponseLanguage("asia", "unknown")).toBe("ar");
  });

  it("does not pass a generic member UUID to the AI prompt", () => {
    const prompt = buildAsiaSystemPrompt({
      currentUser: {
        displayName: "عضو",
        personaId: "member:private-user-id",
        profile: null,
      },
      personality: null,
      memories: [],
      writingExamples: [],
      userMessage: "سلام",
    });
    expect(prompt).toContain("(عضو)");
    expect(prompt).not.toContain("private-user-id");
  });

  it("discloses the Asia simulation and does not inject friends from a private profile", () => {
    const prompt = buildAsiaSystemPrompt({
      currentUser: {
        displayName: "رؤوف",
        personaId: "raouf",
        profile: {
          birthday_day: null,
          birthday_month: null,
          birthday_year: null,
          location_label: null,
          profile_data: { friends: [{ name: "نرجس" }, { name: "ملاك", origin: "الوادي" }] },
        },
      },
      personality: null,
      memories: [],
      writingExamples: [],
      userMessage: "واش تعرف على صحابي نرجس وملاك؟",
    });
    expect(prompt).toContain("ليست آسيا الحقيقية");
    expect(prompt).toContain("تكلم باللهجة الجزائرية الطبيعية");
    expect(prompt).not.toContain("نرجس");
    expect(prompt).not.toContain("ملاك");
  });
});
