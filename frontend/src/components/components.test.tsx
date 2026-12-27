import { completeUser, person, userContext } from "@/test/fixtures";
import MockAdapter from "axios-mock-adapter";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@/api/api";
import { PrivacyPolicy } from "@/app/privacy-policy/PrivacyPolicy";
import { AuthProvider } from "@/context/AuthContext";
import { AuthForm } from "./AuthForm";
import { Dashboard } from "./Dashboard";
import { PersonProfile } from "./PersonProfile";
import { SiteHeader } from "./SiteHeader";
import { loginDestination } from "./loginDestination";

const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard", useRouter: () => ({ replace }) }));

let mock: MockAdapter;
const user = completeUser;
beforeEach(() => {
  mock = new MockAdapter(apiClient);
  mock.onGet("/auth/me").reply(401);
  mock.onGet("/me/context").reply(200, userContext);
  mock.onGet("/auth/csrf").reply(200, { token: "token", headerName: "X-CSRF-TOKEN", parameterName: "_csrf" });
  mock.onGet("/events").reply(200, { items: [], totalPages: 0 });
  mock.onGet("/notifications").reply(200, { items: [], totalPages: 0 });
  mock.onGet("/notifications/unread-count").reply(200, { count: 0 });
  mock.onGet("/conversations/unread-count").reply(200, { count: 0 });
});
afterEach(() => { mock.restore(); });

