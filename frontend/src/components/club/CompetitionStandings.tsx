"use client";

import Link from "next/link";
import { useCallback, useState, type FormEvent } from "react";
import { ApiError } from "@/api/api";
import { decideTie, getCompetitionMatches, getStandings, getTeamCompetitions, getTieDecisions, type Standings, type Tie } from "@/api/standings";
import { useAuth } from "@/context/AuthContext";
import { AccessGate } from "../AccessGate";
import { ClubIcon } from "../ClubIcon";
import { ErrorNotice } from "../SaveNotice";
import { displayDateTime } from "../events/clubTime";
import { statusLabels } from "../events/labels";
import { metrics } from "./CompetitionConfigurationFields";
import { EmptyState, Pagination, ResourceView, useResource } from "./Resource";

type TeamNames = Record<string,string>;

function TieEditor({ table, tie, names, saved }: { table: Standings; tie: Tie; names: TeamNames; saved: () => void }) {
  const [order, setOrder] = useState(tie.teams);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const move = (index: number, to: number) => setOrder((current) => {
    const copy = [...current];
    [copy[index], copy[to]] = [copy[to], copy[index]];
    return copy;
  });
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await decideTie(table.id, {
        resultsRevision: table.resultsRevision, supersedesDecisionId: tie.decisionId, reason: reason.trim(), teamSeasonIds: order,
      });
      saved();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.body?.message ?? "Pořadí se nepodařilo uložit." : "Pořadí se nepodařilo uložit.");
    } finally {
      setBusy(false);
    }
  };
  return <details className="detail-card">
    <summary>{tie.decisionId ? "Opravit rozhodnutí" : "Rozhodnout shodu"} · {tie.teams.map((id) => names[id]).join(", ")}</summary>
    <form className="club-form" onSubmit={submit}>
      <ol>{order.map((id,index) => <li key={id}><strong>{names[id]}</strong>{" "}
        <button className="text-button" type="button" disabled={busy || index === 0} onClick={() => move(index,index-1)} aria-label={`Posunout ${names[id]} výš`}>Výš</button>{" "}
        <button className="text-button" type="button" disabled={busy || index + 1 === order.length} onClick={() => move(index,index+1)} aria-label={`Posunout ${names[id]} níž`}>Níže</button>
      </li>)}</ol>
      <label className="field">Důvod rozhodnutí<textarea maxLength={500} required value={reason} onChange={(event) => setReason(event.target.value)} /></label>
      <button className="button" disabled={busy || !reason.trim()}>Uložit pořadí skupiny</button>
      {error && <ErrorNotice message={error} action={<button type="button" className="text-button" onClick={saved}>Načíst aktuální pořadí</button>} />}
    </form>
  </details>;
}

function DecisionHistory({ id, names }: { id: string; names: TeamNames }) {
  const [page, setPage] = useState(0);
  const load = useCallback(() => getTieDecisions(id,page),[id,page]);
  const state = useResource(load);
  return <ResourceView {...state}>{(data) => <>
    {data.items.length === 0 && <EmptyState>Zatím nebylo zaznamenáno žádné rozhodnutí.</EmptyState>}
    {data.items.map((decision) => <article className="detail-card" key={decision.id}>
      <strong>{decision.teamSeasonIds.map((team) => names[team]).join(" → ")}</strong>
      <p>{displayDateTime(decision.decidedAt)} · revize {decision.resultsRevision}</p>
      <p>{decision.reason}</p>
    </article>)}
    <Pagination page={page} result={data} changePage={setPage} />
  </>}</ResourceView>;
}

function CompetitionMatches({ id }: { id: string }) {
  const [page, setPage] = useState(0);
  const load = useCallback(() => getCompetitionMatches(id,page),[id,page]);
  const state = useResource(load);
  return <section className="list-panel">
    <header className="panel-heading"><h2>Zápasy v kalendáři</h2></header>
    <ResourceView {...state}>{(data) => <>
      {data.items.length ? <ul className="record-list">{data.items.map((match) => <li key={match.eventId}>
        <Link className="record-row competition-match" href={`/events/${match.eventId}`}>
          <div>
            <strong>{match.homeName} – {match.awayName}</strong>
            <span className="cell-meta">{displayDateTime(match.startsAt)} · {match.title}</span>
            {match.score && match.score.shootoutWinnerHome !== null &&
              <span className="cell-meta">Nájezdy vyhrál tým {match.score.shootoutWinnerHome ? match.homeName : match.awayName}</span>}
          </div>
          <div>{match.score && <strong className="competition-score">{match.score.homeScore} : {match.score.awayScore}</strong>}
            <span className="cell-meta">{statusLabels[match.status]}</span></div>
          <ClubIcon name="chevron" />
        </Link>
      </li>)}</ul> : <p className="list-empty subtle">V kalendáři nemáte dostupný zápas tohoto ročníku.</p>}
      <Pagination page={page} result={data} changePage={setPage} />
    </>}</ResourceView>
  </section>;
}

