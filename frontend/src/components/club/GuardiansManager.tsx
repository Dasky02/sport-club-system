"use client";

import { clubZone } from "@/components/events/clubTime";
import Link from "next/link";
import { useCallback, useState, type FormEvent } from "react";
import { getGuardians, grantGuardian, revokeGuardian } from "@/api/accounts";
import { allPages, getPersons, getPlayers } from "@/api/teams";
import { useAuth } from "@/context/AuthContext";
import { AccessGate } from "../AccessGate";
import { useSaveNotice } from "../SaveNotice";
import { AdminPageHeader } from "./AdminPageHeader";
import { DataTable } from "./DataTable";
import { FormError, ReasonField, SelectField } from "./Fields";
import { ResourceView, useResource } from "./Resource";

const dateLabel = new Intl.DateTimeFormat("cs-CZ", { dateStyle: "medium", timeZone: clubZone });
const guardianStatus = (revokedAt: string | null) => revokedAt ? "Odvolaná vazba" : "Schválená vazba";

function GuardiansContent({ playerId }: { playerId: string }) {
  const { user, context, refreshUser } = useAuth();
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const notify = useSaveNotice();
  const load = useCallback(async () => {
    const [players, persons, guardians] = await Promise.all([
      allPages(getPlayers), allPages(getPersons), allPages((page, size) => getGuardians(playerId, page, size)),
    ]);
    const player = players.find((item) => item.id === playerId);
    return { player, persons: persons.filter((person) => person.id !== player?.personId), guardians };
  }, [playerId]);
  const { resource, reload } = useResource(load, context, true);

  function cancel(close: () => void) {
    setConfirmation(null);
    setError(null);
    close();
  }

  async function change(guardianPersonId: string, reason: string, revoking: boolean, close: () => void) {
    setPending(true);
    setError(null);
    try {
      if (revoking) await revokeGuardian(playerId, guardianPersonId, reason);
      else await grantGuardian(playerId, guardianPersonId, reason);
      notify(revoking ? "Rodičovská vazba byla odvolána." : "Rodičovská vazba byla schválena.");
      cancel(close);
      reload();
      if (guardianPersonId === user?.personId) void refreshUser();
    } catch (caught) {
      setError(caught);
    } finally {
      setPending(false);
    }
  }

  return <section className="club-page">
    <AdminPageHeader title="Rodiče a zákonní zástupci" />
    <ResourceView resource={resource} reload={reload}>{({ player, persons, guardians }) => <>
      {player && <p className="subtle">{player.firstName} {player.lastName}</p>}
      <DataTable title="Evidované vazby" rows={guardians.map((guardian) => ({ ...guardian, id: guardian.guardianPersonId }))}
        empty="Hráč zatím nemá evidovanou rodičovskou vazbu."
        create={{ id: "novy-zastupce", label: "Schválit rodiče", disabled: !persons.length }}
        columns={[
          { id: "name", label: "Osoba", value: (guardian) => `${guardian.firstName} ${guardian.lastName}` },
          { id: "date", label: "Schváleno", value: (guardian) => dateLabel.format(new Date(guardian.grantedAt)), sortValue: (guardian) => guardian.grantedAt },
          { id: "state", label: "Stav", value: (guardian) => guardianStatus(guardian.revokedAt),
            cell: (guardian) => <span className={guardian.revokedAt ? "pill pill-inactive" : "pill"}>{guardianStatus(guardian.revokedAt)}</span> },
        ]}
        detail={{ canOpen: (guardian, field) => !guardian.revokedAt && field === "name", render: (guardian, close) => {
          if (guardian && confirmation !== null) return <section className="confirmation" aria-label="Potvrzení odvolání vazby">
            <h3>Odvolat schváleného rodiče?</h3>
            <p>Rodič ztratí přístup k dítěti. Při ztrátě posledního platného rodiče se účet dítěte zakáže a jeho přihlášení se odvolají.</p>
            <FormError error={error} />
            <div className="actions">
              <button className="button button-small" disabled={pending} onClick={() => void change(guardian.id, confirmation, true, close)}>Potvrdit odvolání vazby</button>
              <button className="text-button" disabled={pending} onClick={() => cancel(close)}>Zrušit odvolání</button>
            </div>
          </section>;
          const submit = (event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const reason = String(data.get("reason") ?? "").trim();
            if (guardian) setConfirmation(reason);
            else void change(String(data.get("guardianPersonId") ?? ""), reason, false, close);
          };
          return <form className="club-form" aria-label={guardian ? `Odvolání vazby ${guardian.firstName} ${guardian.lastName}` : "Schválit rodičovskou vazbu"}
            onSubmit={submit} aria-busy={pending}>
            {!guardian && <aside className="club-guidance">
              <strong>Jak ověřit rodiče nebo zástupce?</strong>
              Při osobním setkání ověřte totožnost a vztah k dítěti podle klubové evidence.
              Při pochybnostech si vyžádejte doklad o zastoupení a schválení odložte.
              Do důvodu stačí uvést způsob ověření. Čísla dokladů ani jejich kopie neukládejte.
            </aside>}
            {!guardian && <SelectField name="guardianPersonId" label="Ověřený rodič nebo zástupce" defaultValue="" required disabled={pending}
              hint="Před schválením ověřte identitu a oprávnění zástupce. Pro přístup potřebuje povolený běžný účet.">
              <option value="">Vyberte evidovanou osobu</option>
              {persons.map((person) => <option key={person.id} value={person.id}>{person.firstName} {person.lastName}{person.birthDate ? ` · ${person.birthDate}` : ""}</option>)}
            </SelectField>}
            <ReasonField label={guardian ? "Odůvodnění odvolání" : "Odůvodnění schválení"} disabled={pending} />
            <FormError error={error} />
            <div className="actions">
              <button className="button" disabled={pending}>{guardian ? "Odvolat rodičovskou vazbu" : "Schválit rodičovskou vazbu"}</button>
              <button className="text-button" type="button" disabled={pending} onClick={() => cancel(close)}>Zrušit</button>
            </div>
          </form>;
        } }}
      />
      <div className="record-links section-space"><Link href="/admin/players">Zpět na hráče</Link><Link href="/admin/accounts">Správa přístupových účtů</Link></div>
    </>}</ResourceView>
  </section>;
}
export function GuardiansManager({ playerId }: { playerId: string }) {
  return <AccessGate completeProfile capability="MANAGE_GUARDIANS"><GuardiansContent key={playerId} playerId={playerId} /></AccessGate>;
}
