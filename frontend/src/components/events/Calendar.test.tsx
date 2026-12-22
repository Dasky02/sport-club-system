import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { getEvents, type ClubEvent } from "@/api/events";
import { Calendar } from "./Calendar";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("month=2026-12&type=TRAINING&team=home"),
}));
vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({ user: { id: "player", role: "USER", accountType: "CHILD" } }),
}));
vi.mock("@/api/events", () => ({ getEvents: vi.fn() }));

it("obnoví otevřený kalendář s původním měsícem, týmem a typem", async () => {
  const event: ClubEvent = {
    id: "training", version: "1", type: "TRAINING", status: "PUBLISHED", seasonId: "season",
    canManage: false, nominationPublishedAt: null, schedule: {
      title: "Nový trénink", startsAt: "2026-12-17T17:00:00Z", endsAt: "2026-12-17T18:00:00Z",
      description: null, location: null, availabilityDeadline: null,
    },
  };
  vi.mocked(getEvents)
    .mockResolvedValueOnce({ items: [], page: 0, size: 60, totalPages: 0, totalElements: "0" })
    .mockResolvedValueOnce({ items: [event], page: 0, size: 60, totalPages: 1, totalElements: "1" });

  render(<Calendar />);
  await screen.findByText("V tomto měsíci nejsou dostupné žádné akce.");
  fireEvent(document, new Event("visibilitychange"));

  expect(await screen.findByRole("link", { name: /Nový trénink/ })).toHaveAttribute("href", "/events/training?month=2026-12&type=TRAINING&team=home");
  expect(screen.getByLabelText("Typ akce")).toHaveValue("TRAINING");
  expect(vi.mocked(getEvents).mock.calls).toEqual([
    [{ from: "2026-11-30T23:00:00.000Z", to: "2026-12-31T23:00:00.000Z", page: 0, size: 60, teamSeasonId: "home", type: "TRAINING" }],
    [{ from: "2026-11-30T23:00:00.000Z", to: "2026-12-31T23:00:00.000Z", page: 0, size: 60, teamSeasonId: "home", type: "TRAINING" }],
  ]);
});

it("zobrazí celý měsíc i při více stránkách a neopakuje stejnou akci", async () => {
  const training = (number: number): ClubEvent => ({
    id: String(number), version: "1", type: "TRAINING", status: "PUBLISHED", seasonId: "season",
    canManage: false, nominationPublishedAt: null, schedule: {
      title: "Trénink " + number, startsAt: "2026-12-17T17:00:00Z", endsAt: "2026-12-17T18:00:00Z",
      description: null, location: null, availabilityDeadline: null,
    },
  });
  const result = { size: 60, totalPages: 2, totalElements: "61" };
  vi.mocked(getEvents)
    .mockResolvedValueOnce({ ...result, page: 0, items: Array.from({ length: 60 }, (_, i) => training(i + 1)) })
    .mockResolvedValueOnce({ ...result, page: 1, items: [training(60), training(61)] });
  render(<Calendar />);
  await screen.findByText("Trénink 61");
  expect(screen.getAllByRole("link")).toHaveLength(61);
  expect(getEvents).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, teamSeasonId: "home", type: "TRAINING" }));
});
