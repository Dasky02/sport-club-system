"use client";

import { useConfirmation } from "../ConfirmDialog";

import Link from "next/link";
import { ErrorNotice, useSaveNotice } from "../SaveNotice";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { cancelEvent, discardEventDraft, eventAction, getEvent, getParticipantSideChoices, publishMatch, type ClubEvent, type EventDetails, type EventTeam, type Participant } from "@/api/events";
import { useAuth } from "@/context/AuthContext";
import type { AttendanceIssue } from "@/api/matchResults";
import { ReasonField } from "@/components/club/Fields";
import { ResourceView, useResource } from "@/components/club/Resource";
import { RecordDrawer } from "@/components/club/RecordDrawer";
import { ClubIcon } from "../ClubIcon";
import { clubDateKey, displayDateTime, displayTime } from "./clubTime";
import { DraftMatchForm, EventForm, eventError } from "./EventForm";
import { availabilityLabels, nominationLabels, statusLabels, typeLabels } from "./labels";
import { MatchResults } from "./MatchResults";
import { NominationEditor } from "./NominationEditor";
import { EventSheet } from "./EventSheet";
import { AvailabilityChart, TrainingAttendance } from "./TrainingAttendance";
import { useInboxRefresh } from "../useInboxRefresh";
import { AvailabilityForm, ParticipantsTable, type Run } from "./EventParticipants";

function PublishMatchForm({ event, teams, busy, run }: { event: ClubEvent; teams: EventTeam[]; busy: boolean; run: Run }) {
  const load = useCallback(() => getParticipantSideChoices(event.id), [event.id]);
  const state = useResource(load, event.version);
  return <ResourceView {...state}>{(choices) => <form className="club-form" onSubmit={(submission) => {
    submission.preventDefault();
    const form = new FormData(submission.currentTarget);
    const sides = choices.map(({ playerId }) => ({ playerId, teamSeasonId: String(form.get(playerId)) }));
    void run(() => publishMatch(event.id, event.version, sides), "Akce zveřejněna.");
  }}>
    <fieldset className="event-fieldset" disabled={busy}>
      {choices.map((choice) => <label className="field" key={choice.playerId}>
        Tým pro {choice.name}
        <select name={choice.playerId} required defaultValue="">
          <option value="">Vyberte tým</option>
          {choice.teamSeasonIds.map((id) => <option key={id} value={id}>{teams.find((team) => team.id === id)?.name}</option>)}
        </select>
      </label>)}
      <button className="button" type="submit">Zveřejnit akci</button>
    </fieldset>
  </form>}</ResourceView>;
}

