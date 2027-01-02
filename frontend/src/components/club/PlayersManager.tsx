"use client";

import { clubToday } from "@/components/events/clubTime";
import { phoneError } from "../phone";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { allPages, createPlayer, getPerson, getPersons, getPlayers, getTeamSeasons, updatePerson, type PlayerRequest, type PlayerResponse } from "@/api/teams";
import type { PersonRequest, PersonResponse } from "@/api/types";
import { mapFieldErrors } from "@/api/errorMapper";
import { useAuth } from "@/context/AuthContext";
import { AccessGate } from "../AccessGate";
import { FormError, PersonFields, personFromForm, personRequest, SelectField } from "./Fields";
import { ResourceView, useResource } from "./Resource";
import { AdminPageHeader } from "./AdminPageHeader";
import { DataTable, GridValidationError, type GridValues, type TableColumn } from "./DataTable";
import { RecordDrawer } from "./RecordDrawer";
import { useSaveNotice } from "../SaveNotice";

type PersonRow = PersonRequest & { id: string; personId: string; requiresBirthDate: boolean; hasPerson: boolean };
type PersonalColumn = { id: keyof PersonRequest; label: string; minWidth: number; type?: "date" | "email" | "tel"; maxLength?: number };
const personalFields: PersonalColumn[] = [
  { id: "firstName", label: "Jméno", minWidth: 105, maxLength: 100 },
  { id: "lastName", label: "Příjmení", minWidth: 115, maxLength: 100 },
  { id: "birthDate", label: "Datum narození", minWidth: 147, type: "date" },
  { id: "email", label: "E-mail", minWidth: 172, type: "email", maxLength: 254 },
  { id: "phone", label: "Telefon", minWidth: 128, type: "tel", maxLength: 40 },
];
const personFields = personalFields.map(({ id }) => id);
const fullName = ({ firstName, lastName }: Pick<PersonRequest, "firstName" | "lastName">) => `${firstName} ${lastName}`;

function personColumns(): TableColumn<PersonRow>[] {
  return personalFields.map(({ id, label, minWidth, type, maxLength }) => ({
    id, label, minWidth,
    value: (row) => row[id] ?? "—",
    edit: { label, initial: (row) => row?.[id] ?? "", when: (row) => Boolean(row?.hasPerson), type, maxLength,
      max: type === "date" ? clubToday() : undefined },
  }));
}

function personErrors(person: PersonRequest, requiresBirthDate: boolean): Record<string, string> {
  const errors: Record<string, string> = {};
  const invalidPhone = phoneError(person.phone);
  if (invalidPhone) errors.phone = invalidPhone;
  if (!person.firstName) errors.firstName = "Vyplňte jméno.";
  if (!person.lastName) errors.lastName = "Vyplňte příjmení.";
  if (requiresBirthDate && !person.birthDate) errors.birthDate = "Hráč musí mít datum narození.";
  else if (person.birthDate && person.birthDate > clubToday()) errors.birthDate = "Datum narození nesmí být v budoucnosti.";
  return errors;
}

