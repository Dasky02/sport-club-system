import { AccessGate } from "@/components/AccessGate";
import { ConversationList } from "@/components/conversations/ConversationList";

export const metadata = { title: "Zprávy" };

export default function MessagesPage() {
  return <AccessGate completeProfile><ConversationList /></AccessGate>;
}