function EventContent({ details, reload, admin, refreshing, background, refreshInBackground, onAttendanceSaved, calendarHref }: {
  details: EventDetails; reload: (message?: string) => void; admin: boolean; refreshing: boolean; background: boolean;
  refreshInBackground: () => void;
  onAttendanceSaved: (participant: Participant) => void;
  calendarHref: string;
}) {
  const router = useRouter();
  const { context } = useAuth();
  const { event, teams, match, participants } = details;
  const { schedule } = event;
  const [saving, setSaving] = useState(false);
  const busy = saving || (refreshing && !background);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now);
  const { confirm, dialog } = useConfirmation();
  const [cancellingLate, setCancellingLate] = useState(false);
  const [editing, setEditing] = useState(false);
  const [attendanceIssues, setAttendanceIssues] = useState<AttendanceIssue[]>([]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const started = now >= Date.parse(schedule.startsAt);
  const ended = now >= Date.parse(schedule.endsAt);
  const published = event.status === "PUBLISHED";
  const draft = event.status === "DRAFT";
  const managedParticipants = event.canManage ? participants : participants.filter((p) => p.canManage);
  const myReplies = published && now <= Date.parse(schedule.availabilityDeadline ?? schedule.startsAt)
    ? participants.filter(p => p.canAnswer && !p.withdrawn).sort((a, b) =>
      Number(b.playerId === context?.ownPlayerId) - Number(a.playerId === context?.ownPlayerId))
    : [];
  const printable = (published || event.status === "COMPLETED") && (event.type === "TRAINING" ||
    (event.type === "MATCH" && now > Date.parse(schedule.availabilityDeadline ?? schedule.startsAt)));
  const canManageAttendance = event.canManage || managedParticipants.length > 0;
  useInboxRefresh(() => {
    if (!saving && !editing && !refreshing && (published || (admin && event.status === "COMPLETED"))) {
      refreshInBackground();
    }
  });
  const canEdit = event.canManage && (draft || (published && !started));
  const pendingNomination = participants.some((p) => !p.withdrawn && p.nomination !== p.publishedNomination);
  const participationVersion = match ? participants.map(({ playerId, version }) => `${playerId}:${version}`).join(",") : "";
  const teamCoach = !admin && !event.canManage && (managedParticipants.length > 0
    || !!context?.teamContexts.some(({ coach, teamSeasonId }) => coach && teams.some(({ id }) => id === teamSeasonId)));
  const run: Run = async (operation, text) => {
    setSaving(true); setError("");
    try { await operation(); reload(text); }
    catch (failure) { setError(eventError(failure)); }
    finally { setSaving(false); }
  };
  const discard = async () => {
    setSaving(true); setError("");
    try { await discardEventDraft(event.id, event.version); router.push(calendarHref); }
    catch (failure) { setError(eventError(failure)); setSaving(false); }
  };
  const action = (name: Parameters<typeof eventAction>[1], text: string) => void run(() => eventAction(event.id, name, event.version), text);
  const closeEditor = () => setEditing(false);
  const saveEditor = () => { closeEditor(); reload("Údaje akce uloženy."); };
  return <>
    {dialog}
    <header className="event-heading event-detail-heading">
      <div>
        <p className="event-state">{typeLabels[event.type]} · {statusLabels[event.status]}</p>
        <h1>{schedule.title}</h1>
      </div>
      <div className="actions">
        {printable && <EventSheet details={details} participants={managedParticipants} />}
        {canEdit && <button className="button button-secondary" type="button" disabled={busy} onClick={() => setEditing(true)}>Upravit údaje akce</button>}
      </div>
    </header>
    <div className="event-summary">
      {match && <p className="event-match"><strong>{match.homeTeamName} – {match.awayTeamName}</strong><br />
        {match.competitionSeasonId ? <Link href={`/competitions/${match.competitionSeasonId}`}>{match.competitionName}</Link> : "Přátelský zápas"} · {match.formatName}</p>}
      <dl className="event-meta">
        <div><dt>Termín</dt><dd><time dateTime={schedule.startsAt}>{displayDateTime(schedule.startsAt)}</time>
          {" – "}<time dateTime={schedule.endsAt}>{clubDateKey(schedule.startsAt) === clubDateKey(schedule.endsAt)
            ? displayTime(schedule.endsAt) : displayDateTime(schedule.endsAt)}</time></dd></div>
        {schedule.location && <div><dt>Místo</dt><dd>{schedule.location}</dd></div>}
        {!!teams.length && <div><dt>Klubové týmy</dt><dd>{teams.map((team) => team.name).join(", ")}</dd></div>}
        <div><dt>Uzávěrka dostupnosti</dt><dd>{schedule.availabilityDeadline
          ? displayDateTime(schedule.availabilityDeadline) : "Do začátku akce"}</dd></div>
        {event.type === "MATCH" && event.nominationPublishedAt && <div><dt>Poslední zveřejnění nominace</dt><dd>{displayDateTime(event.nominationPublishedAt)}</dd></div>}
      </dl>
      {schedule.description && <p className="event-description">{schedule.description}</p>}
      {event.canManage && <div className="event-actions">
        {draft && !started && (event.type === "MATCH" && teams.length > 1
          ? <PublishMatchForm event={event} teams={teams} busy={busy} run={run} />
          : <button className="button" type="button" disabled={busy} onClick={() => action("publish", "Akce zveřejněna.")}>Zveřejnit akci</button>)}
        {draft && <button className="button button-secondary" type="button" disabled={busy} onClick={() => confirm({
          title: "Zahodit koncept akce?", description: schedule.title + " · Koncept už nepůjde obnovit.",
          accept: "Zahodit koncept", cancel: "Ponechat koncept", action: discard,
        })}>Zahodit koncept</button>}
        {published && !started && <button className="button button-secondary" type="button" disabled={busy} onClick={() => {
          confirm({
            title: "Zrušit akci „" + schedule.title + "“?",
            description: displayDateTime(schedule.startsAt) + " · Účastníci dostanou oznámení o zrušení.",
            accept: "Zrušit a upozornit", cancel: "Ponechat akci",
            action: () => void run(() => cancelEvent(event.id, event.version), "Akce zrušena."),
          });
        }}>Zrušit akci</button>}
        {published && started && !match?.hasConfirmedResult && <button className="button button-secondary" type="button"
          disabled={busy} aria-expanded={cancellingLate} onClick={() => setCancellingLate((shown) => !shown)}>
          Označit za neodehranou
        </button>}
        {published && ended && (!match || match.hasConfirmedResult) && <button className="button" type="button" disabled={busy} onClick={() => action("complete", "Akce označena jako dokončená.")}>Označit jako dokončenou</button>}
        {published && ended && match && !match.hasConfirmedResult && <a className="back-link" href="#vysledek">Před dokončením potvrďte výsledek</a>}
      </div>}
    </div>
    {myReplies.length > 0 && <section className="reply-first" aria-label="Vaše dostupnost">
      <header><h2>{event.type === "TRAINING" ? "Přijdete na trénink?" : event.type === "MATCH" ? "Přijdete na zápas?" : "Přijdete na klubovou akci?"}</h2>
        <span>Odpověď můžete změnit do {displayDateTime(schedule.availabilityDeadline ?? schedule.startsAt)}</span>
      </header>
      {myReplies.map(p => <div key={p.playerId + ":" + p.version}>
        <strong>{p.name}</strong> <span className="reply-state" data-answer={p.availability}>
          {p.availability ? availabilityLabels[p.availability] : "Bez odpovědi"}</span>
        <AvailabilityForm event={event} p={p} correction={false} busy={busy} run={run} />
      </div>)}
    </section>}
    {published && started && event.canManage && cancellingLate && <form className="detail-card club-form" onSubmit={(submission) => {
      submission.preventDefault();
      const reason = String(new FormData(submission.currentTarget).get("reason") ?? "").trim();
      void run(async () => { await cancelEvent(event.id, event.version, reason); setCancellingLate(false); }, "Akce byla zrušena a účastníci dostali oznámení.");
    }}>
      <p>Označte akci za neodehranou pouze tehdy, když se skutečně nekonala.</p>
      <ReasonField label="Důvod zrušení akce" disabled={busy} />
      <button className="button" disabled={busy}>Potvrdit zrušení akce</button>
    </form>}
    {canEdit && <RecordDrawer title="Upravit údaje akce" open={editing} onClose={closeEditor}>
      {editing && (draft && match
        ? <DraftMatchForm key={event.version} event={event} match={match} onSaved={saveEditor} onCancel={closeEditor} />
        : <EventForm key={event.version} event={event} onSaved={saveEditor} onCancel={closeEditor} />)}
    </RecordDrawer>}
    {error && <ErrorNotice message={error} action={<button className="text-button" type="button" onClick={() => reload()}>Obnovit údaje</button>} />}
    {match && ended && (published || event.status === "COMPLETED") && <MatchResults id={event.id} match={match}
      participationVersion={participationVersion} onChange={reload} participants={participants} teamCoach={teamCoach}
      onAttendanceIssues={setAttendanceIssues} />}
    {(published || event.status === "COMPLETED") && managedParticipants.some(p => !p.withdrawn) &&
      <section className="detail-card" aria-labelledby="team-attendance-title">
        <h2 id="team-attendance-title">{event.type === "TRAINING" ? (started ? "Docházka na trénink" : "Účast na tréninku")
          : event.type === "MATCH" ? "Účast na zápase" : "Účast na klubové akci"}</h2>
        {!event.canManage && <p className="subtle">Souhrn zahrnuje jen hráče vašich týmů.</p>}
        {started && <><TrainingAttendance participants={managedParticipants} /><h3>Odpovědi před akcí</h3></>}
        <AvailabilityChart participants={managedParticipants} />
        {!started && <p className="subtle">{event.type === "TRAINING"
          ? `Počítá se se všemi hráči na soupisce (${managedParticipants.filter(p => !p.withdrawn).length}). `
          : event.type === "MATCH" ? "Odpověď hráče nenahrazuje nominaci. " : ""}
          Skutečnou docházku zapíšete po začátku akce.</p>}
      </section>}
    {!draft && <div className="event-participants" id="ucastnici" tabIndex={-1}>
      {event.type === "MATCH" && event.canManage && published && !started && <div className="actions">
        <NominationEditor event={event} participants={participants} reload={reload} busy={busy} />
        {pendingNomination && <button type="button" className="button" disabled={busy} onClick={() => confirm({
          title: "Zveřejnit nominaci?",
          description: participants.filter((p) => !p.withdrawn && p.nomination !== p.publishedNomination)
            .map((p) => p.name + " · " + (p.nomination ? nominationLabels[p.nomination] : "Bez nominace")).join(", "),
          accept: "Zveřejnit změny", cancel: "Ponechat návrh",
          action: () => action("nomination/publish", "Nominace zveřejněna."),
        })}>Zveřejnit nominaci</button>}
      </div>}
      {!!details.lineup?.length && <section className="detail-card">
        <h2>{event.type === "MATCH" ? "Dostupnost a zveřejněná nominace týmu" : "Účastníci týmu"}</h2>
        <table className="team-sheet"><thead><tr><th>Hráč</th><th>Odpověď</th>{event.type === "MATCH" && <th>Nominace</th>}</tr></thead>
          <tbody>{details.lineup.map((p, index) => <tr key={index}><td>{p.name}</td>
            <td><span className="reply-state" data-answer={p.availability}>
              {p.availability ? availabilityLabels[p.availability] : "Bez odpovědi"}</span></td>
            {event.type === "MATCH" && <td>{p.nomination ? nominationLabels[p.nomination] : "Bez zveřejněné nominace"}</td>}
          </tr>)}</tbody>
        </table>
      </section>}
      {(canManageAttendance || !myReplies.length || participants.some(p => p.withdrawn)) && <ParticipantsTable hasConfirmedResult={match?.hasConfirmedResult ?? false} event={event} participants={participants}
        teams={teams} admin={admin} now={now} busy={busy} run={run} reload={refreshInBackground} onAttendanceSaved={onAttendanceSaved}
        issues={attendanceIssues} />}
    </div>}
  </>;
}

export function EventDetail({ id, returnQuery = "" }: { id: string; returnQuery?: string }) {
  const { user } = useAuth();
  const notify = useSaveNotice();
  const load = useCallback(() => getEvent(id), [id]);
  const state = useResource(load, user?.id, true);
  const calendarHref = `/calendar${returnQuery}`;
  return <section className="club-page event-page">
    <Link className="back-link event-back" href={calendarHref}><ClubIcon name="back" /> Kalendář</Link>
    <ResourceView {...state}>{(details) => <EventContent details={details} calendarHref={calendarHref}
      refreshing={state.resource.state === "ready" && state.resource.refreshing === true}
      background={state.resource.state === "ready" && state.resource.background === true}
      refreshInBackground={state.refreshInBackground}
      onAttendanceSaved={(saved) => state.update((current) => ({
        ...current, participants: current.participants.map((p) => p.playerId === saved.playerId ? saved : p),
      }))}
      reload={(message) => { if (message) notify(message); state.reload(); }} admin={user?.role === "ADMIN"} />}</ResourceView>
  </section>;
}
