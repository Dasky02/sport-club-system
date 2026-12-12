import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { getEvent, getParticipantSideChoices, publishMatch, type EventDetails, type Participant } from "@/api/events";
import { SaveNoticeProvider } from "../SaveNotice";
import { EventDetail } from "./EventDetail";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@mui/x-charts/PieChart", () => ({ PieChart: () => null }));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: { id: "admin", role: "ADMIN" } }) }));
vi.mock("@/api/events", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/api/events")>(),
  getEvent: vi.fn(), getParticipantSideChoices: vi.fn(), publishMatch: vi.fn(),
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
  render(<SaveNoticeProvider><EventDetail id="event" /></SaveNoticeProvider>);
  fireEvent.change(await screen.findByLabelText("Tým pro Hráč"), { target: { value: "away" } });
  fireEvent.click(screen.getByRole("button", { name: "Zveřejnit akci" }));
  await waitFor(() => expect(publishMatch).toHaveBeenCalledExactlyOnceWith(
    "event", "0", [{ playerId: "player", teamSeasonId: "away" }],
  ));
});

it.each([
  { started: false, canManage: true, title: "Odpovědi na trénink", bucket: "Přijdou", missing: "Bez odpovědi" },
  { started: true, canManage: true, title: "Docházka na trénink", bucket: "Přítomni", missing: "Bez záznamu" },
  { started: false, canManage: false, title: "Odpovědi na trénink", bucket: "Přijdou", missing: "Bez odpovědi" },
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
  await screen.findByRole("heading", { name: "Večerní trénink" });
  if (!canManage) {
    expect(screen.queryByRole("region", { name: title })).not.toBeInTheDocument();
    return;
  }
  const region = screen.getByRole("region", { name: title });
  expect(region).toBeVisible();
  expect(within(region).getByText(bucket).parentElement).toHaveTextContent(`${bucket}1`);
  expect(within(region).getByText(missing).parentElement).toHaveTextContent(`${missing}1`);
});
