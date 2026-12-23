"use client";

import { useConfirmation } from "../ConfirmDialog";

import Link from "next/link";
import { ErrorNotice, useSaveNotice } from "../SaveNotice";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ApiError } from "@/api/api";
import {
  addEventParticipant, cancelEvent, changeParticipation, discardEventDraft, eventAction, getEligibleEventParticipants, getEvent, getParticipantSideChoices,
  publishMatch, saveAttendance, saveAvailability, saveNomination,
  type Attendance, type Availability, type ClubEvent, type EventDetails, type EventTeam, type Nomination, type Participant,
} from "@/api/events";
import { useAuth } from "@/context/AuthContext";
import type { AttendanceIssue } from "@/api/matchResults";
import { ReasonField } from "@/components/club/Fields";
import { ResourceView, useResource } from "@/components/club/Resource";
import { DataTable, type TableColumn } from "@/components/club/DataTable";
import { RecordDrawer } from "@/components/club/RecordDrawer";
import { ClubIcon } from "../ClubIcon";
import { clubDateKey, displayDateTime, displayTime } from "./clubTime";
import { DraftMatchForm, EventForm, eventError } from "./EventForm";
import { attendanceLabels, availabilityLabels, nominationLabels, statusLabels, typeLabels } from "./labels";
import { attendanceIssueText, MatchResults } from "./MatchResults";
import { NominationEditor } from "./NominationEditor";
import { EventSheet } from "./EventSheet";
import { TrainingAttendance } from "./TrainingAttendance";
import { useInboxRefresh } from "../useInboxRefresh";

type Run = (operation: () => Promise<unknown>, message: string) => Promise<void>;
const notRecorded = "Bez záznamu";

function Values<T extends string>({ labels, value, change }: { labels: Record<T, string>; value: T | ""; change: (next: T | "") => void }) {
  return <select required value={value} onChange={(e) => change(e.target.value as T | "")}>
    <option value="">Vyberte odpověď</option>
    {(Object.keys(labels) as T[]).map((key) => <option key={key} value={key}>{labels[key]}</option>)}
  </select>;
}

function ParticipationForm({ children, submit, busy, text, submitDisabled }: {
  children: ReactNode; submit: (data: FormData) => void; busy: boolean; text: string; submitDisabled?: boolean;
}) {
  const handle = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!submitDisabled) submit(new FormData(e.currentTarget));
  };
  return <form className="event-part-form" onSubmit={handle} aria-busy={busy}>
    <fieldset disabled={busy} className="event-fieldset">
      {children}
      <button type="submit" className="button button-secondary button-small" disabled={submitDisabled}>{text}</button>
    </fieldset>
  </form>;
}

