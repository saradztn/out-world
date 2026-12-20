import { NextResponse } from "next/server";
import { getRequestMember } from "@/lib/auth/current-member";
import { jsonError } from "@/lib/utils/http";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const { id } = await context.params;
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const { data: conversation } = await supabase.from("conversations").select("id").eq("id", id).eq("owner_id", member.user_id).maybeSingle();
  if (!conversation) return jsonError("المحادثة ما لقيناهاش.", 404);
  const { data, error } = await supabase
    .from("messages")
    .select("id,conversation_id,sender_type,content,is_partial,created_at")
    .eq("conversation_id", id)
    .order("created_at", { ascending: true })
    .limit(300);
  if (error) return jsonError("ما قدرناش نجيبو الرسائل.", 500);
  return NextResponse.json({ messages: data ?? [] });
}
