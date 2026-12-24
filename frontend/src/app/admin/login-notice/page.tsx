import type { Metadata } from "next";
import { AccessGate } from "@/components/AccessGate";
import { LoginNotice } from "@/components/LoginNotice";

export const metadata: Metadata = { title: "Oznámení při přihlášení" };

export default function Page() {
  return <AccessGate completeProfile standardAccount capability="MANAGE_CLUB">
    <LoginNotice edit />
  </AccessGate>;
}
