"use client";

import { HelpTip } from "../HelpTip";
import { useCallback, useState } from "react";
import Link from "next/link";
import { allPages, archiveSeason, createSeason, getSeasonArchiveBlockers, getSeasons, updateSeason, type SeasonRequest, type SeasonResponse } from "@/api/teams";
import { ApiError } from "@/api/api";
import { displayDateTime } from "@/components/events/clubTime";
import { statusLabels, typeLabels } from "@/components/events/labels";
import { AccessGate } from "../AccessGate";
import { useSaveNotice } from "../SaveNotice";
import { FormError } from "./Fields";
import { RecordDrawer } from "./RecordDrawer";
import { Pagination, ResourceView, useResource } from "./Resource";
import { AdminPageHeader } from "./AdminPageHeader";
import { DataTable, GridValidationError, type GridValues } from "./DataTable";

const loadSeasons = () => allPages(getSeasons);
function lastPlayingDay(endsOn: string) {
  const end = new Date(endsOn + "T00:00:00Z");
  end.setUTCDate(end.getUTCDate() - 1);
  return end.toLocaleDateString("cs-CZ", { timeZone: "UTC" });
}

const seasonStatus = (archived: boolean) => archived ? "Archivovaná" : "Otevřená";

function ArchiveConfirmation({ seasonId, onSaved, onCancel }: { seasonId: string; onSaved: () => void; onCancel: () => void }) {
  const [page, setPage] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const load = useCallback(() => getSeasonArchiveBlockers(seasonId, page), [seasonId, page]);
  const blockers = useResource(load);

  async function archive() {
    setPending(true);
    setError(null);
    try {
      await archiveSeason(seasonId);
      onSaved();
    } catch (failure) {
      setError(failure);
      if (failure instanceof ApiError && failure.code === "SEASON_HAS_OPEN_EVENTS") blockers.reload();
    } finally {
      setPending(false);
    }
  }

  return <section className="confirmation" aria-label="Archivace sezóny" aria-busy={pending}>
    <FormError error={error} />
    <ResourceView {...blockers}>{(result) => result.totalElements === "0" ? <>
      <p>Archivace zachová soupisky a historii a zablokuje běžné změny.</p>
      <button className="button button-small" disabled={pending} onClick={() => void archive()}>Potvrdit archivaci</button>
    </> : <>
      <p>Před archivací dořešte otevřené akce.</p>
      <ul>{result.items.map((event) => <li key={event.id}>
        <Link href={`/events/${event.id}`}>{event.title}</Link>
        {" · "}{typeLabels[event.type]}{" · "}{statusLabels[event.status]}{" · "}{displayDateTime(event.startsAt)}
      </li>)}</ul>
      <Pagination page={page} result={result} changePage={setPage} />
      <button className="text-button" onClick={blockers.reload}>Obnovit seznam akcí</button>
    </>}</ResourceView>
    <button className="text-button" disabled={pending} onClick={onCancel}>Zrušit archivaci</button>
  </section>;
}

