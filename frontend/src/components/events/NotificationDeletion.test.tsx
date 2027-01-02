import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import MockAdapter from "axios-mock-adapter";
import { apiClient } from "@/api/api";
import { Notifications } from "./Notifications";

vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: { id: "member" } }) }));

it("odloží smazání o deset sekund a umožní zrušení", async () => {
  const mock = new MockAdapter(apiClient);
  const deliveredAt = "2026-12-10T12:00:00Z";
  mock.onGet("/notifications").reply(200, { items: [
    { id: "n", type: "EVENT_CREATED", title: "Trénink", deliveredAt, readAt: deliveredAt },
  ], totalPages: 1 });
  mock.onGet("/notifications/unread-count").reply(200, { count: 0 });
  mock.onGet("/auth/csrf").reply(200, { token: "csrf", headerName: "X-CSRF-TOKEN" });
  mock.onPost().reply(204);
  try {
    render(<Notifications />);
    const remove = await screen.findByText("Smazat vše");
    vi.useFakeTimers();
    fireEvent.click(remove);
    await act(() => vi.advanceTimersByTimeAsync(9999));
    fireEvent.click(screen.getByText("Vrátit zpět"));
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(mock.history.post).toHaveLength(0);
    fireEvent.click(screen.getByText("Smazat vše"));
    await act(() => vi.advanceTimersByTimeAsync(10000));
    expect(mock.history.post[0].url).toBe("/notifications/delete-all?through=" + encodeURIComponent(deliveredAt));
  } finally {
    vi.useRealTimers();
    mock.restore();
  }
});

it("umožní nezávislé odpočty a přečtení další položky", async () => {
  const mock = new MockAdapter(apiClient);
  const deliveredAt = "2026-12-10T12:00:00Z";
  const items = ["Trénink", "Zápas", "Porada"].map((title, index) => ({
    id: String(index), type: "EVENT_CREATED", title, deliveredAt, readAt: index === 2 ? null : deliveredAt,
  }));
  mock.onGet("/notifications").reply(200, { items, totalPages: 1 });
  mock.onGet("/notifications/unread-count").reply(200, { count: 1 });
  mock.onGet("/auth/csrf").reply(200, { token: "csrf", headerName: "X-CSRF-TOKEN" });
  mock.onPost().reply(204);
  try {
    render(<Notifications />);
    const first = await screen.findByLabelText("Smazat oznámení Trénink");
    vi.useFakeTimers();
    fireEvent.click(first);
    await act(() => vi.advanceTimersByTimeAsync(2000));
    fireEvent.click(screen.getByLabelText("Smazat oznámení Zápas"));
    fireEvent.click(screen.getByText("Označit jako přečtené"));
    await act(() => vi.advanceTimersByTimeAsync(8000));
    expect(mock.history.post.map(r => r.url)).toEqual(["/notifications/2/read", "/notifications/0/delete"]);
    fireEvent.click(screen.getByLabelText("Vrátit zpět Zápas"));
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(mock.history.post).toHaveLength(2);
  } finally {
    vi.useRealTimers();
    mock.restore();
  }
});
