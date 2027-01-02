import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { editEvent, getEvent, getParticipantSideChoices, publishMatch, saveAttendance, saveAvailability, saveNomination, type EventDetails, type Participant } from "@/api/events";
import { SaveNoticeProvider } from "../SaveNotice";
import { EventDetail } from "./EventDetail";
import { EventForm } from "./EventForm";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@mui/x-charts/PieChart", () => ({ PieChart: () => null }));
const auth = vi.hoisted(() => ({ user: { id: "admin", role: "ADMIN" } }));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => auth }));
afterEach(() => { auth.user = { id: "admin", role: "ADMIN" }; });
vi.mock("@/api/events", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/api/events")>(),
  editEvent: vi.fn(), getEvent: vi.fn(), getParticipantSideChoices: vi.fn(), publishMatch: vi.fn(), saveAttendance: vi.fn(), saveAvailability: vi.fn(), saveNomination: vi.fn(),
}));

it("při zveřejnění odešle tým vybraný pro hráče se dvěma členstvími", async () => {
  const startsAt = new Date(Date.now() + 86_400_000).toISOString();
  const endsAt = new Date(Date.now() + 90_000_000).toISOString();
  const team = { seasonId: "season", sportId: "sport", clubTeam: true };
  const draft: EventDetails = {
    event: {
      id: "event", version: "0", seasonId: "season", type: "MATCH", status: "DRAFT",
      nominationPublishedAt: null, canManage: true,
      schedule: { title: "Trénink", startsAt, endsAt, description: null, location: null, availabilityDeadline: null },
    },
    teams: [{ ...team, id: "home", name: "Domácí" }, { ...team, id: "away", name: "Hosté" }],
    match: null, participants: [],
  };
  vi.mocked(getEvent).mockResolvedValue(draft);
  vi.mocked(getParticipantSideChoices).mockResolvedValue([
    { playerId: "player", name: "Hráč", teamSeasonIds: ["home", "away"] },
  ]);
  vi.mocked(publishMatch).mockResolvedValue(draft);
  render(<SaveNoticeProvider><EventDetail id="event" returnQuery="?month=2026-12&type=MATCH&team=home&page=2" /></SaveNoticeProvider>);
  expect(screen.getByRole("link", { name: /Kalendář/ })).toHaveAttribute("href", "/calendar?month=2026-12&type=MATCH&team=home&page=2");
  fireEvent.change(await screen.findByLabelText("Tým pro Hráč"), { target: { value: "away" } });
  fireEvent.click(screen.getByRole("button", { name: "Zveřejnit akci" }));
  await waitFor(() => expect(publishMatch).toHaveBeenCalledExactlyOnceWith(
    "event", "0", [{ playerId: "player", teamSeasonId: "away" }],
  ));
});

