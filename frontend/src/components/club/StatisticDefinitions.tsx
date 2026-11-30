"use client";

import { useCallback, useState, type FormEvent } from "react";
import { getSports } from "@/api/club";
import { allPages } from "@/api/teams";
import {
  appendDefinitionVersion, createDefinition, getDefinitions, getDefinitionVersions, setDefinitionActive,
  type Aggregation, type Specification, type StatisticDefinition, type ValueType,
} from "@/api/statistics";
import type { SportResponse } from "@/api/types";
import { AccessGate } from "../AccessGate";
import { FormField } from "../FormField";
import { FormError, SelectField } from "./Fields";
import { AdminPageHeader } from "./AdminPageHeader";
import { EmptyState, Pagination, ResourceView, useResource } from "./Resource";

const types: Record<ValueType,string> = { INTEGER: "Celé číslo", DECIMAL: "Desetinné číslo", BOOLEAN: "Ano/ne", TEXT: "Text" };
export const aggregations: Record<Aggregation,string> = {
  SUM: "Součet", AVG: "Průměr", MIN: "Minimum", MAX: "Maximum", COUNT: "Počet hodnot", COUNT_TRUE: "Počet ano", NONE: "Bez agregace",
};
const allowed: Record<ValueType,Aggregation[]> = {
  INTEGER: ["SUM","AVG","MIN","MAX","COUNT","NONE"], DECIMAL: ["SUM","AVG","MIN","MAX","COUNT","NONE"],
  BOOLEAN: ["COUNT_TRUE","COUNT","NONE"], TEXT: ["COUNT","NONE"],
};

function DefinitionForm({ definition, sports, saved }: { definition?: StatisticDefinition; sports: SportResponse[]; saved: () => void }) {
  const old = definition?.current.specification;
  const locked = definition?.lockedAt != null;
  const [type,setType] = useState<ValueType>(old?.valueType ?? "INTEGER");
  const [aggregation,setAggregation] = useState<Aggregation>(old?.aggregation ?? "SUM");
  const [error,setError] = useState<unknown>(null);
  const [busy,setBusy] = useState(false);
  const numeric = type === "INTEGER" || type === "DECIMAL";
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (field: string) => String(form.get(field) ?? "").trim() || null;
    const specification: Specification = {
      name: text("name") ?? "", valueType: type, aggregation,
      unit: locked ? old?.unit ?? null : text("unit"),
      minValue: locked ? old?.minValue ?? null : numeric ? text("minValue") : null,
      maxValue: locked ? old?.maxValue ?? null : numeric ? text("maxValue") : null,
    };
    setBusy(true);
    setError(null);
    try {
      if (definition) await appendDefinitionVersion(definition.id,{ version: definition.version,specification });
      else await createDefinition({ sportId: text("sport") ?? "", specification });
      saved();
    } catch (failure) { setError(failure); }
    finally { setBusy(false); }
  };
  return <form className="club-form" onSubmit={submit}>
    <fieldset className="event-fieldset" disabled={busy}>
      {!definition && <SelectField name="sport" label="Sport" required defaultValue="">
        <option value="">Vyberte sport</option>
        {sports.filter((sport) => sport.active).map((sport) => <option key={sport.id} value={sport.id}>{sport.name}</option>)}
      </SelectField>}
      <FormField name="name" label="Název statistiky" required maxLength={120} defaultValue={old?.name} />
      <div className="form-grid">
        <SelectField name="valueType" label="Typ hodnoty" disabled={locked} value={type} onChange={(event) => {
          const next=event.target.value as ValueType; setType(next); setAggregation(allowed[next][0]);
        }}>{Object.entries(types).map(([key,name]) => <option key={key} value={key}>{name}</option>)}</SelectField>
        <SelectField name="aggregation" label="Agregace" disabled={locked} value={aggregation} onChange={(event) => setAggregation(event.target.value as Aggregation)}>
          {allowed[type].map((key) => <option key={key} value={key}>{aggregations[key]}</option>)}
        </SelectField>
      </div>
      <FormField name="unit" label="Jednotka" disabled={locked} maxLength={40} defaultValue={old?.unit ?? ""} />
      {numeric && <div className="form-grid">
        <FormField name="minValue" label="Nejnižší hodnota" disabled={locked} maxLength={22} defaultValue={old?.minValue ?? ""} />
        <FormField name="maxValue" label="Nejvyšší hodnota" disabled={locked} maxLength={22} defaultValue={old?.maxValue ?? ""} />
      </div>}
      <button type="submit" className="button">{definition ? "Uložit verzi" : "Přidat definici"}</button>
    </fieldset>
    <FormError error={error} />
  </form>;
}

