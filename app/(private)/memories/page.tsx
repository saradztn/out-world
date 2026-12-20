import { MemoriesClient } from "@/components/memories/memories-client";
import { getCurrentMember } from "@/lib/auth/current-member";

export const dynamic = "force-dynamic";

export default async function MemoriesPage() {
  const member = await getCurrentMember();
  if (!member) return null;
  return <MemoriesClient member={member} />;
}
