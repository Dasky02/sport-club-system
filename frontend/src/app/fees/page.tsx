import { AccessGate } from "@/components/AccessGate";
import { FeeWorkspace } from "@/components/fees/FeeOverview";

export const metadata = { title: "Příspěvky" };

export default async function FeesPage({ searchParams }: { searchParams: Promise<{ moje?: string; poSplatnosti?: string }> }) {
  const { moje, poSplatnosti } = await searchParams;
  return <AccessGate completeProfile standardAccount><FeeWorkspace personal={moje === "1"} overdue={poSplatnosti === "1"} /></AccessGate>;
}
