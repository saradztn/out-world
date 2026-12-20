import { notFound } from "next/navigation";
import { AdminClient } from "@/components/settings/admin-client";
import { getCurrentMember } from "@/lib/auth/current-member";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const member = await getCurrentMember();
  if (!member?.is_admin) notFound();
  return <AdminClient />;
}
