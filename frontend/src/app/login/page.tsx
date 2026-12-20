import type { Metadata } from "next";
import Image from "next/image";
import { AuthForm } from "@/components/AuthForm";

export const metadata: Metadata = { title: "Přihlášení" };

export default function LoginPage() {
  return <div className="login-layout">
    <AuthForm mode="login" />
    <div className="login-photo" aria-hidden="true">
      <Image src="/club-training.webp" alt="" fill sizes="(max-width: 760px) 0px, 30vw" />
    </div>
  </div>;
}
