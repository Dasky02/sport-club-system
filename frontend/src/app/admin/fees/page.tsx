import { AccessGate } from "@/components/AccessGate";
import { FeeOverview } from "@/components/fees/FeeOverview";

export const metadata = { title: "Členské příspěvky" };

export default async function AdminFeesPage({ searchParams }: { searchParams: Promise<{ poSplatnosti?: string }> }) {
  const { poSplatnosti } = await searchParams;
  return <AccessGate completeProfile capability="MANAGE_CLUB"><FeeOverview administrator initialOverdue={poSplatnosti === "1"} /></AccessGate>;
}
