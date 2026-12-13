"use client";

import { TeamRollover } from "./TeamRollover";

import Link from "next/link";
import { useCallback, useState } from "react";
import {
  addCoachMembership, addPlayerMembership, allPages, getCoachCandidates, getCoachMemberships,
  getPlayerMemberships, getPlayers, getTeamSeason, updateCoachMembership, updatePlayerMembership,
  type CoachMembership, type IntervalRequest, type PlayerMembership, type TeamSeasonResponse,
} from "@/api/teams";
import { useAuth } from "@/context/AuthContext";
import { AccessGate } from "../AccessGate";
import { useSaveNotice } from "../SaveNotice";
import { intervalError } from "./Fields";
import { EmptyState, ResourceView, useResource } from "./Resource";
import { AdminPageHeader } from "./AdminPageHeader";
import { DataTable, GridValidationError, type GridValues } from "./DataTable";

type Membership = PlayerMembership | CoachMembership;
const membershipName = ({ firstName, lastName }: Pick<Membership, "firstName" | "lastName">) => `${firstName} ${lastName}`;

function MembershipLists({ team, playerId, onSaved }: { team: TeamSeasonResponse; playerId?: string; onSaved: () => void }) {
  const { user } = useAuth();
  const load = useCallback(async () => {
    const [players, coaches] = await Promise.all([
      allPages((page, size) => getPlayerMemberships(team.id, page, size)),
      allPages((page, size) => getCoachMemberships(team.id, page, size)),
    ]);
    return { players, coaches };
  }, [team.id]);
  const loadChoices = useCallback(async () => {
    if (team.archived) return { players: [], coaches: [] };
    const [players, coaches] = await Promise.all([allPages(getPlayers), allPages(getCoachCandidates)]);
    return { players, coaches };
  }, [team.archived]);
  const lists = useResource(load, null, true);
  const choices = useResource(loadChoices);
  const candidates = choices.resource.state === "ready" ? choices.resource.data : { players: [], coaches: [] };
  const saved = () => { lists.reload(); onSaved(); };

  async function save(data: GridValues, member: Membership | null, kind: "player" | "coach") {
    const interval: IntervalRequest = { validFrom: data.validFrom, validTo: data.validTo || null };
    const error = intervalError(interval.validFrom, interval.validTo, team.startsOn, team.endsOn);
    if (error) {
      const field = intervalError(interval.validFrom, null, team.startsOn, team.endsOn) ? "validFrom" : "validTo";
      throw new GridValidationError({ [field]: error });
    }
    const field = kind === "player" ? "playerId" : "coachUserId";
    if (!member && !data[field]) throw new GridValidationError({ [field]: kind === "player" ? "Vyberte hráče." : "Vyberte trenéra." });
    if (member) {
      if ("playerId" in member) await updatePlayerMembership(member.id, interval);
      else await updateCoachMembership(member.id, interval);
    } else if (kind === "player") await addPlayerMembership(team.id, { ...interval, playerId: data.playerId });
    else await addCoachMembership(team.id, { ...interval, coachUserId: data.coachUserId });
    saved();
  }

  return <div className="club-stack section-space">
    {team.archived && <p className="message" role="status">Archivovaná sezóna. Členství jsou dostupná ke čtení.</p>}
    {!team.archived && choices.resource.state === "error" && <ResourceView {...choices}>{() => null}</ResourceView>}
    <ResourceView {...lists}>{({ players, coaches }) => <>
      {(["player", "coach"] as const).map((kind) => {
        const isPlayer = kind === "player";
        const title = isPlayer ? "Hráčská členství" : "Trenérská přiřazení";
        const people = isPlayer ? candidates.players : candidates.coaches;
        const result = isPlayer ? players : coaches;
        const personField = isPlayer ? "playerId" : "coachUserId";
        const personLabel = isPlayer ? "Hráč" : "Trenér";
        return <DataTable<Membership> key={kind} title={title} rows={result}
          empty={isPlayer ? "Tým zatím nemá hráčská členství." : "Tým zatím nemá trenérská přiřazení."}
          create={team.archived ? undefined : { id: isPlayer ? "pridat-hrace" : "pridat-trenera",
            label: isPlayer ? "Přidat hráče" : "Přidat trenéra", disabled: !people.length }}
          columns={[
            { id: personField, label: personLabel, minWidth: 140,
              value: (item) => "username" in item ? `${membershipName(item)} ${item.username}` : membershipName(item),
              cell: (item) => <>{membershipName(item)}{"username" in item && <span className="cell-meta">{item.username}</span>}</>,
              edit: { label: personLabel, initial: () => people.find(({ id }) => id === (isPlayer ? playerId : user?.id))?.id ?? "",
                when: (item) => !item && !team.archived,
                options: () => [
                  { value: "", label: isPlayer ? "Vyberte hráče" : "Vyberte trenéra" },
                  ...people.map((person) => ({ value: person.id, label: `${membershipName(person)}${"username" in person
                    ? ` (${person.username})${person.id === user?.id ? " · váš účet" : ""}` : ` · ${person.birthDate}`}` })),
                ] } },
            { id: "validFrom", label: "Začátek", value: (item) => item.validFrom, minWidth: 128,
              edit: { label: "Začátek členství", type: "date", initial: (item) => item?.validFrom ?? team.startsOn,
                when: () => !team.archived } },
            { id: "validTo", label: "Konec (vyloučen)", value: (item) => item.validTo ?? "Konec sezóny", minWidth: 148,
              edit: { label: "Konec členství", type: "date", initial: (item) => item?.validTo ?? "", when: () => !team.archived,
                hint: `Den konce už do členství nepatří. Prázdné pole znamená konec sezóny ${team.endsOn}.` } },
          ]}
          actions={isPlayer ? (item) => "playerId" in item && <Link className="text-button" href={`/players/${item.playerId}`}>Profil a členství</Link> : undefined}
          edit={team.archived ? undefined : { save: (values, member) => save(values, member, kind), addLabel: isPlayer ? "Přidat hráče do týmu" : "Přidat trenéra" }}
        />;
      })}
      {!team.archived && choices.resource.state === "ready" && !candidates.players.length &&
        <p className="resource-note"><Link href="/admin/players#novy-hrac">Založte hráče</Link> pro přidání členství.</p>}
    </>}</ResourceView>
  </div>;
}

