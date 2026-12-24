"use client";

import { useConfirmation } from "../ConfirmDialog";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError } from "@/api/api";
import type { MatchDetails, Participant } from "@/api/events";
import {
  annulMatchResult, confirmMatchResult, discardMatchDraft, getMatchResults, saveMatchResult,
  type AttendanceIssue, type Decision, type Ending, type Part, type ResultHistory, type ResultInput, type ResultRevision,
} from "@/api/matchResults";
import { ErrorNotice } from "../SaveNotice";
import { Pagination, ResourceView, useResource } from "../club/Resource";
import { displayDateTime } from "./clubTime";
import { MatchStatisticsFields, RecordedStatistics } from "./MatchStatisticsFields";

const decisions: Record<Decision, string> = {
  REGULAR: "Odehraný zápas", FORFEIT_HOME: "Kontumace domácích", FORFEIT_AWAY: "Kontumace hostů",
};
const endings: Record<Ending, string> = {
  REGULATION: "Základní doba", OVERTIME: "Prodloužení", SHOOTOUT: "Nájezdy",
};
type FormPart = { id: number; phase: Ending; homeScore: string; awayScore: string };
type Run = (action: () => Promise<ResultHistory>, message: string) => Promise<void>;
type ResultParticipant = Pick<Participant, "playerId" | "name">;
const noIssues: AttendanceIssue[] = [];

export function attendanceIssueText(issue: AttendanceIssue) {
  return [
    issue.missingAttendance && "Chybí docházka",
    issue.missingPlayed && "Chybí údaj o nastoupení",
    issue.invalidMembership && "Chybí platné členství v týmu ke dni zápasu",
  ].filter(Boolean).join(" · ");
}

function RevisionScore({ revision, match }: { revision: ResultRevision; match: MatchDetails }) {
  const { score, parts } = revision;
  if (!score) return <p>Výsledek anulován.</p>;
  const winner = score.shootoutWinnerHome === null ? null : score.shootoutWinnerHome ? match.homeTeamName : match.awayTeamName;
  return <>
    <p><strong>{score.homeScore} : {score.awayScore}</strong> · {score.ending ? endings[score.ending] : decisions[score.decision]}</p>
    {winner && <p>Vítěz nájezdů: {winner}</p>}
    {parts.length > 0 && <ol aria-label="Části zápasu">{parts.map((part, index) =>
      <li key={index}>{endings[part.phase]} · {part.homeScore} : {part.awayScore}</li>,
    )}</ol>}
    <RecordedStatistics statistics={revision.statistics} />
  </>;
}

function fieldsOf(parts: Part[]): FormPart[] {
  return parts.map((part, index) => ({ ...part, id: index, homeScore: String(part.homeScore), awayScore: String(part.awayScore) }));
}

