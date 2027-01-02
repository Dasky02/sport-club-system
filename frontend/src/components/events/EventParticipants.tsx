"use client";

import Link from "next/link";
import { useCallback, useState, type FormEvent, type ReactNode } from "react";
import { ApiError } from "@/api/api";
import { addEventParticipant, changeParticipation, getEligibleEventParticipants, saveAttendance, saveAvailability, saveNomination, type Attendance, type Availability, type ClubEvent, type EventTeam, type Nomination, type Participant } from "@/api/events";
import type { AttendanceIssue } from "@/api/matchResults";
import { ResourceView, useResource } from "@/components/club/Resource";
import { DataTable, type TableColumn } from "@/components/club/DataTable";
import { displayDateTime } from "./clubTime";
import { attendanceLabels, availabilityLabels, nominationLabels } from "./labels";
import { attendanceIssueText } from "./MatchResults";

export type Run = (operation: () => Promise<unknown>, message: string) => Promise<void>;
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

export function AvailabilityForm({ event, p, correction, busy, run }: { event: ClubEvent; p: Participant; correction: boolean; busy: boolean; run: Run }) {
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
    availability: !p.withdrawn && (canAnswer || correction),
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
        <h3>{event.type === "MATCH" ? "Docházka a start v zápase" : "Docházka na akci"}</h3>
        <p className="subtle">Odpověď hráče: {p.availability ? availabilityLabels[p.availability] : "Bez odpovědi"}</p>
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

export function ParticipantsTable({ event, participants, teams, admin, now, busy, run, reload, onAttendanceSaved, hasConfirmedResult, issues }: {
  event: ClubEvent; participants: Participant[]; teams: EventTeam[]; admin: boolean; now: number; busy: boolean; run: Run;
  reload: () => void; onAttendanceSaved: (participant: Participant) => void; hasConfirmedResult: boolean;
  issues: AttendanceIssue[];
}) {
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
  {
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
  return <DataTable title="Účastníci" rows={rows}
    toolbar={track && <span className="subtle" role="status">
      {missing.length ? `Zbývá zapsat ${missing.length} z ${active.length}` : "Docházka je kompletní"}
    </span>} columns={columns} empty="Žádné dostupné záznamy účastníků."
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
