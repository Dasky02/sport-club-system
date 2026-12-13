"use client";

import { useRef, useState } from "react";
import type { CompetitionConfiguration, Decision, Ending, Metric, Outcome, PointRule } from "@/api/competitions";
import type { MatchFormatConfiguration } from "@/api/matchFormats";
import { FormField } from "../FormField";
import { HelpTip } from "../HelpTip";
import { DataTable } from "./DataTable";
import { SelectField } from "./Fields";

const outcomes: Record<Outcome, string> = { WIN: "Výhra", DRAW: "Remíza", LOSS: "Prohra" };
const endings: Record<Ending, string> = { REGULATION: "Základní doba", OVERTIME: "Prodloužení", SHOOTOUT: "Nájezdy" };
export const metrics: Record<Metric, string> = {
  POINTS: "Body", WINS: "Počet výher", SCORE_DIFFERENCE: "Rozdíl skóre", SCORE_FOR: "Dosažené skóre", SCORE_RATIO: "Poměr skóre",
  PART_SCORE_DIFFERENCE: "Rozdíl skóre částí", PART_SCORE_RATIO: "Poměr skóre částí", HEAD_TO_HEAD_POINTS: "Vzájemné body",
  HEAD_TO_HEAD_SCORE_DIFFERENCE: "Vzájemný rozdíl skóre", HEAD_TO_HEAD_SCORE_FOR: "Vzájemné dosažené skóre",
};
const blankPoint = (): PointRule => ({ outcome: "WIN", ending: "REGULATION", points: 0, ownScoreMin: null, ownScoreMax: null, opponentScoreMin: null, opponentScoreMax: null });

/** Empty editable inputs, derived from the selected format; never a saved sport preset. */
function startingConfiguration(format?: MatchFormatConfiguration): CompetitionConfiguration {
  const pointRules: PointRule[] = [];
  for (const ending of Object.keys(endings) as Ending[]) {
    if ((ending === "OVERTIME" && !format?.allowOvertime) || (ending === "SHOOTOUT" && !format?.allowShootout)) continue;
    for (const outcome of Object.keys(outcomes) as Outcome[]) {
      if (outcome === "DRAW" && (!format?.allowDraw || ending === "SHOOTOUT")) continue;
      pointRules.push({ ...blankPoint(), outcome, ending });
    }
  }
  return {
    headToHeadMissingPolicy: "REQUIRE_COMPLETE", headToHeadMeetingsPerPair: 1, restartHeadToHeadOnSubgroup: true, pointRules,
    forfeitRules: [
      { decision: "FORFEIT_HOME", homeScore: 0, awayScore: 1, homePoints: 0, awayPoints: 0 },
      { decision: "FORFEIT_AWAY", homeScore: 1, awayScore: 0, homePoints: 0, awayPoints: 0 },
    ], rankingCriteria: [{ priority: 1, metric: "POINTS", direction: "DESC" }],
  };
}
const number = (data: FormData, name: string) => Number(data.get(name));
const optional = (data: FormData, name: string) => data.get(name) === "" ? null : number(data, name);
export function configurationFromForm(data: FormData): CompetitionConfiguration {
  return {
    headToHeadMissingPolicy: String(data.get("headToHeadMissingPolicy")) as CompetitionConfiguration["headToHeadMissingPolicy"],
    headToHeadMeetingsPerPair: number(data, "headToHeadMeetingsPerPair"), restartHeadToHeadOnSubgroup: data.has("restartHeadToHeadOnSubgroup"),
    pointRules: data.getAll("pointKey").map((key) => {
      const p = `point.${key}.`;
      return { outcome: String(data.get(p + "outcome")) as Outcome, ending: String(data.get(p + "ending")) as Ending,
        points: number(data, p + "points"), ownScoreMin: optional(data, p + "ownScoreMin"), ownScoreMax: optional(data, p + "ownScoreMax"),
        opponentScoreMin: optional(data, p + "opponentScoreMin"), opponentScoreMax: optional(data, p + "opponentScoreMax") };
    }),
    forfeitRules: (["FORFEIT_HOME", "FORFEIT_AWAY"] as Decision[]).map((decision) => ({ decision,
      homeScore: number(data, `${decision}.homeScore`), awayScore: number(data, `${decision}.awayScore`),
      homePoints: number(data, `${decision}.homePoints`), awayPoints: number(data, `${decision}.awayPoints`) })),
    rankingCriteria: data.getAll("criterionKey").map((key, index) => ({ priority: index + 1,
      metric: String(data.get(`criterion.${key}.metric`)) as Metric, direction: String(data.get(`criterion.${key}.direction`)) as "ASC" | "DESC" })),
  };
}

