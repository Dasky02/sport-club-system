"use client";

import { useCallback, useState, type FormEvent } from "react";
import Link from "next/link";
import { getSports } from "@/api/club";
import { allPages } from "@/api/teams";
import {
  appendDefinitionVersion, createDefinition, getDefinitions, getDefinitionVersions, setDefinitionActive,
  type Aggregation, type Specification, type StatisticDefinition, type ValueType,
} from "@/api/statistics";
import type { SportResponse } from "@/api/types";
import { AccessGate } from "../AccessGate";
import { useSaveNotice } from "../SaveNotice";
import { FormField } from "../FormField";
import { FormError, SelectField } from "./Fields";
import { AdminPageHeader } from "./AdminPageHeader";
import { DataTable } from "./DataTable";
import { Pagination, ResourceView, useResource } from "./Resource";

const types: Record<ValueType,string> = { INTEGER: "Celé číslo", DECIMAL: "Desetinné číslo", BOOLEAN: "Ano/ne", TEXT: "Text" };
export const aggregations: Record<Aggregation,string> = {
  SUM: "Součet", AVG: "Průměr", MIN: "Minimum", MAX: "Maximum", COUNT: "Počet hodnot", COUNT_TRUE: "Počet ano", NONE: "Bez agregace",
};
const allowed: Record<ValueType,Aggregation[]> = {
  INTEGER: ["SUM","AVG","MIN","MAX","COUNT","NONE"], DECIMAL: ["SUM","AVG","MIN","MAX","COUNT","NONE"],
  BOOLEAN: ["COUNT_TRUE","COUNT","NONE"], TEXT: ["COUNT","NONE"],
};

