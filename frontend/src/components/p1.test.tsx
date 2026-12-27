import MockAdapter from "axios-mock-adapter";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@/api/api";
import type { AccountContext, SportResponse, UserResponse } from "@/api/types";
import { AuthProvider } from "@/context/AuthContext";
import { adminContext, adminUser, completeUser, pendingUser, person, userContext } from "@/test/fixtures";
import { LoginNotice } from "./LoginNotice";
import { PersonProfile } from "./PersonProfile";
import { ClubSetup } from "./ClubSetup";
import { SportsManager } from "./SportsManager";
import { SaveNoticeProvider } from "./SaveNotice";
import { SiteHeader } from "./SiteHeader";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }), usePathname: () => "/dashboard" }));

let mock: MockAdapter;
let identity: UserResponse;
let context: AccountContext;
const emptyPage = { items: [], page: 0, size: 20, totalElements: "0", totalPages: 0 };
const renderSports = () => render(<AuthProvider><SaveNoticeProvider><SportsManager /></SaveNoticeProvider></AuthProvider>);
beforeEach(() => {
  mock = new MockAdapter(apiClient);
  identity = { ...pendingUser };
  context = { ...userContext };
  mock.onGet("/auth/me").reply(() => [200, identity]);
  mock.onGet("/me/context").reply(() => [200, context]);
  mock.onGet("/me/person-link-request").reply(200, { linked: false, requestState: null });
  mock.onGet("/auth/csrf").reply(200, { token: "csrf", headerName: "X-CSRF-TOKEN", parameterName: "_csrf" });
});
afterEach(() => { mock.restore(); vi.restoreAllMocks(); });