describe("Czech UI integration", () => {
  it("host může načíst zásady i po výpadku API", async () => {
    mock.onGet("/info/privacy-policy").replyOnce(503);
    mock.onGet("/info/privacy-policy").reply(200, {
      content: "<h1>Ochrana údajů</h1><h2>Kontakty</h2><ul><li>Telefon</li></ul><p>Text</p><script>bad()</script>",
    });
    render(<AuthProvider><PrivacyPolicy /></AuthProvider>);
    await userEvent.click(await screen.findByRole("button", { name: "Zkusit znovu" }));
    expect(await screen.findByRole("heading", { name: "Ochrana údajů", level: 1 })).toBeVisible();
    await userEvent.click(screen.getByText("Obsah zásad"));
    expect(screen.getByRole("link", { name: "Kontakty" })).toHaveAttribute("href", "#kapitola-1");
    expect(screen.getByRole("heading", { name: "Kontakty" })).toHaveAttribute("id", "kapitola-1");
    expect(screen.getByRole("listitem")).toHaveTextContent("Telefon");
    expect(screen.queryByText("bad()")).toBeNull();
  });

  it("registruje pouze username/password a navede na login bez předstírání aktivní session", async () => {
    mock.onPost("/auth/register").reply(201, user);
    const actor = userEvent.setup();
    render(<AuthProvider><AuthForm mode="register" /></AuthProvider>);
    expect(screen.queryByRole("link", { name: "Jak zpracováváme osobní údaje" })).toBeNull();
    const username = screen.getByLabelText("Uživatelské jméno");
    expect(username.closest("form")).toHaveAttribute("method", "post");
    expect(username).toBeDisabled();
    await waitFor(() => expect(username).toBeEnabled());
    await actor.type(username, "tester");
    await actor.type(screen.getByLabelText("Heslo", { exact: true }), "test-password");
    await actor.type(screen.getByLabelText("Heslo znovu"), "test-password");
    await actor.click(screen.getByRole("button", { name: /Vytvořit účet/ }));
    await screen.findByRole("heading", { name: "Účet je připravený." });
    expect(JSON.parse(mock.history.post[0].data as string)).toEqual({ username: "tester", password: "test-password" });
    expect(screen.getByRole("link", { name: "Přejít k přihlášení" })).toHaveAttribute("href", "/login");
    expect(replace).not.toHaveBeenCalled();
  });

  it("validuje shodu hesel a BCrypt limit UTF-8 před odesláním", async () => {
    const actor = userEvent.setup();
    render(<AuthProvider><AuthForm mode="register" /></AuthProvider>);
    await waitFor(() => expect(screen.getByLabelText("Uživatelské jméno")).toBeEnabled());
    await actor.type(screen.getByLabelText("Uživatelské jméno"), "tester");
    await actor.type(screen.getByLabelText("Heslo", { exact: true }), "test-password");
    await actor.type(screen.getByLabelText("Heslo znovu"), "other-password");
    await actor.click(screen.getByRole("button", { name: /Vytvořit účet/ }));
    const summary = await screen.findByRole("alert");
    expect(summary).toHaveTextContent("Hesla se neshodují.");
    expect(summary).toHaveFocus();
    await actor.click(screen.getByRole("link", { name: "Hesla se neshodují." }));
    expect(screen.getByLabelText("Heslo znovu")).toHaveFocus();
    for (const label of ["Heslo", "Heslo znovu"]) {
      fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value: "🏀".repeat(5) } });
    }
    await actor.click(screen.getByRole("button", { name: /Vytvořit účet/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Heslo musí mít alespoň 6 znaků.");
    fireEvent.change(screen.getByLabelText("Heslo", { exact: true }), { target: { value: "ě".repeat(40) } });
    fireEvent.change(screen.getByLabelText("Heslo znovu"), { target: { value: "ě".repeat(40) } });
    await actor.click(screen.getByRole("button", { name: /Vytvořit účet/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Heslo je příliš dlouhé.");
    expect(mock.history.post).toHaveLength(0);
    mock.onPost("/auth/register").reply(201, user);
    const accepted = "ě".repeat(36);
    fireEvent.change(screen.getByLabelText("Heslo", { exact: true }), { target: { value: accepted } });
    fireEvent.change(screen.getByLabelText("Heslo znovu"), { target: { value: accepted } });
    await actor.click(screen.getByRole("button", { name: /Vytvořit účet/ }));
    await screen.findByRole("heading", { name: "Účet je připravený." });
    expect(JSON.parse(mock.history.post[0].data as string)).toMatchObject({ password: accepted });
  });

  it("zobrazí odmítnutí loginu a umožní další pokus", async () => {
    mock.onPost("/auth/login").replyOnce(401, { timestamp: "2026-10-05T10:00:00Z", code: "UNAUTHORIZED", message: "Unauthorized" });
    mock.onPost("/auth/login").reply(200, user);
    const actor = userEvent.setup();
    render(<AuthProvider><AuthForm mode="login" /></AuthProvider>);
    await waitFor(() => expect(screen.getByLabelText("Uživatelské jméno")).toBeEnabled());
    await actor.type(screen.getByLabelText("Uživatelské jméno"), "tester");
    await actor.type(screen.getByLabelText("Heslo"), "test-password");
    await actor.click(screen.getByRole("button", { name: /Přihlásit se/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Zkontrolujte jméno a heslo");
    await actor.click(screen.getByRole("button", { name: /Přihlásit se/ }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/dashboard"));
    expect(mock.history.post).toHaveLength(2);
  });

  it("chráněný obsah zobrazí až po ověření a při výpadku nabídne retry", async () => {
    mock.resetHandlers();
    mock.onGet("/me/context").reply(200, userContext);
    mock.onGet("/events").reply(200, { items: [], totalPages: 0 });
    mock.onGet("/notifications").reply(200, { items: [], totalPages: 0 });
    mock.onGet("/auth/me").networkErrorOnce();
    mock.onGet("/auth/me").reply(200, user);
    render(<AuthProvider><Dashboard /></AuthProvider>);
    await screen.findByRole("heading", { name: "Session se nepodařilo ověřit." });
    expect(screen.queryByText("tester")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Zkusit znovu" }));
    await screen.findByRole("heading", { name: "Přehled" });
    expect(await screen.findByRole("region", { name: "Nejbližší akce" })).toBeVisible();
  });

  it("po návratu na Přehled načte také nejbližší akce", async () => {
    mock.onGet("/auth/me").reply(200, user);
    render(<AuthProvider><Dashboard /></AuthProvider>);
    const agenda = within(await screen.findByRole("region", { name: "Nejbližší akce" }));
    await agenda.findByText(/nemáte naplánované žádné akce/);
    mock.onGet("/events").reply(200, { totalPages: 1, items: [{
      id: "training", type: "TRAINING", status: "PUBLISHED",
      schedule: { title: "Nový trénink", startsAt: "2026-12-17T17:00:00Z", location: "Hala" },
    }] });
    fireEvent.focus(window);
    const refreshed = within(await screen.findByRole("region", { name: "Nový trénink" }));
    expect(refreshed.getByRole("link", { name: "Detail akce" })).toHaveAttribute("href", "/events/training");
  });

  it("na přehledu uloží omluvu jen pro vybrané dítě a oddělí koncept od programu", async () => {
    mock.onGet("/auth/me").reply(200, user);
    mock.onGet("/me/context").reply(200, { ...userContext, children: [{ playerId: "a" }, { playerId: "b" }] });
    const event = { id: "training", type: "MATCH", status: "PUBLISHED",
      schedule: { title: "Trénink U15", startsAt: new Date(Date.now() + 86_400_000).toISOString() } };
    const children = ["a", "b"].map((id) => ({
      name: "Dítě " + id, playerId: id, canAnswer: true, availability: null, version: "2",
    }));
    mock.onGet("/events").reply(200, { totalPages: 1, items: [
      { ...event, id: "draft", status: "DRAFT", schedule: { ...event.schedule, title: "Koncept" } }, event,
    ] });
    mock.onGet("/events/training").reply(200, { event, participants: children });
    mock.onPut("/events/training/participants/b/availability").reply(200, { ...children[1], availability: "UNAVAILABLE", version: "3" });
    render(<AuthProvider><Dashboard /></AuthProvider>);
    const second = within(await screen.findByRole("region", { name: "Dítě b" }));
    expect(screen.getByRole("link", { name: "Detail akce" })).toHaveAttribute("href", "/events/training");
    fireEvent.click(second.getByRole("button", { name: "Odpovědět" }));
    fireEvent.click(second.getByRole("button", { name: "Nemohu" }));
    fireEvent.click(second.getByRole("button", { name: "Uložit odpověď" }));
    await waitFor(() => expect(second.getByRole("status")).toHaveTextContent("Nemohu"));
    expect(within(screen.getByRole("region", { name: "Dítě a" })).getByRole("status")).toHaveTextContent("Bez odpovědi");
    expect(mock.history.put).toHaveLength(1);
    expect(JSON.parse(mock.history.put[0].data as string)).toMatchObject({ version: "2", availability: "UNAVAILABLE" });
  });

  it("obnoví seznam tréninků i počty hráčů a zachová vybraný trénink", async () => {
    mock.onGet("/auth/me").reply(200, { ...user, role: "ADMIN" });
    render(<AuthProvider><Dashboard /></AuthProvider>);
    await screen.findByText(/nemáte žádné zveřejněné tréninky/);
    const training = (id: string, title: string, days: number) => ({
      id, type: "TRAINING", status: "PUBLISHED", canManage: true,
      schedule: { title, startsAt: new Date(Date.now() + days * 86_400_000).toISOString() },
    });
    const first = training("first", "Ranní trénink", 1);
    const second = training("second", "Odpolední trénink", 2);
    mock.onGet("/events").reply(200, { totalPages: 1, items: [first, second] });
    mock.onGet("/events/first").reply(200, { event: first, participants: [] });
    mock.onGet("/events/second").reply(200, { event: second, participants: [{ availability: null }] });
    fireEvent.focus(window);
    const panel = within(await screen.findByRole("region", { name: "Účast na tréninku" }));
    const select = await panel.findByRole("combobox", { name: "Trénink" });
    fireEvent.change(select, { target: { value: "second" } });
    expect(await panel.findByText(/na soupisce \(1\)/)).toBeVisible();

    mock.onGet("/events/second").reply(200, { event: second, participants: [{}, {}] });
    fireEvent.focus(window);
    await waitFor(() => expect(panel.getByText(/na soupisce \(2\)/)).toBeVisible());
    expect(select).toHaveValue("second");
    mock.onGet("/events").reply(200, { totalPages: 1, items: [first] });
    fireEvent.focus(window);
    await waitFor(() => expect(select).toHaveValue("first"));
    expect(await panel.findByText(/na soupisce \(0\)/)).toBeVisible();
  });

  it("zobrazí chybu odhlášení i po obnovení obsahu přehledu", async () => {
    mock.onGet("/auth/me").reply(200, user);
    mock.onGet("/events").reply(200, { items: [], totalPages: 0 });
    mock.onGet("/notifications").reply(200, { items: [], totalPages: 0 });
    mock.onPost("/auth/logout").networkError();
    render(<AuthProvider><SiteHeader /><Dashboard /></AuthProvider>);
    const account = within(await screen.findByRole("navigation", { name: "Účet" }));
    fireEvent.click(account.getByRole("button", { name: "Odhlásit se" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Odhlášení nebylo potvrzeno.");
    expect(screen.getByRole("heading", { name: "Přehled" })).toBeInTheDocument();
  });

  it.each(["COMPLETE", "PENDING"] as const)("z profilu %s lze po neúspěšném pokusu odhlášení zopakovat", async (profileState) => {
    mock.onGet("/auth/me").reply(200, { ...user, profileState });
    mock.onGet("/me/person").reply(200, person);
    mock.onGet("/me/person-link-request").reply(200, { linked: false, requestState: "NONE" });
    mock.onPost("/auth/logout").networkErrorOnce();
    mock.onPost("/auth/logout").reply(204);
    render(<AuthProvider><SiteHeader /><PersonProfile /></AuthProvider>);
    const account = within(await screen.findByRole("navigation", { name: "Účet" }));
    const button = account.getByRole("button", { name: "Odhlásit se" });
    fireEvent.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent("Odhlášení nebylo potvrzeno.");
    fireEvent.click(button);
    await screen.findByRole("heading", { name: "Pro přístup se přihlaste." });
    expect(replace).toHaveBeenLastCalledWith("/login");
    expect(mock.history.post.map(({ url }) => url)).toEqual(["/auth/logout", "/auth/logout"]);
    expect(screen.queryByRole("heading", { name: `${person.firstName} ${person.lastName}` })).not.toBeInTheDocument();
  });

  it("na přehledu zobrazí poslední oznámení ze schránky v pořadí od nejnovějšího", async () => {
    const body = "Změnil se čas tréninku.";
    const newest = { id: "latest", eventId: "first", title: "Nový termín", body, type: "EVENT_CHANGED", deliveredAt: "2026-12-12T12:00:00Z", readAt: null };
    const older = { ...newest, id: "older", eventId: "second", title: "Předchozí akce", deliveredAt: "2026-12-11T12:00:00Z", readAt: "2026-12-12T12:00:00Z" };
    mock.onGet("/auth/me").reply(200, user);
    mock.onGet("/notifications").reply(200, { items: [newest, older], totalPages: 1 });
    render(<AuthProvider><Dashboard /></AuthProvider>);
    const preview = await screen.findByRole("region", { name: "Oznámení" });
    const entries = await within(preview).findAllByRole("listitem");
    expect(entries[0]).toHaveTextContent("Nový termín");
    expect(within(entries[0]).getByRole("link", { name: "Nový termín" })).toHaveAttribute("href", "/events/first");
    expect(entries[0]).toHaveTextContent("Nepřečteno");
    expect(entries[0].querySelector("time")).toHaveAttribute("datetime", newest.deliveredAt);
    expect(entries[1]).toHaveTextContent("Předchozí akce");
    expect(entries[1]).not.toHaveTextContent("Nepřečteno");
    expect(within(preview).getByRole("link", { name: "Všechna" })).toHaveAttribute("href", "/notifications");
    expect(mock.history.get.find(({ url }) => url === "/notifications")?.params).toEqual({ page: 0, size: 3 });
    expect(screen.queryByRole("heading", { name: "Zkratky" })).not.toBeInTheDocument();
  });

  it("po přihlášení používá pouze povolené místní cíle", () => {
    const origin = "https://club.example.test";
    expect(loginDestination("/calendar?month=2026-12#termin", origin)).toBe("/calendar?month=2026-12#termin");
    expect(loginDestination("https://elsewhere.example.test/profile", origin)).toBe("/dashboard");
    expect(loginDestination("/login?next=/teams", origin)).toBe("/dashboard");
  });
});
