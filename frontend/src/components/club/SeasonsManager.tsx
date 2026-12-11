"use client";

import { useCallback, useState, type FormEvent } from "react";
import Link from "next/link";
import { archiveSeason, createSeason, getSeasonArchiveBlockers, getSeasons, updateSeason, type SeasonRequest, type SeasonResponse } from "@/api/teams";
import { ApiError } from "@/api/api";
import { displayDateTime } from "@/components/events/clubTime";
import { statusLabels, typeLabels } from "@/components/events/labels";
import { mapFieldErrors } from "@/api/errorMapper";
import { AccessGate } from "../AccessGate";
import { FormField } from "../FormField";
import { FormError } from "./Fields";
import { EmptyState, Pagination, ResourceView, useResource } from "./Resource";
import { AdminPageHeader } from "./AdminPageHeader";

function SeasonForm({ initial, onSaved, onCancel }: { initial?: SeasonResponse; onSaved: () => void; onCancel?: () => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const body: SeasonRequest = { name: String(data.get("name") ?? "").trim(), startsOn: String(data.get("startsOn") ?? ""), endsOn: String(data.get("endsOn") ?? "") };
    if (!body.name || !body.startsOn || body.endsOn <= body.startsOn) { setError(new Error("Invalid interval")); setErrors({ ...(!body.name ? { name: "Vyplňte název." } : {}), ...(body.endsOn <= body.startsOn ? { endsOn: "Konec musí následovat po začátku." } : {}) }); return; }
    setPending(true); setError(null); setErrors({});
    try {
      if (initial) {
        const changes: Partial<SeasonRequest> = {};
        if (body.name !== initial.name) changes.name = body.name;
        if (body.startsOn !== initial.startsOn) changes.startsOn = body.startsOn;
        if (body.endsOn !== initial.endsOn) changes.endsOn = body.endsOn;
        if (Object.keys(changes).length) await updateSeason(initial.id, changes);
      } else { await createSeason(body); form.reset(); }
      onSaved();
    } catch (caught: unknown) { setError(caught); setErrors(mapFieldErrors(caught, ["name", "startsOn", "endsOn"])); }
    finally { setPending(false); }
  };
  return <form className="club-form" onSubmit={submit} aria-busy={pending}>
    <h2>{initial ? "Upravit sezónu" : "Nová sezóna"}</h2>
    <FormField name="name" label="Název sezóny" defaultValue={initial?.name} maxLength={100} required disabled={pending} error={errors.name} />
    <div className="form-grid"><FormField name="startsOn" label="Začátek sezóny" type="date" defaultValue={initial?.startsOn} required disabled={pending} error={errors.startsOn} /><FormField name="endsOn" label="Konec sezóny" type="date" defaultValue={initial?.endsOn} required disabled={pending} error={errors.endsOn} /></div>
    <p className="field-hint">Začátek je zahrnutý, konec vyloučený. Sezóna od 1. 7. do 1. 7. dalšího roku končí 30. 6. včetně. Použité hranice již nelze přepsat.</p>
    <FormError error={error} fieldErrors={errors} />
    <div className="actions"><button className="button" disabled={pending}>{pending ? "Ukládám…" : initial ? "Uložit sezónu" : "Vytvořit sezónu"}</button>{onCancel && <button className="text-button" type="button" disabled={pending} onClick={onCancel}>Zrušit úpravy</button>}</div>
  </form>;
}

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

  return <section className="confirmation" aria-label="Archivace sezóny">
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

function SeasonCard({ season, onSaved }: { season: SeasonResponse; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  return <article className="detail-card" aria-label={season.name}>
    <div className="list-heading"><h3>{season.name}</h3><span className="pill">{season.archived ? "Archivovaná" : "Otevřená"}</span></div>
    <p>{season.startsOn} → {season.endsOn} <span className="subtle">(konec vyloučen)</span></p>
    {editing && !season.archived && <SeasonForm initial={season} onSaved={onSaved} onCancel={() => setEditing(false)} />}
    {!season.archived && <><div className="sport-actions"><button className="text-button" onClick={() => setEditing(true)}>Upravit</button><button className="text-button" aria-expanded={confirm} onClick={() => setConfirm(true)}>Archivovat sezónu</button></div>
      {confirm && <ArchiveConfirmation seasonId={season.id} onSaved={onSaved} onCancel={() => setConfirm(false)} />}</>}
  </article>;
}

function SeasonsContent() {
  const [page, setPage] = useState(0);
  const load = useCallback(() => getSeasons(page), [page]);
  const { resource, reload } = useResource(load);
  const [notice, setNotice] = useState<string | null>(null);
  const saved = () => { setNotice("Sezóna byla uložena."); reload(); };
  return <section className="club-page">
    <AdminPageHeader title="Správa sezón" actions={[{ id: "nova-sezona", label: "Nová sezóna" }]} />
    {notice && <div className="message message-success" role="status"><p>{notice}</p><Link className="text-button" href="/admin/teams#zaradit-tym">Přejít k zařazení týmu</Link></div>}
    <div className="admin-split">
      <section className="club-stack" aria-label="Evidované sezóny"><h2>Evidované sezóny</h2>
        <ResourceView resource={resource} reload={reload}>{(result) => <>{result.items.length ? result.items.map((season) => <SeasonCard key={season.id} season={season} onSaved={saved} />) : <EmptyState>Zatím nejsou vytvořené žádné sezóny.</EmptyState>}<Pagination page={page} result={result} changePage={setPage} /></>}</ResourceView>
      </section>
      <div id="nova-sezona" className="detail-card admin-editor"><SeasonForm onSaved={() => { setPage(0); saved(); }} /></div>
    </div>
  </section>;
}

export function SeasonsManager() { return <AccessGate completeProfile capability="MANAGE_SEASONS"><SeasonsContent /></AccessGate>; }