function Table({ table, reload }: { table: Standings; reload: () => void }) {
  const { user } = useAuth();
  const [showHistory, setShowHistory] = useState(false);
  const names = Object.fromEntries(table.rows.map((row) => [row.teamSeasonId,row.displayName]));
  return <>
    <header className="panel-heading"><div><h1>{table.competitionName}</h1><p className="subtle">{table.seasonName}</p></div></header>
    <section className="list-panel">
      <header className="panel-heading"><h2>Tabulka soutěže</h2></header>
      <Ranking table={table} />
      <details className="standings-criteria">
        <summary>Kritéria pořadí</summary>
        <ol>{table.criteria.map((criterion) => <li key={criterion.metric}>{metrics[criterion.metric]} · {criterion.direction === "DESC" ? "sestupně" : "vzestupně"}</li>)}</ol>
        {table.criteria.some((criterion) => criterion.metric.startsWith("HEAD_TO_HEAD")) && <p>
          {table.headToHeadMissingPolicy === "REQUIRE_COMPLETE" ? `Vzájemná kritéria vyžadují alespoň ${table.headToHeadMeetingsPerPair} zápasů na dvojici.`
            : "Vzájemná kritéria používají dosud dokončené vzájemné zápasy."}
          {table.restartHeadToHeadOnSubgroup && " Při rozdělení skupiny začnou vzájemná kritéria znovu."}
        </p>}
        <ul>{table.steps.map((step,index) => <li key={index}>
          {metrics[step.metric]} · {step.evaluation === "SPLIT" ? "rozdělilo skupinu" : "přeskočeno kvůli chybějícím zápasům"} ({step.teams.map((id) => names[id]).join(", ")})
        </li>)}</ul>
        {table.ties.map((tie) => <p key={tie.teams.join("/")}>{tie.decisionId ? "Rozhodnuto správcem" : "Sdílené pořadí"} · {tie.teams.map((team) => names[team]).join(", ")}</p>)}
      </details>
    </section>
    <CompetitionMatches id={table.id} />
    {table.canDecide && table.ties.map((tie) =>
      <TieEditor key={tie.teams.join("/")} table={table} tie={tie} names={names} saved={reload} />)}
    {user?.role === "ADMIN" && <section className="detail-card club-stack">
      <button className="text-button" type="button" onClick={() => setShowHistory(!showHistory)} aria-expanded={showHistory}>Historie rozhodnutí shod</button>
      {showHistory && <DecisionHistory id={table.id} names={names} />}
    </section>}
  </>;
}

function Content({ id }: { id: string }) {
  const { user } = useAuth();
  const load = useCallback(() => getStandings(id),[id]);
  const state = useResource(load,user?.id);
  return <section className="club-page club-stack"><ResourceView {...state}>
    {(table) => <Table table={table} reload={state.reload} />}
  </ResourceView></section>;
}

export function CompetitionStandings({ id }: { id: string }) {
  return <AccessGate completeProfile><Content id={id} /></AccessGate>;
}

function Ranking({ table, team }: { table: Standings; team?: string }) {
  return table.rows.length === 0 ? <p className="list-empty subtle">Ročník zatím nemá přihlášené týmy.</p> :
        <div className="standings-scroll" tabIndex={0} role="region" aria-label="Tabulka soutěže">
          <table className="standings-table">
            <thead><tr>
              <th scope="col" aria-label="Pořadí">#</th><th scope="col">Tým</th>
              {["Zápasy", "Výhry", "Remízy", "Prohry", "Skóre", "Body"].map((label) => <th scope="col" key={label}>{label}</th>)}
            </tr></thead>
            <tbody>{table.rows.map((row) => <tr key={row.teamSeasonId} className={row.teamSeasonId === team ? "current-team" : undefined}>
              <td>{row.rank}</td><th scope="row">{row.displayName}</th><td>{row.played}</td><td>{row.wins}</td>
              <td>{row.draws}</td><td>{row.losses}</td><td>{row.scoreFor} : {row.scoreAgainst}</td><td><strong>{row.points}</strong></td>
            </tr>)}</tbody>
          </table>
        </div>;
}

function TeamRanking({ competition, team }: { competition: string; team: string }) {
  const load = useCallback(() => getStandings(competition), [competition]);
  const state = useResource(load, team);
  return <ResourceView {...state}>{table => <Ranking table={table} team={team} />}</ResourceView>;
}

export function TeamCompetitions({ id }: { id: string }) {
  const [page,setPage] = useState(0);
  const load = useCallback(() => getTeamCompetitions(id,page),[id,page]);
  const state = useResource(load);
  return <ResourceView {...state}>{(data) => data.items.length > 0 || page > 0 ? <section className="list-panel">
    <header className="panel-heading"><h2>Soutěže týmu</h2></header>
    {data.items.map((entry) => <div key={entry.id}>
      <Link className="record-row" href={`/competitions/${entry.id}`}><strong>{entry.competitionName}</strong><ClubIcon name="chevron" /></Link>
      <TeamRanking competition={entry.id} team={id} />
    </div>)}
    <Pagination page={page} result={data} changePage={setPage} />
  </section> : null}</ResourceView>;
}
