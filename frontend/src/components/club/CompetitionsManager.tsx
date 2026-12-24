"use client";

import { HelpTip } from "../HelpTip";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useContext, useRef, useState, type FormEvent } from "react";
import { getSports } from "@/api/club";
import { allPages, getSeasons, type SeasonResponse } from "@/api/teams";
import { getMatchFormats, type MatchFormatResponse } from "@/api/matchFormats";
import { createCompetition, createCompetitionSeason, getCompetitions, getCompetitionSeasons, getCompetitionSeason, type CompetitionSeasonDetail, renameCompetition, type Competition, type CompetitionSeason } from "@/api/competitions";
import { mapFieldErrors } from "@/api/errorMapper";
import { ApiError } from "@/api/api";
import type { SportResponse } from "@/api/types";
import { AccessGate } from "../AccessGate";
import { useSaveNotice } from "../SaveNotice";
import { RecordDrawer } from "./RecordDrawer";
import { AdminPageHeader } from "./AdminPageHeader";
import { DataTable, GridValidationError, type GridValues } from "./DataTable";
import { AdminTableScope, readSportFilter, saveSportFilter } from "./tableView";
import { FormError, SelectField } from "./Fields";
import { ResourceView, useResource } from "./Resource";
import { CompetitionConfigurationFields, configurationFromForm } from "./CompetitionConfigurationFields";

export function competitionFieldErrors(error: unknown): Record<string, string> {
  const result = mapFieldErrors(error, ["name", "sportId", "competitionId", "seasonId", "matchFormatId", "teamSeasonId", "configuration.headToHeadMissingPolicy", "configuration.headToHeadMeetingsPerPair", "configuration.restartHeadToHeadOnSubgroup"]);
  if (error instanceof ApiError) for (const group of ["pointRules", "forfeitRules", "rankingCriteria"]) {
    if (error.body?.fieldErrors?.some((field) => field.field === `configuration.${group}` || field.field.startsWith(`configuration.${group}[`))) {
      result[`configuration.${group}`] = "Zkontrolujte tuto skupinu pravidel; hodnoty musí být úplné a vzájemně slučitelné.";
    }
  }
  return result;
}
const loadOptions = async () => {
  const [sports, seasons, competitions, formats] = await Promise.all([allPages(getSports), allPages(getSeasons), allPages(getCompetitions), allPages(getMatchFormats)]);
  return { sports, seasons, competitions, formats };
};
type Options = { sports: SportResponse[]; seasons: SeasonResponse[]; competitions: Competition[]; formats: MatchFormatResponse[] };
const roundStatus = (item: CompetitionSeason) => item.archived ? "Archivováno" : item.lockedAt ? "Uzamčený ročník" : "Otevřený ročník";