describe("P1 person onboarding", () => {
  it("odmítne krátký český telefon před odesláním a přijme různé skupiny číslic", async () => {
    mock.onPost("/me/person").reply(201, person);
    render(<AuthProvider><PersonProfile /></AuthProvider>);
    const phone = await screen.findByLabelText("Telefon (nepovinný)");
    fireEvent.change(screen.getByLabelText("Jméno"), { target: { value: "Jan" } });
    fireEvent.change(screen.getByLabelText("Příjmení"), { target: { value: "Test" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /Souhlasím se zpracováním/ }));
    fireEvent.change(phone, { target: { value: "+420 777 12" } });
    fireEvent.click(screen.getByText("Uložit osobní údaje"));
    expect(screen.getByText(/musí být 9 číslic/)).toBeVisible();
    expect(mock.history.post).toHaveLength(0);
    fireEvent.change(phone, { target: { value: "+420 777 12 25 36" } });
    fireEvent.click(screen.getByText("Uložit osobní údaje"));
    await waitFor(() => expect(mock.history.post).toHaveLength(1));
    expect(JSON.parse(mock.history.post[0].data).phone).toBe("+420777122536");
  });

  it("uloží skutečnou vlastní osobu bez privilegovaných polí a obnoví profil i kontext", async () => {
    mock.onPost("/me/person").reply(() => { identity = completeUser; return [201, person]; });
    mock.onGet("/me/person").reply(200, person);
    const actor = userEvent.setup();
    render(<AuthProvider><PersonProfile /></AuthProvider>);
    await screen.findByRole("heading", { name: "Vaše osobní údaje" });
    expect(mock.history.get.filter((request) => request.url === "/me/person")).toHaveLength(0);
    const checkbox = screen.getByRole("checkbox", { name: /Souhlasím se zpracováním/ });
    expect(checkbox).not.toBeChecked();
    expect(checkbox).toBeRequired();
    const policy = screen.getByRole("link", { name: "Zásady zpracování osobních údajů" });
    expect(policy).toHaveAttribute("href", "/privacy-policy");
    expect(policy).toHaveAttribute("target", "_blank");
    await actor.type(screen.getByLabelText("Jméno", { exact: true }), "  Jan  ");
    await actor.type(screen.getByLabelText("Příjmení"), "Novák");
    await actor.click(screen.getByRole("button", { name: "Uložit osobní údaje" }));
    expect(mock.history.post).toHaveLength(0);
    await actor.click(screen.getByRole("checkbox", { name: /Souhlasím se zpracováním/ }));
    await actor.click(screen.getByRole("button", { name: "Uložit osobní údaje" }));
    await screen.findByRole("heading", { name: "Jan Novák" });
    expect(screen.queryByRole("button", { name: "Uložit osobní údaje" })).not.toBeInTheDocument();
    expect(JSON.parse(mock.history.post[0].data as string)).toEqual({ privacyAcknowledged: true, firstName: "Jan", lastName: "Novák", birthDate: null, email: null, phone: null });
    expect(mock.history.get.filter((request) => request.url === "/auth/me")).toHaveLength(2);
    expect(mock.history.get.filter((request) => request.url === "/me/context")).toHaveLength(2);
  });

  it("zachová údaje při serverové validaci a nikdy nevykreslí rejectedValue/details", async () => {
    mock.onPost("/me/person").reply(400, { timestamp: "2026-10-27T10:00:00Z", code: "VALIDATION_ERROR", message: "secret", details: "secret", fieldErrors: [{ field: "firstName", code: "Size", message: "secret", rejectedValue: "secret" }, { field: "role", message: "ADMIN" }] });
    const actor = userEvent.setup();
    render(<AuthProvider><PersonProfile /></AuthProvider>);
    await screen.findByRole("heading", { name: "Vaše osobní údaje" });
    await actor.type(screen.getByLabelText("Jméno", { exact: true }), "Jan");
    await actor.type(screen.getByLabelText("Příjmení"), "Novák");
    await actor.click(screen.getByRole("checkbox", { name: /Souhlasím se zpracováním/ }));
    await actor.click(screen.getByRole("button", { name: "Uložit osobní údaje" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Zkontrolujte označená pole.");
    expect(screen.getByLabelText("Jméno", { exact: true })).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Jméno", { exact: true })).toHaveValue("Jan");
    expect(screen.queryByText(/secret/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("role")).not.toBeInTheDocument();
    expect(mock.history.post).toHaveLength(1);
  });

  it("odmítne jméno z mezer bez mutace a dovolí opravu", async () => {
    const actor = userEvent.setup();
    render(<AuthProvider><PersonProfile /></AuthProvider>);
    await screen.findByRole("heading", { name: "Vaše osobní údaje" });
    await actor.type(screen.getByLabelText("Jméno", { exact: true }), "   ");
    await actor.type(screen.getByLabelText("Příjmení"), "Novák");
    await actor.click(screen.getByRole("checkbox", { name: /Souhlasím se zpracováním/ }));
    await actor.click(screen.getByRole("button", { name: "Uložit osobní údaje" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Zkontrolujte označená pole.");
    expect(mock.history.post).toHaveLength(0);
  });

  it("výpadek načtení dokončené osoby má retry a nevytváří druhou osobu", async () => {
    identity = completeUser;
    mock.onGet("/me/person").networkErrorOnce();
    mock.onGet("/me/person").reply(200, person);
    render(<AuthProvider><PersonProfile /></AuthProvider>);
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Zkusit znovu" }));
    await screen.findByRole("heading", { name: "Jan Novák" });
    expect(screen.queryByRole("button", { name: "Uložit osobní údaje" })).not.toBeInTheDocument();
    expect(mock.history.post).toHaveLength(0);
  });
});

describe("P1 safe club setup", () => {
  it("PENDING profil má zakázaný setup bez dotazu na chráněný status", async () => {
    render(<AuthProvider><ClubSetup /></AuthProvider>);
    await screen.findByText("Před převzetím správy klubu dokončete svůj profil.");
    expect(screen.queryByLabelText("Instalační token")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Převzít správu klubu" })).not.toBeInTheDocument();
    expect(mock.history.get.filter((request) => request.url === "/club/setup-status")).toHaveLength(0);
    expect(screen.getByRole("link", { name: "Doplnit osobní údaje" })).toHaveAttribute("href", "/profile");
  });

  it.each([
    { completed: true, available: false, expected: "Správa klubu je již nastavená." },
    { completed: false, available: false, expected: /provozovatel připravit instalační token/ },
  ])("neumožní odeslání pro completed=$completed / available=$available", async ({ completed, available, expected }) => {
    identity = completeUser;
    mock.onGet("/club/setup-status").reply(200, { completed, available, clubName: "Sportovní klub" });
    render(<AuthProvider><ClubSetup /></AuthProvider>);
    await screen.findByText(expected);
    expect(screen.queryByLabelText("Instalační token")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Převzít správu klubu" })).not.toBeInTheDocument();
    expect(mock.history.post).toHaveLength(0);
  });

  it("CHILD se ke statusu ani k tokenovému formuláři nedostane", async () => {
    identity = { ...completeUser, accountType: "CHILD" };
    context = { ...userContext, accountType: "CHILD" };
    render(<AuthProvider><ClubSetup /></AuthProvider>);
    await screen.findByText("Správu instalace může převzít pouze oprávněný běžný účet.");
    expect(screen.queryByLabelText("Instalační token")).not.toBeInTheDocument();
    expect(mock.history.get.filter((request) => request.url === "/club/setup-status")).toHaveLength(0);
  });

  it("odmítnutý token vymaže z pole a nepersistuje jej ani nezobrazí serverové tajné hodnoty", async () => {
    identity = completeUser;
    const secret = "private-setup-value";
    const storage = vi.spyOn(Storage.prototype, "setItem");
    mock.onGet("/club/setup-status").reply(200, { completed: false, available: true, clubName: "Sportovní klub" });
    mock.onPost("/club/setup").reply(403, { timestamp: "2026-10-27T10:00:00Z", code: "FORBIDDEN", message: secret, details: secret });
    const actor = userEvent.setup();
    render(<AuthProvider><ClubSetup /></AuthProvider>);
    await screen.findByLabelText("Instalační token");
    await actor.type(screen.getByLabelText("Instalační token"), secret);
    await actor.click(screen.getByRole("button", { name: "Převzít správu klubu" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Token nebyl přijat");
    expect(screen.getByLabelText("Instalační token")).toHaveValue("");
    expect(screen.queryByText(secret)).not.toBeInTheDocument();
    expect(storage).not.toHaveBeenCalled();
    expect(window.location.href).not.toContain(secret);
    expect(JSON.parse(mock.history.post[0].data as string)).toEqual({ token: secret });
    expect(mock.history.post).toHaveLength(1);
  });

  it("úspěšné převzetí obnoví aktuální ADMIN roli, kontext i navigaci", async () => {
    identity = completeUser;
    let completed = false;
    mock.onGet("/club/setup-status").reply(() => [200, { completed, available: !completed, clubName: "Sportovní klub" }]);
    mock.onPost("/club/setup").reply(() => { completed = true; identity = adminUser; context = adminContext; return [200, adminUser]; });
    const actor = userEvent.setup();
    render(<AuthProvider><SiteHeader /><ClubSetup /></AuthProvider>);
    await screen.findByLabelText("Instalační token");
    expect(screen.queryByRole("link", { name: "Administrace" })).not.toBeInTheDocument();
    await actor.type(screen.getByLabelText("Instalační token"), "setup-token");
    await actor.click(screen.getByRole("button", { name: "Převzít správu klubu" }));
    await screen.findByText("Správa klubu je již nastavená.");
    expect(screen.getByRole("link", { name: "Administrace" })).toHaveAttribute("href", "/admin");
    expect(screen.getByRole("link", { name: "Otevřít administraci" })).toHaveAttribute("href", "/admin");
    expect(mock.history.get.filter((request) => request.url === "/me/context")).toHaveLength(2);
  });
});

describe("P1 sports administration", () => {
  it.each([
    { user: completeUser, ctx: userContext, heading: "Na tuto stránku nemáte přístup." },
    { user: { ...completeUser, accountType: "CHILD" as const }, ctx: { ...adminContext, accountType: "CHILD" as const }, heading: "Na tuto stránku nemáte přístup." },
    { user: { ...pendingUser, role: "ADMIN" as const }, ctx: adminContext, heading: "Nejprve doplňte osobní údaje." },
  ])("zabrání neoprávněnému načtení sportů pro $user.role/$user.accountType/$user.profileState", async ({ user, ctx, heading }) => {
    identity = user;
    context = ctx;
    renderSports();
    await screen.findByRole("heading", { name: heading });
    expect(mock.history.get.filter((request) => request.url === "/sports")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Přidat sport" })).not.toBeInTheDocument();
  });

  it("zobrazí síťovou chybu a po retry skutečný prázdný seznam", async () => {
    identity = adminUser; context = adminContext;
    mock.onGet("/sports").networkErrorOnce();
    mock.onGet("/sports").reply(200, emptyPage);
    renderSports();
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Zkusit znovu" }));
    await screen.findByText("Zatím nejsou evidované žádné sporty.");
    expect(screen.queryByRole("navigation", { name: "Stránkování" })).not.toBeInTheDocument();
  });

  it("přidá, přejmenuje a deaktivuje sport přes reálný transport bez DELETE/code v PATCH", async () => {
    identity = adminUser; context = adminContext;
    let sports: SportResponse[] = [];
    mock.onGet("/sports").reply(() => [200, { ...emptyPage, items: sports, totalElements: String(sports.length), totalPages: sports.length ? 1 : 0 }]);
    mock.onPost("/sports").reply((request) => { sports = [{ id: "sport-1", ...JSON.parse(request.data as string), active: true }]; return [201, sports[0]]; });
    mock.onPatch("/sports/sport-1").reply((request) => { sports = [{ ...sports[0], ...JSON.parse(request.data as string) }]; return [200, sports[0]]; });
    const actor = userEvent.setup();
    renderSports();
    await screen.findByText("Zatím nejsou evidované žádné sporty.");
    await actor.click(screen.getByRole("button", { name: "Přidat sport" }));
    await actor.type(screen.getByLabelText("Kód sportu"), "football");
    await actor.type(screen.getByLabelText("Název sportu"), "Fotbal");
    await actor.click(screen.getByRole("button", { name: "Přidat sport" }));
    let card = (await screen.findByRole("rowheader", { name: "Fotbal" })).closest<HTMLElement>('[role="row"]')!;
    expect(JSON.parse(mock.history.post[0].data as string)).toEqual({ code: "FOOTBALL", name: "Fotbal" });
    await actor.click(within(card).getByRole("button", { name: "Upravit" }));
    await actor.clear(screen.getByLabelText("Název sportu"));
    await actor.type(screen.getByLabelText("Název sportu"), "Fotbal mládež");
    await actor.click(screen.getByRole("button", { name: "Uložit změny" }));
    card = (await screen.findByRole("rowheader", { name: "Fotbal mládež" })).closest<HTMLElement>('[role="row"]')!;
    await actor.click(within(card).getByRole("button", { name: "Upravit" }));
    await actor.selectOptions(screen.getByLabelText("Stav sportu"), "false");
    await actor.click(screen.getByRole("button", { name: "Uložit změny" }));
    await within(card).findByText("Neaktivní", { selector: "span" });
    expect(JSON.parse(mock.history.patch[0].data as string)).toEqual({ name: "Fotbal mládež" });
    expect(JSON.parse(mock.history.patch[1].data as string)).toEqual({ active: false });
    expect(mock.history.delete).toHaveLength(0);
  });

  it("změna stavu ve starém řádku nepřepíše mezitím změněný název sportu", async () => {
    identity = adminUser; context = adminContext;
    let serverSport: SportResponse = { id: "sport-1", code: "FOOTBALL", name: "Fotbal", active: true };
    mock.onGet("/sports").reply(() => [200, { ...emptyPage, items: [serverSport], totalElements: "1", totalPages: 1 }]);
    mock.onPatch("/sports/sport-1").reply((request) => {
      serverSport = { ...serverSport, ...JSON.parse(request.data as string) };
      return [200, serverSport];
    });
    const actor = userEvent.setup();
    renderSports();
    const card = (await screen.findByRole("rowheader", { name: "Fotbal" })).closest<HTMLElement>('[role="row"]')!;
    serverSport = { ...serverSport, name: "Fotbal – změna druhým správcem" };
    await actor.click(within(card).getByRole("button", { name: "Upravit" }));
    await actor.selectOptions(screen.getByLabelText("Stav sportu"), "false");
    await actor.click(screen.getByRole("button", { name: "Uložit změny" }));
    const updated = (await screen.findByRole("rowheader", { name: "Fotbal – změna druhým správcem" })).closest<HTMLElement>('[role="row"]')!;
    expect(within(updated).getByText("Neaktivní")).toBeInTheDocument();
    expect(JSON.parse(mock.history.patch[0].data as string)).toEqual({ active: false });
    expect(serverSport.name).toBe("Fotbal – změna druhým správcem");
  });

  it("stránkuje načtený seznam po dvaceti bez dalšího požadavku", async () => {
    identity = adminUser; context = adminContext;
    const sports = Array.from({ length: 20 }, (_, index) => ({ id: `sport-${index}`, code: `SPORT_${index}`, name: `Sport ${index}`, active: true }));
    mock.onGet("/sports").reply(200, {
      items: [...sports, { id: "basketball", code: "BASKETBALL", name: "Basketbal", active: true }],
      page: 0, size: 100, totalElements: "21", totalPages: 1,
    });
    const actor = userEvent.setup();
    renderSports();
    await screen.findByRole("rowheader", { name: "Sport 0" });
    const next = screen.getByRole("button", { name: "Jít na další stránku" });
    await actor.click(next);
    await screen.findByRole("rowheader", { name: "Basketbal" });
    expect(screen.queryByRole("rowheader", { name: "Sport 0" })).not.toBeInTheDocument();
    expect(mock.history.get.filter((request) => request.url === "/sports").map((request) => request.params)).toEqual([{ page: 0, size: 100 }]);
    expect(next).toBeDisabled();
  });

  it("403 po odebrání práv skryje formulář a dovolí obnovit aktuální kontext bez retry mutace", async () => {
    identity = adminUser; context = adminContext;
    mock.onGet("/sports").reply(403, { timestamp: "2026-10-27T10:00:00Z", code: "FORBIDDEN", message: "Forbidden" });
    renderSports();
    await screen.findByRole("alert");
    expect(screen.queryByLabelText("Kód sportu")).not.toBeInTheDocument();
    identity = completeUser; context = userContext;
    fireEvent.click(screen.getByRole("button", { name: "Obnovit ověření přístupu" }));
    await screen.findByRole("heading", { name: "Na tuto stránku nemáte přístup." });
    expect(mock.history.get.filter((request) => request.url === "/sports")).toHaveLength(1);
    expect(mock.history.post).toHaveLength(0);
  });

  it("duplicita vrátí opravitelný konflikt a zachová vyplněný kód", async () => {
    identity = adminUser; context = adminContext;
    mock.onGet("/sports").reply(200, emptyPage);
    mock.onPost("/sports").reply(409, { timestamp: "2026-10-27T10:00:00Z", code: "DUPLICATE_RESOURCE", message: "SQL secret" });
    const actor = userEvent.setup();
    renderSports();
    await actor.click(await screen.findByRole("button", { name: "Přidat sport" }));
    await actor.type(screen.getByLabelText("Kód sportu"), "FOOTBALL");
    await actor.type(screen.getByLabelText("Název sportu"), "Fotbal");
    await actor.click(screen.getByRole("button", { name: "Přidat sport" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Záznam se stejným jedinečným údajem již existuje.");
    expect(screen.getByLabelText("Kód sportu")).toHaveValue("FOOTBALL");
    await waitFor(() => expect(screen.getByRole("button", { name: "Přidat sport" })).toBeEnabled());
    expect(mock.history.post).toHaveLength(1);
  });
});

it("správce zveřejní a stáhne veřejné oznámení", async () => {
  mock.onGet("/info/login-notice").reply(200, { text: "" });
  mock.onPost("/admin/login-notice").reply(request => [200, JSON.parse(request.data)]);
  render(<LoginNotice edit />);
  expect(screen.getByRole("heading", { name: "Oznámení při přihlášení" })).toBeVisible();
  const field = screen.getByLabelText("Veřejné oznámení");
  await waitFor(() => expect(field).toBeEnabled());
  fireEvent.change(field, { target: { value: "Odstávka" } });
  expect(screen.getByRole("complementary", { name: "Oznámení klubu" })).toHaveTextContent("Odstávka");
  expect(screen.getByText("Nezveřejněné změny")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Zveřejnit" }));
  fireEvent.click(await screen.findByRole("button", { name: "Stáhnout oznámení" }));
  await screen.findByText("Oznámení bylo staženo.");
  expect(mock.history.post.map(r => JSON.parse(r.data).text)).toEqual(["Odstávka", ""]);
});
