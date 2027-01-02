"use client";

import Link from "next/link";
import { getSports } from "@/api/club";
import { allPages, getSeasons, getTeams, getTeamSeasons, getPlayerMemberships, getCoachMemberships } from "@/api/teams";
import { ResourceView, useResource } from "./Resource";
import { useAuth } from "@/context/AuthContext";
import { AccessGate } from "../AccessGate";
import { ClubIcon } from "../ClubIcon";
import { adminGroups, adminSections } from "./AdminNav";

async function nextSetupStep() {
  const [sports, seasons, teams, entries] = await Promise.all([
    allPages(getSports), allPages(getSeasons), allPages(getTeams), allPages(getTeamSeasons),
  ]);
  if (!sports.some((sport) => sport.active)) return { href: "/admin/sports#novy-sport", label: "Přidat sport" };
  if (!seasons.some((season) => !season.archived)) return { href: "/admin/seasons#nova-sezona", label: "Otevřít sezónu" };
  if (!teams.some((team) => team.isClubTeam)) return { href: "/admin/teams#novy-tym", label: "Vytvořit klubový tým" };
  const current = entries.filter((entry) => entry.isClubTeam && !entry.archived);
  if (!current.length) return { href: "/admin/teams#zaradit-tym", label: "Zařadit tým do sezóny" };
  if (current.length > 1) return null;
  const team = current[0];
  const [coaches, players] = await Promise.all([getCoachMemberships(team.id, 0, 1), getPlayerMemberships(team.id, 0, 1)]);
  const href = "/admin/teams/" + team.id;
  if (!coaches.items.length) return { href: href + "#pridat-trenera", label: "Přiřadit trenéra · " + team.displayName };
  if (!players.items.length) return { href: href + "#pridat-hrace", label: "Doplnit soupisku · " + team.displayName };
  return null;
}

function AdminContent() {
  const setup = useResource(nextSetupStep);
  const { context } = useAuth();
  return (
    <section className="club-page">
      <header className="admin-page-heading"><h1>Administrace</h1><Link className="button" href="/calendar/new">Naplánovat akci</Link></header>
      <ResourceView {...setup}>{(step) => step && <div className="setup-next">
        <strong>První tým v sezóně</strong>
        <Link className="text-button" href={step.href}>{step.label} <ClubIcon name="chevron" /></Link>
      </div>}</ResourceView>
      <div className="admin-overview">
        {adminGroups.map(({ title, paths }) => {
          const sections = adminSections.filter(({ href, capability }) => paths.includes(href) && context?.capabilities.includes(capability));
          if (!sections.length) return null;
          return <section key={title}>
            <h2>{title}</h2>
            <ul className="navigation-list">
              {sections.map(({ href, name, description }) => (
                <li key={href}>
                  <Link href={href}>
                    <span><strong>{name}</strong><small>{description}</small></span>
                    <ClubIcon name="chevron" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>;
        })}
      </div>
    </section>
  );
}

export function AdminHome() {
  return <AccessGate completeProfile standardAccount capability="MANAGE_CLUB"><AdminContent /></AccessGate>;
}