function NewPlayer({ persons, usedPersonIds, onSaved, close }: { persons: PersonResponse[]; usedPersonIds: Set<string>; onSaved: (player: PlayerResponse) => void; close: () => void }) {
  const [mode, setMode] = useState("new"); const [pending, setPending] = useState(false); const [error, setError] = useState<unknown>(null); const [errors, setErrors] = useState<Record<string, string>>({});
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
    let body: PlayerRequest;
    if (mode === "existing") { body = { personId: String(data.get("personId") ?? "") }; }
    else {
      const person = personFromForm(data);
      const fields = personErrors(person, true);
      if (Object.keys(fields).length || !person.birthDate) {
        setError(new Error("Invalid person fields"));
        setErrors(fields);
        return;
      }
      body = { person: { ...person, birthDate: person.birthDate } };
    }
    setPending(true); setError(null); setErrors({});
    try { const player = await createPlayer(body); form.reset(); onSaved(player); }
    catch (caught: unknown) {
      setError(caught);
      const mapped = mapFieldErrors(caught, [...personFields, ...personFields.map((field) => `person.${field}`), "personId"]);
      setErrors(Object.fromEntries(Object.entries(mapped).map(([key, value]) => [key.replace(/^person\./, ""), value])));
    } finally { setPending(false); }
  };
  return <form className="club-form" aria-label="Nový hráč" onSubmit={submit} aria-busy={pending}>
    <SelectField name="mode" label="Založení hráče" value={mode} disabled={pending} onChange={(event) => { setMode(event.target.value); setError(null); setErrors({}); }}><option value="new">Nová osoba a hráč společně</option><option value="existing">Již evidovaná osoba</option></SelectField>
    {mode === "new" ? <PersonFields requiredBirthDate disabled={pending} errors={errors} /> : <SelectField name="personId" label="Evidovaná osoba" defaultValue="" required disabled={pending} error={errors.personId} hint="Osoba musí mít datum narození a nesmí již mít hráčský profil. Chybějící datum doplňte níže v přehledu osob."><option value="">Vyberte osobu</option>{persons.map((person) => <option key={person.id} value={person.id} disabled={!person.birthDate || usedPersonIds.has(person.id)}>{person.firstName} {person.lastName}{usedPersonIds.has(person.id) ? " · již hráč" : !person.birthDate ? " · chybí datum narození" : ` · ${person.birthDate}`}</option>)}</SelectField>}
    <FormError error={error} fieldErrors={errors} /><div className="actions"><button className="button" disabled={pending}>{pending ? "Ukládám…" : "Vytvořit hráče"}</button><button type="button" className="text-button" disabled={pending} data-drawer-cancel onClick={close}>Zrušit</button></div>
  </form>;
}

const loadTeamChoices = () => allPages(getTeamSeasons);

type TeamPickerPlayer = Pick<PlayerResponse, "id" | "firstName" | "lastName">;

function PlayerTeamPicker({ player }: { player: TeamPickerPlayer }) {
  const teams = useResource(loadTeamChoices);
  const [selected, setSelected] = useState("");
  return <ResourceView {...teams}>{(data) => {
    const available = data.filter((team) => team.isClubTeam && !team.archived);
    if (!available.length) return <p>Nejprve <Link href="/admin/teams#zaradit-tym">zařaďte klubový tým do sezóny</Link>.</p>;
    const team = available.find(({ id }) => id === selected);
    return <>
      <SelectField name="teamForPlayer" label="Klubový tým v sezóně" value={selected} onChange={(event) => setSelected(event.target.value)}>
        <option value="">Vyberte tým</option>
        {available.map(({ id, displayName, seasonName, sportName }) => (
          <option key={id} value={id}>{displayName} · {sportName} · {seasonName}</option>
        ))}
      </SelectField>
      {team && <Link className="button" href={{ pathname: `/admin/teams/${team.id}`, query: { player: player.id }, hash: "pridat-hrace" }}>Nastavit členství</Link>}
    </>;
  }}</ResourceView>;
}

async function loadPeople() {
  const [players, persons] = await Promise.all([allPages(getPlayers), allPages(getPersons)]);
  const personById = new Map(persons.map((person) => [person.id, person]));
  const usedPersonIds = new Set(players.map((player) => player.personId));
  const playerRows: PersonRow[] = players.map((player) => {
    const person = personById.get(player.personId);
    return { ...(person ?? player), id: player.id, personId: player.personId,
      email: person?.email ?? null, phone: person?.phone ?? null, requiresBirthDate: true, hasPerson: person !== undefined };
  });
  const personRows: PersonRow[] = persons.map((person) => ({
    ...person, personId: person.id, requiresBirthDate: usedPersonIds.has(person.id), hasPerson: true,
  }));
  return { playerRows, personRows, persons, usedPersonIds };
}