function DraftForm({ history, match, busy, run, eventId }: {
  history: ResultHistory; match: MatchDetails; busy: boolean; run: Run; eventId: string;
}) {
  const { format, matchVersion, draft, active, latestFinalRevisionId } = history;
  const current = draft ?? active;
  const score = current?.score;
  const [decision, setDecision] = useState<Decision>(score?.decision ?? "REGULAR");
  const [ending, setEnding] = useState<Ending>(score?.ending ?? "REGULATION");
  const [home, setHome] = useState(score ? String(score.homeScore) : "");
  const [away, setAway] = useState(score ? String(score.awayScore) : "");
  const [winner, setWinner] = useState(score?.shootoutWinnerHome == null ? "" : String(score.shootoutWinnerHome));
  const [hasParts, setHasParts] = useState(Boolean(format?.periodsRequired || current?.parts.length));
  const [parts, setParts] = useState(() => fieldsOf(current?.parts ?? []));
  const [nextPartId, setNextPartId] = useState(parts.length);
  const [reason, setReason] = useState(draft?.correctionReason ?? "");
  const [statistics, setStatistics] = useState(current?.statistics ?? []);

  if (!format || matchVersion === null) return null;
  const phases: Ending[] = ["REGULATION"];
  if (format.allowOvertime) phases.push("OVERTIME");
  if (format.allowShootout) phases.push("SHOOTOUT");
  const needsReason = history.requiresCorrectionReason || decision !== "REGULAR";

  const itemChange = (id: number, change: Partial<FormPart>) =>
    setParts((rows) => rows.map((item) => item.id === id ? { ...item, ...change } : item));
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result: ResultInput = { decision, ending: null, homeScore: null, awayScore: null, shootoutWinnerHome: null, parts: [] };
    if (decision === "REGULAR" && hasParts) {
      result.parts = parts.map((part) => ({ phase: part.phase, homeScore: Number(part.homeScore), awayScore: Number(part.awayScore) }));
      result.ending = result.parts.at(-1)?.phase ?? "REGULATION";
    } else if (decision === "REGULAR") {
      result.ending = ending;
      result.homeScore = Number(home);
      result.awayScore = Number(away);
      result.shootoutWinnerHome = ending === "SHOOTOUT" ? winner === "true" : null;
    }
    void run(() => saveMatchResult(eventId, {
      matchVersion, supersedesRevisionId: latestFinalRevisionId, correctionReason: reason.trim() || null, result,
      ...(history.statisticOptions ? { statistics: decision === "REGULAR" ? statistics.map((row) => row.value) : [] } : {}),
    }), "Návrh výsledku uložen.");
  };

  return <form onSubmit={submit} className="club-form">
    <label className="field">Rozhodnutí
      <select value={decision} onChange={(event) => setDecision(event.target.value as Decision)}>
        {Object.entries(decisions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
    {decision === "REGULAR" && <>
      {!format.periodsRequired && <label><input type="checkbox" checked={hasParts} onChange={(event) => setHasParts(event.target.checked)} /> Zadat skóre po částech</label>}
      {hasParts ? <>
        <p>{format.scoreMode === "WON_PARTS" ? "Výsledek se počítá z vyhraných částí." : "Konečné skóre se vypočítá z částí."}{format.regulationPeriodCount !== null && ` Počet základních částí: ${format.regulationPeriodCount}.`}</p>
        {parts.map((part, index) => <fieldset className="detail-card" key={part.id}>
          <legend>{format.periodLabel} {index + 1}</legend>
          <label className="field">Fáze
            <select value={part.phase} onChange={(event) => itemChange(part.id, { phase: event.target.value as Ending })}>
              {phases.map((phase) => <option key={phase} value={phase}>{endings[phase]}</option>)}
            </select>
          </label>
          <label className="field">Skóre domácích<input required type="number" min="0" max="2147483647" value={part.homeScore} onChange={(event) => itemChange(part.id, { homeScore: event.target.value })} /></label>
          <label className="field">Skóre hostů<input required type="number" min="0" max="2147483647" value={part.awayScore} onChange={(event) => itemChange(part.id, { awayScore: event.target.value })} /></label>
          <button type="button" className="text-button" onClick={() => setParts((rows) => rows.filter((row) => row.id !== part.id))}>Odebrat část {index + 1}</button>
        </fieldset>)}
        <button type="button" className="button button-secondary" disabled={busy} onClick={() => {
          setParts([...parts, { id: nextPartId, phase: parts.at(-1)?.phase ?? "REGULATION", homeScore: "", awayScore: "" }]);
          setNextPartId(nextPartId + 1);
        }}>Přidat část</button>
      </> : <>
        <label className="field">Ukončení
          <select value={ending} onChange={(event) => setEnding(event.target.value as Ending)}>
            {phases.map((phase) => <option key={phase} value={phase}>{endings[phase]}</option>)}
          </select>
        </label>
        <label className="field">Konečné skóre domácích<input required type="number" min="0" max="2147483647" value={home} onChange={(event) => setHome(event.target.value)} /></label>
        <label className="field">Konečné skóre hostů<input required type="number" min="0" max="2147483647" value={away} onChange={(event) => setAway(event.target.value)} /></label>
        {ending === "SHOOTOUT" && <label className="field">Vítěz nájezdů
          <select required value={winner} onChange={(event) => setWinner(event.target.value)}>
            <option value="">Vyberte tým</option>
            <option value="true">{match.homeTeamName}</option>
            <option value="false">{match.awayTeamName}</option>
          </select>
        </label>}
      </>}
    </>}
    {decision === "REGULAR" && history.statisticOptions && <MatchStatisticsFields options={history.statisticOptions} values={statistics} change={setStatistics} />}
    <label className="field">Důvod {needsReason ? "(povinný)" : "(nepovinný)"}
      <textarea required={needsReason} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
    </label>
    <button type="submit" className="button" disabled={busy || decision === "REGULAR" && hasParts && parts.length === 0}>Uložit návrh</button>
  </form>;
}

function ResultPanel({ id, history, match, page, changePage, refresh, onChange, refreshing, participants, teamCoach }: {
  id: string; history: ResultHistory; match: MatchDetails; page: number; changePage: (page: number) => void;
  refresh: () => void; onChange: (message: string) => void;
  refreshing: boolean;
  participants: ResultParticipant[];
  teamCoach: boolean;
}) {
  const { active, draft, matchVersion, latestFinalRevisionId } = history;
  const [saving, setSaving] = useState(false);
  const busy = saving || refreshing;
  const [error, setError] = useState("");
  const { confirm, dialog } = useConfirmation();
  const [annulReason, setAnnulReason] = useState("");
  const issues = history.attendanceIssues ?? noIssues;
  const names = new Map(participants.map(({ playerId, name }) => [playerId, name]));
  const run: Run = async (action, message) => {
    setSaving(true);
    setError("");
    try {
      await action();
      refresh();
      onChange(message);
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === "RESULT_ATTENDANCE_INCOMPLETE") {
        setError(failure.message);
        refresh();
      } else {
        setError(failure instanceof ApiError
          ? failure.body?.fieldErrors?.[0]?.message ?? failure.body?.message ?? "Výsledek se nepodařilo uložit."
          : "Výsledek se nepodařilo uložit.");
      }
    } finally {
      setSaving(false);
    }
  };

  return <>
    {dialog}
    {active ? <RevisionScore revision={active} match={match} /> : <p>Zápas nemá aktivní potvrzený výsledek.</p>}
    {teamCoach && !history.canEdit && !active && <p className="event-guidance">
      Docházku můžete zapsat za svůj tým. Výsledek potvrzuje správce nebo trenér, který má oprávnění ke všem klubovým týmům zápasu.
    </p>}
    {error && <ErrorNotice message={error} action={<button type="button" className="text-button" onClick={() => {
      setError("");
      refresh();
    }}>Obnovit údaje</button>} />}
    {history.canEdit && <details className="event-expand" open={!active || !!draft}>
      <summary>{draft ? "Upravit návrh výsledku" : active ? "Připravit opravu výsledku" : "Zadat výsledek"}</summary>
      <DraftForm key={matchVersion} history={history} match={match} busy={busy} run={run} eventId={id} />
    </details>}
    {draft && <>
      <h3>Uložený návrh</h3>
      <RevisionScore revision={draft} match={match} />
      {issues.length > 0 && <section className="event-guidance" aria-labelledby="attendance-check-title">
        <h4 id="attendance-check-title">Před potvrzením doplňte údaje účastníků</h4>
        <ul>{issues.map((issue) => <li key={issue.playerId}>
          <strong>{names.get(issue.playerId) ?? "Účastník zápasu"}</strong> · {attendanceIssueText(issue)}
        </li>)}</ul>
        <a href="#ucastnici" className="text-button">Přejít k účastníkům</a>
      </section>}
      {history.canEdit && matchVersion !== null && <div className="event-actions">
        <button type="button" className="button" disabled={busy || issues.length > 0} onClick={() =>
          void run(() => confirmMatchResult(id, draft.id, matchVersion), "Výsledek potvrzen.")}>Potvrdit výsledek</button>
        <button type="button" className="button button-secondary" disabled={busy} onClick={() => {
          confirm({
            title: "Zahodit návrh výsledku?", description: "Rozepsané skóre a statistiky návrhu se ztratí.",
            accept: "Zahodit návrh", cancel: "Ponechat návrh",
            action: () => void run(() => discardMatchDraft(id, draft.id, matchVersion), "Návrh zahozen."),
          });
        }}>Zahodit návrh</button>
      </div>}
    </>}
    {history.canAnnul && matchVersion !== null && latestFinalRevisionId !== null && <details className="event-expand">
      <summary>Anulovat výsledek</summary>
      <form onSubmit={(event) => {
        event.preventDefault();
        confirm({
          title: "Anulovat aktivní výsledek?", description: "Výsledek se přestane započítávat do statistik a pořadí. Původní revize zůstane v historii.",
          accept: "Anulovat výsledek", cancel: "Ponechat výsledek",
          action: () => void run(async () => {
            const result = await annulMatchResult(id, { matchVersion, supersedesRevisionId: latestFinalRevisionId, correctionReason: annulReason.trim() });
            setAnnulReason("");
            return result;
          }, "Výsledek anulován."),
        });
      }}>
        <label className="field">Důvod anulování<textarea required maxLength={500} value={annulReason} onChange={(event) => setAnnulReason(event.target.value)} /></label>
        <button type="submit" className="button button-secondary" disabled={busy}>Potvrdit anulování</button>
      </form>
    </details>}
    {history.history.items.length > 0 && <details className="event-expand" open={page > 0}>
      <summary>Historie výsledku</summary>
      {history.history.items.map((revision) => <article key={revision.id}>
        <h3>Revize {revision.revision} · {revision.status === "ANNULLED" ? "Anulování" : revision.id === active?.id ? "Aktivní" : "Potvrzená"}</h3>
        {revision.finalizedAt && <p>{displayDateTime(revision.finalizedAt)}</p>}
        <RevisionScore revision={revision} match={match} />
        {revision.correctionReason && <p>Důvod: {revision.correctionReason}</p>}
      </article>)}
      <Pagination page={page} result={history.history} changePage={changePage} />
    </details>}
  </>;
}

