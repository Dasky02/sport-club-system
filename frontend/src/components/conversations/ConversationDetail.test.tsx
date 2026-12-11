import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ApiError } from "@/api/api";
import { getConversation, getMessages, sendMessage } from "@/api/conversations";
import { ConversationDetail } from "./ConversationDetail";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: { id: "coach" } }) }));
vi.mock("@/api/conversations", () => ({
  getConversation: vi.fn(), getMessages: vi.fn(), sendMessage: vi.fn(),
}));

it("po výpadku znovu odešle stejný text se stejným UUID", async () => {
  const sentAt = "2026-12-11T12:00:00Z";
  vi.mocked(getConversation).mockResolvedValue({
    conversation: {
      id: "chat", title: "Tým", createdBy: "coach", createdAt: sentAt, readOnly: false,
      team: { teamSeasonId: "team", name: "Tým", seasonName: "Sezóna" },
    },
    participants: [], canManageParticipants: false,
  });
  vi.mocked(getMessages).mockResolvedValue({ items: [], page: 0, size: 20, totalElements: "0", totalPages: 0 });
  vi.mocked(sendMessage).mockRejectedValueOnce(new ApiError(0, "NETWORK_ERROR", ""))
    .mockResolvedValueOnce({ id: "saved", authorId: "coach", authorName: "Trenér", sentAt, body: "Zpráva" });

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
