import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestMember } from "@/lib/auth/current-member";
import { jsonError } from "@/lib/utils/http";

const createSchema = z.object({ title: z.string().trim().min(1).max(120).optional() }).strict();

export async function GET() {
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const { data, error } = await supabase
    .from("conversations")
    .select("id, owner_id, title, created_at, updated_at")
    .eq("owner_id", member.user_id)
    .order("updated_at", { ascending: false })
    .limit(100);
  if (error) return jsonError("ما قدرناش نجيبو المحادثات.", 500);
  return NextResponse.json({ conversations: data ?? [] });
}

export async function POST(request: Request) {
  const { member, supabase } = await getRequestMember();
  if (!member || !supabase) return jsonError("يلزم تسجيل الدخول أولاً.", 401);
  const parsed = createSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return jsonError("اسم المحادثة طويل بزاف.", 400);
  const { data, error } = await supabase
    .from("conversations")
    .insert({ owner_id: member.user_id, title: parsed.data.title ?? "محادثة جديدة" })
    .select("id, owner_id, title, created_at, updated_at")
    .single();
  if (error) return jsonError("ما قدرناش نفتحوا محادثة جديدة.", 500);
  return NextResponse.json({ conversation: data }, { status: 201 });
}
