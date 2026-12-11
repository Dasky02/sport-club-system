import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { getEvent, getParticipantSideChoices, publishMatch, type EventDetails } from "@/api/events";
import { EventDetail } from "./EventDetail";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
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
  render(<EventDetail id="event" />);
  fireEvent.change(await screen.findByLabelText("Tým pro Hráč"), { target: { value: "away" } });
  fireEvent.click(screen.getByRole("button", { name: "Zveřejnit akci" }));
  await waitFor(() => expect(publishMatch).toHaveBeenCalledExactlyOnceWith(
    "event", "0", [{ playerId: "player", teamSeasonId: "away" }],
  ));
});
