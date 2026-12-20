import { redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/auth/current-member";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

export default async function IndexPage() {
  if (isSupabaseConfigured()) {
    const member = await getCurrentMember();
    if (member) redirect("/world");
  }
  redirect("/login");
}
