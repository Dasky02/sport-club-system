import MockAdapter from "axios-mock-adapter";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@/api/api";
import type { AccountContext, UserResponse } from "@/api/types";
import { AuthProvider } from "@/context/AuthContext";
import { SaveNoticeProvider } from "../SaveNotice";
import { adminContext, adminUser, completeUser, pendingUser, person, userContext } from "@/test/fixtures";
import { SeasonsManager } from "./SeasonsManager";
import { AdminTableScope, clearTableViews } from "./tableView";
import { PlayersManager } from "./PlayersManager";
import { MembershipsManager } from "./MembershipsManager";
import { TeamList, TeamRoster } from "./TeamViews";
import { intervalError } from "./Fields";
import { ResourceView, useResource } from "./Resource";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin", useRouter: () => ({ push: vi.fn() }) }));
let mock: MockAdapter;
let identity: UserResponse;
let context: AccountContext;
const empty = { items: [], page: 0, size: 20, totalElements: "0", totalPages: 0 };
const fullContext: AccountContext = { ...adminContext, capabilities: ["MANAGE_CLUB", "MANAGE_SPORTS", "MANAGE_SEASONS", "MANAGE_TEAMS", "MANAGE_PLAYERS", "MANAGE_MEMBERSHIPS"] };
const season = { id: "season", name: "2026/2027", startsOn: "2026-07-01", endsOn: "2027-07-01", archived: false };
const team = { id: "team", teamId: "base", seasonId: "season", sportId: "sport", sportName: "Fotbal", teamName: "U15", displayName: "U15 2026", isClubTeam: true, seasonName: season.name, startsOn: season.startsOn, endsOn: season.endsOn, archived: false };
const pageOf = <T,>(items: T[]) => ({ ...empty, items, totalElements: String(items.length), totalPages: items.length ? 1 : 0 });

beforeEach(() => {
  mock = new MockAdapter(apiClient); identity = adminUser; context = fullContext;
  mock.onGet("/auth/me").reply(() => [200, identity]);
  mock.onGet("/me/context").reply(() => [200, context]);
  mock.onGet("/auth/csrf").reply(200, { token: "csrf", headerName: "X-CSRF-TOKEN" });
});
afterEach(() => { mock.restore(); vi.restoreAllMocks(); });

function view(node: React.ReactNode) { return render(<AuthProvider><SaveNoticeProvider>{node}</SaveNoticeProvider></AuthProvider>); }