function AvailabilityForm({ event, p, correction, busy, run }: { event: ClubEvent; p: Participant; correction: boolean; busy: boolean; run: Run }) {
  const [selection, choose] = useState<Availability | "">(p.availability ?? "");
  return <ParticipationForm busy={busy} submitDisabled={!selection} text={correction ? "Opravit dostupnost" : "Uložit odpověď"} submit={(data) => {
    if (selection) void run(() => saveAvailability(event.id, p.playerId, {
      version: p.version, availability: selection, availabilityComment: String(data.get("comment") ?? ""), reason: String(data.get("reason") ?? "") || undefined,
    }), "Dostupnost uložena.");
  }}>
    <div className="reply-choices" role="radiogroup" aria-label={`Účast · ${p.name}`}>
      {(["AVAILABLE", "UNAVAILABLE", "UNKNOWN"] as const).map(answer => <label key={answer} data-answer={answer}>
        <input type="radio" name="reply" checked={selection === answer} onChange={() => choose(answer)} />
        {answer === "AVAILABLE" ? "Přijdu" : answer === "UNAVAILABLE" ? "Omlouvám se" : "Zatím nevím"}
      </label>)}
    </div>
    <label className="field">Poznámka pro trenéra<input name="comment" maxLength={500} placeholder="Nepovinné" defaultValue={p.availabilityComment ?? ""} /></label>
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

type AttendanceDraft = { version: string; attendance: Attendance | ""; played: string; comment: string };

function AttendanceForm({ event, p, busy, run, onSaved }: {
  event: ClubEvent; p: Participant; busy: boolean; run: Run; onSaved: (participant: Participant) => void;
}) {
  const [draft, setDraft] = useState<AttendanceDraft | null>(null);
  const current: AttendanceDraft = {
    version: p.version, attendance: p.attendance ?? "", played: p.played === null ? "" : String(p.played),
    comment: p.attendanceComment ?? "",
  };
  const values = draft ?? current;
  const conflict = values.version !== p.version;
  return <ParticipationForm busy={busy} submitDisabled={conflict}
    text={event.status === "COMPLETED" ? "Opravit docházku" : "Uložit docházku"} submit={(data) => {
    if (!values.attendance) return;
    const body = {
      version: values.version, attendance: values.attendance, attendanceComment: values.comment,
      played: values.played === "" ? null : values.played === "true", reason: String(data.get("reason") ?? "") || undefined,
    };
    void run(async () => onSaved(await saveAttendance(event.id, p.playerId, body)), "Docházka uložena.");
  }}>
    {conflict && <div>
      <p role="status">Záznam byl mezitím změněn. Aktuální stav: {p.attendance ? attendanceLabels[p.attendance] : notRecorded}.
        {p.played !== null && (p.played ? " Nastoupil(a)." : " Nenastoupil(a).")}
        {p.attendanceComment && <> Poznámka: {p.attendanceComment}</>}
      </p>
      <div className="event-actions">
        <button type="button" className="text-button" onClick={() => setDraft(null)}>Použít uložené údaje</button>
        <button type="button" className="text-button" onClick={() => setDraft({ ...values, version: p.version })}>Ponechat moje úpravy</button>
      </div>
    </div>}
    <div className="attendance-options" role="radiogroup" aria-label="Stav docházky">
      {(Object.keys(attendanceLabels) as Attendance[]).map(attendance => <label key={attendance} data-state={attendance}>
        <input type="radio" name="attendance" required checked={values.attendance === attendance} onChange={() => {
          const played = attendance === "PRESENT" || attendance === "LATE" ? values.played : "";
          setDraft({ ...values, attendance, played });
        }} />{attendanceLabels[attendance]}
      </label>)}
    </div>
    {event.type === "MATCH" && (values.attendance === "PRESENT" || values.attendance === "LATE") && <label className="field">Nastoupil(a)<select value={values.played} onChange={(e) => setDraft({ ...values, played: e.target.value })}>
      <option value="">Bez záznamu</option><option value="true">Ano</option><option value="false">Ne</option>
    </select></label>}
    <label className="field">Poznámka k docházce<input maxLength={500} value={values.comment} onChange={(e) => setDraft({ ...values, comment: e.target.value })} /></label>
    {event.status === "COMPLETED" && <label className="field">Důvod opravy<input name="reason" maxLength={500} required /></label>}
  </ParticipationForm>;
}

function AddParticipantForm({ event, teams, admin, busy, run, close }: { event: ClubEvent; teams: EventTeam[]; admin: boolean; busy: boolean; run: Run; close: () => void }) {
  const [team, setTeam] = useState(teams[0].id);
  const [player, setPlayer] = useState("");
  const load = useCallback(() => getEligibleEventParticipants(event.id, team), [event.id, team]);
  const eligible = useResource(load, event.version);
  return <section className="club-form" aria-label="Přidat účastníka" aria-busy={busy}>
    <label className="field">Tým<select value={team} disabled={busy} onChange={(e) => { setTeam(e.target.value); setPlayer(""); }}>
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
    <button className="text-button" type="button" disabled={busy} data-drawer-cancel onClick={close}>Zrušit</button>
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
    availability: event.type !== "OTHER" && !p.withdrawn && (canAnswer || correction),
    nominate: event.type === "MATCH" && !p.withdrawn && event.canManage && published && !started,
    attendance: !p.withdrawn && p.canManage && started && (published || (admin && event.status === "COMPLETED")),
    change: p.canManage && published && !started && (p.withdrawn ? admin : p.attendance === null),
  };
}

