"use client";

import { useState } from "react";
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
    {values.map((row,index) => <div className="form-grid" key={`${row.value.playerId}:${row.value.statisticDefinitionId}`}>
      <label className="field">{row.playerName} · {row.name}{row.unit ? ` (${row.unit})` : ""}
        <ValueField row={row} change={(patch) => change(values.map((item,i) =>
          i === index ? { ...item, value: { ...item.value,...patch } } : item))} />
      </label>
      <button type="button" className="text-button" onClick={() => change(values.filter((_,i) => i !== index))}>Odebrat {row.name} · {row.playerName}</button>
    </div>)}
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

export function RecordedStatistics({ statistics }: { statistics?: RecordedStatistic[] }) {
  if (!statistics?.length) return null;
  return <ul aria-label="Uložené statistiky">{statistics.map((row) => {
    const value = row.value.booleanValue === null ? row.value.integerValue ?? row.value.decimalValue ?? row.value.textValue
      : row.value.booleanValue ? "Ano" : "Ne";
    return <li key={`${row.value.playerId}:${row.value.statisticDefinitionId}`}>{row.playerName} · {row.name}: {value}{row.unit ? ` ${row.unit}` : ""}</li>;
  })}</ul>;
}