function ArchiveAction({ season, saved, disabled }: { season: SeasonResponse; saved: () => void; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  return <>
    <button className="grid-edit-button archive-season" aria-label="Archivovat sezónu" disabled={disabled} onClick={() => setOpen(true)}>
      Archivovat
    </button>
    <RecordDrawer title="Archivace sezóny" open={open} onClose={() => setOpen(false)}>
      {open && <ArchiveConfirmation seasonId={season.id} onSaved={() => { setOpen(false); saved(); }} onCancel={() => setOpen(false)} />}
    </RecordDrawer>
  </>;
}

function SeasonsContent() {
  const notify = useSaveNotice();
  const { resource, reload } = useResource(loadSeasons, null, true);

  async function save(data: GridValues, season: SeasonResponse | null) {
    const body: SeasonRequest = {
      name: data.name.trim(),
      startsOn: data.startsOn,
      endsOn: data.endsOn,
    };
    const errors: Record<string, string> = {};
    if (!body.name) errors.name = "Vyplňte název.";
    if (!body.startsOn) errors.startsOn = "Vyplňte začátek sezóny.";
    if (!body.endsOn || body.endsOn <= body.startsOn) errors.endsOn = "Konec musí následovat po začátku.";
    if (Object.keys(errors).length) throw new GridValidationError(errors);

    if (season) {
      const changes: Partial<SeasonRequest> = {};
      if (body.name !== season.name) changes.name = body.name;
      if (body.startsOn !== season.startsOn) changes.startsOn = body.startsOn;
      if (body.endsOn !== season.endsOn) changes.endsOn = body.endsOn;
      if (Object.keys(changes).length) await updateSeason(season.id, changes);
    } else {
      await createSeason(body);
    }
    notify("Sezóna byla uložena.", { label: "Přejít k zařazení týmu", href: "/admin/teams#zaradit-tym" });
    reload();
  }

  return <section className="club-page seasons-page">
    <AdminPageHeader title="Sezóny" action={<Link className="text-button" href="/help/sporty-a-sezony">Jak připravit sezónu</Link>} />
    <p className="club-guidance">Sezónu založte jednou pro celé období. <HelpTip label="Potřebuji pro každou soutěž vlastní sezónu?">Fotbalová liga i basketbalový pohár mohou sdílet stejná data. Každá soutěž dostane vlastní ročník, pravidla a přihlášky.</HelpTip> Po založení <Link href="/admin/teams#zaradit-tym">zařaďte týmy do sezóny</Link>. <HelpTip label="Kdy sezónu archivovat?">Až po uzavření všech akcí. Archivace se vztahuje na všechny sporty v sezóně a nelze ji vrátit. Přihlášky v jednom ročníku zamkne už první potvrzený výsledek.</HelpTip></p>
    <details className="season-recipe">
      <summary>Jak připravit sezónu od července do června?</summary>
      <ol>
        <li>Zvolte Nová sezóna, název 2026/2027, začátek 1. 7. 2026 a konec 1. 7. 2027. Poslední hrací den je 30. června.</li>
        <li>V <Link href="/admin/teams">Týmech</Link> přidejte vlastní tým i soupeře do stejné sezóny. Pokračující tým můžete převést z minulého roku.</li>
        <li>Vyberte <Link href="/admin/match-formats">formát zápasu</Link>. V <Link href="/admin/competitions">Soutěžích</Link> u příslušné ligy zvolte Nový ročník a přihlaste týmy.</li>
      </ol>
    </details>
    <ResourceView resource={resource} reload={reload}>{(rows) => <DataTable
      title="Evidované sezóny" compactQuery="(max-width: 860px), (min-width: 901px) and (max-width: 1170px)" hideTitle rows={rows} empty="Zatím nejsou vytvořené žádné sezóny."
      create={{ id: "nova-sezona", label: "Nová sezóna" }}
      columns={[
        { id: "name", label: "Název sezóny", value: (season) => season.name,
          edit: { label: "Název sezóny", help: "Zvolte období, například 2026/2027. Jednu sezónu mohou sdílet různé sporty. Název ligy vyplníte až při zakládání soutěže.", initial: (season) => season?.name ?? "", maxLength: 100, when: (season) => !season?.archived } },
        { id: "startsOn", label: "Začátek", value: (season) => season.startsOn, minWidth: 130,
          edit: { label: "Začátek sezóny", help: "První den, kdy lze pořádat akce. Jakmile sezónu použijete, termíny už nezměníte.", type: "date", initial: (season) => season?.startsOn ?? "", when: (season) => !season?.archived } },
        { id: "endsOn", label: "Poslední hrací den", value: (season) => lastPlayingDay(season.endsOn), sortValue: (season) => season.endsOn, minWidth: 155,
          edit: { label: "Konec sezóny", type: "date", initial: (season) => season?.endsOn ?? "", when: (season) => !season?.archived,
            hint: "Pro poslední hrací den 30. 6. zadejte 1. 7. Do přehledu se vypíše 30. 6.", help: "Hrajete do 30. června včetně? Zadejte 1. července. Tím může rovnou začít další sezóna." } },
        { id: "status", label: "Stav", value: (season) => seasonStatus(season.archived), minWidth: 110,
          cell: (season) => <span className={season.archived ? "pill pill-inactive" : "pill"}>{seasonStatus(season.archived)}</span> },
      ]}
      actionWidth={131}
      actions={(season, busy) => !season.archived && <ArchiveAction season={season} disabled={busy}
        saved={() => { notify("Sezóna byla archivována."); reload(); }} />}
      edit={{ save, addLabel: "Vytvořit sezónu" }}
    />}</ResourceView>
  </section>;
}

export function SeasonsManager() {
  return <AccessGate completeProfile capability="MANAGE_SEASONS"><SeasonsContent /></AccessGate>;
}
