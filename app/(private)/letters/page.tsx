import { LettersClient } from "@/components/letters/letters-client";
import { getCurrentMember } from "@/lib/auth/current-member";

export const dynamic = "force-dynamic";

export default async function LettersPage() {
  const member = await getCurrentMember();
  if (!member) return null;
  return <LettersClient member={member} />;
}
