import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ApiError } from "@/api/api";
import { getPayment, recordPayment, type FeeAssessment, type FeePayment } from "@/api/fees";
import { PaymentForm } from "./PaymentForms";

vi.mock("@/api/fees", () => ({ getPayment: vi.fn(), recordPayment: vi.fn() }));

it("po výpadku ověří platbu a na žádost opakuje stejný UUID a payload", async () => {
  const fee: FeeAssessment = {
    id: "fee", personId: "person", personName: "Testovací Člen", seasonId: "season", seasonName: "Test",
    title: "Členský příspěvek", version: "6", currency: "CZK", dueOn: "2026-12-10",
    amount: "1000.00", paidAmount: "0.00", balance: "1000.00", status: "UNPAID", hasPayments: false,
  };
  const payment: FeePayment = {
    id: "payment", assessmentId: "fee", amount: "400.10", paidOn: "2026-10-27", reference: "doklad",
    recordedAt: "2026-10-27T15:00:00Z", recordedBy: "actor",
    cancelledAt: null, cancelledBy: null, cancellationReason: null,
  };
  const onSaved = vi.fn();
  vi.mocked(recordPayment).mockRejectedValueOnce(new ApiError(0, "NETWORK_ERROR", "")).mockResolvedValueOnce(payment);
  vi.mocked(getPayment).mockRejectedValueOnce(new ApiError(404, "NOT_FOUND", ""));
  const onUnresolvedChange = vi.fn();
  const view = render(<PaymentForm recoveryKey="club:pending-payment:actor:fee" fee={fee} onSaved={onSaved} onUnresolvedChange={onUnresolvedChange} />);
  fireEvent.change(screen.getByLabelText("Částka úhrady"), { target: { value: "400,10" } });
  fireEvent.change(screen.getByLabelText("Datum přijetí"), { target: { value: payment.paidOn } });
  fireEvent.change(screen.getByLabelText("Reference platby"), { target: { value: "doklad" } });
  fireEvent.click(screen.getByRole("button", { name: "Zapsat úhradu" }));
  await screen.findByText(/Platba zatím není evidována/);
  const request = vi.mocked(recordPayment).mock.calls[0][1];
  expect(sessionStorage.getItem("club:pending-payment:actor:fee")).toBe(request.id);
  expect(request).toMatchObject({ amount: "400.10", assessmentVersion: "6", reference: "doklad" });
  expect(getPayment).toHaveBeenCalledExactlyOnceWith(request.id);
  expect(recordPayment).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText("Částka úhrady")).toBeDisabled();
  expect(onUnresolvedChange).toHaveBeenLastCalledWith(true);
  fireEvent.click(screen.getByRole("button", { name: "Zopakovat stejný zápis" }));
  await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
  expect(recordPayment).toHaveBeenNthCalledWith(2, fee.id, request);
  expect(sessionStorage.getItem("club:pending-payment:actor:fee")).toBeNull();
  view.unmount();
});
