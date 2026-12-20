import { NextResponse } from "next/server";
import { getRequestMember } from "@/lib/auth/current-member";
import { createAdminClient, hasAdminCredentials } from "@/lib/supabase/admin";
import { getProviderStatus } from "@/lib/ai/config";
import { jsonError } from "@/lib/utils/http";

export async function GET() {
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  if (!member.is_admin) return jsonError("ما عندكش صلاحية لهذي الصفحة.", 403);

  let logs: Array<{ provider: string; status: string; latency_ms: number | null; created_at: string }> = [];
  let statsAvailable = false;
  let privateBucketsConfigured: boolean | null = null;
  if (hasAdminCredentials()) {
    try {
      const admin = createAdminClient();
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const [usageResult, bucketsResult] = await Promise.all([
        admin.from("ai_usage_logs").select("provider,status,latency_ms,created_at").gte("created_at", since).order("created_at", { ascending: false }).limit(1000),
        admin.storage.listBuckets(),
      ]);
      if (!usageResult.error) {
        logs = usageResult.data ?? [];
        statsAvailable = true;
      }
      if (!bucketsResult.error) {
        const privateIds = new Set(["private-gallery", "private-uploads"]);
        privateBucketsConfigured = bucketsResult.data.every((bucket) => !privateIds.has(bucket.id) || bucket.public === false)
          && [...privateIds].every((id) => bucketsResult.data.some((bucket) => bucket.id === id && bucket.public === false));
      }
    } catch {
      statsAvailable = false;
    }
  } else {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { data } = await supabase.from("ai_usage_logs").select("provider,status,latency_ms,created_at").gte("created_at", since).order("created_at", { ascending: false }).limit(300);
    logs = data ?? [];
  }

  const byProvider = ["groq", "gemini"].map((provider) => {
    const rows = logs.filter((log) => log.provider === provider);
    const latencies = rows.flatMap((log) => typeof log.latency_ms === "number" ? [log.latency_ms] : []);
    return {
      provider,
      attempts: rows.length,
      success: rows.filter((log) => log.status === "success").length,
      partial: rows.filter((log) => log.status === "partial").length,
      failed: rows.filter((log) => log.status === "failed").length,
      averageLatencyMs: latencies.length ? Math.round(latencies.reduce((sum, latency) => sum + latency, 0) / latencies.length) : null,
    };
  });

  return NextResponse.json({
    providers: getProviderStatus(),
    usage: { last30Days: logs.length, byProvider, statsAvailable },
    storage: { privateBucketsConfigured },
    mode: "environment",
  }, { headers: { "Cache-Control": "private, no-store" } });
}
