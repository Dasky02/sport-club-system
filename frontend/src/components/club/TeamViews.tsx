"use client";

import { clubToday } from "@/components/events/clubTime";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getTeamCandidates, createConversation } from "@/api/conversations";
import { mapErrorToMessage } from "@/api/errorMapper";
import type { RosterRow } from "@/api/teams";
import { Fragment, useCallback, useState, type FormEvent } from "react";
import { allPages, getRosterProfile, getRosterPerformance, getPlayer, getPlayerHistory, getRoster, getTeamSeason, getTeamSeasons } from "@/api/teams";
import { useAuth } from "@/context/AuthContext";
import { AccessGate } from "../AccessGate";
import { ClubIcon } from "../ClubIcon";
import { FormField } from "../FormField";
import { TeamCompetitions } from "./CompetitionStandings";
import { SportStatistics } from "./SportStatistics";
import { EmptyState, Pagination, ResourceView, useResource } from "./Resource";

function TeamListContent() {
  const { context } = useAuth();
  const [page, setPage] = useState(0); const load = useCallback(() => getTeamSeasons(page), [page]); const { resource, reload } = useResource(load, context);
  return <section className="club-page club-stack">
    <header className="panel-heading">
      <h1>Týmy a soupisky</h1>
      {context?.capabilities.includes("MANAGE_TEAMS") && <Link className="button" href="/admin/teams">Správa týmů</Link>}
    </header>
    <ResourceView resource={resource} reload={reload}>{(result) => <>
      {result.items.length ? <ul className="record-list record-list--panel">{result.items.map((team) => <li key={team.id}>
        <Link className="record-row" href={`/teams/${team.id}`}>
          <div><strong>{team.displayName}</strong><span className="cell-meta">{team.sportName} · {team.seasonName}{team.archived ? " · archiv" : ""}{team.isClubTeam ? "" : " · externí soupeř"}</span></div>
          <ClubIcon name="chevron" />
        </Link>
      </li>)}</ul> : <EmptyState>Zatím nejsou k dispozici žádné sezónní týmy.</EmptyState>}
      <Pagination page={page} result={result} changePage={setPage} />
    </>}</ResourceView>
  </section>;
}

export function TeamList() { return <AccessGate completeProfile><TeamListContent /></AccessGate>; }

function Teammate({ player, teamId }: { player: RosterRow; teamId: string }) {
  const router = useRouter();
  const load = useCallback(() => getTeamCandidates(teamId, 0, player.playerId), [teamId, player.playerId]);
  const candidates = useResource(load);
  const profile = useResource(useCallback(() => getRosterProfile(teamId, player.playerId),
    [teamId, player.playerId]));
  const performance = useResource(useCallback(() => getRosterPerformance(teamId, player.playerId),
    [teamId, player.playerId]));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function start(userId: string) {
    setPending(true);
    try {
      const result = await createConversation({ teamSeasonId: teamId, participantIds: [userId],
        title: "Soukromá konverzace", rosterTitle: true });
      router.push(`/messages/${result.conversation.id}`);
    } catch (reason) {
      setError(mapErrorToMessage(reason));
      setPending(false);
    }
  }
  return <section className="teammate-profile" aria-label="Sportovní profil spoluhráče">
    <div className="teammate-contact">
    <span className="player-profile-initials" aria-hidden="true">{player.firstName[0]}{player.lastName[0]}</span>
    <strong>{player.firstName} {player.lastName}</strong>
    <ResourceView {...candidates}>{({ items }) => items.length === 1
      ? <button type="button" className="teammate-message" disabled={pending} onClick={() => void start(items[0].userId)}>
          <ClubIcon name="chat" />{pending ? "Otevírám…" : "Zahájit konverzaci"}
        </button>
      : <span>S tímto hráčem nelze zahájit konverzaci.</span>}</ResourceView>
    {error && <p role="alert">{error}</p>}
    </div>
    <ResourceView {...profile}>{({ periods, values }) => <div>
      <strong>Členství v tomto týmu a sezóně</strong>
      {periods.map(row => <p key={row.validFrom}>{membershipPeriod(row.validFrom, row.validTo)}</p>)}
      {!!values.length && <><strong>Statistiky hráče</strong>
        <dl className="roster-statistics">{values.map(row => <div key={row.definitionId}>
          <dt>{row.name}</dt><dd>{row.value ?? "—"} {row.unit}</dd>
        </div>)}</dl></>}
    </div>}</ResourceView>
    <ResourceView {...performance}>{rows => rows.length ? <>
      <p className="subtle">Výsledky týmu v zápasech, do kterých hráč nastoupil v této sezóně.</p>
      <ul className="teammate-results">{rows.map(row => <li key={row.competitionSeasonId ?? "friendly"}>
        {row.competitionSeasonId ? <Link href={`/competitions/${row.competitionSeasonId}`}>{row.competitionName}</Link> : <strong>Přátelské zápasy</strong>}
        <dl>{[["Starty", row.wins + row.draws + row.losses], ["Výhry", row.wins], ["Remízy", row.draws], ["Prohry", row.losses]].map(([label, total]) =>
          <div key={label}><dt>{label}</dt><dd>{total}</dd></div>)}</dl>
      </li>)}</ul>
    </> : <p className="subtle">Za tento tým zatím nemá žádný start v zápase s potvrzeným výsledkem.</p>}</ResourceView>
  </section>;
}

