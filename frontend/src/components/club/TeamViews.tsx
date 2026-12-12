"use client";

import Link from "next/link";
import { useCallback, useState, type FormEvent } from "react";
import { allPages, getPlayer, getPlayerHistory, getRoster, getTeamSeason, getTeamSeasons, type PlayerHistory } from "@/api/teams";
import { useAuth } from "@/context/AuthContext";
import { AccessGate } from "../AccessGate";
import { FormField } from "../FormField";
import { clubToday, intervalLabel } from "./Fields";
import { TeamCompetitions } from "./CompetitionStandings";
import { DataTable, type TableColumn } from "./DataTable";
import { SportStatistics } from "./SportStatistics";
import { EmptyState, Pagination, ResourceView, useResource } from "./Resource";

function TeamListContent() {
  const { context } = useAuth();
  const [page, setPage] = useState(0); const load = useCallback(() => getTeamSeasons(page), [page]); const { resource, reload } = useResource(load, context);
  return <section className="club-page"><h1>Týmy a soupisky</h1><p className="lead">Zobrazují se pouze týmy a sezóny dostupné pro váš účet. Členství v minulosti nebo v budoucnosti samo o sobě nedává aktuální týmový přístup.</p>{context?.capabilities.includes("MANAGE_TEAMS") && <div className="actions"><Link className="button" href="/admin/teams">Správa týmů</Link></div>}<ResourceView resource={resource} reload={reload}>{(result) => <>{result.items.length ? <div className="club-cards">{result.items.map((team) => <article className="detail-card" key={team.id} aria-label={team.displayName}><h2>{team.displayName}</h2><p>{team.sportName} · {team.seasonName}{team.archived ? " · archiv" : ""}{team.isClubTeam ? "" : " · externí soupeř"}</p><Link className="button button-secondary" href={`/teams/${team.id}`}>Zobrazit soupisku</Link></article>)}</div> : <EmptyState>Zatím nejsou k dispozici žádné sezónní týmy.</EmptyState>}<Pagination page={page} result={result} changePage={setPage} /></>}</ResourceView></section>;
}

export function TeamList() { return <AccessGate completeProfile><TeamListContent /></AccessGate>; }

function RosterContent({ id }: { id: string }) {
  const { user, context } = useAuth(); const admin = user?.role === "ADMIN";
  const [page, setPage] = useState(0); const [on, setOn] = useState(clubToday());
  const load = useCallback(async () => { const [team, roster] = await Promise.all([getTeamSeason(id), getRoster(id, page, 20, admin ? on : undefined)]); return { team, roster }; }, [id, page, admin, on]);
  const { resource, reload } = useResource(load, context);
  const filterDate = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setOn(String(new FormData(event.currentTarget).get("on") ?? "")); setPage(0); };
  return <section className="club-page"><h1>Soupiska týmu</h1><TeamCompetitions id={id} /><SportStatistics key={id} id={id} target="team-seasons" /><ResourceView resource={resource} reload={reload}>{({ team, roster }) => <><h2>{team.displayName}</h2><p>{team.sportName} · {team.seasonName}{team.archived ? " · archivovaná sezóna" : ""}</p><p className="subtle">Soupiska obsahuje jména a intervaly členství. Kontakty, datum narození a další osobní údaje se zde nezobrazují.</p>{admin && <form className="inline-filter" aria-label="Datum soupisky" onSubmit={filterDate}><FormField name="on" label="Soupiska ke dni" type="date" defaultValue={on} required /><button className="button button-small">Zobrazit soupisku</button></form>}{roster.items.length ? <div className="club-cards">{roster.items.map((player) => <article className="detail-card" key={player.membershipId} aria-label={`${player.firstName} ${player.lastName}`}><h3>{player.firstName} {player.lastName}</h3><p>{intervalLabel(player.validFrom, player.validTo)}</p>{(user?.accountType !== "CHILD" || context?.ownPlayerId === player.playerId) && <Link className="text-button" href={`/players/${player.playerId}`}>Profil a členství</Link>}</article>)}</div> : <EmptyState>{team.isClubTeam ? "Ke zvolenému dni není na soupisce žádný hráč." : "Externí soupeř nemá klubovou soupisku."}</EmptyState>}<Pagination page={page} result={roster} changePage={setPage} /><div className="actions"><Link className="button button-secondary" href="/teams">Zpět na týmy</Link>{team.isClubTeam && context?.capabilities.includes("MANAGE_MEMBERSHIPS") && <Link className="button" href={`/admin/teams/${team.id}`}>Spravovat členství</Link>}</div></>}</ResourceView></section>;
}

export function TeamRoster({ id }: { id: string }) { return <AccessGate completeProfile><RosterContent id={id} /></AccessGate>; }

const membershipDate = new Intl.DateTimeFormat("cs-CZ", { dateStyle: "medium", timeZone: "UTC" });
type MembershipRow = PlayerHistory & { id: string };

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
  const columns: TableColumn<MembershipRow>[] = [
    { id: "team", label: "Tým", value: (row) => row.displayName, minWidth: 180,
      cell: (row) => user?.role === "ADMIN" || accessibleTeams.has(row.teamSeasonId)
        ? <Link className="text-button" href={`/teams/${row.teamSeasonId}`}>{row.displayName}</Link>
        : row.displayName },
    { id: "sport", label: "Sport", value: (row) => row.sportName },
    { id: "season", label: "Sezóna", value: (row) => row.seasonName },
    { id: "start", label: "Od", value: (row) => membershipDate.format(new Date(row.validFrom)), sortValue: (row) => row.validFrom },
    { id: "end", label: "Do (bez tohoto dne)", minWidth: 168,
      value: (row) => row.validTo ? membershipDate.format(new Date(row.validTo)) : "Do konce sezóny",
      sortValue: (row) => row.validTo ?? "" },
  ];

  return <section className="club-page">
    <Link className="back-link" href="/teams">← Týmy a soupisky</Link>
    <ResourceView {...state}>{({ player, history }) => <>
      <header className="detail-card player-profile-heading">
        <span className="player-profile-initials" aria-hidden="true">{player.firstName.slice(0, 1)}{player.lastName.slice(0, 1)}</span>
        <div>
          <p>Profil hráče</p>
          <h1>{player.firstName} {player.lastName}</h1>
        </div>
        {context?.capabilities.includes("MANAGE_PLAYERS") && <Link className="button button-secondary" href="/admin/players">Správa hráčů</Link>}
      </header>
      <DataTable title="Historie členství" rows={history.map((row) => ({ ...row, id: row.membershipId }))}
        columns={columns} empty="Zatím tu nejsou žádná dostupná členství." />
      <SportStatistics key={id} id={id} target="players" />
    </>}</ResourceView>
  </section>;
}

export function PlayerProfile({ id }: { id: string }) { return <AccessGate completeProfile><PlayerContent id={id} /></AccessGate>; }
