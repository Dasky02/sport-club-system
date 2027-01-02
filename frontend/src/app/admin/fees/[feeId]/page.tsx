import { notFound } from "next/navigation";
import { AccessGate } from "@/components/AccessGate";
import { FeeDetail } from "@/components/fees/FeeDetail";

export const metadata = { title: "Správa příspěvku" };

export default async function AdminFeePage({ params, searchParams }: {
  params: Promise<{ feeId: string }>;
  searchParams: Promise<{ poSplatnosti?: string }>;
}) {
  const { feeId } = await params;
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(feeId)) notFound();
  return <AccessGate completeProfile capability="MANAGE_CLUB"><FeeDetail id={feeId} administrator returnOverdue={(await searchParams).poSplatnosti === "1"} /></AccessGate>;
}
