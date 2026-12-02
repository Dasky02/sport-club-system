import { notFound } from "next/navigation";
import { AccessGate } from "@/components/AccessGate";
import { FeeOverview } from "@/components/fees/FeeOverview";

export const metadata = { title: "Příspěvky dítěte" };

export default async function ChildFeesPage({ params }: { params: Promise<{ playerId: string }> }) {
  const { playerId } = await params;
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(playerId)) notFound();
  return <AccessGate completeProfile standardAccount><FeeOverview playerId={playerId} /></AccessGate>;
}