function VersionHistory({ definition }: { definition: StatisticDefinition }) {
  const [page,setPage] = useState(0);
  const load = useCallback(() => getDefinitionVersions(definition.id,page),[definition.id,page]);
  const state = useResource(load);
  return <ResourceView {...state}>{(result) => <>
    <ol>{result.items.map((revision) => <li key={revision.id}>Verze {revision.revision} · {revision.specification.name} · {types[revision.specification.valueType]} · {aggregations[revision.specification.aggregation]}</li>)}</ol>
    <Pagination page={page} result={result} changePage={setPage} />
  </>}</ResourceView>;
}

function DefinitionCard({ definition, saved }: { definition: StatisticDefinition; saved: () => void }) {
  const { specification: spec } = definition.current;
  const [showHistory,setShowHistory] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState<unknown>(null);
  const toggle = async () => {
    setBusy(true);
    setError(null);
    try {
      await setDefinitionActive(definition.id,{ version: definition.version, active: !definition.active });
      saved();
    } catch (failure) { setError(failure); }
    finally { setBusy(false); }
  };
  return <article className="detail-card club-stack">
    <h2>{spec.name}</h2><p>{definition.sportName} · {types[spec.valueType]} · {aggregations[spec.aggregation]} · {definition.active ? "Aktivní" : "Neaktivní"}</p>
    {definition.lockedAt && <p>Po použití lze změnit název a aktivitu.</p>}
    <details><summary>Upravit definici</summary><DefinitionForm definition={definition} sports={[]} saved={saved} /></details>
    <div className="actions">
      <button type="button" className="text-button" disabled={busy} onClick={() => void toggle()}>{definition.active ? "Deaktivovat" : "Aktivovat"}</button>
      <button type="button" className="text-button" aria-expanded={showHistory} onClick={() => setShowHistory(!showHistory)}>Historie verzí</button>
    </div>
    <FormError error={error} />
    {showHistory && <VersionHistory definition={definition} />}
  </article>;
}

function Content() {
  const [page,setPage] = useState(0);
  const [sport,setSport] = useState("");
  const [formVersion,setFormVersion] = useState(0);
  const load = useCallback(() => getDefinitions(page,sport || undefined),[page,sport]);
  const definitions = useResource(load);
  const loadSports = useCallback(() => allPages(getSports),[]);
  const sports = useResource(loadSports);
  return <section className="club-page">
    <AdminPageHeader title="Definice statistik" actions={[{ id: "nova-definice", label: "Nová definice" }]} />
    <ResourceView {...sports}>{(items) => <>
      <SelectField name="sportFilter" label="Filtr sportu" value={sport} onChange={(event) => { setSport(event.target.value); setPage(0); }}>
        <option value="">Všechny sporty</option>{items.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </SelectField>
      <div className="admin-split">
        <div className="club-stack"><ResourceView {...definitions}>{(result) => <>
          {result.items.length ? result.items.map((definition) => <DefinitionCard key={`${definition.id}:${definition.version}`} definition={definition} saved={definitions.reload} />)
            : <EmptyState>Zatím nejsou žádné definice statistik.</EmptyState>}
          <Pagination page={page} result={result} changePage={setPage} />
        </>}</ResourceView></div>
        <div id="nova-definice" className="detail-card admin-editor"><h2>Nová definice</h2>
          <DefinitionForm key={formVersion} sports={items} saved={() => { setPage(0); setFormVersion((n) => n+1); definitions.reload(); }} />
        </div>
      </div>
    </>}</ResourceView>
  </section>;
}

export function StatisticDefinitions() {
  return <AccessGate completeProfile capability="MANAGE_CLUB"><Content /></AccessGate>;
}
