"use client";

import { useState } from "react";
import { DataTable } from "@/components/club/DataTable";
import type { RecordedStatistic, StatisticInput, StatisticOptions } from "@/api/statistics";

function ValueField({ row, change }: { row: RecordedStatistic; change: (change: Partial<StatisticInput>) => void }) {
  switch (row.valueType) {
    case "BOOLEAN": return <select required value={row.value.booleanValue === null ? "" : String(row.value.booleanValue)}
      onChange={(event) => change({ booleanValue: event.target.value === "" ? null : event.target.value === "true" })}>
      <option value="">Vyberte</option><option value="true">Ano</option><option value="false">Ne</option>
    </select>;
    case "TEXT": return <input required maxLength={1000} value={row.value.textValue ?? ""}
      onChange={(event) => change({ textValue: event.target.value })} />;
    case "INTEGER": return <input required inputMode="numeric" maxLength={20} value={row.value.integerValue ?? ""}
      onChange={(event) => change({ integerValue: event.target.value })} />;
    case "DECIMAL": return <input required inputMode="decimal" maxLength={22} value={row.value.decimalValue ?? ""}
      onChange={(event) => change({ decimalValue: event.target.value })} />;
  }
}

export function MatchStatisticsFields({ options, values, change }: {
  options: StatisticOptions; values: RecordedStatistic[]; change: (values: RecordedStatistic[]) => void;
}) {
  const [playerId,setPlayer] = useState("");
  const [definitionId,setDefinition] = useState("");
  const player=options.players.find((entry) => entry.id === playerId);
  const definition=options.definitions.find((entry) => entry.id === definitionId);
  const canAdd = !!player && !!definition && !values.some((row) => row.value.playerId === playerId && row.value.statisticDefinitionId === definitionId);
  const add = () => {
    if (!canAdd) return;
    const spec = definition.current.specification;
    change([...values,{
      value: {
        playerId, statisticDefinitionId: definitionId, statisticDefinitionVersionId: definition.current.id,
        integerValue: null, decimalValue: null, booleanValue: null, textValue: null,
      },
      playerName: player.name, name: spec.name, valueType: spec.valueType, unit: spec.unit,
    }]);
    setDefinition("");
  };
  if (!options.definitions.length && !values.length) return null;
  return <fieldset className="detail-card">
    <legend>Statistiky hráčů</legend>
    <DataTable title="Hodnoty statistik" rows={values.map((row, index) => ({ ...row, index, id: statisticKey(row) }))}
      empty="Zatím nejsou přidány žádné hodnoty."
      columns={[
        { id: "player", label: "Hráč", cell: (row) => row.playerName },
        { id: "name", label: "Statistika", cell: (row) => row.name },
        { id: "value", label: "Hodnota", cell: (row) => <label className="field">
          <span className="visually-hidden">{row.playerName} · {row.name}{row.unit ? ` (${row.unit})` : ""}</span>
          <ValueField row={row} change={(patch) => change(values.map((item, index) =>
            index === row.index ? { ...item, value: { ...item.value, ...patch } } : item))} />
          {row.unit && <span className="cell-meta">{row.unit}</span>}
        </label> },
      ]}
      actions={(row) => <button type="button" className="text-button" aria-label={`Odebrat ${row.name} · ${row.playerName}`}
        onClick={() => change(values.filter((_, index) => index !== row.index))}>Odebrat</button>}
    />
    {options.definitions.length > 0 && options.players.length > 0 ? <>
      <div className="form-grid">
        <label className="field">Statistika pro hráče<select value={playerId} onChange={(event) => setPlayer(event.target.value)}>
          <option value="">Vyberte nastoupivšího hráče</option>
          {options.players.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </select></label>
        <label className="field">Definice statistiky<select value={definitionId} onChange={(event) => setDefinition(event.target.value)}>
          <option value="">Vyberte definici</option>
          {options.definitions.map((entry) => <option key={entry.id} value={entry.id}>{entry.current.specification.name}</option>)}
        </select></label>
      </div>
      <button type="button" className="button button-secondary" disabled={!canAdd} onClick={add}>Přidat statistiku hráče</button>
    </> : options.definitions.length > 0 && <p>Pro zápis statistiky nejprve zaznamenejte docházku a nastoupení.</p>}
  </fieldset>;
}

function statisticKey(row: RecordedStatistic) {
  return `${row.value.playerId}:${row.value.statisticDefinitionId}`;
}

export function RecordedStatistics({ statistics }: { statistics?: RecordedStatistic[] }) {
  if (!statistics?.length) return null;
  return <DataTable title="Uložené statistiky" rows={statistics.map((row) => ({ ...row, id: statisticKey(row) }))} empty="Žádné statistiky."
    columns={[
      { id: "player", label: "Hráč", value: (row) => row.playerName },
      { id: "name", label: "Statistika", value: (row) => row.name },
      { id: "value", label: "Hodnota", cell: (row) => {
        const { booleanValue, integerValue, decimalValue, textValue } = row.value;
        const value = booleanValue === null ? integerValue ?? decimalValue ?? textValue : booleanValue ? "Ano" : "Ne";
        return <>{value}{row.unit ? ` ${row.unit}` : ""}</>;
      } },
    ]}
  />;
}
