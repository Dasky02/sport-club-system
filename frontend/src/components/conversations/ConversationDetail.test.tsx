import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApiError } from "@/api/api";
import { getConversation, getMessages, sendMessage } from "@/api/conversations";
import { ConversationDetail } from "./ConversationDetail";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: { id: "coach" } }) }));
vi.mock("@/api/conversations", () => ({
  getConversation: vi.fn(), getMessages: vi.fn(), sendMessage: vi.fn(),
}));

const sentAt = "2026-12-11T12:00:00Z";
beforeEach(() => {
  vi.mocked(getConversation).mockResolvedValue({
    conversation: {
      id: "chat", title: "Tým", createdBy: "coach", createdAt: sentAt, readOnly: false, unreadCount: 0,
      team: { teamSeasonId: "team", name: "Tým", seasonName: "Sezóna" },
    },
    participants: [], canManageParticipants: false,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("po výpadku znovu odešle stejný text se stejným UUID", async () => {
  vi.mocked(getMessages).mockResolvedValue({ items: [], page: 0, size: 20, totalElements: "0", totalPages: 0 });
  vi.mocked(sendMessage).mockRejectedValueOnce(new ApiError(0, "NETWORK_ERROR", ""))
    .mockResolvedValueOnce({ id: "saved", unread: false, authorId: "coach", authorName: "Trenér", sentAt, body: "Zpráva" });

  render(<ConversationDetail id="chat" />);
  const input = await screen.findByLabelText("Nová zpráva");
  const button = screen.getByRole("button", { name: "Odeslat zprávu" });
  fireEvent.change(input, { target: { value: " Zpráva " } });
  fireEvent.click(button);
  await screen.findByRole("alert");
  const payload = vi.mocked(sendMessage).mock.calls[0][1];
  expect(payload).toEqual({ id: expect.any(String), body: "Zpráva" });
  fireEvent.click(button);
  await waitFor(() => expect(input).toHaveValue(""));
  expect(sendMessage).toHaveBeenNthCalledWith(2, "chat", payload);
});

it("po načtení historie obnovuje zprávy až po návratu dolů", async () => {
  vi.useFakeTimers();
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  const message = (body: string) => ({
    id: body, body, sentAt: "2026-12-01T10:00:00Z", authorName: "Trenér", unread: false, authorId: "coach",
  });
  let received = false;
  vi.mocked(getMessages).mockImplementation(async (_id, cursor) => {
    const rows = cursor?.before ? ["První"] : cursor?.after ? (received ? ["Nová"] : []) : ["Třetí", "Druhá"];
    return { page: 0, size: 2, totalElements: cursor ? String(rows.length) : "3",
      totalPages: cursor ? 1 : 2, items: rows.map(message) };
  });
  await act(async () => { render(<ConversationDetail id="chat" />); });
  const history = screen.getByRole("region", { name: "Historie zpráv" });
  Object.defineProperties(history, { scrollHeight: { value: 900 }, clientHeight: { value: 300 } });
  fireEvent.scroll(history, { target: { scrollTop: 0 } });
  await act(async () => { fireEvent.click(screen.getByText("Načíst starší zprávy")); });
  expect(screen.getByText("První")).toBeVisible();

  received = true;
  await act(async () => { await vi.advanceTimersByTimeAsync(12_000); });
  expect(screen.queryByText("Nová")).not.toBeInTheDocument();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const scrollTo = vi.fn();
  Object.defineProperty(history, "scrollTo", { value: scrollTo });
  await act(async () => { fireEvent.click(screen.getByText(/K nejnovějším zprávám/)); });
  expect(scrollTo).toHaveBeenCalledWith({ top: 900, behavior: "smooth" });
  expect(screen.getByText(/K nejnovějším zprávám/)).toBeVisible();
  fireEvent.scroll(history, { target: { scrollTop: 250 } });
  expect(screen.getByText(/K nejnovějším zprávám/)).toBeVisible();
  fireEvent.scroll(history, { target: { scrollTop: 600 } });
  expect(screen.queryByText(/K nejnovějším zprávám/)).toBeNull();
  expect(screen.getByText("Nová")).toBeVisible();
  expect(screen.getAllByRole("listitem")).toHaveLength(4);
  expect(getMessages).toHaveBeenCalledWith("chat", { before: "Druhá" });
  expect(getMessages).toHaveBeenLastCalledWith("chat", { after: "Třetí" });
});
