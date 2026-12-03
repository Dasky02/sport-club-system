import { notFound } from "next/navigation";
import { AccessGate } from "@/components/AccessGate";
import { FeeDetail } from "@/components/fees/FeeDetail";

export const metadata = { title: "Detail příspěvku" };

export default async function FeePage({ params }: { params: Promise<{ feeId: string }> }) {
  const { feeId } = await params;
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(feeId)) notFound();
  return <AccessGate completeProfile standardAccount><FeeDetail id={feeId} /></AccessGate>;
}
