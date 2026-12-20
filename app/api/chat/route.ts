import { chatRequestSchema } from "@/lib/schemas";
import { getRequestMember } from "@/lib/auth/current-member";
import { createAdminClient, hasAdminCredentials } from "@/lib/supabase/admin";
import { getProviderConfigs } from "@/lib/ai/config";
import { runWithFailover } from "@/lib/ai/provider-manager";
import { buildAsiaSystemPrompt, resolveResponseLanguage } from "@/lib/ai/personality";
import { loadAsiaPersonality } from "@/lib/ai/personality-store";
import {
  loadCurrentUserContext,
  loadRecentHistory,
  loadRelevantMemories,
  loadWritingExamples,
} from "@/lib/ai/context-manager";
import { jsonError } from "@/lib/utils/http";
import type { AttemptLog, HistoryTurn } from "@/lib/ai/types";

export const runtime = "nodejs";
export const maxDuration = 240;

const fallbackMessage = "المحادثة مش متاحة مؤقتاً، جرّب بعد شوية.";
const encoder = new TextEncoder();

function send(controller: ReadableStreamDefaultController<Uint8Array>, payload: Record<string, unknown>) {
  controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
}

async function writeUsageLogs(admin: ReturnType<typeof createAdminClient>, ownerId: string, attempts: AttemptLog[]) {
  if (!attempts.length) return;
  await admin.from("ai_usage_logs").insert(attempts.map((attempt) => ({
    owner_id: ownerId,
    provider: attempt.provider,
    slot: attempt.slot,
    model: attempt.model,
    status: attempt.status,
    latency_ms: attempt.latency_ms,
    error_code: attempt.error_code,
  })));
}

