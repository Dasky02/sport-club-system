import { notFound } from "next/navigation";
import { AccessGate } from "@/components/AccessGate";
import { ConversationDetail } from "@/components/conversations/ConversationDetail";

export const metadata = { title: "Konverzace" };

export default async function ConversationPage({ params }: { params: Promise<{ conversationId: string }> }) {
  const { conversationId } = await params;
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(conversationId)) notFound();
  return <AccessGate completeProfile><ConversationDetail id={conversationId} /></AccessGate>;
}
