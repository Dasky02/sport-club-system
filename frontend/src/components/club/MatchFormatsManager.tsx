"use client";

import { useCallback, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { getSports } from "@/api/club";
import { allPages } from "@/api/teams";
import { createMatchFormat, getMatchFormats, updateMatchFormat, type MatchFormatConfiguration, type MatchFormatResponse } from "@/api/matchFormats";
import { ApiError } from "@/api/api";
import { mapFieldErrors } from "@/api/errorMapper";
import type { SportResponse } from "@/api/types";
import { AccessGate } from "../AccessGate";
import { useSaveNotice } from "../SaveNotice";
import { FormField } from "../FormField";
import { FormError, SelectField } from "./Fields";
import { ResourceView, useResource } from "./Resource";
import { AdminPageHeader } from "./AdminPageHeader";
import { DataTable } from "./DataTable";

const defaultConfiguration: MatchFormatConfiguration = {
  scoreMode: "SUM_SCORE", allowDraw: false, periodsRequired: false, periodLabel: "Část",
  regulationPeriodCount: null, winsRequired: null, allowOvertime: false, allowShootout: false,
  shootoutWinnerBonus: 0, friendlyForfeitLoserScore: 0, friendlyForfeitWinnerScore: 1,
};
const loadSports = () => allPages(getSports);
const formatStatus = (format: MatchFormatResponse) => format.lockedAt ? "Použitý formát" : "Upravitelný";
const configurationFields = Object.keys(defaultConfiguration).map((key) => `configuration.${key}`);

function FormatForm({ sports, initial, onSaved, onCancel, onReload }: {
  sports: SportResponse[]; initial?: MatchFormatResponse; onSaved: () => void; onCancel?: () => void; onReload?: () => void;
}) {
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState<unknown>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const c = initial?.configuration ?? defaultConfiguration;
  const [mode, setMode] = useState(c.scoreMode);
  const locked = initial?.lockedAt != null;
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // React state disables controls after rendering; guard this event synchronously too.
    if (submitting.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const optionalInteger = (name: string) => String(data.get(name) ?? "") === "" ? null : Number(data.get(name));
    const configuration: MatchFormatConfiguration = locked ? c : {
      scoreMode: mode, allowDraw: data.has("allowDraw"), periodsRequired: data.has("periodsRequired"),
      periodLabel: String(data.get("periodLabel") ?? "").trim(), regulationPeriodCount: optionalInteger("regulationPeriodCount"),
      winsRequired: optionalInteger("winsRequired"), allowOvertime: data.has("allowOvertime"),
      allowShootout: data.has("allowShootout"), shootoutWinnerBonus: Number(data.get("shootoutWinnerBonus")),
      friendlyForfeitLoserScore: Number(data.get("friendlyForfeitLoserScore")), friendlyForfeitWinnerScore: Number(data.get("friendlyForfeitWinnerScore")),
    };
    submitting.current = true;
    setPending(true); setError(null); setErrors({});
    try {
      const name = String(data.get("name") ?? "").trim();
      if (initial) await updateMatchFormat(initial.id, { version: initial.version, name, configuration });
      else {
        await createMatchFormat({ sportId: String(data.get("sportId") ?? ""), name, configuration });
        form.reset(); setMode(defaultConfiguration.scoreMode);
      }
      onSaved();
    } catch (caught: unknown) { setError(caught); setErrors(mapFieldErrors(caught, ["name", "sportId", ...configurationFields])); }
    finally { submitting.current = false; setPending(false); }
  };
  const numberField = (name: "regulationPeriodCount" | "winsRequired" | "shootoutWinnerBonus" | "friendlyForfeitLoserScore" | "friendlyForfeitWinnerScore", label: string, optional = false) =>
    <FormField name={name} label={label} type="number" min={name === "regulationPeriodCount" || name === "winsRequired" || name === "friendlyForfeitWinnerScore" ? 1 : 0} max={2147483647} step={1} required={!optional} defaultValue={c[name] ?? ""} error={errors[`configuration.${name}`]}
      help={name === "regulationPeriodCount" ? "Prázdná hodnota znamená neomezený počet částí." : name === "shootoutWinnerBonus" ? "Bez povolených nájezdů zadejte nulu." : undefined} />;
  return <form className="club-form" aria-label={initial ? "Upravit formát zápasu" : "Nový formát zápasu"} onSubmit={submit} aria-busy={pending}>
    <p className="form-guide"><Link href="/help/formaty-zapasu" target="_blank" rel="noopener">Jak nastavit formát (nová karta)</Link></p>
    {!initial && <SelectField name="sportId" label="Sport formátu" required disabled={pending} defaultValue="" error={errors.sportId}><option value="" disabled>Vyberte sport</option>{sports.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</SelectField>}
    <FormField name="name" label="Název formátu" required maxLength={120} defaultValue={initial?.name} disabled={pending} error={errors.name} />
    {locked && <p className="field-hint">Formát již byl použitý. Lze změnit pouze název; pro jiná pravidla vytvořte nový formát.</p>}
    <fieldset disabled={pending || locked} className="drawer-fields format-fields"><legend>Pravidla výsledku</legend>
      <div className="form-grid">
        <SelectField name="scoreMode" label="Vyhodnocení výsledku" value={mode} error={errors["configuration.scoreMode"]} onChange={(event) => setMode(event.target.value as MatchFormatConfiguration["scoreMode"])} help="U vyhraných částí se části evidují povinně a rozhoduje počet vítězství. Remízy, prodloužení, nájezdy ani pevný počet částí tento režim nepovoluje."><option value="SUM_SCORE">Součet skóre</option><option value="WON_PARTS">Počet vyhraných částí</option></SelectField>
        <FormField name="periodLabel" label="Označení části" help="Název používaný při zápisu výsledku, například Poločas, Třetina nebo Set." required maxLength={100} defaultValue={c.periodLabel} error={errors["configuration.periodLabel"]} />
      </div>
      <div className="form-grid">{numberField("regulationPeriodCount", "Části základní doby", true)}{numberField("winsRequired", "Vyhrané části k vítězství", true)}</div>
      <div className="form-grid format-options">
        <label className="checkbox-field"><input type="checkbox" name="periodsRequired" defaultChecked={c.periodsRequired} /> Povinně evidovat části</label>
        <label className="checkbox-field"><input type="checkbox" name="allowDraw" defaultChecked={c.allowDraw} /> Povolit remízu</label>
        <label className="checkbox-field"><input type="checkbox" name="allowOvertime" defaultChecked={c.allowOvertime} /> Povolit prodloužení</label>
        <label className="checkbox-field"><input type="checkbox" name="allowShootout" defaultChecked={c.allowShootout} /> Povolit nájezdy</label>
      </div>
      <div className="format-bonus">{numberField("shootoutWinnerBonus", "Bonus vítěze nájezdů")}</div>
      <fieldset className="drawer-fields format-forfeit">
        <legend>Přátelská kontumace</legend>
        <p className="field-hint">Skóre vítěze musí být vyšší než skóre poraženého.</p>
        <div className="form-grid">{numberField("friendlyForfeitWinnerScore", "Skóre vítěze")}{numberField("friendlyForfeitLoserScore", "Skóre poraženého")}</div>
      </fieldset>
    </fieldset>
    <FormError error={error} fieldErrors={errors} />
    <div className="actions"><button className="button" disabled={pending || (!initial && !sports.some((s) => s.active))}>{pending ? "Ukládám…" : initial ? "Uložit formát" : "Vytvořit formát"}</button>{onCancel && <button type="button" className="text-button" onClick={onCancel} disabled={pending}>Zrušit úpravy</button>}</div>
    {onReload && error instanceof ApiError && (error.code === "OPTIMISTIC_LOCK_CONFLICT" || error.code === "CONFIGURATION_LOCKED") && <button type="button" className="text-button" onClick={onReload}>Zahodit úpravy a načíst aktuální stav</button>}
  </form>;
}

function FormatsContent() {
  const [sport, setSport] = useState("");
  const notify = useSaveNotice();
  const load = useCallback(() => allPages((page, size) => getMatchFormats(page, size, sport || undefined)), [sport]);
  const formats = useResource(load, null, true);
  const sports = useResource(loadSports);
  const saved = () => { notify("Formát zápasu byl uložen."); formats.reload(); };
  return <section className="club-page">
    <AdminPageHeader title="Formáty zápasu" />
    <ResourceView {...sports}>{(sportItems) => {
      const hasSport = sportItems.some((item) => item.active);
      return <>
        {!hasSport && <p className="message">Před vytvořením formátu založte nebo aktivujte sport ve správě sportů.</p>}
        <div className="inline-filter"><SelectField name="sportFilter" label="Filtr sportu" value={sport}
          onChange={(event) => setSport(event.target.value)}>
          <option value="">Všechny sporty</option>
          {sportItems.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </SelectField></div>
        <ResourceView {...formats}>{(rows) => <DataTable title="Evidované formáty" hideTitle rows={rows}
          empty="Zatím nejsou vytvořené žádné formáty pro tento výběr." create={{ id: "novy-format", label: "Nový formát", disabled: !hasSport }}
          columns={[
            { id: "name", label: "Název formátu", value: (format) => format.name },
            { id: "sport", label: "Sport", value: (format) => format.sportName },
            { id: "mode", label: "Vyhodnocení", value: (format) => format.configuration.scoreMode === "SUM_SCORE" ? "Součet skóre" : "Vyhrané části" },
            { id: "state", label: "Stav", value: formatStatus,
              cell: (format) => <span className={format.lockedAt ? "pill pill-inactive" : "pill"}>{formatStatus(format)}</span> },
          ]}
          detail={{ panelTitle: (format) => format ? `Formát zápasu · ${format.name}` : "Nový formát zápasu",
            canOpen: (_format, field) => field === "name", render: (format, close) => <FormatForm initial={format ?? undefined} sports={sportItems}
            onSaved={() => { close(); saved(); }} onCancel={close} onReload={() => { close(); formats.reload(); }} /> }}
        />}</ResourceView>
      </>;
    }}</ResourceView>
  </section>;
}

export function MatchFormatsManager() { return <AccessGate completeProfile capability="MANAGE_CLUB"><FormatsContent /></AccessGate>; }
