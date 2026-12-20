"use client";

import Link from "next/link";
import { useState } from "react";
import { getSports } from "@/api/club";
import {
  allPages, createTeam, createTeamSeason, getSeasons, getTeams, getTeamSeasons, renameTeamSeason, updateTeam,
  type TeamRequest, type TeamResponse, type TeamSeasonResponse,
} from "@/api/teams";
import { AccessGate } from "../AccessGate";
import { useSaveNotice } from "../SaveNotice";
import { ResourceView, useResource } from "./Resource";
import { AdminPageHeader } from "./AdminPageHeader";
import { DataTable, GridValidationError, type GridValues } from "./DataTable";

const teamType = (isClubTeam: boolean) => isClubTeam ? "Klubový tým" : "Externí soupeř";

async function loadTeams() {
  const [sports, seasons, teams, teamSeasons] = await Promise.all([
    allPages(getSports), allPages(getSeasons), allPages(getTeams), allPages(getTeamSeasons),
  ]);
  return { sports, seasons: seasons.filter((season) => !season.archived), teams, teamSeasons };
}

function TeamsContent({ sportId }: { sportId?: string }) {
  const notify = useSaveNotice();
  const [created, setCreated] = useState<TeamResponse | null>(null);
  const { resource, reload } = useResource(loadTeams, null, true);
  const saved = (team?: TeamResponse) => {
    setCreated(team ?? null);
    if (team) notify(`Tým ${team.name} je založený.`, { label: "Zařadit nový tým do sezóny", href: "#zaradit-tym" });
    else notify("Týmové údaje byly uloženy.");
    reload();
  };
  const assigned = (team: TeamSeasonResponse) => {
    setCreated(null);
    notify(`Tým ${team.displayName} je zařazený do sezóny.`, team.isClubTeam ? {
      label: "Naplánovat akci pro tým", href: { pathname: "/calendar/new", query: { team: team.id } },
    } : undefined);
    reload();
  };
  async function saveTeam(data: GridValues, team: TeamResponse | null) {
    const body: TeamRequest = { name: data.name.trim(), sportId: data.sportId, isClubTeam: data.isClubTeam === "true" };
    const errors: Record<string, string> = {};
    if (!body.name) errors.name = "Vyplňte název týmu.";
    if (!body.sportId) errors.sportId = "Vyberte sport.";
    if (Object.keys(errors).length) throw new GridValidationError(errors);
    if (!team) {
      saved(await createTeam(body));
      return;
    }
    const changes: Partial<TeamRequest> = {};
    if (body.name !== team.name) changes.name = body.name;
    if (body.sportId !== team.sportId) changes.sportId = body.sportId;
    if (body.isClubTeam !== team.isClubTeam) changes.isClubTeam = body.isClubTeam;
    if (Object.keys(changes).length) await updateTeam(team.id, changes);
    saved();
  }

  async function saveTeamSeason(data: GridValues, team: TeamSeasonResponse | null) {
    const displayName = data.displayName.trim();
    const errors: Record<string, string> = {};
    if (!displayName) errors.displayName = "Vyplňte sezónní název týmu.";
    if (!team && !data.teamId) errors.teamId = "Vyberte tým.";
    if (!team && !data.seasonId) errors.seasonId = "Vyberte sezónu.";
    if (Object.keys(errors).length) throw new GridValidationError(errors);
    if (!team) {
      assigned(await createTeamSeason({ displayName, teamId: data.teamId, seasonId: data.seasonId }));
      return;
    }
    if (displayName !== team.displayName) await renameTeamSeason(team.id, displayName);
    saved();
  }

  return <section className="club-page">
    <AdminPageHeader title="Týmy a členství" />
    <ResourceView resource={resource} reload={reload}>{({ sports, seasons, teams, teamSeasons }) => {
      const hasSport = sports.some((sport) => sport.active);
      return <div className="club-stack">
        {!hasSport && <p className="resource-note"><Link href="/admin/sports#novy-sport">Přidejte nebo aktivujte sport</Link> pro založení týmu.</p>}
        <DataTable title="Základní týmy" rows={teams} empty="Zatím nejsou vytvořené žádné týmy."
          create={{ id: "novy-tym", label: "Nový tým", disabled: !hasSport }}
          columns={[
            { id: "name", label: "Název týmu", value: (team) => team.name,
              edit: { label: "Název týmu", initial: (team) => team?.name ?? "", maxLength: 120 } },
            { id: "sportId", label: "Sport", value: (team) => team.sportName,
              edit: { label: "Sport týmu", initial: (team) => team?.sportId ?? sports.find((sport) => sport.active && sport.id === sportId)?.id ?? "",
                options: (team) => [
                  { value: "", label: "Vyberte sport" },
                  ...sports.filter((sport) => sport.active || sport.id === team?.sportId)
                    .map((sport) => ({ value: sport.id, label: sport.name + (sport.active ? "" : " (neaktivní)") })),
                ] } },
            { id: "isClubTeam", label: "Typ", value: (team) => teamType(team.isClubTeam), minWidth: 130,
              edit: { label: "Typ týmu", initial: (team) => String(team?.isClubTeam ?? true),
                options: () => [{ value: "true", label: "Klubový tým" }, { value: "false", label: "Externí soupeř" }] } },
          ]}
          edit={{ save: saveTeam, addLabel: "Vytvořit tým" }}
        />
        {!seasons.length && <p className="resource-note">Pro zařazení týmu <Link href="/admin/seasons#nova-sezona">založte otevřenou sezónu</Link>.</p>}
        <DataTable title="Týmy v sezónách" rows={teamSeasons} empty="Zatím není žádný tým zařazený do sezóny."
          create={{ id: "zaradit-tym", label: "Zařadit do sezóny", disabled: !teams.length || !seasons.length }}
          columns={[
            { id: "displayName", label: "Sezónní název", value: (team) => team.displayName, minWidth: 135,
              edit: { label: "Název týmu v sezóně", maxLength: 120, when: (team) => !team?.archived,
                initial: (team) => team?.displayName ?? created?.name ?? "" } },
            { id: "teamId", label: "Sport", value: (team) => team.sportName,
              edit: { label: "Tým k zařazení", initial: (team) => team?.teamId ?? created?.id ?? "", when: (team) => !team,
                options: () => [{ value: "", label: "Vyberte tým" }, ...teams.map((team) => ({
                  value: team.id, label: `${team.name} · ${team.sportName}${team.isClubTeam ? "" : " · externí"}`,
                }))] } },
            { id: "seasonId", label: "Sezóna", value: (team) => team.seasonName, minWidth: 125,
              edit: { label: "Sezóna pro tým", initial: (team) => team?.seasonId ?? (seasons.length === 1 ? seasons[0].id : ""), when: (team) => !team,
                options: () => [{ value: "", label: "Vyberte sezónu" }, ...seasons.map((season) => ({ value: season.id, label: season.name }))] } },
            { id: "type", label: "Typ", minWidth: 130, value: (team) => teamType(team.isClubTeam) + (team.archived ? " · Archiv" : ""),
              cell: (team) => <>{teamType(team.isClubTeam)}{team.archived && <span className="cell-meta">Archiv</span>}</> },
          ]}
          actionWidth={168}
          actions={(team) => <div className="data-actions">
            <Link className="text-button" aria-label="Zobrazit soupisku" href={`/teams/${team.id}`}>Soupiska</Link>
            {team.isClubTeam && <Link className="text-button" aria-label="Spravovat členství" href={`/admin/teams/${team.id}`}>Členství</Link>}
          </div>}
          edit={{ save: saveTeamSeason, addLabel: "Zařadit tým do sezóny" }}
        />
      </div>;
    }}</ResourceView>
  </section>;
}

export function TeamsManager({ sportId }: { sportId?: string }) {
  return <AccessGate completeProfile capability="MANAGE_TEAMS"><TeamsContent key={sportId} sportId={sportId} /></AccessGate>;
}
