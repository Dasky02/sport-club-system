"use client";

import { useState } from "react";
import { mapErrorToMessage } from "@/api/errorMapper";
import { useAuth } from "@/context/AuthContext";
import { ErrorNotice } from "./SaveNotice";

export function LogoutButton() {
  const { logout, refreshUser } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function signOut() {
    setPending(true);
    setError(null);
    try {
      await logout();
    } catch (failure) {
      setError(failure);
    } finally {
      setPending(false);
    }
  }

  return <>
    <button type="button" className="button button-secondary" disabled={pending} onClick={() => void signOut()}>
      {pending ? "Odhlašuji…" : "Odhlásit se"}
    </button>
    {error !== null && <ErrorNotice occurrence={error} message={`Odhlášení nebylo potvrzeno. ${mapErrorToMessage(error)}`}
      action={<button type="button" className="text-button" onClick={() => void refreshUser()}>Ověřit přihlášení</button>} />}
  </>;
}
