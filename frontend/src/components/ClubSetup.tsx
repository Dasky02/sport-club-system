"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ApiError } from "@/api/api";
import { completeClubSetup, getClubSetupStatus } from "@/api/club";
import { mapErrorToMessage } from "@/api/errorMapper";
import type { ClubSetupStatus } from "@/api/types";
import { useAuth } from "@/context/AuthContext";
import { AccessGate } from "./AccessGate";
import { ClubIcon } from "./ClubIcon";
import { FormField } from "./FormField";
import { ResourceError } from "./ResourceError";

type SetupResource = { state: "loading" } | { state: "ready"; status: ClubSetupStatus } | { state: "error"; error: unknown };

function SetupForm({ onSubmit, pending }: {
  pending: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return <form className="club-form" onSubmit={onSubmit} aria-busy={pending}>
    <FormField name="token" label="Instalační token" type="password" autoComplete="off" autoCapitalize="off" spellCheck={false} required disabled={pending} hint="Token pro první nastavení vám poskytne provozovatel." />
    <button className="button" type="submit" disabled={pending}>{pending ? "Ověřuji…" : "Převzít správu klubu"}</button>
  </form>;
}

function CompleteProfileSetup() {
  const { context, refreshUser } = useAuth();
  const [resource, setResource] = useState<SetupResource>({ state: "loading" });
  const [revision, setRevision] = useState(0);
  const [pending, setPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void getClubSetupStatus().then(
      (status) => { if (active) setResource({ state: "ready", status }); },
      (error: unknown) => { if (active) setResource({ state: "error", error }); },
    );
    return () => { active = false; };
  }, [revision]);
  const retry = () => { setResource({ state: "loading" }); setRevision((value) => value + 1); };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (resource.state !== "ready" || !resource.status.available || resource.status.completed || pending) return;
    const form = event.currentTarget;
    const token = String(new FormData(form).get("token") ?? "");
    // Token je jen lokální hodnota pro tento request. Ihned se odstraní i z pole formuláře.
    form.reset();
    setPending(true);
    setErrorMessage(null);
    try {
      await completeClubSetup(token);
      // Potvrzený setup je jednorázový; aktualizace nesmí záviset na odmountování při refreshi session.
      setResource((current) => current.state === "ready"
        ? { state: "ready", status: { ...current.status, completed: true, available: false } }
        : current);
      await refreshUser();
    } catch (error: unknown) {
      setErrorMessage(error instanceof ApiError && error.status === 403 && error.code === "FORBIDDEN"
        ? "Token nebyl přijat nebo se změnilo oprávnění k převzetí správy. Ověřte token u provozovatele."
        : mapErrorToMessage(error));
      if (error instanceof ApiError && (error.code === "SETUP_ALREADY_COMPLETED" || error.code === "SETUP_UNAVAILABLE")) retry();
    } finally {
      setPending(false);
    }
  };

  return <>
    {resource.state === "loading" && <p role="status">Načítám stav nastavení…</p>}
    {resource.state === "error" && <ResourceError error={resource.error} onRetry={retry} />}
    {errorMessage && <p className="message message-error" role="alert">{errorMessage}</p>}
    {resource.state === "ready" && <>
      <p className="setup-club-name">{resource.status.clubName}</p>
      {resource.status.completed ? <div className="setup-complete">
        <p role="status"><ClubIcon name="check" /> Správa klubu je již nastavená.</p>
        {context?.capabilities.includes("MANAGE_CLUB") && <Link className="button" href="/admin">Otevřít administraci</Link>}
      </div> : resource.status.available ? <>
        <p>Ověřením instalačního tokenu získá váš účet oprávnění správce klubu.</p>
        <SetupForm pending={pending} onSubmit={(event) => void submit(event)} />
      </> : <p role="status">Pro první nastavení klubu musí provozovatel připravit instalační token.</p>}
    </>}
  </>;
}

function SetupContent() {
  const { user, context } = useAuth();
  if (user?.accountType !== "STANDARD") {
    return <p>Správu instalace může převzít pouze oprávněný běžný účet.</p>;
  }
  if (user.profileState !== "COMPLETE") {
    return <>
      <p>Před převzetím správy klubu dokončete svůj profil.</p>
      <Link className="button" href="/profile">Doplnit osobní údaje</Link>
    </>;
  }
  if (user.role !== "ADMIN" && (context?.ownPlayerId || context?.teamContexts.length || context?.children.length)) {
    return <p>K nastavení klubu má přístup pouze správce.</p>;
  }
  return <CompleteProfileSetup />;
}

export function ClubSetup() {
  return <AccessGate>
    <section className="club-page setup-page">
      <Link className="back-link" href="/dashboard"><ClubIcon name="back" /> Přehled</Link>
      <h1>Nastavení klubu</h1>
      <SetupContent />
    </section>
  </AccessGate>;
}