function ParticipantEditor({ event, p, current, admin, now, busy, run, saveAttendanceRun, onAttendanceSaved, close }: {
  event: ClubEvent; p: Participant; current: Participant; admin: boolean; now: number; busy: boolean;
  run: Run; saveAttendanceRun: Run; onAttendanceSaved: (participant: Participant) => void; close: () => void;
}) {
  const actions = participationActions(event, current, admin, now);
  return <>
    <div className="participation-context">
      <strong>{event.schedule.title}</strong>
      <span>{displayDateTime(event.schedule.startsAt)}{event.schedule.location && ` · ${event.schedule.location}`}</span>
    </div>
    <div className="event-part-columns">
      {actions.attendance && <section className="attendance-editor" aria-label={`Docházka hráče ${p.name}`}>
        <h3>{event.type === "MATCH" ? "Docházka a start v zápase" : "Docházka na tréninku"}</h3>
        {event.type !== "OTHER" && <p className="subtle">Odpověď hráče: {p.availability ? availabilityLabels[p.availability] : "Bez odpovědi"}</p>}
        <AttendanceForm event={event} p={current} busy={busy} run={saveAttendanceRun} onSaved={onAttendanceSaved} />
      </section>}
      {actions.availability && actions.correction && <details className="event-expand">
        <summary>Opravit předběžnou odpověď</summary>
        <AvailabilityForm event={event} p={p} correction busy={busy} run={run} />
      </details>}
      {actions.availability && !actions.correction && <section aria-label={`Dostupnost hráče ${p.name}`}>
        <h3>Můžete dorazit?</h3>
        <p className="subtle">Odpověď můžete změnit do {displayDateTime(event.schedule.availabilityDeadline ?? event.schedule.startsAt)}.</p>
        <AvailabilityForm event={event} p={p} correction={false} busy={busy} run={run} />
      </section>}
      {actions.nominate && <section aria-label={`Nominace hráče ${p.name}`}>
        <h3>Nominace</h3><NominationForm event={event} p={p} busy={busy} run={run} />
      </section>}
      {actions.change && <details className="event-expand">
        <summary>{p.withdrawn ? "Obnovit účast" : "Vyřadit z akce"}</summary>
        <ParticipationForm busy={busy} text={p.withdrawn ? "Obnovit účast" : "Vyřadit z akce"} submit={(data) => {
          void run(() => changeParticipation(event.id, p.playerId, p.withdrawn ? "restore" : "withdraw", p.version, String(data.get("reason"))), "Účast upravena.");
        }}><label className="field">Důvod změny<input name="reason" maxLength={500} required /></label></ParticipationForm>
      </details>}
    </div>
    <button className="text-button" type="button" disabled={busy} data-drawer-cancel onClick={close}>Zavřít</button>
  </>;
}

function QuickChoice<T extends string>({ label, labels, value, busy, save }: {
  label: string; labels: Record<T, string>; value: T | null; busy: boolean; save: (next: T) => void;
}) {
  return <select className="participation-choice" data-state={value} aria-label={label} disabled={busy} value={value ?? ""}
    onKeyDown={(e) => e.stopPropagation()} onChange={(e) => save(e.target.value as T)}>
    <option value="" disabled>{notRecorded}</option>
    {(Object.keys(labels) as T[]).map((key) => <option key={key} value={key}>{labels[key]}</option>)}
  </select>;
}

type ParticipantRow = Participant & { id: string; team: string; actions: ReturnType<typeof participationActions> };

