import type { Metadata } from "next";
import { ClubGallery } from "@/components/ClubGallery";
import { AuthForm } from "@/components/AuthForm";

export const metadata: Metadata = { title: "Přihlášení" };

export default function LoginPage() {
  return <div className="login-layout">
    <AuthForm mode="login" />
    <ClubGallery login />
  </div>;
}
