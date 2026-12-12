import type { ReactNode } from "react";
import { AccessGate } from "@/components/AccessGate";
import { ConversationShell } from "@/components/conversations/ConversationList";

export default function MessagesLayout({ children }: { children: ReactNode }) {
  return <AccessGate completeProfile><ConversationShell>{children}</ConversationShell></AccessGate>;
}
