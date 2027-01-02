import MockAdapter from "axios-mock-adapter";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { apiClient } from "@/api/api";
import { adminContext, adminUser } from "@/test/fixtures";
import { AuthProvider } from "@/context/AuthContext";
import { SaveNoticeProvider } from "../SaveNotice";
import { ConversationShell } from "../conversations/ConversationList";
import { TeamCompetitions } from "./CompetitionStandings";
import { StatisticDefinitions } from "./StatisticDefinitions";
import { TeamsManager } from "./TeamsManager";

vi.mock("next/navigation", () => ({
  useParams: () => ({ conversationId: "chat" }),
  usePathname: () => "/admin",
  useRouter: () => ({ push: vi.fn() }),
}));

const list = (items: unknown[]) => ({
  items, page: 0, size: 20, totalElements: String(items.length), totalPages: items.length ? 1 : 0,
});
const sports = [{ id: "a", name: "Fotbal", active: true }, { id: "b", name: "Basketbal", active: true }];
let mock: MockAdapter;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  mock.onGet("/auth/me").reply(200, adminUser);
  mock.onGet("/me/context").reply(200, adminContext);
  mock.onGet("/sports").reply(200, list(sports));
});
afterEach(() => mock.restore());

function view(node: React.ReactNode) {
  return render(<AuthProvider><SaveNoticeProvider>{node}</SaveNoticeProvider></AuthProvider>);
}

it("nabídne správu členství jen u klubového týmu", async () => {
  mock.onGet("/teams").reply(200, list([]));
  mock.onGet("/seasons").reply(200, list([]));
  const common = { seasonName: "2026", sportName: "Fotbal", archived: false };
  mock.onGet("/team-seasons").reply(200, list([
    { ...common, id: "own", displayName: "Domácí", isClubTeam: true },
    { ...common, id: "away", displayName: "Hosté", isClubTeam: false },
  ]));
  view(<TeamsManager />);
  const link = await screen.findByRole("link", { name: "Spravovat členství" });
  expect(link).toHaveAttribute("href", "/admin/teams/own");
  expect(screen.getAllByRole("link", { name: "Zobrazit soupisku" })).toHaveLength(2);
  expect(screen.getByText("založte otevřenou sezónu")).toBeVisible();
});

it("po změně sportu nenačte do seznamu staré definice", async () => {
  const definition = (id: string, name: string) => ({
    id, sportName: "Fotbal", active: true, version: "1",
    current: { specification: { name, valueType: "INTEGER", aggregation: "SUM" } },
  });
  mock.onGet("/statistic-definitions").reply(({ params }) => [
    200, list(params.sportId === "b" ? [] : [definition("goals", "Góly")]),
  ]);
  view(<StatisticDefinitions />);
  await screen.findByText("Góly");
  fireEvent.change(screen.getByLabelText("Filtr sportu"), { target: { value: "b" } });
  expect(await screen.findByText("Zatím nejsou žádné definice statistik.")).toBeVisible();
  expect(screen.queryByText("Góly")).toBeNull();
});

it("ponechá shodné pořadí podle serveru a zvýrazní vlastní tým", async () => {
  mock.onGet("/team-seasons/own/competitions").reply(200, list([{ id: "league", competitionName: "Liga" }]));
  const score = { rank: 1, played: 1, wins: 0, losses: 0, draws: 1, scoreFor: 2, scoreAgainst: 2, points: "1" };
  mock.onGet("/competition-seasons/league/standings").reply(200, { rows: [
    { ...score, displayName: "Hosté", teamSeasonId: "away" },
    { ...score, displayName: "Domácí", teamSeasonId: "own" },
  ] });
  view(<TeamCompetitions id="own" />);
  const table = await screen.findByRole("region", { name: "Tabulka soutěže" });
  const rows = within(table).getAllByRole("row").slice(1);
  expect(rows.map(row => row.firstElementChild?.textContent)).toEqual(["1", "1"]);
  expect(rows[0]).toHaveTextContent("Hosté");
  expect(rows[1]).toHaveClass("current-team");
});

it("vyhledá archivovanou konverzaci bez diakritiky a ukáže nepřečtené zprávy", async () => {
  mock.onGet("/conversations").reply(200, list([{
    id: "chat", title: "Příprava", team: { name: "Tým", seasonName: "2026" },
    readOnly: true, unreadCount: 2,
  }]));
  view(<ConversationShell><p>Detail</p></ConversationShell>);
  const link = await screen.findByRole("link", { name: "Příprava, nepřečteno 2" });
  expect(link).toHaveAttribute("aria-current", "page");
  expect(link).toHaveTextContent("Pouze ke čtení");
  const search = screen.getByRole("searchbox");
  fireEvent.change(search, { target: { value: "jiné" } });
  expect(screen.queryByRole("link", { name: /Příprava/ })).toBeNull();
  fireEvent.change(search, { target: { value: "priprava" } });
  expect(screen.getByRole("link", { name: /Příprava/ })).toHaveAttribute("href", "/messages/chat");
});