function ParticipantsTable({ event, participants, teams, admin, now, busy, run, reload, onAttendanceSaved, hasConfirmedResult, issues }: {
  event: ClubEvent; participants: Participant[]; teams: EventTeam[]; admin: boolean; now: number; busy: boolean; run: Run;
  reload: () => void; onAttendanceSaved: (participant: Participant) => void; hasConfirmedResult: boolean;
  issues: AttendanceIssue[];
}) {
  const [missingOnly, setMissingOnly] = useState(false);
  const issueByPlayer = new Map(issues.map((issue) => [issue.playerId, attendanceIssueText(issue)]));
  const canAdd = event.canManage && event.status === "PUBLISHED" && teams.length > 0
    && (now < Date.parse(event.schedule.startsAt) || (event.type === "MATCH" && !hasConfirmedResult));
  const rows = participants.map((p): ParticipantRow => {
    return { ...p, id: p.playerId, team: teams.find((team) => team.id === p.teamSeasonId)?.name ?? "", actions: participationActions(event, p, admin, now) };
  });
  const columns: TableColumn<ParticipantRow>[] = [
    { id: "player", label: "Hráč", value: (p) => `${p.name} ${p.team}`, sortValue: (p) => p.name, minWidth: 170,
      cell: (p) => <>{p.name}{p.team && <span className="cell-meta">{p.team}</span>}
      {p.withdrawn && <span className="pill pill-inactive">Vyřazen z akce</span>}</> },
  ];
  if (event.type !== "OTHER") {
    columns.push({ id: "availability", label: "Odpověď hráče", minWidth: 170, value: (p) => p.availability ? availabilityLabels[p.availability] : notRecorded,
      cell: (p) => <>{p.actions.availability && !p.actions.correction
        ? <QuickChoice label={`Dostupnost · ${p.name}`} labels={availabilityLabels} value={p.availability} busy={busy}
          save={(availability) => void run(() => saveAvailability(event.id, p.playerId, {
            version: p.version, availability, availabilityComment: p.availabilityComment ?? "",
          }), "Dostupnost uložena.")} />
        : p.availability ? availabilityLabels[p.availability] : <span className="cell-meta">{notRecorded}</span>}
      {p.availabilityComment && <span className="cell-meta">{p.availabilityComment}</span>}</> });
  }
  if (event.type === "MATCH") {
    const status = (p: ParticipantRow) => p.publishedNomination ? nominationLabels[p.publishedNomination] : "Bez zveřejněné nominace";
    columns.push({ id: "nomination", label: "Nominace", minWidth: 175,
      value: (p) => p.actions.nominate && p.nomination ? nominationLabels[p.nomination] : status(p),
      cell: (p) => p.actions.nominate ? <>
        <QuickChoice label={`Návrh nominace · ${p.name}`} labels={nominationLabels} value={p.nomination} busy={busy}
          save={(nomination) => void run(() => saveNomination(event.id, event.version,
            [{ playerId: p.playerId, version: p.version, nomination }]), "Návrh nominace uložen.")} />
        {p.nomination !== p.publishedNomination && <span className="cell-meta">Návrh · {status(p)}</span>}
      </> : status(p) });
  }
  const match = event.type === "MATCH";
  const started = now >= Date.parse(event.schedule.startsAt);
  const matchStates = { PRESENT: "Nastoupil(a)", LATE: "Pozdě · nastoupil(a)", BENCH: "Na lavičce",
    LATE_BENCH: "Pozdě · bez startu", ABSENT: "Nepřítomen", EXCUSED: "Omluven" };
  function matchState(p: Participant): keyof typeof matchStates | null {
    if (p.attendance === "ABSENT" || p.attendance === "EXCUSED") return p.attendance;
    if (p.played === null) return null;
    if (p.attendance === "LATE") return p.played ? "LATE" : "LATE_BENCH";
    return p.played ? "PRESENT" : "BENCH";
  }
  function startLabel(p: Participant) {
    const state = matchState(p);
    return state ? matchStates[state] : notRecorded;
  }
  function record(p: Participant, attendance: Attendance, played: boolean | null) {
    void run(async () => onAttendanceSaved(await saveAttendance(event.id, p.playerId, {
      version: p.version, attendance, played, attendanceComment: p.attendanceComment ?? "",
    })), "Docházka uložena.");
  }
  if (started) columns.push({ id: "attendance", label: match ? "Start v zápase" : "Docházka", minWidth: match ? 210 : 170,
    value: (p) => match ? startLabel(p) : p.attendance ? attendanceLabels[p.attendance] : notRecorded,
    cell: (p) => <>{p.actions.attendance && event.status === "PUBLISHED"
      ? match ? <QuickChoice label={`Start v zápase · ${p.name}`} labels={matchStates} value={matchState(p)} busy={busy}
          save={(v) => record(p, v === "BENCH" ? "PRESENT" : v === "LATE_BENCH" ? "LATE" : v, v === "PRESENT" || v === "LATE")} />
        : <QuickChoice label={`Docházka · ${p.name}`} labels={attendanceLabels} value={p.attendance} busy={busy}
          save={(v) => record(p, v, null)} />
      : match ? startLabel(p) : p.attendance ? attendanceLabels[p.attendance] : notRecorded}
    {p.attendanceComment && <span className="cell-meta">{p.attendanceComment}</span>}
    {issueByPlayer.has(p.playerId) && <strong className="cell-meta attendance-issue">{issueByPlayer.get(p.playerId)}</strong>}</> });
  const active = rows.filter((p) => !p.withdrawn);
  const missing = active.filter((p) => match ? !matchState(p) : !p.attendance);
  const track = now >= Date.parse(event.schedule.startsAt) && active.some((p) => p.canManage);
  return <DataTable title="Účastníci" rows={track && missingOnly ? missing : rows}
    toolbar={track && <button type="button" className="text-button quick-filter" aria-pressed={missingOnly}
      onClick={() => setMissingOnly(!missingOnly)}>
      {missingOnly ? "Zobrazit všechny" : "Zbývá zapsat"} · {missing.length} z {active.length}
    </button>} columns={columns} empty={track && missingOnly ? "Všichni mají zapsanou docházku." : "Žádné dostupné záznamy účastníků."}
    create={canAdd ? { id: "pridat-ucastnika", label: "Přidat účastníka", disabled: busy } : undefined}
    detail={{ panelTitle: (p) => p ? p.name : "Přidat účastníka", canOpen: (p, field) => {
      const { availability, nominate, attendance, change } = p.actions;
      if (busy) return false;
      if (field === "availability") return p.actions.correction && availability;
      if (field === "attendance") return attendance && event.status === "COMPLETED";
      return field === "player" && (availability || nominate || attendance || change);
    }, render: (p, close) => {
      const saveAndClose: Run = (operation, message) => run(async () => { await operation(); close(); }, message);
      const saveAttendanceAndClose: Run = (operation, message) => saveAndClose(async () => {
        try { await operation(); }
        catch (error) {
          if (error instanceof ApiError && error.status === 409) reload();
          throw error;
        }
      }, message);
      if (!p) return canAdd && <AddParticipantForm event={event} teams={teams} admin={admin} busy={busy} run={saveAndClose} close={close} />;
      const current = rows.find(({ id }) => id === p.id);
      return current && <ParticipantEditor key={p.id} event={event} p={p} current={current} admin={admin} now={now} busy={busy}
        run={saveAndClose} saveAttendanceRun={saveAttendanceAndClose} onAttendanceSaved={onAttendanceSaved} close={close} />;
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
  const myReplies = event.type !== "OTHER" && published && now <= Date.parse(schedule.availabilityDeadline ?? schedule.startsAt)
    ? participants.filter(p => p.canAnswer && !p.withdrawn).sort((a, b) =>
      Number(b.playerId === context?.ownPlayerId) - Number(a.playerId === context?.ownPlayerId))
    : [];
  const printable = (published || event.status === "COMPLETED") && (event.type === "TRAINING" ||
    (event.type === "MATCH" && now > Date.parse(schedule.availabilityDeadline ?? schedule.startsAt)));
  const canManageAttendance = event.canManage || managedParticipants.length > 0;
  useInboxRefresh(() => {
    if (!saving && !editing && !refreshing && canManageAttendance && (published || (admin && event.status === "COMPLETED"))) {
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
        {event.type !== "OTHER" && <div><dt>Uzávěrka dostupnosti</dt><dd>{schedule.availabilityDeadline
          ? displayDateTime(schedule.availabilityDeadline) : "Do začátku akce"}</dd></div>}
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
      <header><h2>{event.type === "TRAINING" ? "Přijdete na trénink?" : "Přijdete na zápas?"}</h2>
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
    {event.type === "TRAINING" && (published || event.status === "COMPLETED") && managedParticipants.some((p) => !p.withdrawn) &&
      <section className="detail-card" aria-labelledby="training-attendance-title">
        <h2 id="training-attendance-title">{started ? "Docházka na trénink" : "Účast na tréninku"}</h2>
        {!event.canManage && <p className="subtle">Souhrn zahrnuje jen hráče vašich týmů.</p>}
        {started ? <TrainingAttendance participants={managedParticipants} /> :
          <p>Počítá se se všemi hráči na soupisce ({managedParticipants.filter(p => !p.withdrawn).length}).
            Omluveno předem: {managedParticipants.filter(p => !p.withdrawn && p.availability === "UNAVAILABLE").length}. Docházku zapíšete po začátku tréninku.</p>}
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
        <table className="team-sheet"><thead><tr><th>Hráč</th>{event.type !== "OTHER" && <th>Odpověď</th>}{event.type === "MATCH" && <th>Nominace</th>}</tr></thead>
          <tbody>{details.lineup.map((p, index) => <tr key={index}><td>{p.name}</td>
            {event.type !== "OTHER" && <td><span className="reply-state" data-answer={p.availability}>
              {p.availability ? availabilityLabels[p.availability] : "Bez odpovědi"}</span></td>}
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
