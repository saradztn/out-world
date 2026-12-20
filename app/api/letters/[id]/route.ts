import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestMember } from "@/lib/auth/current-member";
import { jsonError } from "@/lib/utils/http";

const patchSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  content: z.string().trim().min(1).max(12000).optional(),
  visibility: z.enum(["private", "shared"]).optional(),
  consent: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0);

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  const { id } = await context.params;
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("التعديل ما يصلحش.", 400);

  const shared = parsed.data.visibility === "shared";
  if (shared && parsed.data.consent !== true) return jsonError("أكد موافقتك قبل مشاركة الرسالة.", 400);
  const visibility = parsed.data.visibility;
  const payload: Record<string, unknown> = {
    ...(parsed.data.title ? { title: parsed.data.title } : {}),
    ...(parsed.data.content ? { content: parsed.data.content } : {}),
  };
  if (visibility === "private") {
    payload.visibility = "private";
    payload.share_status = "private";
    payload.consented_by = [member.user_id];
  } else if (shared) {
    payload.visibility = "shared";
    payload.share_status = "pending";
    payload.consented_by = [member.user_id];
  }

  const { data, error } = await supabase.from("saved_letters").update(payload).eq("id", id).eq("owner_id", member.user_id)
    .select("id,owner_id,title,content,visibility,share_status,consented_by,created_at,updated_at").maybeSingle();
  if (error) return jsonError("ما قدرناش نعدّلوا الرسالة.", 403);
  if (!data) return jsonError("الرسالة ما لقيناهاش.", 404);
  return NextResponse.json({ letter: data });
}

export async function DELETE(_request: Request, context: Context) {
  const { id } = await context.params;
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const { data, error } = await supabase.from("saved_letters").delete().eq("id", id).eq("owner_id", member.user_id).select("id").maybeSingle();
  if (error) return jsonError("ما قدرناش نمسحوا الرسالة.", 500);
  if (!data) return jsonError("الرسالة ما لقيناهاش أو ماشي ملكك.", 404);
  return NextResponse.json({ ok: true });
}
