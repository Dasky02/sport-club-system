"use client";

import { useCallback, useState } from "react";
import { getStatistics, type Statistics } from "@/api/statistics";
import { useAuth } from "@/context/AuthContext";
import { DataTable, type TableColumn } from "./DataTable";
import { aggregations } from "./StatisticDefinitions";
import { ResourceView, useResource } from "./Resource";

type StatisticRow = Statistics["values"][number] & { id: string };
const columns: TableColumn<StatisticRow>[] = [
  { id: "name", label: "Statistika", value: (row) => row.name, minWidth: 150 },
  { id: "sport", label: "Sport", value: (row) => row.sportName },
  { id: "aggregation", label: "Vyhodnocení", value: (row) => aggregations[row.aggregation] },
  { id: "value", label: "Hodnota", value: (row) => row.value === null ? "—" : [row.value, row.unit].filter(Boolean).join(" ") },
  { id: "sampleCount", label: "Počet záznamů", value: (row) => row.sampleCount },
];

export function SportStatistics({ id, target }: { id: string; target: "players" | "team-seasons" }) {
  const { context } = useAuth();
  const [season, setSeason] = useState("");
  const load = useCallback(() => getStatistics(target, id, season || undefined), [target, id, season]);
  const state = useResource(load, context, true);
  return <section className="club-stack" aria-label="Statistiky">
    <ResourceView {...state}>{(data) => <>
      <div className="detail-card statistics-overview">
        <div className="list-heading">
          <div>
            <h2>{target === "players" ? "Statistiky hráče" : "Statistiky týmu"}</h2>
            <p>{target === "players" ? "Skutečná nastoupení" : "Dokončené zápasy s výsledkem"}: <strong>{data.played}</strong></p>
          </div>
          {data.seasons.length > 0 && <label className="field">Sezóna statistik
            <select value={season} onChange={(event) => setSeason(event.target.value)}>
              <option value="">Všechny dostupné sezóny</option>
              {data.seasons.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select>
          </label>}
        </div>
        {data.teamTotals && <p>Výhry {data.teamTotals.wins} · Remízy {data.teamTotals.draws} · Prohry {data.teamTotals.losses} · Skóre {data.teamTotals.scoreFor} : {data.teamTotals.scoreAgainst}</p>}
      </div>
      {data.values.length > 0 && <DataTable title="Výsledky statistik" columns={columns}
        rows={data.values.map((row) => ({ ...row, id: row.definitionId }))} empty="Ve zvolené sezóně nejsou žádné výsledky." />}
    </>}</ResourceView>
  </section>;
}
