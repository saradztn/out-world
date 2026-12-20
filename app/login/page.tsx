import { LoginForm } from "@/components/layout/login-form";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ registered?: string }> }) {
  const params = await searchParams;
  return <LoginForm configured={isSupabaseConfigured()} confirmedRegistration={params.registered === "1"} />;
}