function NewSeasonForm({ options, rounds, close, selected }: { selected?: Competition; options: Options; rounds: CompetitionSeason[]; close: () => void }) {
  const router = useRouter();
  const notify = useSaveNotice();
  const [competitionId, setCompetitionId] = useState(selected?.id ?? ""), [formatId, setFormatId] = useState("");
  const [error, setError] = useState<unknown>(null), [pending, setPending] = useState(false);
  const submitting = useRef(false), errors = competitionFieldErrors(error);
  const competition = options.competitions.find((c) => c.id === competitionId);
  const formats = options.formats.filter((f) => f.sportId === competition?.sportId);
  const [seasonId, setSeasonId] = useState("");
  const existing = rounds.find(row => row.competitionId === competitionId && row.seasonId === seasonId);
  const [template, setTemplate] = useState<CompetitionSeasonDetail | null>(null);
  const [copying, setCopying] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const sources = rounds.filter(row => row.competitionId === competitionId && row.seasonId !== seasonId &&
    formats.some(option => option.id === row.matchFormatId));
  async function copyRules(id: string) {
    setCopying(true);
    setCopyError(false);
    try {
      const detail = await getCompetitionSeason(id);
      if (!formats.some(option => option.id === detail.season.matchFormatId)) throw new Error("Missing format");
      setTemplate(detail);
      setFormatId(detail.season.matchFormatId);
    } catch { setCopyError(true); }
    finally { setCopying(false); }
  }
  const format = formats.find((f) => f.id === formatId);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (submitting.current || !format || existing) return;
    const data = new FormData(event.currentTarget);
    submitting.current = true; setPending(true); setError(null);
    try {
      const result = await createCompetitionSeason({ competitionId, seasonId: String(data.get("seasonId")), matchFormatId: formatId, configuration: configurationFromForm(data) });
      notify("Soutěžní ročník byl založen.");
      router.push(`/admin/competitions/${encodeURIComponent(result.season.id)}`);
    } catch (caught) { setError(caught); } finally { submitting.current = false; setPending(false); }
  };
  return <form className="club-form" aria-label="Nový soutěžní ročník" onSubmit={submit} aria-busy={pending}>
    <p className="subtle">Vyberte soutěž a sezónu. Pravidla můžete převzít z jiného ročníku nebo začít volbou formátu. Týmy přihlásíte až po uložení.</p>
    <SelectField name="competitionId" label="Soutěž ročníku" help="Vyberte existující soutěž, například Krajskou ligu U15. Pro další rok jí založíte nový ročník pod stejným názvem." required value={competitionId} disabled={pending || copying} error={errors.competitionId} onChange={(event) => { setCompetitionId(event.target.value); setFormatId(""); setTemplate(null); setCopyError(false); }}><option value="" disabled>Vyberte soutěž</option>{options.competitions.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.sportName}</option>)}</SelectField>
    <SelectField name="seasonId" label="Sezóna ročníku" help="Sezóna určuje termíny zápasů a týmy, které lze přihlásit. V jedné sezóně můžete mít jen jeden ročník téže soutěže." required value={seasonId} onChange={event => setSeasonId(event.target.value)} disabled={pending || copying} error={errors.seasonId}><option value="" disabled>Vyberte sezónu</option>{options.seasons.filter((s) => !s.archived).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</SelectField>
    {existing && <p className="club-guidance">Tento ročník už existuje. <Link href={`/admin/competitions/${existing.id}`}>Otevřít pravidla a přihlášky</Link></p>}
    {seasonId && !existing && !format && sources.length > 0 && <div className="round-copy">
      <SelectField name="copyFrom" label="Převzít pravidla z ročníku" disabled={copying} value=""
        help="Zkopíruje se formát, bodování, kontumace a pořadí. Přihlášky ani výsledky se nepřenášejí. Původní ročník zůstane beze změny."
        onChange={event => void copyRules(event.target.value)}>
        <option value="" disabled>{copying ? "Načítám pravidla…" : "Volitelné · vyberte zdroj"}</option>
        {sources.map(row => <option key={row.id} value={row.id}>{row.seasonName} · {row.matchFormatName}</option>)}
      </SelectField>
      {copyError && <p role="alert">Pravidla nelze načíst. Zkuste to znovu nebo vyberte formát ručně.</p>}
    </div>}
    {template && !existing && <p className="club-guidance" role="status">Pravidla převzata ze sezóny {template.season.seasonName}. Zkontrolujte je před uložením. Přihlášky se nekopírují.</p>}
    <SelectField name="matchFormatId" label="Formát ročníku" help="Formát určuje například počet částí a povolenou remízu. Podle něj se nabídnou výsledky, pro které musíte zadat body." required value={formatId} disabled={pending || copying || !competition || !!existing} error={errors.matchFormatId} onChange={(event) => { setTemplate(null); setFormatId(event.target.value); }}><option value="">Vyberte formát</option>{formats.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</SelectField>
    {competition && formats.length === 0 && <p className="message">Pro tento sport nejprve <Link href="/admin/match-formats#novy-format">vytvořte formát zápasu</Link>.</p>}
    {format && <div hidden={!!existing}>
      <CompetitionConfigurationFields key={format.id} initial={template?.configuration} format={format.configuration} disabled={pending || !!existing} errors={errors} />
    </div>}
    <FormError error={error} fieldErrors={errors} /><button className="button" disabled={pending || !format || !!existing}>{pending ? "Ukládám…" : "Vytvořit soutěžní ročník"}</button><button type="button" className="text-button" disabled={pending} data-drawer-cancel onClick={close}>Zrušit</button>
  </form>;
}
function LoadedContent({ initialOptions }: { initialOptions: Options }) {
  const notify = useSaveNotice();
  const scope = useContext(AdminTableScope);
  const [sport, setSport] = useState(() => {
    const saved = scope && readSportFilter(scope);
    return initialOptions.sports.find(item => item.id === saved)?.id ?? "";
  });
  const [data, setOptions] = useState(initialOptions);
  const [selected, select] = useState<Competition | null>(null);
  const loadSeasons = useCallback(() => allPages((page, size) => getCompetitionSeasons(page, size, {})), []);
  const seasons = useResource(loadSeasons);
  const competitions = sport ? data.competitions.filter((competition) => competition.sportId === sport) : data.competitions;
  const saved = (competition: Competition) => {
    // Update choices without unmounting the season editor and losing its draft.
    setOptions((options) => ({ ...options, competitions: options.competitions.some((c) => c.id === competition.id)
      ? options.competitions.map((c) => c.id === competition.id ? competition : c)
      : [...options.competitions, competition] }));
    notify("Soutěž byla uložena.");
  };
  async function saveCompetition(values: GridValues, competition: Competition | null) {
    const name = values.name.trim();
    const errors: Record<string, string> = {};
    if (!name) errors.name = "Vyplňte název soutěže.";
    if (!competition && !values.sportId) errors.sportId = "Vyberte sport.";
    if (Object.keys(errors).length) throw new GridValidationError(errors);
    if (competition) {
      if (name !== competition.name) saved(await renameCompetition(competition.id, name));
    } else {
      const result = await createCompetition({ name, sportId: values.sportId });
      saved(result);
    }
  }

  const hasSeason = data.seasons.some((item) => !item.archived);
  const hasFormat = data.competitions.some((competition) => data.formats.some((format) => format.sportId === competition.sportId));
  const canCreateSeason = hasSeason && hasFormat;
  const competitionTable = (id: string, rows: Competition[]) => <DataTable desktopRowHeight={68} title="Soutěže" rows={rows}
    empty="Zatím nejsou založené žádné soutěže." create={{ id, label: "Založit soutěž", disabled: !data.sports.some((item) => item.active) }}
    columns={[
      { id: "name", label: "Název soutěže", value: (item) => item.name,
        edit: { label: "Název soutěže", help: "Rok vyberete až u ročníku. Sem patří stálý název soutěže, například Krajská liga U15.", initial: (item) => item?.name ?? "", maxLength: 160 } },
      { id: "sportId", label: "Sport", value: (item) => item.sportName,
        edit: { label: "Sport soutěže", help: "Sport po uložení nelze změnit. Určuje, které formáty a týmy se nabídnou v dalších krocích.", initial: (item) => item?.sportId ?? "", when: (item) => !item,
          options: () => [{ value: "", label: "Vyberte sport" }, ...data.sports.filter((item) => item.active)
            .map((item) => ({ value: item.id, label: item.name }))] } },
    ]}
    actions={id === "nova-soutez" && hasSeason ? (item) =>
      <button type="button" className="text-button" disabled={seasons.resource.state !== "ready"}
        aria-label={`Nový ročník pro ${item.name}`} onClick={() => select(item)}>Nový ročník</button> : undefined}
    edit={{ save: saveCompetition, addLabel: "Vytvořit soutěž" }}
  />;
  return <section className="club-page">
    <AdminPageHeader title="Soutěže a ročníky"
      action={<Link className="text-button" href="/help/souteze">Návod s příkladem</Link>} />
    <RecordDrawer title={`Nový ročník · ${selected?.name ?? ""}`} open={!!selected} onClose={() => select(null)}>
      {selected && seasons.resource.state === "ready" &&
        <NewSeasonForm options={data} rounds={seasons.resource.data} selected={selected} close={() => select(null)} />}
    </RecordDrawer>
    <div className="competition-steps">
      <div><strong>1. Příprava <HelpTip label="Co potřebuji před založením ročníku?">Sezóna vymezí termíny, formát určí přípustné výsledky. Týmy včetně soupeřů musí patřit do stejné sezóny a sportu, aby je šlo přihlásit.</HelpTip></strong><Link href="/admin/seasons">Sezóna</Link> · <Link href="/admin/teams">Týmy</Link> · <Link href="/admin/match-formats">Formát zápasu</Link></div>
      <div><strong>2. Soutěž <HelpTip label="Proč založit soutěž jen jednou?">Soutěž sdružuje všechny její ročníky. Pokud už v seznamu je, přejděte rovnou k ročníku.</HelpTip></strong>Založte jednou, např. Krajská liga U15.</div>
      <div><strong>3. Ročník <HelpTip label="Co patří do ročníku?">Pro konkrétní sezónu určíte bodování a pořadí. Po uložení přihlásíte týmy v detailu ročníku.</HelpTip></strong><a href="#competition-rounds">Otevřít ročníky a přihlášky</a></div>
    </div>
    <div className="inline-filter"><SelectField name="sportFilter" label="Filtr sportu soutěží" value={sport}
      onChange={(event) => {
        setSport(event.target.value);
        if (scope) saveSportFilter(scope, event.target.value);
      }}>
      <option value="">Všechny sporty</option>
      {data.sports.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
    </SelectField></div>
    <div className="club-stack">
      {competitionTable("nova-soutez", competitions)}
      {!canCreateSeason && <div className="actions">
        {!data.sports.some((item) => item.active) && <Link href="/admin/sports#novy-sport">Přidat sport</Link>}
        {!hasSeason && <Link href="/admin/seasons#nova-sezona">Založit sezónu</Link>}
        {!hasFormat && data.competitions.length > 0 &&
          <Link href="/admin/match-formats#novy-format">Přidat formát pro sport soutěže</Link>}
      </div>}
      <div id="competition-rounds"><ResourceView {...seasons}>{(rows) => <DataTable desktopRowHeight={84} title="Soutěžní ročníky" rows={sport ? rows.filter(row => row.sportId === sport) : rows}
        empty={canCreateSeason ? "Zatím nejsou založené soutěžní ročníky." : "Pro založení ročníku je potřeba soutěž, otevřená sezóna a formát zápasu."}
        create={{ id: "novy-rocnik", label: "Založit ročník", disabled: !canCreateSeason }}
        columns={[
          { id: "competition", label: "Soutěž", value: (item) => data.competitions.find((comp) => comp.id === item.competitionId)?.name ?? item.competitionName },
          { id: "season", label: "Sezóna", value: (item) => item.seasonName },
          { id: "sport", label: "Sport", value: (item) => item.sportName },
          { id: "format", label: "Formát", value: (item) => item.matchFormatName },
          { id: "state", label: "Stav", value: roundStatus, minWidth: 183, cell: (item) => <><span className={item.archived ? "pill pill-inactive" : item.lockedAt ? "pill rules-locked" : "pill"}>
            {roundStatus(item)}</span>{item.lockedAt && !item.archived && <small className="cell-meta">Pravidla a přihlášky uzamčeny</small>}</> },
        ]}
        actions={(item) => <Link className="text-button" href={`/admin/competitions/${encodeURIComponent(item.id)}`}>Pravidla a přihlášky</Link>}
        detail={{ render: (_item, close) => <div className="club-stack">
          <details>
            <summary>Spravovat soutěže bez zavření ročníku</summary>
            {competitionTable("soutez-z-rocniku", data.competitions)}
          </details>
          <NewSeasonForm options={data} rounds={rows} close={close} />
        </div> }}
      />}</ResourceView></div>
    </div>
  </section>;
}
function Content() {
  const options = useResource(loadOptions);
  return <ResourceView resource={options.resource} reload={options.reload}>{(data) => <LoadedContent initialOptions={data} />}</ResourceView>;
}
export function CompetitionsManager() { return <AccessGate completeProfile capability="MANAGE_CLUB"><Content /></AccessGate>; }
