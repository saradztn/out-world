import { NextResponse } from "next/server";
import { getRequestMember } from "@/lib/auth/current-member";
import { jsonError } from "@/lib/utils/http";

type Context = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: Context) {
  const { id } = await context.params;
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const { data, error } = await supabase.rpc("approve_shared_letter", { p_letter_id: id });
  if (error) return jsonError("ما قدرناش نسجلو الموافقة، تأكد بلي الرسالة جاية من الحساب الآخر.", 400);
  return NextResponse.json({ approved: Boolean(data) });
}