it.each([
  { started: false, canManage: true, title: "Účast na tréninku", bucket: "Přijdou", missing: "Bez odpovědi" },
  { started: true, canManage: true, title: "Docházka na trénink", bucket: "Přítomni", missing: "Bez záznamu" },
  { started: false, canManage: false, title: "Účast na tréninku", bucket: "Přijdou", missing: "Bez odpovědi" },
])("součty tréninku (zahájený $started, spravuje $canManage)", async ({ started, canManage, title, bucket, missing }) => {
  const member: Participant = {
    playerId: "one", teamSeasonId: "team", name: "Hráč A", version: "0", canAnswer: false, canManage,
    availability: "AVAILABLE", availabilityComment: null, nomination: null, publishedNomination: null,
    attendance: "PRESENT", attendanceComment: null, played: null, withdrawn: false,
  };
  vi.mocked(getEvent).mockResolvedValue({
    event: {
      id: "training", version: "0", seasonId: "season", type: "TRAINING", status: "PUBLISHED",
      nominationPublishedAt: null, canManage,
      schedule: { title: "Večerní trénink", startsAt: new Date(Date.now() + (started ? -60_000 : 60_000)).toISOString(),
        endsAt: new Date(Date.now() + 120_000).toISOString(), description: null, location: null, availabilityDeadline: null },
    },
    teams: [], match: null, participants: [
      member,
      { ...member, playerId: "two", name: "Hráč B", availability: null, attendance: null },
      { ...member, playerId: "three", name: "Hráč C", withdrawn: true },
    ],
  });
  render(<SaveNoticeProvider><EventDetail id="training" /></SaveNoticeProvider>);
  await screen.findByRole("heading", { level: 1, name: "Večerní trénink" });
  if (started && canManage) {
    expect(screen.getByText(/Zbývá zapsat/)).toBeVisible();
    expect(screen.queryByRole("button", { name: /Zbývá zapsat/ })).toBeNull();
  }
  expect(screen.queryByRole("button", { name: /Vytisknout docházku/ }) !== null).toBe(canManage);
  if (!canManage) {
    expect(screen.queryByRole("region", { name: title })).not.toBeInTheDocument();
    return;
  }
  expect(screen.queryByRole("button", { name: "Připravit nominaci" })).toBeNull();
  expect(screen.queryByText("Dostupnost")).toBeNull();
  const sheet = document.querySelector(".event-sheet")!;
  expect(sheet).toHaveTextContent("Poznámka");
  expect(sheet).not.toHaveTextContent("Hráč C");
  expect(sheet).not.toHaveTextContent("Nominace");
  if (!started) {
    const replies = within(screen.getByLabelText("Odpovědi před akcí"));
    expect(replies.getByText("Mohou").parentElement).toHaveTextContent("Mohou1");
    expect(replies.getByText("Bez odpovědi").parentElement).toHaveTextContent("Bez odpovědi1");
    expect(screen.getByText(/Počítá se se všemi hráči na soupisce/)).toHaveTextContent("(2)");
    return;
  }
  const region = screen.getByRole("region", { name: title });
  expect(region).toBeVisible();
  expect(within(region).getByText(bucket).parentElement).toHaveTextContent(`${bucket}1`);
  expect(within(region).getByText(missing).parentElement).toHaveTextContent(`${missing}1`);
  if (started) {
    vi.mocked(saveAttendance).mockResolvedValue({ ...member, playerId: "two", name: "Hráč B", attendance: "LATE" });
    fireEvent.change(screen.getByRole("combobox", { name: "Docházka · Hráč B" }), { target: { value: "LATE" } });
    await waitFor(() => expect(saveAttendance).toHaveBeenCalledWith("training", "two",
      { version: "0", attendance: "LATE", played: null, attendanceComment: "" }));
  }
});

it("změní stranu konceptu a u soutěže ponechá odvození formátu serveru", async () => {
  const startsAt = "2026-10-28T15:00:00Z";
  const endsAt = "2026-10-28T16:00:00Z";
  const schedule = { title: "Zápas", startsAt, endsAt, description: null, location: null, availabilityDeadline: null };
  const draft = { id: "event", version: "3", seasonId: "season", type: "MATCH", status: "DRAFT",
    nominationPublishedAt: null, canManage: true, schedule } as const;
  const match = { competitionSeasonId: null, matchFormatId: "format",
    homeTeamSeasonId: "home", awayTeamSeasonId: "away" };
  render(<EventForm event={draft} draftMatch={match} options={{
    seasons: [{ id: "season", name: "Sezóna", startsOn: "2026-09-01", endsOn: "2027-07-01" }],
    teams: [
      { id: "home", name: "Domácí", seasonId: "season", sportId: "sport", clubTeam: true },
      { id: "away", name: "Stávající hosté", seasonId: "season", sportId: "sport", clubTeam: false },
      { id: "new", name: "Noví hosté", seasonId: "season", sportId: "sport", clubTeam: false },
    ],
    formats: [{ id: "format", name: "Formát", sportId: "sport" }],
    competitions: [{ id: "league", name: "Liga", teamSeasonIds: ["home", "new"], matchFormatId: "format" }],
  }} />);
  expect(screen.getByLabelText("Hostující tým")).toHaveValue("away");
  fireEvent.change(screen.getByLabelText("Hostující tým"), { target: { value: "new" } });
  fireEvent.change(screen.getByLabelText("Soutěžní ročník"), { target: { value: "league" } });
  fireEvent.click(screen.getByRole("button", { name: "Uložit změny" }));
  await waitFor(() => expect(editEvent).toHaveBeenCalledWith(
    "event", "3", schedule, { homeTeamSeasonId: "home", awayTeamSeasonId: "new", competitionSeasonId: "league" },
  ));
});

