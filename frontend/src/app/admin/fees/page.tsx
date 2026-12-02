import { AccessGate } from "@/components/AccessGate";
import { FeeOverview } from "@/components/fees/FeeOverview";

export const metadata = { title: "Členské příspěvky" };

export default function AdminFeesPage() {
  return <AccessGate completeProfile capability="MANAGE_CLUB"><FeeOverview administrator /></AccessGate>;
}
