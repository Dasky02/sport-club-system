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

async function check(identity: UserResponse | null, context: AccountContext, topics: string[]) {
  user = identity;
  vi.stubGlobal("fetch", GET);
  vi.mocked(getAccountContext).mockResolvedValue(context);
  vi.mocked(getClubSetupStatus).mockResolvedValue({ completed: true, available: false, clubName: "Klub" });
  render(<Help />);
  const nav = await screen.findByRole("navigation", { name: "Obsah nápovědy" });
  expect(within(nav).getAllByRole("link").map((link) => link.getAttribute("href")))
    .toEqual([...topics, "bezpecnost", "potize"].map((id) => `/help/${id}`));
}

const team = { teamSeasonId: "team", capabilities: [] as "READ_TEAM"[], coach: true };
const combined = { ...adminContext, ownPlayerId: "player", teamContexts: [team],
  children: [{ playerId: "child", displayName: "Hráč", capabilities: [] as "READ_CHILD"[] }] };

const memberTopics = ["ucet", "tabulky", "obnova-hesla"];
const inboxTopics = ["oznameni", "zpravy"];

it("host vidí přihlášení", () => check(null, userContext, ["prihlaseni", "obnova-hesla"]));
it("nedokončený účet vidí onboarding", () => check(pendingUser, userContext, ["profil", "obnova-hesla"]));
it("člen bez týmu vidí obecné postupy a vlastní příspěvky", () => check(completeUser, userContext,
  [...memberTopics, "kalendar", ...inboxTopics, "prispevky"]));
it("trenér bez správy vidí trénování", () => check(completeUser, { ...userContext, teamContexts: [team] },
  [...memberTopics, "kalendar", "soupisky", "trener", "planovani-akci", "ucast-a-dochazka",
    ...inboxTopics, "prispevky", "vysledky-zapasu", "poradi", "zapis-statistik"]));
it("spojuje vazby správce", () => check(adminUser, combined,
  [...memberTopics, "kalendar", "hrac", "rodic", "soupisky", "trener", "planovani-akci", "ucast-a-dochazka",
    ...inboxTopics, "prispevky", "sprava-prispevku", "spravce", "sporty-a-sezony", "sprava-tymu",
    "osoby-a-hraci", "sprava-uctu", "zastupci", "vysledky-zapasu", "poradi", "zapis-statistik",
    "formaty-zapasu", "souteze", "definice-statistik"]));
it("dětské omezení má přednost", () => check({ ...completeUser, accountType: "CHILD" },
  { ...combined, accountType: "CHILD" },
  [...memberTopics, "kalendar", "hrac", "dite", "soupisky", ...inboxTopics, "poradi"]));

it("zobrazí postup a označí aktivní téma v příslušné sekci", async () => {
  user = adminUser;
  vi.stubGlobal("fetch", GET);
  vi.mocked(getAccountContext).mockResolvedValue(adminContext);
  vi.mocked(getClubSetupStatus).mockResolvedValue({ completed: true, available: false, clubName: "Klub" });
  render(<Help topic="sprava-prispevku" />);
  const article = await screen.findByRole("article", { name: "Vystavení příspěvku, úhrady a storna" });
  const jumps = within(article).getByRole("navigation", { name: "Na této stránce" });
  for (const link of within(jumps).getAllByRole("link")) {
    expect(document.getElementById(link.getAttribute("href")!.slice(1))).toHaveTextContent(link.textContent!);
  }
  expect(within(article).getByRole("button", { name: /Zvětšit ukázku: Před zrušením/ })).toBeVisible();
  expect(article.querySelector('a[target="_blank"]')).toBeNull();
  expect(within(article).getByRole("img", { name: /Před zrušením/ })).toHaveAttribute("src", "/guides/cancel-fee.png");
  expect(within(article).getByRole("heading", { name: "Při ukládání platby vypadlo spojení" })).toBeVisible();
  expect(within(article).getByRole("link", { name: "Členských příspěvcích" })).toHaveAttribute("href", "/admin/fees");
  const nav = within(screen.getByRole("navigation", { name: "Obsah nápovědy" }));
  expect(nav.getByText("Zprávy a příspěvky")).toBeVisible();
  expect(nav.getByRole("link", { name: "Vystavení příspěvku, úhrady a storna" })).toHaveAttribute("aria-current", "page");
});
