import { render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { getAccountContext, getClubSetupStatus } from "@/api/club";
import type { AccountContext, UserResponse } from "@/api/types";
import { adminContext, adminUser, completeUser, pendingUser, userContext } from "@/test/fixtures";
import { Help } from "./Help";
import { GET } from "./content/route";

let user: UserResponse | null;
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ initialized: true, user }) }));
vi.mock("@/api/club", () => ({ getAccountContext: vi.fn(), getClubSetupStatus: vi.fn() }));
afterEach(() => vi.unstubAllGlobals());

async function check(identity: UserResponse | null, context: AccountContext, titles: string[]) {
  user = identity;
  vi.stubGlobal("fetch", GET);
  vi.mocked(getAccountContext).mockResolvedValue(context);
  vi.mocked(getClubSetupStatus).mockResolvedValue({ completed: true, available: false, clubName: "Klub" });
  render(<Help />);
  const nav = await screen.findByRole("navigation", { name: "Obsah nápovědy" });
  const expected = [...titles, "Zapomenuté heslo", "Nejčastější potíže"];
  expect(within(nav).getAllByRole("link").map((link) => link.textContent)).toEqual(expected);
  expect(within(nav).getAllByRole("link").every((link) => /^\/help\/[a-z-]+$/.test(link.getAttribute("href") ?? ""))).toBe(true);
}

const team = { teamSeasonId: "team", capabilities: [] as "READ_TEAM"[], coach: true };
const combined = { ...adminContext, ownPlayerId: "player", teamContexts: [team],
  children: [{ playerId: "child", displayName: "Hráč", capabilities: [] as "READ_CHILD"[] }] };

it("host vidí přihlášení", () => check(null, userContext, ["Registrace a přihlášení"]));
it("nedokončený účet vidí onboarding", () => check(pendingUser, userContext, ["Dokončení profilu"]));
it("trenér bez správy vidí trénování", () => check(completeUser, { ...userContext, teamContexts: [team] },
  ["Přehled a zprávy", "Trenér"]));
it("spojuje vazby správce", () => check(adminUser, combined,
  ["Přehled a zprávy", "Administrátor", "Jak nastavit statistiku", "Jak nastavit formát zápasu", "Trenér", "Hráč", "Rodič nebo zákonný zástupce"]));
it("dětské omezení má přednost", () => check({ ...completeUser, accountType: "CHILD" },
  { ...combined, accountType: "CHILD" }, ["Přehled a zprávy", "Hráč", "Dítě s vlastním účtem"]));
