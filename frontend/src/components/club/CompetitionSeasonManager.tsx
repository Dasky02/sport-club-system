"use client";

import { HelpTip } from "../HelpTip";
import Link from "next/link";
import { useCallback, useRef, useState, type FormEvent } from "react";
import { ApiError } from "@/api/api";
import { addCompetitionEntry, getCompetitionEntries, getCompetitionSeason, removeCompetitionEntry, updateCompetitionSeason, type CompetitionSeasonDetail } from "@/api/competitions";
import { getMatchFormats } from "@/api/matchFormats";
import { allPages, getTeamSeasons } from "@/api/teams";
import { AccessGate } from "../AccessGate";
import { useSaveNotice } from "../SaveNotice";
import { competitionFieldErrors } from "./CompetitionsManager";
import { CompetitionConfigurationFields, CompetitionRulesOverview, configurationFromForm } from "./CompetitionConfigurationFields";
import { FormError, SelectField } from "./Fields";
import { AdminPageHeader } from "./AdminPageHeader";
import { DataTable } from "./DataTable";
import { ResourceView, useResource } from "./Resource";

function ReloadConflict({ error, reload }: { error: unknown; reload: () => void }) {
  return error instanceof ApiError && ["OPTIMISTIC_LOCK_CONFLICT", "CONFIGURATION_LOCKED"].includes(error.code)
    ? <button type="button" className="text-button" onClick={reload}>Zahodit úpravy a načíst aktuální ročník</button> : null;
}
function Detail({ detail, reload }: { detail: CompetitionSeasonDetail; reload: () => void }) {
  const { season, configuration } = detail;
  const notify = useSaveNotice();
  const [editing, setEditing] = useState(false), [pending, setPending] = useState(false), [error, setError] = useState<unknown>(null);
  const submitting = useRef(false);
  const loadEntries = useCallback(() => allPages((page, size) => getCompetitionEntries(season.id, page, size)), [season.id]);
  const loadCandidates = useCallback(() => allPages((p, size) => getTeamSeasons(p, size, { seasonId: season.seasonId, sportId: season.sportId })), [season.seasonId, season.sportId]);
  const loadFormats = useCallback(
    () => editing ? allPages((p, size) => getMatchFormats(p, size, season.sportId)) : Promise.resolve([]),
    [editing, season.sportId],
  );
  const formats = useResource(loadFormats);
  const entries = useResource(loadEntries), candidates = useResource(loadCandidates);
  const locked = season.archived || season.lockedAt != null, errors = competitionFieldErrors(error);
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (submitting.current || locked) return;
    const data = new FormData(event.currentTarget);
    submitting.current = true; setPending(true); setError(null);
    const selectedFormat = data.get("matchFormatId");
    const matchFormatId = typeof selectedFormat === "string" && selectedFormat !== season.matchFormatId
      ? selectedFormat : undefined;
    try {
      await updateCompetitionSeason(season.id, {
        version: season.version, matchFormatId, configuration: configurationFromForm(data),
      });
      notify("Pravidla ročníku byla uložena.");
      reload();
    }
    catch (caught) { setError(caught); } finally { submitting.current = false; setPending(false); }
  };
  const entryMutation = async (team: string, remove: boolean) => {
    if (submitting.current || editing || locked) return;
    submitting.current = true; setPending(true); setError(null);
    try {
      if (remove) await removeCompetitionEntry(season.id, team, season.version);
      else await addCompetitionEntry(season.id, { version: season.version, teamSeasonId: team });
      notify(remove ? "Přihláška byla odebrána." : "Tým byl přihlášen.");
      reload();
    } catch (caught) { setError(caught); } finally { submitting.current = false; setPending(false); }
  };
  return <div className="club-stack">
    <AdminPageHeader title={season.competitionName} subtitle={`${season.seasonName} · ${season.sportName} · ${season.matchFormatName}`}
      action={<Link className="button button-secondary" href={`/competitions/${season.id}`}>Soutěžní pořadí</Link>} />
    <div className="round-links">
      <a href="#prihlasky">Přihlášené týmy{entries.resource.state === "ready" ? ` (${entries.resource.data.length})` : ""}</a>
      {!locked && <Link href="/admin/teams#zaradit-tym">Zařadit další tým do sezóny</Link>}
      <HelpTip label="Proč tým nemohu odebrat?">Přihláška propojuje tým se soutěží. Naplánovaný zápas ji potřebuje pro obě strany. Po prvním potvrzeném výsledku už nejde měnit žádnou přihlášku.</HelpTip>
    </div>
    <p className="season-lock-note">{!locked
      ? "Před potvrzením prvního výsledku zkontrolujte pravidla i přihlášené týmy. Potvrzení obojí trvale uzamkne."
      : season.archived
      ? "Archivovaná sezóna. Pravidla ani seznam týmů už nelze změnit."
      : "Po potvrzení prvního výsledku se pravidla a složení soutěže uzamknou. Od té chvíle nelze měnit pravidla, přidávat týmy ani je odhlašovat. Další zápasy můžete dál plánovat."} <Link href="/help/souteze">Jak funguje uzamčení?</Link></p>
    <section className="list-panel">
      <header className="panel-heading">
        <h2>Pravidla ročníku <HelpTip label="Proč se pravidla a přihlášky zamykají?">Po potvrzení prvního výsledku se pořadí počítá pro stejnou skupinu týmů podle stejných pravidel. Změna by zpětně ovlivnila tabulku. Oprava výsledku proto ročník neodemkne.</HelpTip></h2>
        {!locked && !editing && <button className="button button-secondary button-small" disabled={pending}
          onClick={() => { setEditing(true); setError(null); }}>Upravit pravidla</button>}
      </header>
      {editing ? <form className="club-form" aria-label="Upravit pravidla ročníku" onSubmit={save} aria-busy={pending}>
        <ResourceView resource={formats.resource} reload={formats.reload}>{available => (
          <SelectField name="matchFormatId" label="Formát zápasu" defaultValue={season.matchFormatId}
            disabled={pending || locked} error={errors.matchFormatId}>
            <option value={season.matchFormatId}>{season.matchFormatName}</option>
            {available.filter(format => format.id !== season.matchFormatId).map(format => (
              <option key={format.id} value={format.id}>{format.name}</option>
            ))}
          </SelectField>
        )}</ResourceView>
        <CompetitionConfigurationFields initial={configuration} disabled={pending || locked} errors={errors} />
        <FormError error={error} fieldErrors={errors} /><div className="actions"><button className="button" disabled={pending || locked}>{pending ? "Ukládám…" : "Uložit pravidla ročníku"}</button><button type="button" className="text-button" disabled={pending} onClick={() => { setEditing(false); setError(null); }}>Zrušit úpravy</button></div><ReloadConflict error={error} reload={reload} />
      </form> : <CompetitionRulesOverview configuration={configuration} />}
    </section>
    <div id="prihlasky">
      {!editing && <><FormError error={error} fieldErrors={errors} /><ReloadConflict error={error} reload={reload} /></>}
      {!locked && candidates.resource.state === "error" && <ResourceView {...candidates}>{() => null}</ResourceView>}
      <ResourceView {...entries}>{(rows) => {
        const registered = new Set(rows.map(entry => entry.teamSeasonId));
        const teams = candidates.resource.state === "ready" ? candidates.resource.data.filter(team => !registered.has(team.id)) : [];
        return <DataTable title="Přihlášky týmů" rows={rows.map((entry) => ({ ...entry, id: entry.teamSeasonId }))}
          toolbar={!locked && candidates.resource.state === "ready" && !teams.length && rows.length > 0
            ? <span className="subtle">Všechny dostupné týmy jsou přihlášené.</span> : undefined}
          empty="Zatím nejsou přihlášené týmy."
          create={locked ? undefined : { id: "prihlasit-tym", label: "Přihlásit tým", disabled: pending || editing || !teams.length }}
          columns={[
            { id: "name", label: "Sezónní tým", value: (entry) => entry.displayName },
            { id: "type", label: "Typ", value: (entry) => entry.isClubTeam ? "Klubový tým" : "Externí soupeř" },
          ]}
          actions={locked ? undefined : (entry, busy) => <button className="button button-secondary button-small"
            disabled={pending || editing || busy} onClick={() => void entryMutation(entry.teamSeasonId, true)}>Odebrat přihlášku</button>}
          detail={{ render: (_entry, close) => <form className="club-form" aria-label="Přihlásit tým" aria-busy={pending}
            onSubmit={(event) => { event.preventDefault(); void entryMutation(String(new FormData(event.currentTarget).get("teamSeasonId")), false); }}>
            <SelectField name="teamSeasonId" label="Tým do soutěže" help="Přihláška umožní týmu hrát v tomto ročníku. Chybí soupeř? V Týmech ho nejprve zařaďte do stejné sezóny a ověřte sport." required defaultValue="" disabled={pending || editing} error={errors.teamSeasonId}>
              <option value="" disabled>Vyberte sezónní tým</option>
              {teams.map((team) => <option key={team.id} value={team.id}>{team.displayName}{team.isClubTeam ? "" : " · externí soupeř"}</option>)}
            </SelectField>
            <div className="actions">
              <button className="button" disabled={pending || editing}>Přihlásit tým</button>
              <button className="text-button" type="button" disabled={pending} onClick={() => { setError(null); close(); }}>Zrušit</button>
            </div>
          </form> }}
        />;
      }}</ResourceView>
      {!locked && candidates.resource.state === "ready" && !candidates.resource.data.length &&
        <p className="subtle section-space"><Link href="/admin/teams#zaradit-tym">Zařaďte tým tohoto sportu do stejné sezóny</Link>.</p>}
    </div>
  </div>;
}
function Content({ id }: { id: string }) {
  const load = useCallback(() => getCompetitionSeason(id), [id]); const detail = useResource(load, null, true);
  return <section className="club-page"><ResourceView resource={detail.resource} reload={detail.reload}>{(data) => <Detail key={`${data.season.id}:${data.season.version}`} detail={data} reload={detail.reload} />}</ResourceView></section>;
}
export function CompetitionSeasonManager({ id }: { id: string }) { return <AccessGate completeProfile capability="MANAGE_CLUB"><Content id={id} /></AccessGate>; }