function DefinitionForm({ definition, sports, saved, close }: { definition?: StatisticDefinition; sports: SportResponse[]; saved: () => void; close: () => void }) {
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
  return <form className="club-form" aria-label={definition ? "Upravit definici" : "Nová definice"} onSubmit={submit} aria-busy={busy}>
    <p className="form-guide"><Link href="/help/definice-statistik" target="_blank" rel="noopener">Jak nastavit statistiku (nová karta)</Link></p>
    <fieldset className="drawer-fields" disabled={busy}>
      {!definition && <SelectField name="sport" label="Sport" required defaultValue="">
        <option value="">Vyberte sport</option>
        {sports.filter((sport) => sport.active).map((sport) => <option key={sport.id} value={sport.id}>{sport.name}</option>)}
      </SelectField>}
      <FormField name="name" label="Název statistiky" required maxLength={120} defaultValue={old?.name} />
      <div className="form-grid">
        <SelectField name="valueType" label="Typ hodnoty" help="Počet gólů je celé číslo, vzdálenost může být desetinné číslo. Pro příznak použijte Ano/ne a pro poznámku Text." disabled={locked} value={type} onChange={(event) => {
          const next=event.target.value as ValueType; setType(next); setAggregation(allowed[next][0]);
        }}>{Object.entries(types).map(([key,name]) => <option key={key} value={key}>{name}</option>)}</SelectField>
        <SelectField name="aggregation" label="Souhrn hodnot" help="Určuje, jak se jednotlivé záznamy spojí v přehledu. Góly se obvykle sčítají, hodnocení hráče se může průměrovat." disabled={locked} value={aggregation} onChange={(event) => setAggregation(event.target.value as Aggregation)}>
          {allowed[type].map((key) => <option key={key} value={key}>{aggregations[key]}</option>)}
        </SelectField>
      </div>
      <FormField name="unit" label="Jednotka (nepovinná)" help="Například min pro odehraný čas nebo km pro vzdálenost. Jednotka se zobrazí u výsledku." disabled={locked} maxLength={40} defaultValue={old?.unit ?? ""} />
      {numeric && <div className="form-grid">
        <FormField name="minValue" label="Nejnižší hodnota" help="Nechte prázdné, pokud hodnotu nechcete zdola omezit. Pro počet gólů nastavte 0." disabled={locked} maxLength={22} defaultValue={old?.minValue ?? ""} />
        <FormField name="maxValue" label="Nejvyšší hodnota" help="Nechte prázdné, pokud hodnota nemá horní hranici. Pro hodnocení od 1 do 5 sem zadejte 5." disabled={locked} maxLength={22} defaultValue={old?.maxValue ?? ""} />
      </div>}
      <div className="actions"><button type="submit" className="button">{definition ? "Uložit verzi" : "Přidat definici"}</button><button type="button" className="text-button" data-drawer-cancel onClick={close}>Zrušit</button></div>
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

function DefinitionEditor({ definition, sports, saved, close }: {
  definition: StatisticDefinition | null; sports: SportResponse[]; saved: () => void; close: () => void;
}) {
  const [showHistory, setShowHistory] = useState(false);
  return <>
    {definition?.lockedAt && <p className="subtle">Použitá definice. Upravit lze název a stav.</p>}
    <DefinitionForm definition={definition ?? undefined} sports={sports} saved={saved} close={close} />
    {definition && <>
      <button type="button" className="text-button" aria-expanded={showHistory} onClick={() => setShowHistory(!showHistory)}>Historie verzí</button>
      {showHistory && <VersionHistory definition={definition} />}
    </>}
  </>;
}

const definitionStatus = (active: boolean) => active ? "Aktivní" : "Neaktivní";

function Content() {
  const notify = useSaveNotice();
  const [sport,setSport] = useState("");
  const load = useCallback(() => allPages((page, size) => getDefinitions(page, size, sport || undefined)), [sport]);
  const definitions = useResource(load, null, true);
  const loadSports = useCallback(() => allPages(getSports),[]);
  const sports = useResource(loadSports);
  const saved = () => { notify("Definice statistiky byla uložena."); definitions.reload(); };
  return <section className="club-page">
    <AdminPageHeader title="Definice statistik" />
    <ResourceView {...sports}>{(items) => <>
      <div className="inline-filter"><SelectField name="sportFilter" label="Filtr sportu" value={sport}
        onChange={(event) => setSport(event.target.value)}>
        <option value="">Všechny sporty</option>{items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </SelectField></div>
      <ResourceView {...definitions}>{(rows) => <DataTable title="Evidované definice" hideTitle rows={rows}
        empty="Zatím nejsou žádné definice statistik." create={{ id: "nova-definice", label: "Nová definice", disabled: !items.some((item) => item.active) }}
        columns={[
          { id: "name", label: "Název statistiky", value: (item) => item.current.specification.name },
          { id: "sport", label: "Sport", value: (item) => item.sportName },
          { id: "type", label: "Typ hodnoty", value: (item) => types[item.current.specification.valueType] },
          { id: "aggregation", label: "Agregace", value: (item) => aggregations[item.current.specification.aggregation] },
          { id: "active", label: "Stav", value: (item) => definitionStatus(item.active),
            cell: (item) => <span className={item.active ? "pill" : "pill pill-inactive"}>{definitionStatus(item.active)}</span>,
            edit: { label: "Stav definice", initial: (item) => String(item?.active ?? true), when: (item) => item !== null,
              options: () => [{ value: "true", label: "Aktivní" }, { value: "false", label: "Neaktivní" }] } },
        ]}
        edit={{ save: async (values, item) => {
          if (!item) return;
          await setDefinitionActive(item.id, { version: item.version, active: values.active === "true" });
          saved();
        } }}
        detail={{ panelTitle: (definition) => definition ? `Definice statistiky · ${definition.current.specification.name}` : "Nová definice statistiky",
          canOpen: (_definition, field) => field === "name", render: (definition, close) => <DefinitionEditor definition={definition} sports={items}
          close={close} saved={() => { close(); saved(); }} /> }}
      />}</ResourceView>
    </>}</ResourceView>
  </section>;
}

export function StatisticDefinitions() {
  return <AccessGate completeProfile capability="MANAGE_CLUB"><Content /></AccessGate>;
}
