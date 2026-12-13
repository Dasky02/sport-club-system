"use client";

import { useState, type FormEvent } from "react";
import { createFee, updateFee, type FeeAssessment } from "@/api/fees";
import { allPages, getPersons, getSeasons } from "@/api/teams";
import { FormField } from "@/components/FormField";
import { FormError, SelectField } from "@/components/club/Fields";
import { ResourceView, useResource } from "@/components/club/Resource";
import { useAuth } from "@/context/AuthContext";

export const moneyPattern = "[0-9]{1,12}([.,][0-9]{1,2})?";
export const readAmount = (value: FormDataEntryValue | null) => String(value ?? "").replace(",", ".");

async function loadOptions() {
  const [persons, seasons] = await Promise.all([allPages(getPersons), allPages(getSeasons)]);
  return { persons, seasons };
}

export function FeeForm({ fee, onSaved }: { fee?: FeeAssessment; onSaved: (fee: FeeAssessment) => void }) {
  const { user } = useAuth();
  const options = useResource(loadOptions, user?.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const assessment = {
      personId: fee?.hasPayments ? fee.personId : String(data.get("personId")),
      seasonId: fee?.hasPayments ? fee.seasonId : String(data.get("seasonId")),
      title: String(data.get("title")).trim(),
      amount: readAmount(data.get("amount")),
      currency: fee?.hasPayments ? fee.currency : String(data.get("currency")).trim().toUpperCase(),
      dueOn: String(data.get("dueOn")),
    };
    setBusy(true);
    setError(null);
    try {
      onSaved(fee ? await updateFee(fee.id, assessment, fee.version) : await createFee(assessment));
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  return <ResourceView {...options}>{({ persons, seasons }) => (
    <form className="club-form" aria-busy={busy} onSubmit={(event) => void submit(event)}>
      <FormError error={error} />
      <div className="form-grid">
        <SelectField name="personId" label="Osoba" required defaultValue={fee?.personId ?? ""} disabled={busy || fee?.hasPayments}>
          <option value="">Vyberte osobu</option>
          {persons.map((person) => <option key={person.id} value={person.id}>{person.firstName} {person.lastName}{person.birthDate ? ` (${person.birthDate})` : ""}</option>)}
        </SelectField>
        <SelectField name="seasonId" label="Sezóna" required defaultValue={fee?.seasonId ?? ""} disabled={busy || fee?.hasPayments}>
          <option value="">Vyberte sezónu</option>
          {seasons.map((season) => <option key={season.id} value={season.id}>{season.name}{season.archived ? " (archivovaná)" : ""}</option>)}
        </SelectField>
        <FormField name="title" label="Název předpisu" defaultValue={fee?.title} maxLength={160} required disabled={busy} />
        <FormField name="dueOn" label="Splatnost" type="date" defaultValue={fee?.dueOn} required disabled={busy} />
        <FormField name="amount" label="Částka" inputMode="decimal" pattern={moneyPattern} defaultValue={fee?.amount} required disabled={busy} />
        <FormField name="currency" label="Měna" defaultValue={fee?.currency ?? "CZK"} pattern="[A-Za-z]{3}" maxLength={3} required disabled={busy || fee?.hasPayments} />
      </div>
      <button className="button" disabled={busy || !persons.length || !seasons.length}>{fee ? "Uložit změny" : "Vystavit předpis"}</button>
    </form>
  )}</ResourceView>;
}
