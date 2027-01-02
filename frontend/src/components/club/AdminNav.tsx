"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { Capability } from "@/api/types";
import { useAuth } from "@/context/AuthContext";

export const adminSections: { href: string; name: string; capability: Capability; description: string }[] = [
  { href: "/admin/sports", name: "Sporty", capability: "MANAGE_SPORTS", description: "Založení, přejmenování a deaktivace sportů" },
  { href: "/admin/seasons", name: "Sezóny", capability: "MANAGE_SEASONS", description: "Termíny sezón a archivace" },
  { href: "/admin/teams", name: "Týmy a členství", capability: "MANAGE_TEAMS", description: "Týmy, soupisky a přiřazení trenérů" },
  { href: "/admin/players", name: "Hráči a osoby", capability: "MANAGE_PLAYERS", description: "Hráčské profily, osoby a rodičovské vazby" },
  { href: "/admin/accounts", name: "Přístupové účty", capability: "MANAGE_ACCOUNTS", description: "Oprávnění, propojení osob a aktivace dětských účtů" },
  { href: "/admin/login-notice", name: "Oznámení při přihlášení", capability: "MANAGE_CLUB", description: "Veřejná zpráva na přihlašovací stránce" },
  { href: "/admin/match-formats", name: "Formáty zápasu", capability: "MANAGE_CLUB", description: "Hrací části, vyhodnocení a přátelské kontumace" },
  { href: "/admin/competitions", name: "Soutěže a ročníky", capability: "MANAGE_CLUB", description: "Pravidla bodování a přihlášky týmů" },
  { href: "/admin/statistic-definitions", name: "Definice statistik", capability: "MANAGE_CLUB", description: "Typy hodnot, agregace a historické verze" },
  { href: "/admin/fees", name: "Členské příspěvky", capability: "MANAGE_CLUB", description: "Předpisy, úhrady a storna" },
];

export const adminGroups = [
  { title: "Klub a sezóna", paths: ["/admin/sports", "/admin/seasons", "/admin/teams"] },
  { title: "Lidé a přístupy", paths: ["/admin/players", "/admin/accounts", "/admin/login-notice"] },
  { title: "Soutěže", paths: ["/admin/competitions", "/admin/match-formats", "/admin/statistic-definitions"] },
  { title: "Finance", paths: ["/admin/fees"] },
];

export function AdminNav() {
  const { context } = useAuth();
  const pathname = usePathname();
  const sections = adminSections.filter(({ capability }) => context?.capabilities.includes(capability));
  const router = useRouter();
  if (!sections.length || pathname === "/admin") return null;


  return (
    <nav className="club-admin-nav" aria-label="Sekce administrace">
      <label className="admin-section-picker">
        <span className="visually-hidden">Sekce administrace</span>
        <select value="" onChange={(event) => router.push(event.target.value)}>
          <option value="" disabled>Přejít do jiné sekce…</option>
          <option value="/admin">Přehled administrace</option>
          {adminGroups.map(({ title, paths }) => <optgroup key={title} label={title}>
            {sections.filter(({ href }) => paths.includes(href)).map(({ href, name }) =>
              <option key={href} value={href}>{name}</option>)}
          </optgroup>)}
        </select>
      </label>
      <ul>
        {sections.map(({ href, name }) => <li key={href}>
          <Link href={href} aria-current={pathname === href ? "page" : pathname.startsWith(href + "/") ? "location" : undefined}>
            {name}
          </Link>
        </li>)}
      </ul>
    </nav>
  );
}
