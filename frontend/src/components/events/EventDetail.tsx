"use client";

import Link from "next/link";
import { ErrorNotice, useSaveNotice } from "../SaveNotice";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  addEventParticipant, cancelEvent, changeParticipation, discardEventDraft, eventAction, getEligibleEventParticipants, getEvent, getParticipantSideChoices,
  publishMatch, saveAttendance, saveAvailability, saveNomination,
  type Attendance, type Availability, type ClubEvent, type EventDetails, type EventTeam, type Nomination, type Participant,
} from "@/api/events";
import { useAuth } from "@/context/AuthContext";
import { ReasonField } from "@/components/club/Fields";
import { ResourceView, useResource } from "@/components/club/Resource";
import { DataTable, type TableColumn } from "@/components/club/DataTable";
import { displayDateTime } from "./clubTime";
import { DraftMatchForm, EventForm, eventError } from "./EventForm";
import { attendanceLabels, availabilityLabels, nominationLabels, statusLabels, typeLabels } from "./labels";
import { MatchResults } from "./MatchResults";
import { TrainingAttendance } from "./TrainingAttendance";

type Run = (operation: () => Promise<unknown>, message: string) => Promise<void>;
const notRecorded = "Bez záznamu";

function Values<T extends string>({ labels, value, change }: { labels: Record<T, string>; value: T | ""; change: (next: T | "") => void }) {
  return <select required value={value} onChange={(e) => change(e.target.value as T | "")}>
    <option value="">Vyberte odpověď</option>
    {(Object.keys(labels) as T[]).map((key) => <option key={key} value={key}>{labels[key]}</option>)}
  </select>;
}

function ParticipationForm({ children, submit, busy, text }: { children: ReactNode; submit: (data: FormData) => void; busy: boolean; text: string }) {
  const handle = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    submit(new FormData(e.currentTarget));
  };
  return <form className="event-part-form" onSubmit={handle}>
    <fieldset disabled={busy} className="event-fieldset">
      {children}
      <button type="submit" className="button button-secondary button-small">{text}</button>
    </fieldset>
  </form>;
}

function AvailabilityForm({ event, p, correction, busy, run }: { event: ClubEvent; p: Participant; correction: boolean; busy: boolean; run: Run }) {
  const [selection, choose] = useState<Availability | "">(p.availability ?? "");
  return <ParticipationForm busy={busy} text={correction ? "Opravit dostupnost" : "Uložit dostupnost"} submit={(data) => {
    if (selection) void run(() => saveAvailability(event.id, p.playerId, {
      version: p.version, availability: selection, availabilityComment: String(data.get("comment") ?? ""), reason: String(data.get("reason") ?? "") || undefined,
    }), "Dostupnost uložena.");
  }}>
    <label className="field">Odpověď<Values labels={availabilityLabels} value={selection} change={choose} /></label>
    <label className="field">Poznámka k dostupnosti<input name="comment" maxLength={500} defaultValue={p.availabilityComment ?? ""} /></label>
    {correction && <label className="field">Důvod opravy<input name="reason" maxLength={500} required /></label>}
  </ParticipationForm>;
}

function NominationForm({ event, p, busy, run }: { event: ClubEvent; p: Participant; busy: boolean; run: Run }) {
  const [selection, choose] = useState<Nomination | "">(p.nomination ?? "");
  return <ParticipationForm busy={busy} text="Uložit návrh nominace" submit={() => {
    if (selection) void run(() => saveNomination(event.id, event.version, [{ playerId: p.playerId, version: p.version, nomination: selection }]), "Návrh nominace uložen.");
  }}>
    <label className="field">Návrh nominace<Values labels={nominationLabels} value={selection} change={choose} /></label>
  </ParticipationForm>;
}

