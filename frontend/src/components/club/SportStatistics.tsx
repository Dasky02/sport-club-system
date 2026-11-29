"use client";

import { useCallback, useState } from "react";
import { getStatistics } from "@/api/statistics";
import { useAuth } from "@/context/AuthContext";
import { aggregations } from "./StatisticDefinitions";
import { ResourceView, useResource } from "./Resource";

export function SportStatistics({ id, target }: { id: string; target: "players" | "team-seasons" }) {
  const { user } = useAuth();
  const [season,setSeason] = useState("");
  const load = useCallback(() => getStatistics(target,id,season || undefined),[target,id,season]);
  const state = useResource(load,user?.id);
  return <section className="detail-card club-stack">
    <h2>{target === "players" ? "Statistiky hráče" : "Statistiky týmu"}</h2>
    <ResourceView {...state}>{(data) => <>
      {data.seasons.length > 0 && <label className="field">Sezóna statistik
        <select value={season} onChange={(event) => setSeason(event.target.value)}>
          <option value="">Všechny dostupné sezóny</option>
          {data.seasons.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </select>
      </label>}
      <p>{target === "players" ? "Skutečná nastoupení" : "Dokončené zápasy s výsledkem"}: <strong>{data.played}</strong></p>
      {data.teamTotals && <p>Výhry {data.teamTotals.wins} · Remízy {data.teamTotals.draws} · Prohry {data.teamTotals.losses} · Skóre {data.teamTotals.scoreFor} : {data.teamTotals.scoreAgainst}</p>}
      {data.values.length > 0 && <ul>{data.values.map((value) => <li key={value.definitionId}>
        {value.sportName} · {value.name} · {aggregations[value.aggregation]}: <strong>{value.value ?? "—"}{value.value !== null && value.unit ? ` ${value.unit}` : ""}</strong> ({value.sampleCount} hodnot)
      </li>)}</ul>}
    </>}</ResourceView>
  </section>;
}