function PlayersContent({ showPersons }: { showPersons: boolean }) {
  const { user, context, refreshUser } = useAuth();
  const [assigning, setAssigning] = useState<TeamPickerPlayer | null>(null);
  const pendingPeople = useRef(new Set<string>());
  const canAssign = context?.capabilities.includes("MANAGE_MEMBERSHIPS");
  const notify = useSaveNotice();
  const { resource, reload } = useResource(loadPeople, context, true);
  async function save(values: GridValues, row: PersonRow | null) {
    if (!row?.hasPerson) return;
    const input = personRequest((field) => values[field] ?? "");
    const errors = personErrors(input, row.requiresBirthDate);
    if (Object.keys(errors).length) throw new GridValidationError(errors);
    const changed = personFields.filter((field) => input[field] !== row[field]);
    if (!changed.length) return;
    if (pendingPeople.current.has(row.personId)) {
      throw new GridValidationError({ [changed[0]]: "Tento profil se právě ukládá. Zopakujte uložení po dokončení." });
    }

    pendingPeople.current.add(row.personId);
    try {
      const latest = await getPerson(row.personId);
      // Celé tělo PUT zachová ostatní údaje z aktuálního záznamu.
      const body = personRequest((field) => (changed.includes(field) ? input[field] : latest[field]) ?? "");
      await updatePerson(row.personId, body);
      notify("Osobní údaje byly uloženy.");
      reload();
      if (row.personId === user?.personId) void refreshUser();
    } finally {
      pendingPeople.current.delete(row.personId);
    }
  }
  const created = (player: PlayerResponse) => {
    notify("Hráč byl přidán.");
    setAssigning(canAssign ? player : null);
    reload();
    if (player.personId === user?.personId) void refreshUser();
  };
  return <section className="club-page">
    <AdminPageHeader title="Hráči a osoby" />
    <nav className="record-views" aria-label="Evidence členů">
      <Link href="/admin/players" aria-current={!showPersons ? "page" : undefined}>Hráči</Link>
      <Link href="/admin/players?zobrazeni=osoby" aria-current={showPersons ? "page" : undefined}>Osoby</Link>
    </nav>
    <RecordDrawer title={assigning ? `Přiřadit do týmu · ${fullName(assigning)}` : "Přiřadit do týmu"}
      open={Boolean(canAssign && assigning)} onClose={() => setAssigning(null)}>
      {assigning && <PlayerTeamPicker key={assigning.id} player={assigning} />}
    </RecordDrawer>
    <ResourceView resource={resource} reload={reload}>{({ playerRows, personRows, persons, usedPersonIds }) => <div className="club-stack">
      {!showPersons ? <DataTable key="players" title="Evidovaní hráči" hideTitle rows={playerRows} rowLabel={fullName} empty="Zatím nejsou evidovaní žádní hráči."
        create={{ id: "novy-hrac", label: "Přidat hráče" }}
        columns={personColumns()}
        edit={{ save }}
        actionWidth={225}
        actions={(player, busy) => <div className="data-actions">
          <Link className="text-button" aria-label="Profil a členství" href={`/players/${player.id}`}>Profil</Link>
          <Link className="text-button" aria-label="Rodiče a zástupci" href={`/admin/players/${player.id}/guardians`}>Zástupci</Link>
          {canAssign && <button className="text-button" type="button" aria-label="Přiřadit do týmu" disabled={busy} onClick={() => setAssigning(player)}>Přiřadit</button>}
        </div>}
        detail={{ panelTitle: () => "Nový hráč", render: (_player, close) =>
          <NewPlayer persons={persons} usedPersonIds={usedPersonIds} onSaved={(row) => { close(); created(row); }} close={close} /> }}
      /> : <DataTable key="persons" title="Evidované osoby" hideTitle rows={personRows} rowLabel={fullName} empty="Zatím nejsou evidované žádné osoby."
        columns={personColumns()} edit={{ save }}
      />}
    </div>}</ResourceView>
  </section>;
}

export function PlayersManager({ showPersons = false }: { showPersons?: boolean }) {
  return <AccessGate completeProfile capability="MANAGE_PLAYERS"><PlayersContent showPersons={showPersons} /></AccessGate>;
}