function AttendanceForm({ event, p, busy, run }: { event: ClubEvent; p: Participant; busy: boolean; run: Run }) {
  const [selection, choose] = useState<Attendance | "">(p.attendance ?? "");
  const [played, setPlayed] = useState(p.played === null ? "" : String(p.played));
  return <ParticipationForm busy={busy} text={event.status === "COMPLETED" ? "Opravit docházku" : "Uložit docházku"} submit={(data) => {
    if (selection) void run(() => saveAttendance(event.id, p.playerId, {
      version: p.version, attendance: selection, attendanceComment: String(data.get("comment") ?? ""),
      played: played === "" ? null : played === "true", reason: String(data.get("reason") ?? "") || undefined,
    }), "Docházka uložena.");
  }}>
    <label className="field">Stav docházky<Values labels={attendanceLabels} value={selection} change={(value) => {
      choose(value); if (played === "true" && value !== "PRESENT" && value !== "LATE") setPlayed("");
    }} /></label>
    {event.type === "MATCH" && <label className="field">Nastoupil(a)<select value={played} onChange={(e) => setPlayed(e.target.value)}>
      <option value="">Bez záznamu</option><option value="true" disabled={selection !== "PRESENT" && selection !== "LATE"}>Ano</option><option value="false">Ne</option>
    </select></label>}
    <label className="field">Poznámka k docházce<input name="comment" maxLength={500} defaultValue={p.attendanceComment ?? ""} /></label>
    {event.status === "COMPLETED" && <label className="field">Důvod opravy<input name="reason" maxLength={500} required /></label>}
  </ParticipationForm>;
}