describe("P2 přístup a formuláře", () => {
  it("USER neotevře administraci hráčů a neodešle chráněné dotazy", async () => {
    identity = completeUser; context = userContext; view(<PlayersManager />);
    await screen.findByRole("heading", { name: "Na tuto stránku nemáte přístup." });
    expect(mock.history.get.map(r => r.url)).not.toContain("/persons");
    expect(mock.history.get.map(r => r.url)).not.toContain("/players");
  });
  it("PENDING nedostane seznam týmů", async () => {
    identity = pendingUser; context = userContext; view(<TeamList />);
    await screen.findByRole("heading", { name: "Nejprve doplňte osobní údaje." });
    expect(mock.history.get.map(r => r.url)).not.toContain("/team-seasons");
  });
  it("po návratu obnoví hledání hráčů pouze pro původní účet", async () => {
    mock.onGet("/players").reply(200, pageOf([{ id: "p", personId: "person", firstName: "Jan", lastName: "Testovací", birthDate: "2012-01-01" }]));
    mock.onGet("/persons").reply(200, empty);
    const open = (actor: string) => view(<AdminTableScope.Provider value={actor + ":/admin/players"}>
      <PlayersManager />
    </AdminTableScope.Provider>);
    const first = open("first");
    fireEvent.change(await screen.findByRole("searchbox"), { target: { value: "testovaci" } });
    first.unmount();
    const other = open("second");
    expect(await screen.findByRole("searchbox")).toHaveValue("");
    other.unmount();
    const back = open("first");
    expect(await screen.findByRole("searchbox")).toHaveValue("testovaci");
    back.unmount();
    clearTableViews();
    open("first");
    expect(await screen.findByRole("searchbox")).toHaveValue("");
  });
  it("hledá bez diakritiky a řadí i hráče z další stránky API", async () => {
    const firstPage = Array.from({ length: 100 }, (_, index) => ({
      id: `player-${index}`, personId: `person-${index}`, firstName: "Karel", lastName: `Ukázka ${index}`, birthDate: "2012-01-01",
    }));
    const lastPlayer = { id: "last", personId: "last-person", firstName: "Žofie", lastName: "Závodní", birthDate: "2013-01-01" };
    mock.onGet("/persons").reply(200, empty);
    mock.onGet("/players").reply(({ params }) => [200, {
      page: params.page, size: 100, totalPages: 2, totalElements: "101", items: params.page === 0 ? firstPage : [lastPlayer],
    }]);
    view(<PlayersManager />);
    const table = within(await screen.findByRole("region", { name: "Evidovaní hráči" }));
    const filter = table.getByRole("searchbox", { name: "Hledat v tabulce" });
    expect(table.queryByRole("row", { name: "Žofie Závodní" })).not.toBeInTheDocument();
    fireEvent.change(filter, { target: { value: "zofie zavodni" } });
    await table.findByRole("row", { name: "Žofie Závodní" });
    expect(table.getAllByRole("rowheader")).toHaveLength(1);
    fireEvent.click(table.getByRole("button", { name: "Vymazat hledání" }));
    const heading = table.getByRole("columnheader", { name: /Jméno/ });
    fireEvent.click(heading);
    fireEvent.click(heading);
    await waitFor(() => expect(table.getAllByRole("rowheader")[0]).toHaveTextContent("Žofie"));
    expect(mock.history.get.filter(({ url }) => url === "/players").map(({ params }) => params.page)).toEqual([0, 1]);
  });
  it("ukládá kontakt z panelu hráče a zachová aktualizovaný telefon v úplném PUT", async () => {
    let profile = { ...person, firstName: "Jan", lastName: "Hráč", birthDate: "2012-01-01", email: "puvodni@example.test", phone: null as string | null };
    mock.onGet("/players").reply(200, pageOf([{ id: "player", personId: profile.id, firstName: profile.firstName, lastName: profile.lastName, birthDate: profile.birthDate }]));
    mock.onGet("/persons").reply(() => [200, pageOf([profile])]);
    mock.onGet(`/persons/${profile.id}`).reply(() => [200, profile]);
    mock.onPut(`/persons/${profile.id}`).reply((request) => {
      profile = { ...profile, ...JSON.parse(request.data as string) };
      return [200, profile];
    });
    const actor = userEvent.setup();
    view(<PlayersManager />);
    const table = within(await screen.findByRole("region", { name: "Evidovaní hráči" }));
    await actor.click(table.getByRole("gridcell", { name: profile.email }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await actor.click(table.getByRole("button", { name: "Upravit" }));
    const form = within(await screen.findByRole("dialog"));
    const editor = form.getByRole("textbox", { name: "E-mail" });
    profile = { ...profile, phone: "+420 000 000 001" };
    fireEvent.change(editor, { target: { value: "novy@example.test" } });
    await actor.click(form.getByRole("button", { name: "Uložit změny" }));
    expect(await screen.findByText("Osobní údaje byly uloženy.", { selector: '[role="status"] *' })).toBeVisible();
    expect(mock.history.put).toHaveLength(1);
    expect(JSON.parse(mock.history.put[0].data as string)).toEqual({
      firstName: "Jan", lastName: "Hráč", birthDate: "2012-01-01", email: "novy@example.test", phone: "+420000000001",
    });
    const updatedGrid = await screen.findByRole("grid", { name: "Evidovaní hráči" });
    expect(await within(updatedGrid).findByRole("gridcell", { name: "novy@example.test" })).toBeVisible();
  });
  it("aktivní CHILD načte vlastní povolenou soupisku bez historického filtru a správy", async () => {
    identity = { ...completeUser, accountType: "CHILD" }; context = { ...userContext, accountType: "CHILD", ownPlayerId: "own-player", teamContexts: [{ teamSeasonId: "team", capabilities: ["READ_TEAM"] }] };
    mock.onGet("/team-seasons/team").reply(200, team);
    mock.onGet("/team-seasons/team/players").reply(200, pageOf([{ playerId: "other-player", membershipId: "membership", firstName: "Spoluhráč", lastName: "Testovací", validFrom: season.startsOn, validTo: null }]));
    view(<TeamRoster id="team" />);
    await screen.findByRole("heading", { name: team.displayName });
    expect(screen.queryByLabelText("Soupiska ke dni")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Spravovat členství" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Profil a členství" })).not.toBeInTheDocument();
    expect(mock.history.get.find(r => r.url === "/team-seasons/team/players")?.params).toEqual({ page: 0, size: 20, on: undefined });
  });
  it("vytvoří sezónu a archivuje ji teprve po potvrzení, bez DELETE", async () => {
    let seasons: typeof season[] = [];
    mock.onGet("/seasons").reply(() => [200, pageOf(seasons)]);
    mock.onPost("/seasons").reply(r => { seasons = [{ ...season, ...JSON.parse(r.data as string) }]; return [201, seasons[0]]; });
    mock.onGet("/seasons/season/archive-blockers").reply(200, empty);
    mock.onPost("/seasons/season/archive").reply(() => { seasons = [{ ...seasons[0], archived: true }]; return [200, seasons[0]]; });
    const actor = userEvent.setup(); view(<SeasonsManager />);
    await screen.findByText("Zatím nejsou vytvořené žádné sezóny.");
    await actor.click(await screen.findByRole("button", { name: "Nová sezóna" }));
    await actor.type(screen.getByLabelText("Název sezóny"), season.name);
    fireEvent.change(screen.getByLabelText("Začátek sezóny"), { target: { value: season.startsOn } });
    fireEvent.change(screen.getByLabelText("Konec sezóny"), { target: { value: season.endsOn } });
    await actor.click(screen.getByRole("button", { name: "Vytvořit sezónu" }));
    let card = (await screen.findByRole("rowheader", { name: season.name })).closest<HTMLElement>('[role="row"]')!;
    await actor.click(within(card).getByRole("button", { name: "Archivovat sezónu" }));
    expect(mock.history.post).toHaveLength(1);
    await actor.click(await within(await screen.findByRole("dialog", { name: "Archivace sezóny" })).findByRole("button", { name: "Potvrdit archivaci" }));
    await screen.findByText("Archivovaná"); card = screen.getByRole("rowheader", { name: season.name }).closest<HTMLElement>('[role="row"]')!;
    await actor.click(within(card).getByRole("rowheader", { name: season.name }));
    expect(screen.queryByLabelText("Název sezóny")).not.toBeInTheDocument();
    expect(mock.history.delete).toHaveLength(0);
  });
  it("nový offline hráč odešle jediný atomický request bez přihlašovacích nebo rodičovských polí", async () => {
    mock.onGet("/persons").reply(200, empty); mock.onGet("/players").reply(200, empty);
    mock.onPost("/players").reply(201, { id: "player" });
    const actor = userEvent.setup(); view(<PlayersManager />);
    await actor.click(await screen.findByRole("button", { name: "Přidat hráče" }));
    const form = await screen.findByRole("form", { name: "Nový hráč" });
    await actor.type(within(form).getByLabelText("Jméno", { exact: true }), "Jan");
    await actor.type(within(form).getByLabelText("Příjmení", { exact: true }), "Testovací");
    fireEvent.change(within(form).getByLabelText("Datum narození"), { target: { value: "2012-01-01" } });
    await actor.click(within(form).getByRole("button", { name: "Vytvořit hráče" }));
    await waitFor(() => expect(mock.history.post).toHaveLength(1));
    expect(mock.history.post[0].url).toBe("/players");
    expect(JSON.parse(mock.history.post[0].data as string)).toEqual({ person: { firstName: "Jan", lastName: "Testovací", birthDate: "2012-01-01", email: null, phone: null } });
  });
  it("hráče z evidované osoby propojí jen přes výslovně vybrané personId", async () => {
    mock.onGet("/persons").reply(200, pageOf([{ ...person, birthDate: "2000-01-01" }]));
    mock.onGet("/players").reply(200, empty); mock.onPost("/players").reply(201, { id: "player" });
    const actor = userEvent.setup(); view(<PlayersManager />);
    await actor.click(await screen.findByRole("button", { name: "Přidat hráče" }));
    const form = await screen.findByRole("form", { name: "Nový hráč" });
    await actor.selectOptions(within(form).getByLabelText("Založení hráče"), "existing");
    await actor.selectOptions(within(form).getByLabelText("Evidovaná osoba"), person.id);
    await actor.click(within(form).getByRole("button", { name: "Vytvořit hráče" }));
    await waitFor(() => expect(mock.history.post).toHaveLength(1));
    expect(JSON.parse(mock.history.post[0].data as string)).toEqual({ personId: person.id });
  });
  it("spoluhráč má týmový detail bez dotazu na soukromý profil", async () => {
    identity = completeUser;
    context = { ...userContext, ownPlayerId: "other", teamContexts: [{ teamSeasonId: "team", capabilities: ["READ_TEAM"] }] };
    mock.onGet("/team-seasons/team").reply(200, team);
    mock.onGet("/team-seasons/team/players").reply(200, pageOf([{ playerId: "player", membershipId: "membership", firstName: "Jan", lastName: "Testovací", validFrom: season.startsOn, validTo: null }]));
    mock.onGet("/team-seasons/team/players/player/profile").reply(200, {
      periods: [{ validFrom: season.startsOn, validTo: null }],
      values: [{ definitionId: "goals", name: "Góly", value: "4" }],
    });
    mock.onGet("/team-seasons/team/players/player/performance").reply(200, [
      { competitionSeasonId: "league", competitionName: "Liga U15", wins: 3, draws: 1, losses: 2 },
    ]);
    mock.onGet("/conversations/teams/team/candidates?playerId=player").reply(200, pageOf([{ userId: "account", displayName: "Jan Testovací" }]));
    view(<TeamRoster id="team" />);
    fireEvent.click(await screen.findByRole("button", { name: "Jan Testovací" }));
    expect(await screen.findByRole("button", { name: "Zahájit konverzaci" })).toBeVisible();
    expect(await screen.findByRole("link", { name: "Liga U15" })).toHaveAttribute("href", "/competitions/league");
    expect(await screen.findByText("Góly")).toBeVisible();
    expect(screen.getByText("Starty").parentElement).toHaveTextContent("6");
    expect(mock.history.get.some(r => r.url === "/players/player")).toBe(false);
  });
  it("trenérova soupiska neposílá historický datum filtr a zobrazuje jen minimální údaje", async () => {
    identity = completeUser; context = { ...userContext, teamContexts: [{ teamSeasonId: "team", coach: true, capabilities: ["READ_TEAM"] }] };
    mock.onGet("/team-seasons/team").reply(200, team);
    mock.onGet("/team-seasons/team/players").reply(200, pageOf([{ playerId: "player", membershipId: "membership", firstName: "Jan", lastName: "Testovací", validFrom: season.startsOn, validTo: null }]));
    view(<TeamRoster id="team" />);
    expect(await screen.findByRole("link", { name: /Jan Testovací/ })).toHaveAttribute("href", "/players/player");
    expect(screen.queryByLabelText("Soupiska ke dni")).not.toBeInTheDocument();
    expect(mock.history.get.find(r => r.url === "/team-seasons/team/players")?.params).toEqual({ page: 0, size: 20, on: undefined });
    expect(screen.queryByText("2000-01-01")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Spravovat členství" })).not.toBeInTheDocument();
  });
  it("konflikt členství zachová rozepsaný interval a neopakuje mutaci", async () => {
    mock.onGet("/team-seasons/team").reply(200, team);
    mock.onGet("/players").reply(200, pageOf([{ id: "player", personId: "p", firstName: "Jan", lastName: "Testovací", birthDate: "2012-01-01" }]));
    mock.onGet("/admin/coach-candidates").reply(200, pageOf([{ id: adminUser.id, username: adminUser.username, firstName: "Jan", lastName: "Správce" }]));
    mock.onGet("/team-seasons/team/player-memberships").reply(200, empty);
    mock.onGet("/team-seasons/team/coach-memberships").reply(200, empty);
    mock.onPost("/team-seasons/team/player-memberships").reply(409, { timestamp: "2026-10-27T10:00:00Z", code: "MEMBERSHIP_OVERLAP", message: "private database detail" });
    const actor = userEvent.setup(); view(<MembershipsManager id="team" />);
    await actor.click(await screen.findByRole("button", { name: "Přidat hráče" }));
    const form = await screen.findByRole("dialog", { name: "Přidat hráče" });
    await actor.selectOptions(within(form).getByLabelText("Hráč"), "player");
    await actor.click(screen.getByRole("button", { name: "Přidat hráče do týmu" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("překrývá");
    expect(within(form).getByLabelText("Hráč")).toHaveValue("player");
    expect(within(form).getByLabelText("Začátek členství")).toHaveValue(season.startsOn);
    expect(mock.history.post).toHaveLength(1);
    expect(JSON.parse(mock.history.post[0].data as string)).toEqual({ playerId: "player", validFrom: season.startsOn, validTo: null });
    expect(screen.queryByText("private database detail")).not.toBeInTheDocument();
  });
});

describe("intervaly a opožděné odpovědi", () => {
  it.each([
    ["2026-07-01", null, false], ["2026-07-01", "2027-07-01", false],
    ["2027-07-01", null, true], ["2026-06-30", null, true], ["2026-07-01", "2026-07-01", true],
  ] as const)("validuje vyloučený konec %s / %s", (from, to, invalid) => {
    expect(Boolean(intervalError(from, to, season.startsOn, season.endsOn))).toBe(invalid);
  });
  it("opožděná odpověď předchozího týmu nepřepíše nový výběr", async () => {
    let finish: (value: string) => void = () => {};
    const oldLoad = () => new Promise<string>(resolve => { finish = resolve; });
    const newLoad = () => Promise.resolve("Nový tým");
    function Probe({ load }: { load: () => Promise<string> }) {
      const { resource, reload } = useResource(load);
      return <ResourceView resource={resource} reload={reload}>{value => <p>{value}</p>}</ResourceView>;
    }
    const result = render(<Probe load={oldLoad} />);
    result.rerender(<Probe load={newLoad} />);
    await screen.findByText("Nový tým"); finish("Původní tým");
    await waitFor(() => expect(screen.queryByText("Původní tým")).not.toBeInTheDocument());
    expect(screen.getByText("Nový tým")).toBeInTheDocument();
  });
});