function MembershipContent({ id, playerId, saved, onSaved }: { id: string; playerId?: string; saved: boolean; onSaved: () => void }) {
  const load = useCallback(() => getTeamSeason(id), [id]);
  const { resource, reload } = useResource(load);
  return <section className="club-page">
    <ResourceView resource={resource} reload={reload}>{(team) => <>
      <AdminPageHeader title={team.displayName} />
      <p className="subtle">{team.sportName} · {team.seasonName}</p>
      <div className="record-links"><Link href="/admin/teams">Zpět na správu týmů</Link><Link href={`/teams/${team.id}`}>Zobrazit soupisku</Link></div>
      {team.isClubTeam && <TeamRollover key={team.id} team={team} />}
      {team.isClubTeam ? <MembershipLists team={team} playerId={saved ? undefined : playerId} onSaved={onSaved} /> :
        <EmptyState>Externí soupeř nemá interní hráčská ani trenérská členství.</EmptyState>}
    </>}</ResourceView>
  </section>;
}

export function MembershipsManager({ id, playerId }: { id: string; playerId?: string }) {
  const { refreshUser } = useAuth();
  const notify = useSaveNotice();
  const [saved, setSaved] = useState(false);
  return <AccessGate completeProfile capability="MANAGE_MEMBERSHIPS"><MembershipContent id={id} playerId={playerId} saved={saved}
    onSaved={() => { setSaved(true); notify("Členství bylo uloženo."); void refreshUser(); }} /></AccessGate>;
}
