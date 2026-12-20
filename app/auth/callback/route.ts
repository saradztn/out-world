import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const destination = new URL("/login?registered=1", request.url);
  if (!code || !isSupabaseConfigured()) return NextResponse.redirect(destination);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return NextResponse.redirect(destination);

  const { data: member } = await supabase
    .from("members")
    .select("user_id")
    .eq("user_id", data.user.id)
    .in("persona_id", ["raouf", "asia"])
    .maybeSingle();

  if (member) {
    return NextResponse.redirect(new URL("/world", request.url));
  }

  await supabase.auth.signOut();
  return NextResponse.redirect(destination);
}
