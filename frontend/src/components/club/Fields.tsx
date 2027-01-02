"use client";

import { clubToday } from "@/components/events/clubTime";
import { type ReactNode, type SelectHTMLAttributes } from "react";
import { mapErrorToMessage } from "@/api/errorMapper";
import { FieldLayout, FormField } from "../FormField";
import { normalizePhone } from "../phone";
import { ErrorNotice } from "../SaveNotice";
import type { PersonRequest } from "@/api/types";

export function SelectField({ name, label, children, hint, help, error, ...input }: { name: string; label: string; children: ReactNode; hint?: string; help?: string; error?: string } & SelectHTMLAttributes<HTMLSelectElement>) {
  return <FieldLayout label={label} hint={hint} help={help} error={error} describedBy={input["aria-describedby"]}>
    {(id, description) => <select {...input} id={id} name={name}
      aria-invalid={error ? true : input["aria-invalid"]} aria-describedby={description}>{children}</select>}
  </FieldLayout>;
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
