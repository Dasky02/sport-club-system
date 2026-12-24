"use client";

import { useId, type ReactNode, type SelectHTMLAttributes } from "react";
import { mapErrorToMessage } from "@/api/errorMapper";
import { FormField } from "../FormField";
import { normalizePhone } from "../phone";
import { HelpTip } from "../HelpTip";
import { ErrorNotice } from "../SaveNotice";
import type { PersonRequest } from "@/api/types";

export function SelectField({ name, label, children, hint, help, error, ...input }: { name: string; label: string; children: ReactNode; hint?: string; help?: string; error?: string } & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  const describedBy = [input["aria-describedby"], hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return <div className="field">
    <div className="field-label">
      <label htmlFor={id}>{label}</label>
      {help && <HelpTip label={`Nápověda pro pole ${label}`}>{help}</HelpTip>}
    </div>
    {hint && <span id={`${id}-hint`} className="field-hint">{hint}</span>}
    <select {...input} id={id} name={name} aria-invalid={error ? true : input["aria-invalid"]} aria-describedby={describedBy || undefined}>{children}</select>
    {error && <span id={`${id}-error`} className="field-error">{error}</span>}
  </div>;
}

export function FormError({ error, fieldErrors = {} }: { error: unknown; fieldErrors?: Record<string, string> }) {
  if (error === null || error === undefined) return null;
  const details = [...new Set(Object.values(fieldErrors))];
  return <ErrorNotice occurrence={error} details={details}
    message={details.length ? "Zkontrolujte označená pole." : mapErrorToMessage(error)} />;
}

export function PersonFields({ initial, requiredBirthDate = false, disabled = false, errors = {} }: { initial?: PersonRequest; requiredBirthDate?: boolean; disabled?: boolean; errors?: Record<string, string> }) {
  return <><div className="form-grid"><FormField name="firstName" label="Jméno" defaultValue={initial?.firstName} maxLength={100} required disabled={disabled} error={errors.firstName} /><FormField name="lastName" label="Příjmení" defaultValue={initial?.lastName} maxLength={100} required disabled={disabled} error={errors.lastName} /></div><FormField name="birthDate" label="Datum narození" type="date" defaultValue={initial?.birthDate ?? ""} required={requiredBirthDate} max={clubToday()} disabled={disabled} error={errors.birthDate} hint={requiredBirthDate ? "Povinné pro hráčský profil." : "Nepovinné u osoby bez hráčského profilu."} /><FormField name="email" label="E-mail" type="email" defaultValue={initial?.email ?? ""} maxLength={254} disabled={disabled} error={errors.email} /><FormField name="phone" label="Telefon" type="tel" defaultValue={initial?.phone ?? ""} maxLength={40} disabled={disabled} error={errors.phone} /></>;
}

export function personFromForm(data: FormData): PersonRequest {
  return personRequest((field) => String(data.get(field) ?? ""));
}

export function personRequest(read: (field: keyof PersonRequest) => string): PersonRequest {
  return {
    firstName: read("firstName").trim(), lastName: read("lastName").trim(), birthDate: read("birthDate") || null,
    email: read("email").trim() || null, phone: normalizePhone(read("phone")),
  };
}

export function clubToday(): string { return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague" }).format(new Date()); }
export function intervalLabel(from: string, to: string | null): string { return `${from} → ${to ?? "konec sezóny"} (konec vyloučen)`; }

export function intervalError(from: string, to: string | null, start: string, end: string): string | null {
  if (!from || from < start || from >= end) return "Začátek členství musí ležet uvnitř sezóny.";
  if (to && (to <= from || to > end)) return "Konec musí být po začátku, nejpozději na konci sezóny.";
  return null;
}

/** Auditní odůvodnění se neposílá v URL ani nevypisuje z odpovědí serveru. */
export function ReasonField({ label, disabled = false }: { label: string; disabled?: boolean }) {
  return <FormField name="reason" label={label} minLength={1} maxLength={500} required disabled={disabled} autoComplete="off" hint="Max. 500 znaků. Vynechte hesla, tajné a osobní údaje." />;
}
