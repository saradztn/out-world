import { ChatClient } from "@/components/chat/chat-client";
import { getCurrentMember } from "@/lib/auth/current-member";

export const dynamic = "force-dynamic";

export default async function ChatPage() {
  const member = await getCurrentMember();
  if (!member) return null;
  return <ChatClient member={member} />;
}
