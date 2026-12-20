import { SettingsClient } from "@/components/settings/settings-client";
import { getCurrentMember } from "@/lib/auth/current-member";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const member = await getCurrentMember();
  if (!member) return null;
  return <SettingsClient member={member} />;
}