it.each(["ADMIN", "USER"])("uchová rozepsanou docházku při souběžné změně pro %s a použije odpověď serveru", async (role) => {
  auth.user = { id: role === "ADMIN" ? "admin" : "coach", role };
  const shared = role === "USER";
  const member: Participant = {
    playerId: "one", teamSeasonId: "team", name: "Hráč A", version: "0", canAnswer: false, canManage: true,
    availability: null, availabilityComment: null, nomination: null, publishedNomination: null,
    attendance: null, attendanceComment: null, played: null, withdrawn: false,
  };
  const other: Participant[] = shared ? [{ ...member, playerId: "two", teamSeasonId: "other", name: "Hráč B",
    canManage: false, canAnswer: true, attendance: "PRESENT" }] : [];
  const details: EventDetails = {
    event: {
      id: "training", version: "0", seasonId: "season", type: "TRAINING", status: "PUBLISHED",
      nominationPublishedAt: null, canManage: !shared,
      schedule: { title: "Probíhající trénink", startsAt: new Date(Date.now() - 60_000).toISOString(),
        endsAt: new Date(Date.now() + 120_000).toISOString(), description: null, location: null, availabilityDeadline: null },
    },
    teams: ["team", "other"].map((id) => ({ id, name: id, seasonId: "season", sportId: "sport", clubTeam: true })),
    match: null, participants: [member, ...other],
  };
  const remote: Participant = { ...member, version: "1", attendance: "LATE", attendanceComment: "Příchod po rozcvičce" };
  vi.mocked(saveAttendance).mockClear();
  vi.mocked(getEvent).mockResolvedValueOnce(details)
    .mockResolvedValueOnce({ ...details, participants: [remote, ...other] })
    .mockImplementation(() => new Promise(() => {}));
  vi.mocked(saveAttendance).mockResolvedValue({ ...remote, version: "2", attendance: "PRESENT", attendanceComment: "Můj rozepsaný záznam" });

  render(<SaveNoticeProvider><EventDetail id="training" /></SaveNoticeProvider>);
  const row = await within(await screen.findByRole("grid", { name: "Účastníci" })).findByRole("row", { name: /Hráč A/ });
  fireEvent.click(within(within(row).getByRole("rowheader")).getByRole("button"));
  const form = within(await screen.findByRole("region", { name: "Docházka hráče Hráč A" }));
  fireEvent.click(form.getByRole("radio", { name: "Přítomen" }));
  const comment = form.getByLabelText("Poznámka k docházce");
  fireEvent.change(comment, { target: { value: "Můj rozepsaný záznam" } });
  fireEvent(document, new Event("visibilitychange"));

  expect(await form.findByText(/Aktuální stav: Pozdní příchod.*Příchod po rozcvičce/)).toBeVisible();
  expect(comment).toHaveValue("Můj rozepsaný záznam");
  expect(form.getByRole("button", { name: "Uložit docházku" })).toBeDisabled();
  fireEvent.click(form.getByRole("button", { name: "Ponechat moje úpravy" }));
  fireEvent.click(form.getByRole("button", { name: "Uložit docházku" }));
  await waitFor(() => expect(saveAttendance).toHaveBeenCalledWith("training", "one", expect.objectContaining({
    version: "1", attendance: "PRESENT", attendanceComment: "Můj rozepsaný záznam",
  })));
  expect(await within(row).findByText("Přítomen")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Zavřít panel" }));
  const summary = await screen.findByRole("region", { name: "Docházka na trénink" });
  expect(within(summary).getByText("Přítomni").parentElement).toHaveTextContent("Přítomni1");
});

it("po uzávěrce zápasu nabídne tisk a hromadnou nominaci", async () => {
  const member: Participant = {
    playerId: "one", teamSeasonId: "team", name: "Hráč A", version: "0", canAnswer: false, canManage: true,
    availability: "AVAILABLE", availabilityComment: null, nomination: null, publishedNomination: null,
    attendance: "PRESENT", attendanceComment: null, played: null, withdrawn: false,
  };
  vi.mocked(getEvent).mockResolvedValue({
    event: {
      id: "game", version: "0", seasonId: "season", type: "MATCH", status: "PUBLISHED",
      nominationPublishedAt: null, canManage: true,
      schedule: { title: "Večerní zápas", startsAt: new Date(Date.now() + 60_000).toISOString(),
        endsAt: new Date(Date.now() + 120_000).toISOString(), description: null, location: null, availabilityDeadline: new Date(Date.now() - 1000).toISOString() },
    },
    teams: [], match: null, participants: [
      member,
      { ...member, playerId: "two", name: "Hráč B", availability: null, attendance: null },
      { ...member, playerId: "three", name: "Hráč C", withdrawn: true },
    ],
  });
  render(<SaveNoticeProvider><EventDetail id="game" /></SaveNoticeProvider>);
  await screen.findByRole("heading", { level: 1, name: "Večerní zápas" });
  expect(screen.getByRole("button", { name: /Vytisknout/ })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Připravit nominaci" }));
  const editor = within(await screen.findByRole("dialog", { name: "Nominace týmu" }));
  const choices = editor.getAllByRole("combobox");
  expect(choices).toHaveLength(2);
  fireEvent.change(choices[0], { target: { value: "SELECTED" } });
  fireEvent.change(choices[1], { target: { value: "RESERVE" } });
  fireEvent.click(editor.getByRole("button", { name: "Uložit návrh (2)" }));
  await waitFor(() => expect(saveNomination).toHaveBeenCalledWith("game", "0", [
    { playerId: member.playerId, version: member.version, nomination: "SELECTED" },
    { playerId: "two", version: member.version, nomination: "RESERVE" },
  ]));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

});

it.each(["TRAINING", "MATCH", "OTHER"] as const)("%s dá vlastní odpověď před soupisku a nezpřístupní hráči tisk", async type => {
  auth.user = { id: "player", role: "USER" };
  const details: EventDetails = {
    event: { id: "match", version: "0", seasonId: "season", type, status: "PUBLISHED",
      nominationPublishedAt: null, canManage: false, schedule: { title: "Pohár", description: null, location: null,
        startsAt: new Date(Date.now() + 60_000).toISOString(), endsAt: new Date(Date.now() + 120_000).toISOString(),
        availabilityDeadline: null } },
    participants: [{ playerId: "p", name: "Petr", version: "0", teamSeasonId: "team", canAnswer: true, canManage: false,
      availability: null, availabilityComment: null, withdrawn: false, nomination: null, publishedNomination: null,
      attendance: null, played: null, attendanceComment: null }],
    lineup: [{ name: "Spoluhráč", availability: "AVAILABLE", nomination: null }], teams: [], match: null,
  };
  vi.mocked(getEvent).mockResolvedValue(details);
  // Flush the initial request and mount the focus listener before simulating a return to the tab.
  await act(async () => {
    render(<SaveNoticeProvider><EventDetail id="match" /></SaveNoticeProvider>);
  });
  const own = screen.getByRole("region", { name: "Vaše dostupnost" });
  if (type === "MATCH") {
    vi.mocked(getEvent).mockResolvedValue({ ...details,
      lineup: [{ name: "Spoluhráč", availability: "AVAILABLE", nomination: "SELECTED" }] });
    const calls = vi.mocked(getEvent).mock.calls.length;
    await act(async () => { fireEvent.focus(window); });
    expect(getEvent).toHaveBeenCalledTimes(calls + 1);
    expect(screen.getByText("Nominován")).toBeVisible();
  }
  const save = within(own).getByRole("button", { name: "Uložit odpověď" });
  expect(save).toBeDisabled();
  fireEvent.click(within(own).getByRole("radio", { name: "Omlouvám se" }));
  fireEvent.change(within(own).getByLabelText("Poznámka pro trenéra"), { target: { value: "Budu mimo město" } });
  fireEvent.click(save);
  await waitFor(() => expect(saveAvailability).toHaveBeenCalledWith("match", "p",
    expect.objectContaining({ version: "0", availability: "UNAVAILABLE", availabilityComment: "Budu mimo město" })));
  expect(screen.queryByRole("radio", { name: "Přítomen" })).toBeNull();
  expect(own.compareDocumentPosition(screen.getByText("Spoluhráč")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Vytisknout/ })).toBeNull();
});
