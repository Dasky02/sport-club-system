"use client";

import { HelpTip } from "../HelpTip";
import { useRef, useState, type FormEvent } from "react";
import type { CompetitionConfiguration, Decision, Ending, Metric, Outcome, PointRule } from "@/api/competitions";
import type { MatchFormatConfiguration } from "@/api/matchFormats";
import { FormField } from "../FormField";
import { RecordDrawer } from "./RecordDrawer";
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

function NumberField({ name, label, value, optional = false, min = 0, help }: { help?: string; name: string; label: string; value?: number | null; optional?: boolean; min?: number }) {
  return <FormField name={name} label={label} help={help} type="number" min={min} max={2147483647} step={1} required={!optional} defaultValue={value ?? ""} />;
}
const forfeitFields = [
  ["homeScore", "Skóre domácích"], ["awayScore", "Skóre hostů"],
  ["homePoints", "Body domácích"], ["awayPoints", "Body hostů"],
] as const;
const forfeitLabel = (decision: Decision) => decision === "FORFEIT_HOME" ? "Kontumace domácích" : "Kontumace hostů";
const directionLabel = { DESC: "Vyšší hodnota první", ASC: "Nižší hodnota první" } as const;

function scoreRange(min: number | null, max: number | null) {
  if (min === null) return max === null ? "" : `nejvýše ${max}`;
  if (max === null) return `nejméně ${min}`;
  return min === max ? String(min) : `${min}–${max}`;
}

function PointDescription({ rule }: { rule: PointRule }) {
  const own = scoreRange(rule.ownScoreMin, rule.ownScoreMax);
  const opponent = scoreRange(rule.opponentScoreMin, rule.opponentScoreMax);
  return <div><strong>{outcomes[rule.outcome]} · {endings[rule.ending]}</strong>
    {(own || opponent) && <span className="cell-meta">{[own && `Vlastní skóre ${own}`, opponent && `Skóre soupeře ${opponent}`].filter(Boolean).join(" · ")}</span>}
  </div>;
}

const ruleHelp = {
  "Bodování": "Každý možný výsledek musí odpovídat právě jednomu pravidlu. Pokud body nezávisí na skóre, nechte jeho hranice prázdné.",
  "Kritéria pořadí": "Kritéria se použijí shora dolů. Pokud mají týmy stejně bodů, rozhodne další kritérium, třeba rozdíl skóre.",
  "Kontumace": "Když tým prohraje rozhodnutím pořadatele, použije se zde uvedené skóre a body. Vyplňte zvlášť prohru domácích a prohru hostů.",
  "Vzájemné zápasy": "Jde o zápasy mezi týmy se shodou v pořadí. Při požadavku na úplnou sadu se toto kritérium přeskočí, dokud každá dvojice neodehraje zadaný počet zápasů.",
};

function RuleHeading({ title }: { title: keyof typeof ruleHelp }) {
  return <h3>{title} <HelpTip label={`Vysvětlit · ${title}`}>{ruleHelp[title]}</HelpTip></h3>;
}

export function CompetitionRulesOverview({ configuration }: { configuration: CompetitionConfiguration }) {
  return <div className="rule-overview">
    <section><RuleHeading title="Bodování" />
      <ul className="record-list">{configuration.pointRules.map((rule, index) => <li className="record-row" key={index}>
        <PointDescription rule={rule} /><strong className="rule-points">{rule.points} b.</strong>
      </li>)}</ul>
    </section>
    <section><RuleHeading title="Kritéria pořadí" />
      <ol className="rule-order">{configuration.rankingCriteria.map((rule) => <li key={rule.priority}>
        <strong>{metrics[rule.metric]}</strong><span className="cell-meta">{directionLabel[rule.direction]}</span>
      </li>)}</ol>
    </section>
    <section><RuleHeading title="Kontumace" />
      <ul className="record-list">{configuration.forfeitRules.map((rule) => <li className="record-row" key={rule.decision}>
        <div><strong>{forfeitLabel(rule.decision)}</strong><span className="cell-meta">Body domácí : hosté {rule.homePoints} : {rule.awayPoints}</span></div>
        <strong>{rule.homeScore} : {rule.awayScore}</strong>
      </li>)}</ul>
    </section>
    <section><RuleHeading title="Vzájemné zápasy" />
      <p>{configuration.headToHeadMissingPolicy === "REQUIRE_COMPLETE" ? "Vyžaduje se úplná sada" : "Použijí se odehrané zápasy"} · {configuration.headToHeadMeetingsPerPair} na dvojici</p>
      {configuration.restartHeadToHeadOnSubgroup && <p className="subtle">Při rozdělení shodné skupiny se vzájemná kritéria použijí znovu.</p>}
    </section>
  </div>;
}

