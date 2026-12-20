import { NextResponse } from "next/server";
import { getRequestMember } from "@/lib/auth/current-member";
import { jsonError } from "@/lib/utils/http";

type Context = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, context: Context) {
  const { id } = await context.params;
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const { data, error } = await supabase.from("writing_examples").delete().eq("id", id).eq("owner_id", member.user_id).select("id").maybeSingle();
  if (error) return jsonError("ما قدرناش نمسحوا المثال.", 500);
  if (!data) return jsonError("المثال ما لقيناهش.", 404);
  return NextResponse.json({ ok: true });
}
