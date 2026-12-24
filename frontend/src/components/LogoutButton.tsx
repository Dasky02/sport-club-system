"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { mapErrorToMessage } from "@/api/errorMapper";
import { useAuth } from "@/context/AuthContext";
import { ErrorNotice } from "./SaveNotice";
import { ClubIcon } from "./ClubIcon";

export function LogoutButton() {
  const router = useRouter();
  const { logout, refreshUser } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function signOut() {
    setPending(true);
    setError(null);
    try {
      await logout();
      router.replace("/login");
    } catch (failure) {
      setError(failure);
    } finally {
      setPending(false);
    }
  }

  const label = pending ? "Odhlašuji…" : "Odhlásit se";
  return <>
    <button type="button" className="account-logout" aria-label={label} title={label} disabled={pending} onClick={() => void signOut()}>
      <ClubIcon name="logout" />
    </button>
    {error !== null && <ErrorNotice occurrence={error} message={`Odhlášení nebylo potvrzeno. ${mapErrorToMessage(error)}`}
      action={<button type="button" className="text-button" onClick={() => void refreshUser()}>Ověřit přihlášení</button>} />}
  </>;
}