function RosterContent({ id }: { id: string }) {
  const { user, context } = useAuth(); const admin = user?.role === "ADMIN";
  const [selected, select] = useState<string>();
  const [page, setPage] = useState(0); const [on, setOn] = useState(clubToday());
  const load = useCallback(async () => { const [team, roster] = await Promise.all([getTeamSeason(id), getRoster(id, page, 20, admin ? on : undefined)]); return { team, roster }; }, [id, page, admin, on]);
  const { resource, reload } = useResource(load, context);
  const filterDate = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setOn(String(new FormData(event.currentTarget).get("on") ?? "")); setPage(0); };
  return <section className="club-page club-stack">
    <Link className="back-link" href="/teams">← Týmy a soupisky</Link>
    <ResourceView resource={resource} reload={reload}>{({ team, roster }) => <>
      <header className="panel-heading">
        <div><h1>{team.displayName}</h1><p className="subtle">{team.sportName} · {team.seasonName}{team.archived ? " · archivovaná sezóna" : ""}</p></div>
        {team.isClubTeam && context?.capabilities.includes("MANAGE_MEMBERSHIPS") &&
          <Link className="button button-secondary" href={`/admin/teams/${team.id}`}>Spravovat členství</Link>}
      </header>
      <section className="list-panel">
        <header className="panel-heading">
          <h2>Soupiska týmu</h2>
          {admin && team.isClubTeam && <form className="inline-filter roster-filter" aria-label="Datum soupisky" onSubmit={filterDate}>
            <FormField name="on" label="Soupiska ke dni" type="date" defaultValue={on} required />
            <button className="button button-secondary button-small">Zobrazit</button>
          </form>}
        </header>
        {roster.items.length ? <table className="team-sheet">
          <thead><tr><th>#</th><th>Hráč</th><th>Členství</th></tr></thead>
          <tbody>{roster.items.map((player, index) => {
            const canOpen = admin || context?.ownPlayerId === player.playerId ||
              context?.children.some(child => child.playerId === player.playerId) ||
              context?.teamContexts.some(team => team.teamSeasonId === id && team.coach);
            const expanded = selected === player.membershipId;
            const name = player.firstName + " " + player.lastName;
            return <Fragment key={player.membershipId}><tr><td>{page * 20 + index + 1}</td>
              <th scope="row">{canOpen ? <Link href={`/players/${player.playerId}`}>{name}</Link> :
                <button type="button" className="text-button" aria-expanded={expanded}
                  onClick={() => select(expanded ? undefined : player.membershipId)}>{name} <ClubIcon name={expanded ? "chevronDown" : "chevron"} /></button>}</th>
              <td>{membershipPeriod(player.validFrom, player.validTo)}</td></tr>
              {!canOpen && expanded && <tr><td colSpan={3}><Teammate player={player} teamId={id} /></td></tr>}
            </Fragment>;
          })}</tbody>
        </table> : <p className="list-empty subtle">{team.isClubTeam ? "Ke zvolenému dni není na soupisce žádný hráč." : "Externí soupeř nemá klubovou soupisku."}</p>}
        <Pagination page={page} result={roster} changePage={setPage} />
      </section>
    </>}</ResourceView>
    <TeamCompetitions id={id} />
    <SportStatistics key={id} id={id} target="team-seasons" />
  </section>;
}

export function TeamRoster({ id }: { id: string }) { return <AccessGate completeProfile><RosterContent id={id} /></AccessGate>; }

const membershipDate = new Intl.DateTimeFormat("cs-CZ", { dateStyle: "medium", timeZone: "UTC" });
function membershipPeriod(from: string, to: string | null) {
  const start = membershipDate.format(new Date(from));
  return to ? `Od ${start} do ${membershipDate.format(new Date(to))} (bez tohoto dne)` : `Od ${start} do konce sezóny`;
}

function PlayerContent({ id }: { id: string }) {
  const { user, context } = useAuth();
  const load = useCallback(async () => {
    const [player, history] = await Promise.all([
      getPlayer(id),
      allPages((page, size) => getPlayerHistory(id, page, size)),
    ]);
    return { player, history };
  }, [id]);
  const state = useResource(load, context);
  const accessibleTeams = new Set(context?.teamContexts.map((team) => team.teamSeasonId));
  return <section className="club-page club-stack">
    <Link className="back-link" href="/teams">← Týmy a soupisky</Link>
    <ResourceView {...state}>{({ player, history }) => <>
      <header className="player-profile-heading">
        <span className="player-profile-initials" aria-hidden="true">{player.firstName.slice(0, 1)}{player.lastName.slice(0, 1)}</span>
        <div>
          <p>Profil hráče</p>
          <h1>{player.firstName} {player.lastName}</h1>
        </div>
        {context?.capabilities.includes("MANAGE_PLAYERS") && <Link className="button button-secondary" href="/admin/players">Správa hráčů</Link>}
      </header>
      <section className="list-panel">
        <header className="panel-heading"><h2>Historie členství</h2></header>
        {history.length ? <ul className="record-list">{[...history].sort((a, b) => b.validFrom.localeCompare(a.validFrom)).map((row) => {
          const membership = <>
            <div><strong>{row.displayName}</strong><span className="cell-meta">{row.sportName} · {row.seasonName}</span></div>
            <span className="cell-meta">{membershipPeriod(row.validFrom, row.validTo)}</span>
          </>;
          return <li key={row.membershipId}>{user?.role === "ADMIN" || accessibleTeams.has(row.teamSeasonId) ?
            <Link className="record-row record-row--membership" href={`/teams/${row.teamSeasonId}`}>{membership}<ClubIcon name="chevron" /></Link> :
            <div className="record-row record-row--membership">{membership}</div>}</li>;
        })}</ul> : <p className="list-empty subtle">Zatím tu nejsou žádná dostupná členství.</p>}
      </section>
      <SportStatistics key={id} id={id} target="players" />
    </>}</ResourceView>
  </section>;
}

export function PlayerProfile({ id }: { id: string }) { return <AccessGate completeProfile><PlayerContent id={id} /></AccessGate>; }