export function MatchResults({ id, match, participationVersion, onChange, participants, teamCoach, onAttendanceIssues }: {
  id: string; match: MatchDetails; participationVersion: string; onChange: (message: string) => void;
  participants: ResultParticipant[]; teamCoach: boolean; onAttendanceIssues: (issues: AttendanceIssue[]) => void;
}) {
  const [page, setPage] = useState(0);
  const load = useCallback(() => getMatchResults(id, page), [id, page]);
  const state = useResource(load, id, true);
  const previousParticipationVersion = useRef(participationVersion);
  const reload = state.reload;
  useEffect(() => {
    if (previousParticipationVersion.current === participationVersion) return;
    previousParticipationVersion.current = participationVersion;
    reload();
  }, [participationVersion, reload]);
  const issues = state.resource.state === "ready" ? state.resource.data.attendanceIssues ?? noIssues : noIssues;
  useEffect(() => onAttendanceIssues(issues), [issues, onAttendanceIssues]);
  return <section id="vysledek" className="detail-card match-results" aria-labelledby="match-result-title">
    <h2 id="match-result-title">Výsledek zápasu</h2>
    <ResourceView {...state}>{(history) =>
      <ResultPanel key={id} id={id} history={history} match={match} page={page}
        refreshing={state.resource.state === "ready" && state.resource.refreshing === true}
        changePage={setPage} refresh={reload} onChange={onChange} participants={participants} teamCoach={teamCoach} />}
    </ResourceView>
  </section>;
}