function AddParticipantForm({ event, teams, admin, busy, run, close }: { event: ClubEvent; teams: EventTeam[]; admin: boolean; busy: boolean; run: Run; close: () => void }) {
  const [team, setTeam] = useState(teams[0].id);
  const [player, setPlayer] = useState("");
  const load = useCallback(() => getEligibleEventParticipants(event.id, team), [event.id, team]);
  const eligible = useResource(load, event.version);
  return <section className="club-form" aria-label="Přidat účastníka">
    <label className="field">Tým<select value={team} onChange={(e) => { setTeam(e.target.value); setPlayer(""); }}>
      {teams.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>
    <ResourceView {...eligible}>{(players) => players.length
      ? <ParticipationForm busy={busy} text="Přidat hráče" submit={() => {
        if (player) void run(() => addEventParticipant(event.id, { version: event.version, playerId: player, teamSeasonId: team }), "Hráč přidán k akci.");
      }}><label className="field">Hráč<select required value={player} onChange={(e) => setPlayer(e.target.value)}>
        <option value="">Vyberte hráče</option>{players.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label></ParticipationForm>
      : <div className="event-prerequisite">
        <p>V tomto týmu nejsou další hráči s platným členstvím v den akce.</p>
        {admin && <Link href={`/admin/teams/${team}#pridat-hrace`}>Zkontrolovat členství hráčů</Link>}
      </div>}
    </ResourceView>
    <button className="text-button" type="button" disabled={busy} onClick={close}>Zrušit</button>
  </section>;
}

function participationActions(event: ClubEvent, p: Participant, admin: boolean, now: number) {
  const published = event.status === "PUBLISHED";
  const started = now >= Date.parse(event.schedule.startsAt);
  const deadline = Date.parse(event.schedule.availabilityDeadline ?? event.schedule.startsAt);
  const canAnswer = published && p.canAnswer && now <= deadline;
  const correction = !canAnswer && admin && (published || event.status === "COMPLETED");
  return {
    correction,
    availability: !p.withdrawn && (canAnswer || correction),
    nominate: !p.withdrawn && event.canManage && published && !started,
    attendance: !p.withdrawn && p.canManage && started && (published || (admin && event.status === "COMPLETED")),
    change: p.canManage && published && !started && (p.withdrawn ? admin : p.attendance === null),
  };
}

function ParticipantEditor({ event, p, admin, now, busy, run, close }: {
  event: ClubEvent; p: Participant; admin: boolean; now: number; busy: boolean; run: Run; close: () => void;
}) {
  const actions = participationActions(event, p, admin, now);
  return <>
    <div className="event-part-columns">
      {actions.availability && <section aria-label={`Dostupnost hráče ${p.name}`}>
        <h3>Dostupnost</h3><AvailabilityForm event={event} p={p} correction={actions.correction} busy={busy} run={run} />
      </section>}
      {actions.nominate && <section aria-label={`Nominace hráče ${p.name}`}>
        <h3>Nominace</h3><NominationForm event={event} p={p} busy={busy} run={run} />
      </section>}
      {actions.attendance && <section aria-label={`Docházka hráče ${p.name}`}>
        <h3>Docházka</h3><AttendanceForm event={event} p={p} busy={busy} run={run} />
      </section>}
      {actions.change && <details className="event-expand">
        <summary>{p.withdrawn ? "Obnovit účast" : "Vyřadit z akce"}</summary>
        <ParticipationForm busy={busy} text={p.withdrawn ? "Obnovit účast" : "Vyřadit z akce"} submit={(data) => {
          void run(() => changeParticipation(event.id, p.playerId, p.withdrawn ? "restore" : "withdraw", p.version, String(data.get("reason"))), "Účast upravena.");
        }}><label className="field">Důvod změny<input name="reason" maxLength={500} required /></label></ParticipationForm>
      </details>}
    </div>
    <button className="text-button" type="button" disabled={busy} onClick={close}>Zavřít úpravu účasti</button>
  </>;
}

type ParticipantRow = Participant & { id: string; team: string; actions: ReturnType<typeof participationActions> };

function ParticipantsTable({ event, participants, teams, admin, now, busy, run, hasConfirmedResult }: {
  event: ClubEvent; participants: Participant[]; teams: EventTeam[]; admin: boolean; now: number; busy: boolean; run: Run; hasConfirmedResult: boolean;
}) {
  const canAdd = event.canManage && event.status === "PUBLISHED" && teams.length > 0
    && (now < Date.parse(event.schedule.startsAt) || (event.type === "MATCH" && !hasConfirmedResult));
  const rows = participants.map((p): ParticipantRow => {
    return { ...p, id: p.playerId, team: teams.find((team) => team.id === p.teamSeasonId)?.name ?? "", actions: participationActions(event, p, admin, now) };
  });
  const columns: TableColumn<ParticipantRow>[] = [
    { id: "player", label: "Hráč", value: (p) => `${p.name} ${p.team}`, sortValue: (p) => p.name,
      cell: (p) => <>{p.name}{p.team && <span className="cell-meta">{p.team}</span>}
      {p.withdrawn && <span className="pill pill-inactive">Vyřazen z akce</span>}</> },
    { id: "availability", label: "Dostupnost", value: (p) => p.availability ? availabilityLabels[p.availability] : notRecorded,
      cell: (p) => <>{p.availability ? availabilityLabels[p.availability] : notRecorded}
      {p.availabilityComment && <span className="cell-meta">{p.availabilityComment}</span>}</> },
  ];
  if (event.type === "MATCH" || participants.some((p) => p.publishedNomination !== null || p.nomination !== null)) {
    columns.push({ id: "nomination", label: "Nominace", value: (p) => p.publishedNomination ? nominationLabels[p.publishedNomination] : "Bez zveřejněné nominace" });
  }
  columns.push({ id: "attendance", label: "Docházka", value: (p) => p.attendance ? attendanceLabels[p.attendance] : notRecorded,
    cell: (p) => <>{p.attendance ? attendanceLabels[p.attendance] : notRecorded}
    {p.played !== null && <span className="cell-meta">{p.played ? "Nastoupil(a)" : "Nenastoupil(a)"}</span>}
    {p.attendanceComment && <span className="cell-meta">{p.attendanceComment}</span>}</> });
  return <DataTable title="Účastníci" rows={rows} columns={columns} empty="Žádné dostupné záznamy účastníků."
    create={canAdd ? { id: "pridat-ucastnika", label: "Přidat účastníka", disabled: busy } : undefined}
    detail={{ canOpen: (p, field) => {
      const { availability, nominate, attendance, change } = p.actions;
      if (busy) return false;
      if (field === "availability") return availability;
      if (field === "nomination") return nominate;
      if (field === "attendance") return attendance;
      return field === "player" && (availability || nominate || attendance || change);
    }, render: (p, close) => {
      const saveAndClose: Run = (operation, message) => run(async () => { await operation(); close(); }, message);
      return p ? <ParticipantEditor key={p.version} event={event} p={p} admin={admin} now={now} busy={busy} run={saveAndClose} close={close} />
        : canAdd && <AddParticipantForm event={event} teams={teams} admin={admin} busy={busy} run={saveAndClose} close={close} />;
    } }}
  />;
}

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

function EventContent({ details, reload, admin, refreshing }: {
  details: EventDetails; reload: (message?: string) => void; admin: boolean; refreshing: boolean;
}) {
  const router = useRouter();
  const { event, teams, match, participants } = details;
  const { schedule } = event;
  const [saving, setSaving] = useState(false);
  const busy = saving || refreshing;
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now);
  const [cancellingLate, setCancellingLate] = useState(false);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const started = now >= Date.parse(schedule.startsAt);
  const ended = now >= Date.parse(schedule.endsAt);
  const published = event.status === "PUBLISHED";
  const draft = event.status === "DRAFT";
  const canEdit = event.canManage && (draft || (published && !started));
  const pendingNomination = participants.some((p) => !p.withdrawn && p.nomination !== p.publishedNomination);
  const participationVersion = match ? participants.map(({ playerId, version }) => `${playerId}:${version}`).join(",") : "";
  const run: Run = async (operation, text) => {
    setSaving(true); setError("");
    try { await operation(); reload(text); }
    catch (failure) { setError(eventError(failure)); }
    finally { setSaving(false); }
  };
  const discard = async () => {
    if (!window.confirm("Zahodit koncept akce?")) return;
    setSaving(true); setError("");
    try { await discardEventDraft(event.id, event.version); router.push("/calendar"); }
    catch (failure) { setError(eventError(failure)); setSaving(false); }
  };
  const action = (name: Parameters<typeof eventAction>[1], text: string) => void run(() => eventAction(event.id, name, event.version), text);
  return <>
    <header className="event-heading"><h1>{schedule.title}</h1><span className="pill">{typeLabels[event.type]} · {statusLabels[event.status]}</span></header>
    <div className="detail-card">
      {match && <p className="event-match"><strong>{match.homeTeamName} – {match.awayTeamName}</strong><br />
        {match.competitionSeasonId ? <Link href={`/competitions/${match.competitionSeasonId}`}>{match.competitionName}</Link> : "Přátelský zápas"} · {match.formatName}</p>}
      <dl className="event-meta">
        <div><dt>Začátek</dt><dd>{displayDateTime(schedule.startsAt)}</dd></div>
        <div><dt>Konec</dt><dd>{displayDateTime(schedule.endsAt)}</dd></div>
        {schedule.location && <div><dt>Místo</dt><dd>{schedule.location}</dd></div>}
        {!!teams.length && <div><dt>Klubové týmy</dt><dd>{teams.map((team) => team.name).join(", ")}</dd></div>}
        <div><dt>Uzávěrka dostupnosti</dt><dd>{displayDateTime(schedule.availabilityDeadline ?? schedule.startsAt)}</dd></div>
        {event.nominationPublishedAt && <div><dt>Poslední zveřejnění nominace</dt><dd>{displayDateTime(event.nominationPublishedAt)}</dd></div>}
      </dl>
      {schedule.description && <p className="event-description">{schedule.description}</p>}
      {event.canManage && <div className="event-actions">
        {draft && !started && (event.type === "MATCH" && teams.length > 1
          ? <PublishMatchForm event={event} teams={teams} busy={busy} run={run} />
          : <button className="button" type="button" disabled={busy} onClick={() => action("publish", "Akce zveřejněna.")}>Zveřejnit akci</button>)}
        {draft && <button className="button button-secondary" type="button" disabled={busy} onClick={() => void discard()}>Zahodit koncept</button>}
        {published && !started && <button className="button button-secondary" type="button" disabled={busy} onClick={() => {
          if (window.confirm("Zrušit tuto akci a upozornit účastníky?")) void run(() => cancelEvent(event.id, event.version), "Akce zrušena.");
        }}>Zrušit akci</button>}
        {published && started && !match?.hasConfirmedResult && <button className="button button-secondary" type="button"
          disabled={busy} aria-expanded={cancellingLate} onClick={() => setCancellingLate((shown) => !shown)}>
          Označit za neodehranou
        </button>}
        {published && ended && (!match || match.hasConfirmedResult) && <button className="button" type="button" disabled={busy} onClick={() => action("complete", "Akce označena jako dokončená.")}>Označit jako dokončenou</button>}
        {published && ended && match && !match.hasConfirmedResult && <a className="back-link" href="#vysledek">Před dokončením potvrďte výsledek</a>}
      </div>}
    </div>
    {published && started && event.canManage && cancellingLate && <form className="detail-card club-form" onSubmit={(submission) => {
      submission.preventDefault();
      const reason = String(new FormData(submission.currentTarget).get("reason") ?? "").trim();
      void run(async () => { await cancelEvent(event.id, event.version, reason); setCancellingLate(false); }, "Akce byla zrušena a účastníci dostali oznámení.");
    }}>
      <p>Označte akci za neodehranou pouze tehdy, když se skutečně nekonala.</p>
      <ReasonField label="Důvod zrušení akce" disabled={busy} />
      <button className="button" disabled={busy}>Potvrdit zrušení akce</button>
    </form>}
    {canEdit && <details className="detail-card event-expand"><summary>Upravit údaje akce</summary>{event.status === "DRAFT" && match
      ? <DraftMatchForm key={event.version} event={event} match={match} onSaved={() => reload("Údaje akce uloženy.")} />
      : <EventForm key={event.version} event={event} onSaved={() => reload("Údaje akce uloženy.")} />}</details>}
    {error && <ErrorNotice message={error} action={<button className="text-button" type="button" onClick={() => reload()}>Obnovit údaje</button>} />}
    {match && ended && (published || event.status === "COMPLETED") && <MatchResults id={event.id} match={match}
      participationVersion={participationVersion} onChange={reload} />}
    {event.type === "TRAINING" && event.canManage && (published || event.status === "COMPLETED") &&
      <section className="detail-card" aria-labelledby="training-attendance-title">
        <h2 id="training-attendance-title">{started ? "Docházka na trénink" : "Odpovědi na trénink"}</h2>
        <TrainingAttendance participants={participants} started={started} />
      </section>}
    {!draft && <div className="event-participants">
      {event.canManage && published && !started && pendingNomination && <div className="actions">
        <button type="button" className="button" disabled={busy} onClick={() => action("nomination/publish", "Nominace zveřejněna.")}>Zveřejnit nominaci</button>
      </div>}
      <ParticipantsTable hasConfirmedResult={match?.hasConfirmedResult ?? false} event={event} participants={participants} teams={teams} admin={admin} now={now} busy={busy} run={run} />
    </div>}
  </>;
}

export function EventDetail({ id }: { id: string }) {
  const { user } = useAuth();
  const notify = useSaveNotice();
  const load = useCallback(() => getEvent(id), [id]);
  const state = useResource(load, user?.id, true);
  return <section className="club-page event-page">
    <Link className="back-link" href="/calendar">← Kalendář</Link>
    <ResourceView {...state}>{(details) => <EventContent details={details}
      refreshing={state.resource.state === "ready" && state.resource.refreshing === true}
      reload={(message) => { if (message) notify(message); state.reload(); }} admin={user?.role === "ADMIN"} />}</ResourceView>
  </section>;
}
