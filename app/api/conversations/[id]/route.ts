import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestMember } from "@/lib/auth/current-member";
import { jsonError } from "@/lib/utils/http";

const updateSchema = z.object({ title: z.string().trim().min(1).max(120) }).strict();

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  const { id } = await context.params;
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("اسم المحادثة ما يصلحش.", 400);
  const { data, error } = await supabase
    .from("conversations")
    .update({ title: parsed.data.title })
    .eq("id", id)
    .eq("owner_id", member.user_id)
    .select("id,title,updated_at")
    .maybeSingle();
  if (error) return jsonError("ما قدرناش نبدلوا الاسم.", 500);
  if (!data) return jsonError("المحادثة ما لقيناهاش.", 404);
  return NextResponse.json({ conversation: data });
}

export async function DELETE(_request: Request, context: Context) {
  const { id } = await context.params;
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const { data, error } = await supabase.from("conversations").delete().eq("id", id).eq("owner_id", member.user_id).select("id").maybeSingle();
  if (error) return jsonError("ما قدرناش نمسحوا المحادثة.", 500);
  if (!data) return jsonError("المحادثة ما لقيناهاش.", 404);
  return NextResponse.json({ ok: true });
}