export async function POST(request: Request) {
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);

  const parsed = chatRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("الرسالة فارغة أو طويلة بزاف.", 400);
  if (!getProviderConfigs().length) return jsonError("المحادثة تحتاج مفاتيح ونماذج AI في إعدادات الخادم.", 503);
  if (!hasAdminCredentials()) return jsonError("إعداد الخادم ناقص: أضف SUPABASE_SERVICE_ROLE_KEY في Vercel ثم أعد النشر لحفظ المحادثات.", 503);

  const { data: allowed, error: limitError } = await supabase.rpc("consume_user_rate_limit", {
    p_bucket: "chat",
    p_limit: 24,
    p_window_seconds: 60,
  });
  if (limitError) return jsonError("خدمة المحادثة تحتاج تطبيق تحديث قاعدة البيانات.", 503);
  if (!allowed) return jsonError("بعثت رسائل بزاف في وقت قصير، استنى دقيقة وجرب.", 429);

  const admin = createAdminClient();
  let conversationId = parsed.data.conversationId;
  let conversationTitle = "محادثة جديدة";
  let history: HistoryTurn[] = [];
  let currentMessage = parsed.data.content;
  const regenerateMessageId: string | null = parsed.data.regenerateMessageId ?? null;
  let previousUserMessageId: string | null = null;
  let originalAssistantMessageId: string | null = null;
  let userMessageRecord: { id: string; conversation_id: string; sender_type: "user"; content: string; is_partial: boolean; created_at: string } | null = null;
  let shouldRenameConversation = false;

  if (regenerateMessageId && !conversationId) return jsonError("ما نقدرش نعاود نولّد هاد الرسالة.", 400);

  if (!conversationId) {
    const { data: created, error } = await supabase
      .from("conversations")
      .insert({ owner_id: member.user_id, title: "محادثة جديدة" })
      .select("id,title")
      .single();
    if (error || !created) return jsonError("ما قدرناش نفتحوا محادثة جديدة.", 500);
    conversationId = created.id;
    conversationTitle = created.title;
  } else {
    const { data: existing, error } = await supabase
      .from("conversations")
      .select("id,title")
      .eq("id", conversationId)
      .eq("owner_id", member.user_id)
      .maybeSingle();
    if (error || !existing) return jsonError("المحادثة ما لقيناهاش.", 404);
    conversationTitle = existing.title;
  }
  if (!conversationId) return jsonError("ما قدرناش نحددو المحادثة.", 500);

  if (regenerateMessageId) {
    const { data: oldAssistant } = await supabase
      .from("messages")
      .select("id,created_at,sender_type")
      .eq("id", regenerateMessageId)
      .eq("conversation_id", conversationId)
      .eq("sender_type", "assistant")
      .maybeSingle();
    if (!oldAssistant) return jsonError("الرد اللي حبيت تعاودو ما لقيناهش.", 404);
    originalAssistantMessageId = oldAssistant.id;
    const { data: previousUser } = await supabase
      .from("messages")
      .select("id,content,created_at")
      .eq("conversation_id", conversationId)
      .eq("sender_type", "user")
      .lt("created_at", oldAssistant.created_at)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!previousUser) return jsonError("ما لقيناش الرسالة اللي قبل الرد.", 404);
    currentMessage = previousUser.content;
    previousUserMessageId = previousUser.id;
    history = await loadRecentHistory(supabase, conversationId, previousUser.created_at, 12);
  } else {
    const prior = await loadRecentHistory(supabase, conversationId, undefined, 12);
    history = prior;
    shouldRenameConversation = prior.length === 0 && conversationTitle === "محادثة جديدة";
    const { data: inserted, error } = await supabase
      .from("messages")
      .insert({ conversation_id: conversationId, sender_type: "user", content: currentMessage })
      .select("id,conversation_id,sender_type,content,is_partial,created_at")
      .single();
    if (error || !inserted) return jsonError("ما قدرناش نحفظوا رسالتك.", 500);
    userMessageRecord = inserted;
    if (shouldRenameConversation) {
      const title = currentMessage.replace(/\s+/g, " ").slice(0, 52).trim() || "محادثة جديدة";
      await supabase.from("conversations").update({ title }).eq("id", conversationId).eq("owner_id", member.user_id);
    }
  }

  const [personality, memories, writingExamples, currentUser, preferencesResult] = await Promise.all([
    loadAsiaPersonality(supabase),
    loadRelevantMemories(supabase, member.user_id, currentMessage),
    loadWritingExamples(supabase, member.user_id),
    loadCurrentUserContext(supabase, { ownerId: member.user_id, displayName: member.display_name, personaId: member.persona_id }),
    supabase.from("user_preferences").select("language").eq("user_id", member.user_id).maybeSingle(),
  ]);
  const systemPrompt = buildAsiaSystemPrompt({
    currentUser,
    personality,
    memories,
    writingExamples,
    userMessage: currentMessage,
    responseLanguage: resolveResponseLanguage(member.persona_id, preferencesResult.data?.language),
  });
  const attempts: AttemptLog[] = [];

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const emit = (payload: Record<string, unknown>) => {
        if (!open) return;
        try { send(controller, payload); } catch { open = false; }
      };
      emit({
        type: "meta",
        conversationId,
        userMessage: userMessageRecord,
        regeneratedMessageId: originalAssistantMessageId,
        previousUserMessageId,
      });

      try {
        const outcome = await runWithFailover(
          { systemPrompt, history, message: currentMessage },
          (text) => emit({ type: "token", text }),
          (attempt) => attempts.push(attempt),
        );
        await writeUsageLogs(admin, member.user_id, outcome.attempts).catch(() => undefined);

        if (!outcome.result) {
          emit({ type: "error", message: fallbackMessage });
          return;
        }

        // Keep the previous answer until the replacement is stored, so a failed regenerate is lossless.
        const { data: saved, error: saveError } = await admin
          .from("messages")
          .insert({
            conversation_id: conversationId,
            sender_type: "assistant",
            content: outcome.result.text,
            is_partial: outcome.result.partial,
          })
          .select("id,conversation_id,sender_type,content,is_partial,created_at")
          .single();

        if (saveError || !saved) {
          emit({ type: "done", message: null, partial: outcome.result.partial, saved: false });
          return;
        }
        if (originalAssistantMessageId) {
          await admin.from("messages").delete().eq("id", originalAssistantMessageId).eq("conversation_id", conversationId);
        }
        await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversationId).eq("owner_id", member.user_id);
        emit({ type: "done", message: saved, partial: outcome.result.partial, saved: true });
      } catch {
        if (attempts.length) await writeUsageLogs(admin, member.user_id, attempts).catch(() => undefined);
        emit({ type: "error", message: fallbackMessage });
      } finally {
        open = false;
        try { controller.close(); } catch { /* the client may have disconnected */ }
      }
    },
    cancel() {
      // Provider attempts are independently time-bounded and never restart after text is sent.
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