function NumberField({ name, label, value, optional = false, min = 0 }: { name: string; label: string; value?: number | null; optional?: boolean; min?: number }) {
  return <FormField name={name} label={label} type="number" min={min} max={2147483647} step={1} required={!optional} defaultValue={value ?? ""} />;
}
export function CompetitionConfigurationFields({ initial, format, disabled, errors = {} }: {
  initial?: CompetitionConfiguration; format?: MatchFormatConfiguration; disabled: boolean; errors?: Record<string, string>;
}) {
  const [configuration] = useState(() => initial ?? startingConfiguration(format));
  const [points, setPoints] = useState(() => configuration.pointRules.map((rule, key) => ({ rule, key })));
  const [ranking, setRanking] = useState(() => configuration.rankingCriteria.map((rule, key) => ({ rule, key })));
  const nextPoint = useRef(points.length), nextCriterion = useRef(ranking.length);
  const move = (index: number, delta: number) => setRanking((rows) => {
    const copy = [...rows]; [copy[index], copy[index + delta]] = [copy[index + delta], copy[index]]; return copy;
  });
  return <fieldset className="club-stack competition-configuration" disabled={disabled}><legend>Konfigurace ročníku</legend>
    {errors["configuration.pointRules"] && <p className="field-error">{errors["configuration.pointRules"]}</p>}
    <DataTable title="Bodování běžných výsledků" empty="Přidejte pravidla pro každý povolený výsledek a ukončení."
      rows={points.map((row, index) => ({ ...row, index, id: String(row.key) }))}
      rowLabel={({ index }) => `Bodovací pravidlo ${index + 1}`}
      toolbar={<div className="data-actions">
        <HelpTip label="Nápověda k bodování">Pokryjte všechny povolené výsledky a ukončení. Prázdná hranice znamená neomezené skóre. Zadané hranice jsou včetně.</HelpTip>
        {!disabled && <button type="button" className="button button-secondary button-small" disabled={points.length >= 100}
          onClick={() => setPoints((rows) => [...rows, { key: nextPoint.current++, rule: blankPoint() }])}>Přidat bodovací pravidlo</button>}
      </div>}
      columns={[
        { id: "outcome", label: "Výsledek", cell: ({ key, rule }) => <>
          <input type="hidden" name="pointKey" value={key} />
          <SelectField name={`point.${key}.outcome`} label="Výsledek" defaultValue={rule.outcome}>
            {Object.entries(outcomes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </SelectField>
        </> },
        { id: "ending", label: "Ukončení", cell: ({ key, rule }) => <SelectField name={`point.${key}.ending`} label="Ukončení" defaultValue={rule.ending}>
          {Object.entries(endings).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectField> },
        { id: "points", label: "Body", cell: ({ key, rule }) => <NumberField name={`point.${key}.points`} label="Přidělené body" value={rule.points} /> },
        { id: "ownScore", label: "Vlastní skóre", cell: ({ key, rule }) => <div className="table-fields">
          <NumberField name={`point.${key}.ownScoreMin`} label="Vlastní skóre od" value={rule.ownScoreMin} optional />
          <NumberField name={`point.${key}.ownScoreMax`} label="Vlastní skóre do" value={rule.ownScoreMax} optional />
        </div> },
        { id: "opponentScore", label: "Skóre soupeře", cell: ({ key, rule }) => <div className="table-fields">
          <NumberField name={`point.${key}.opponentScoreMin`} label="Skóre soupeře od" value={rule.opponentScoreMin} optional />
          <NumberField name={`point.${key}.opponentScoreMax`} label="Skóre soupeře do" value={rule.opponentScoreMax} optional />
        </div> },
      ]}
      actions={disabled ? undefined : ({ key }) => <button type="button" className="text-button"
        aria-label="Odebrat bodovací pravidlo" onClick={() => setPoints((rows) => rows.filter((row) => row.key !== key))}>Odebrat</button>}
    />

    {errors["configuration.forfeitRules"] && <p className="field-error">{errors["configuration.forfeitRules"]}</p>}
    <DataTable title="Soutěžní kontumace" rows={configuration.forfeitRules.map((row) => ({ ...row, id: row.decision }))}
      empty="Kontumace nejsou vyplněny."
      rowLabel={({ decision }) => decision === "FORFEIT_HOME" ? "Kontumace domácích" : "Kontumace hostů"}
      columns={[
        { id: "decision", label: "Kontumuje", cell: ({ decision }) => decision === "FORFEIT_HOME" ? "Domácí" : "Hosté" },
        { id: "homeScore", label: "Skóre domácích", cell: (row) => <NumberField name={`${row.decision}.homeScore`} label="Skóre domácích" value={row.homeScore} /> },
        { id: "awayScore", label: "Skóre hostů", cell: (row) => <NumberField name={`${row.decision}.awayScore`} label="Skóre hostů" value={row.awayScore} /> },
        { id: "homePoints", label: "Body domácích", cell: (row) => <NumberField name={`${row.decision}.homePoints`} label="Body domácích" value={row.homePoints} /> },
        { id: "awayPoints", label: "Body hostů", cell: (row) => <NumberField name={`${row.decision}.awayPoints`} label="Body hostů" value={row.awayPoints} /> },
      ]}
    />

    {errors["configuration.rankingCriteria"] && <p className="field-error">{errors["configuration.rankingCriteria"]}</p>}
    <DataTable title="Kritéria pořadí" empty="Přidejte alespoň jedno kritérium."
      rows={ranking.map((row, index) => ({ ...row, index, id: String(row.key) }))}
      rowLabel={({ index }) => `Kritérium ${index + 1}`}
      toolbar={<div className="data-actions">
        <HelpTip label="Nápověda ke kritériím pořadí">Kritéria se použijí shora dolů. Vzájemná kritéria tvoří souvislý blok. Skóre částí vyžaduje jejich povinnou evidenci.</HelpTip>
        {!disabled && <button type="button" className="button button-secondary button-small" disabled={ranking.length >= 10}
          onClick={() => setRanking((rows) => [...rows, { key: nextCriterion.current++, rule: { priority: rows.length + 1, metric: "POINTS", direction: "DESC" } }])}>Přidat kritérium</button>}
      </div>}
      columns={[
        { id: "priority", label: "Priorita", cell: ({ index }) => index + 1 },
        { id: "metric", label: "Metrika", cell: ({ key, rule }) => <>
          <input type="hidden" name="criterionKey" value={key} />
          <SelectField name={`criterion.${key}.metric`} label="Metrika" defaultValue={rule.metric}>
            {Object.entries(metrics).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </SelectField>
        </> },
        { id: "direction", label: "Směr řazení", cell: ({ key, rule }) => <SelectField name={`criterion.${key}.direction`} label="Směr řazení" defaultValue={rule.direction}>
          <option value="DESC">Vyšší hodnota první</option><option value="ASC">Nižší hodnota první</option>
        </SelectField> },
      ]}
      actions={disabled ? undefined : ({ index, key }) => <div className="data-actions">
        <button type="button" className="button button-secondary button-small" aria-label="Posunout výš" disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
        <button type="button" className="button button-secondary button-small" aria-label="Posunout níž" disabled={index + 1 === ranking.length} onClick={() => move(index, 1)}>↓</button>
        <button type="button" className="text-button" aria-label="Odebrat kritérium" onClick={() => setRanking((rows) => rows.filter((row) => row.key !== key))}>Odebrat</button>
      </div>}
    />

    <section className="detail-card">
      <h3>Vzájemné zápasy</h3>
      <div className="form-grid">
        <SelectField name="headToHeadMissingPolicy" label="Neúplné vzájemné zápasy" defaultValue={configuration.headToHeadMissingPolicy}>
          <option value="REQUIRE_COMPLETE">Vyžadovat úplnou sadu</option><option value="PLAYED_ONLY">Použít pouze odehrané</option>
        </SelectField>
        <NumberField name="headToHeadMeetingsPerPair" label="Počet vzájemných zápasů každé dvojice" value={configuration.headToHeadMeetingsPerPair} min={1} />
      </div>
      <label className="checkbox-field"><input type="checkbox" name="restartHeadToHeadOnSubgroup" defaultChecked={configuration.restartHeadToHeadOnSubgroup} /> Zopakovat vzájemná kritéria pro menší shodnou podskupinu</label>
    </section>
  </fieldset>;
}
