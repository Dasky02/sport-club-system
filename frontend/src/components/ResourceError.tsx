"use client";

import { SportError } from "./SportError";
import { ApiError } from "@/api/api";
import { mapErrorToMessage } from "@/api/errorMapper";
import { useAuth } from "@/context/AuthContext";

export function ResourceError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { refreshUser } = useAuth();
  const denied = error instanceof ApiError && (error.status === 401 || error.status === 403);
  return <div className="resource-error">
    {error instanceof ApiError && error.status === 403 ? <div role="alert"><SportError code={403} /></div> : <p className="message message-error" role="alert">
      {error instanceof ApiError && error.status === 401 ? "Přihlášení vypršelo. Obnovte ověření přístupu." : mapErrorToMessage(error)}
    </p>}
    {denied
      ? <button type="button" className="button button-secondary" onClick={() => void refreshUser()}>Obnovit ověření přístupu</button>
      : <button type="button" className="button button-secondary" onClick={onRetry}>Zkusit znovu</button>}
  </div>;
}
