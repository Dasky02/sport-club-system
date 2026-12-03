import { AccessGate } from "@/components/AccessGate";
import { FeeOverview } from "@/components/fees/FeeOverview";

export const metadata = { title: "Moje příspěvky" };

export default function FeesPage() {
  return <AccessGate completeProfile standardAccount><FeeOverview /></AccessGate>;
}
