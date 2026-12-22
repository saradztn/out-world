import MapsClient from "@/components/together/maps-client";

export default async function MapsPage({ searchParams }: { searchParams: Promise<{ room?: string }> }) {
  const { room } = await searchParams;
  return <MapsClient roomCode={room ?? ""} />;
}
