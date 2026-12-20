import { NextResponse } from "next/server";
import { memorySchema } from "@/lib/schemas";
import { getRequestMember } from "@/lib/auth/current-member";
import { jsonError } from "@/lib/utils/http";

export async function GET() {
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const [privateResult, sharedResult] = await Promise.all([
    supabase.from("memories").select("id,owner_id,visibility,category,title,content,enabled,created_at,updated_at").eq("owner_id", member.user_id).order("updated_at", { ascending: false }).limit(200),
    supabase.from("shared_memories").select("id,created_by,title,content,approved_by,disabled_by,status,created_at,updated_at").order("created_at", { ascending: false }).limit(200),
  ]);
  if (privateResult.error || sharedResult.error) return jsonError("ما قدرناش نجيبو الذكريات.", 500);
  const privateMemories = (privateResult.data ?? []).map((item) => ({ ...item, scope: "private" as const }));
  const sharedMemories = (sharedResult.data ?? []).map((item) => ({ ...item, scope: "shared" as const }));
  return NextResponse.json({ memories: [...privateMemories, ...sharedMemories] });
}

export async function POST(request: Request) {
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const parsed = memorySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("كمّل عنوان الذكرى ووصفها.", 400);
  if (parsed.data.scope === "shared" && parsed.data.consent !== true) return jsonError("أكد موافقتك قبل ما تبعث طلب المشاركة.", 400);
  const { data: allowed, error: limitError } = await supabase.rpc("consume_user_rate_limit", { p_bucket: "write", p_limit: 40, p_window_seconds: 60 });
  if (limitError) return jsonError("خدمة الذكريات تحتاج تطبيق تحديث قاعدة البيانات.", 503);
  if (!allowed) return jsonError("كتبت بزاف في وقت قصير، استنى شوية.", 429);

  if (parsed.data.scope === "shared") {
    const { data, error } = await supabase.from("shared_memories").insert({
      created_by: member.user_id,
      title: parsed.data.title,
      content: parsed.data.content,
      approved_by: [member.user_id],
      status: "pending",
    }).select("id,created_by,title,content,approved_by,disabled_by,status,created_at,updated_at").single();
    if (error || !data) return jsonError("ما قدرناش نحفظو الذكرى المشتركة.", 500);
    return NextResponse.json({ memory: { ...data, scope: "shared" } }, { status: 201 });
  }

  const { data, error } = await supabase.from("memories").insert({
    owner_id: member.user_id,
    visibility: "private",
    category: parsed.data.category,
    title: parsed.data.title,
    content: parsed.data.content,
    enabled: true,
  }).select("id,owner_id,visibility,category,title,content,enabled,created_at,updated_at").single();
  if (error || !data) return jsonError("ما قدرناش نحفظو الذكرى.", 500);
  return NextResponse.json({ memory: { ...data, scope: "private" } }, { status: 201 });
}
