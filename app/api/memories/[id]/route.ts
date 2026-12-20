import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestMember } from "@/lib/auth/current-member";
import { jsonError } from "@/lib/utils/http";

const patchSchema = z.object({
  scope: z.enum(["private", "shared"]).optional(),
  title: z.string().trim().min(1).max(140).optional(),
  content: z.string().trim().min(1).max(4000).optional(),
  category: z.string().trim().min(1).max(40).optional(),
  enabled: z.boolean().optional(),
}).strict().refine((data) => Object.keys(data).length > 0);

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  const { id } = await context.params;
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("التعديل ما يصلحش.", 400);

  if (parsed.data.scope === "shared") {
    if (parsed.data.enabled !== undefined) {
      const { data, error } = await supabase.rpc("set_shared_memory_enabled", { p_memory_id: id, p_enabled: parsed.data.enabled });
      if (error) return jsonError("ما قدرناش نبدلوا استعمال الذكرى المشتركة.", 400);
      return NextResponse.json({ enabled: Boolean(data) });
    }
    const updates = { ...(parsed.data.title ? { title: parsed.data.title } : {}), ...(parsed.data.content ? { content: parsed.data.content } : {}) };
    const { data, error } = await supabase.from("shared_memories").update(updates).eq("id", id).select("id,status,title,content").maybeSingle();
    if (error) return jsonError("تقدر تعدّل الذكرى المشتركة قبل ما تتوافق فقط.", 403);
    if (!data) return jsonError("الذكرى ما لقيناهاش أو راهي متوافَق عليها.", 404);
    return NextResponse.json({ memory: data });
  }

  const { data, error } = await supabase.from("memories").update({
    ...(parsed.data.title ? { title: parsed.data.title } : {}),
    ...(parsed.data.content ? { content: parsed.data.content } : {}),
    ...(parsed.data.category ? { category: parsed.data.category } : {}),
    ...(parsed.data.enabled !== undefined ? { enabled: parsed.data.enabled } : {}),
  }).eq("id", id).eq("owner_id", member.user_id).select("id,title,content,category,enabled,updated_at").maybeSingle();
  if (error) return jsonError("ما قدرناش نعدّلوا الذكرى.", 500);
  if (!data) return jsonError("الذكرى ما لقيناهاش.", 404);
  return NextResponse.json({ memory: data });
}

export async function DELETE(_request: Request, context: Context) {
  const { id } = await context.params;
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const personal = await supabase.from("memories").delete().eq("id", id).eq("owner_id", member.user_id).select("id").maybeSingle();
  if (personal.data) return NextResponse.json({ ok: true });
  const shared = await supabase.from("shared_memories").delete().eq("id", id).eq("created_by", member.user_id).select("id").maybeSingle();
  if (shared.error) return jsonError("ما قدرناش نمسحوا الذكرى.", 500);
  if (!shared.data) return jsonError("الذكرى ما لقيناهاش أو ماشي ملكك.", 404);
  return NextResponse.json({ ok: true });
}