function PointFields({ rule }: { rule: PointRule }) {
  return <>
    <div className="form-grid">
      <SelectField name="outcome" label="Výsledek" defaultValue={rule.outcome}>
        {Object.entries(outcomes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </SelectField>
      <SelectField name="ending" label="Ukončení" defaultValue={rule.ending}>
        {Object.entries(endings).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </SelectField>
    </div>
    <NumberField name="points" label="Přidělené body" value={Number.isNaN(rule.points) ? undefined : rule.points} />
    <fieldset className="rule-group"><legend>Rozsah skóre <HelpTip label="Kdy omezit rozsah skóre?">Použijte jen při rozdílném bodování podle skóre. Pokud od tří vstřelených gólů platí jiné body, první řádek musí končit na dvou a druhý začínat na třech.</HelpTip></legend>
      <p className="subtle">Prázdné pole znamená, že daná hranice skóre neplatí.</p>
      <div className="form-grid">
        <NumberField name="ownScoreMin" label="Vlastní skóre od" value={rule.ownScoreMin} optional />
        <NumberField name="ownScoreMax" label="Vlastní skóre do" value={rule.ownScoreMax} optional />
        <NumberField name="opponentScoreMin" label="Skóre soupeře od" value={rule.opponentScoreMin} optional />
        <NumberField name="opponentScoreMax" label="Skóre soupeře do" value={rule.opponentScoreMax} optional />
      </div>
    </fieldset>
  </>;
}

type Criterion = CompetitionConfiguration["rankingCriteria"][number];
type Editor = { kind: "point" | "criterion"; key?: number };

export function CompetitionConfigurationFields({ initial, format, disabled, errors = {} }: {
  initial?: CompetitionConfiguration; format?: MatchFormatConfiguration; disabled: boolean; errors?: Record<string, string>;
}) {
  const [configuration] = useState(() => initial ?? startingConfiguration(format));
  const [points, setPoints] = useState(() => configuration.pointRules.map((rule, key) => ({ rule, key })));
  const [ranking, setRanking] = useState(() => configuration.rankingCriteria.map((rule, key) => ({ rule, key })));
  const nextPoint = useRef(points.length), nextCriterion = useRef(ranking.length);
  const [editor, setEditor] = useState<Editor | null>(null);
  const close = () => setEditor(null);
  const move = (index: number, delta: number) => setRanking((rows) => {
    const copy = [...rows];
    [copy[index], copy[index + delta]] = [copy[index + delta], copy[index]];
    return copy;
  });
  const point = points.find(({ key }) => key === editor?.key)?.rule ?? blankPoint();
  const criterion = ranking.find(({ key }) => key === editor?.key)?.rule;
  const title = editor?.kind === "point"
    ? editor.key === undefined ? "Přidat bodovací pravidlo" : "Upravit bodovací pravidlo"
    : editor?.key === undefined ? "Přidat kritérium" : "Upravit kritérium";

  function saveEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (!editor || disabled) return;
    const data = new FormData(event.currentTarget);
    const key = editor.key;
    if (editor.kind === "point") {
      const rule: PointRule = {
        outcome: String(data.get("outcome")) as Outcome, ending: String(data.get("ending")) as Ending, points: number(data, "points"),
        ownScoreMin: optional(data, "ownScoreMin"), ownScoreMax: optional(data, "ownScoreMax"),
        opponentScoreMin: optional(data, "opponentScoreMin"), opponentScoreMax: optional(data, "opponentScoreMax"),
      };
      if (key === undefined) {
        const newKey = nextPoint.current++;
        setPoints((rows) => [...rows, { key: newKey, rule }]);
      } else setPoints((rows) => rows.map((row) => row.key === key ? { key, rule } : row));
    } else {
      const rule: Criterion = { priority: criterion?.priority ?? ranking.length + 1,
        metric: String(data.get("metric")) as Metric, direction: String(data.get("direction")) as Criterion["direction"] };
      if (key === undefined) {
        const newKey = nextCriterion.current++;
        setRanking((rows) => [...rows, { key: newKey, rule }]);
      } else setRanking((rows) => rows.map((row) => row.key === key ? { key, rule } : row));
    }
    close();
  }

  return <fieldset className="club-stack competition-configuration" disabled={disabled}>
    <legend>Pravidla ročníku</legend>
    <section className="list-panel">
      <header className="panel-heading">
        <RuleHeading title="Bodování" />
        <button type="button" className="button button-secondary button-small" disabled={points.length >= 100}
          onClick={() => setEditor({ kind: "point" })}>Přidat bodovací pravidlo</button>
      </header>
      <p className="subtle scoring-hint">Počet bodů přepište přímo v řádku. Přes Upravit nastavíte výjimky podle skóre.</p>
      {errors["configuration.pointRules"] && <p className="list-empty field-error">{errors["configuration.pointRules"]}</p>}
      <ul className="record-list">{points.map(({ key, rule }, index) => <li className="record-row" key={key}>
        <input type="hidden" name="pointKey" value={key} />
        {Object.entries(rule).filter(([name]) => name !== "points").map(([name, value]) => <input key={name} type="hidden" name={`point.${key}.${name}`} value={value ?? ""} />)}
        <PointDescription rule={rule} />
        <div className="data-actions">
          <label className="inline-points">Body
            <input type="number" min={0} step={1} max={2147483647} required name={`point.${key}.points`}
              aria-label={`Body · ${outcomes[rule.outcome]} · ${endings[rule.ending]} · ${index + 1}`}
              value={Number.isNaN(rule.points) ? "" : rule.points}
              onChange={event => {
                const value = event.currentTarget.valueAsNumber;
                setPoints(rows => rows.map(row => row.key === key ? { key, rule: { ...row.rule, points: value } } : row));
              }} />
          </label>
          <button type="button" className="text-button" aria-label={`Upravit bodovací pravidlo ${index + 1}`}
            onClick={() => setEditor({ kind: "point", key })}>Upravit</button>
          <button type="button" className="text-button" aria-label={`Odebrat bodovací pravidlo ${index + 1}`}
            onClick={() => setPoints((rows) => rows.filter((row) => row.key !== key))}>Odebrat</button>
        </div>
      </li>)}</ul>
      {points.length === 0 && <p className="list-empty subtle">Přidejte pravidlo pro každý povolený výsledek a ukončení zápasu.</p>}
    </section>

    <section className="list-panel">
      <header className="panel-heading"><RuleHeading title="Kritéria pořadí" />
        <button type="button" className="button button-secondary button-small" disabled={ranking.length >= 10}
          onClick={() => setEditor({ kind: "criterion" })}>Přidat kritérium</button>
      </header>
      <p className="subtle scoring-hint">Při shodě rozhodne další řádek. Například po bodech porovnejte rozdíl skóre a pak dosažené skóre.</p>
      {errors["configuration.rankingCriteria"] && <p className="list-empty field-error">{errors["configuration.rankingCriteria"]}</p>}
      <ol className="record-list">{ranking.map(({ key, rule }, index) => <li className="record-row" key={key}>
        <input type="hidden" name="criterionKey" value={key} />
        <input type="hidden" name={`criterion.${key}.metric`} value={rule.metric} />
        <input type="hidden" name={`criterion.${key}.direction`} value={rule.direction} />
        <div><strong>{index + 1}. {metrics[rule.metric]}</strong><span className="cell-meta">{directionLabel[rule.direction]}</span></div>
        <div className="data-actions">
          <button type="button" className="button button-secondary button-small" aria-label={`Posunout kritérium ${index + 1} výš`} disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
          <button type="button" className="button button-secondary button-small" aria-label={`Posunout kritérium ${index + 1} níž`} disabled={index + 1 === ranking.length} onClick={() => move(index, 1)}>↓</button>
          <button type="button" className="text-button" aria-label={`Upravit kritérium ${index + 1}`} onClick={() => setEditor({ kind: "criterion", key })}>Upravit</button>
          <button type="button" className="text-button" aria-label={`Odebrat kritérium ${index + 1}`} onClick={() => setRanking((rows) => rows.filter((row) => row.key !== key))}>Odebrat</button>
        </div>
      </li>)}</ol>
      {ranking.length === 0 && <p className="list-empty subtle">Přidejte alespoň jedno kritérium.</p>}
    </section>

    <section className="rule-group">
      <RuleHeading title="Kontumace" />
      <p className="subtle">Skóre patří k výsledku zápasu, body do tabulky. Zkontrolujte oba směry kontumace, vítěz nemusí automaticky dostat body za běžnou výhru.</p>
      {errors["configuration.forfeitRules"] && <p className="field-error">{errors["configuration.forfeitRules"]}</p>}
      {configuration.forfeitRules.map((rule) => <fieldset className="drawer-fields" key={rule.decision}>
        <legend>{forfeitLabel(rule.decision)}</legend>
        <div className="form-grid">{forfeitFields.map(([name, label]) =>
          <NumberField key={name} name={`${rule.decision}.${name}`} label={label} value={rule[name]} />
        )}</div>
      </fieldset>)}
    </section>
    <section className="rule-group">
      <RuleHeading title="Vzájemné zápasy" />
      {!ranking.some(({ rule }) => rule.metric.startsWith("HEAD_TO_HEAD_")) && <p className="subtle">Zatím nemáte vzájemné kritérium. Nastavení níže pořadí neovlivní.</p>}
      <div className="form-grid">
        <SelectField name="headToHeadMissingPolicy" label="Neúplné vzájemné zápasy" help="Pokud zatím hrály jen dvě ze tří družstev se stejnými body, úplná sada vzájemné výsledky přeskočí. Druhá volba započítá už odehrané zápasy." defaultValue={configuration.headToHeadMissingPolicy}>
          <option value="REQUIRE_COMPLETE">Vyžadovat úplnou sadu</option><option value="PLAYED_ONLY">Použít pouze odehrané</option>
        </SelectField>
        <NumberField name="headToHeadMeetingsPerPair" label="Počet zápasů na dvojici" help="Při jednom utkání každého s každým zadejte 1. Pokud každý hraje jednou doma a jednou venku, zadejte 2." value={configuration.headToHeadMeetingsPerPair} min={1} />
      </div>
      <label className="checkbox-field"><input type="checkbox" name="restartHeadToHeadOnSubgroup" defaultChecked={configuration.restartHeadToHeadOnSubgroup} /> Opakovat kritéria po rozdělení shodné skupiny</label>
      <HelpTip label="Proč opakovat vzájemná kritéria?">Když se ze tří týmů oddělí jeden a dva zůstanou vyrovnané, při opakování se znovu posoudí jen jejich vzájemné zápasy.</HelpTip>
    </section>

    <RecordDrawer title={title} open={editor !== null} onClose={close}>
      {editor && <form className="club-form" onSubmit={saveEntry}>
        {editor.kind === "point" ? <PointFields rule={point} /> : <>
          <SelectField name="metric" label="Metrika" help="Rozdíl skóre odečítá obdržené body nebo góly od dosažených. Vzájemná kritéria počítají jen zápasy týmů, které dosud mají stejnou pozici." defaultValue={criterion?.metric ?? "POINTS"}>
            {Object.entries(metrics).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </SelectField>
          <SelectField name="direction" label="Směr řazení" help="U bodů a výher obvykle vede vyšší hodnota. Pořadí kritérií rozhoduje, co se porovnává jako první." defaultValue={criterion?.direction ?? "DESC"}>
            {Object.entries(directionLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </SelectField>
        </>}
        <div className="actions"><button className="button">{editor.key === undefined ? "Přidat" : "Potvrdit úpravu"}</button>
          <button className="button button-secondary" type="button" data-drawer-cancel onClick={close}>Zrušit</button></div>
      </form>}
    </RecordDrawer>
  </fieldset>;
}
