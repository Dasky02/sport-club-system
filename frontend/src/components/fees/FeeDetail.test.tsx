import { render, screen } from "@testing-library/react";
import MockAdapter from "axios-mock-adapter";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { apiClient } from "@/api/api";
import type { FeeDetail as Detail } from "@/api/fees";
import { adminUser } from "@/test/fixtures";
import { SaveNoticeProvider } from "../SaveNotice";
import { FeeDetail } from "./FeeDetail";
import { paymentKey } from "./paymentRecovery";

vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: adminUser }) }));

const key = paymentKey(adminUser.id, "fee");
const otherKey = paymentKey("other", "fee");
const detail: Detail = {
  assessment: {
    id: "fee", personId: "person", personName: "Testovací Člen", seasonId: "season",
    seasonName: "2026/27", title: "Příspěvek", version: "2", dueOn: "2026-12-10",
    currency: "CZK", amount: "500.00", paidAmount: "400.00", balance: "100.00",
    hasPayments: true, status: "PARTIALLY_PAID",
  },
  payments: [{
    id: "payment", assessmentId: "fee", amount: "400.00", paidOn: "2026-12-01",
    recordedAt: "2026-12-01T10:00:00Z", recordedBy: adminUser.id, reference: null,
    cancelledAt: null, cancelledBy: null, cancellationReason: null,
  }],
};

let mock: MockAdapter;
beforeEach(() => {
  mock = new MockAdapter(apiClient);
  mock.onGet("/fees/fee").reply(200, detail);
});
afterEach(() => {
  mock.restore();
  sessionStorage.removeItem(key);
  sessionStorage.removeItem(otherKey);
});

it("po obnovení detailu rozpozná uloženou platbu a smaže pouze vlastní příznak", async () => {
  sessionStorage.setItem(key, "payment");
  sessionStorage.setItem(otherKey, "payment");
  render(<FeeDetail id="fee" administrator />, { wrapper: SaveNoticeProvider });
  expect(await screen.findByText(/Předchozí úhrada.*je v historii/)).toBeVisible();
  expect(sessionStorage.getItem(key)).toBeNull();
  expect(sessionStorage.getItem(otherKey)).toBe("payment");
  expect(mock.history.post).toHaveLength(0);
});

it("jiná úhrada v historii nepotvrdí nevyřešený zápis a nezpůsobí automatické opakování", async () => {
  sessionStorage.setItem(key, "pending");
  render(<FeeDetail id="fee" administrator />, { wrapper: SaveNoticeProvider });
  expect(await screen.findByText(/Předchozí zápis zatím v historii není/)).toBeVisible();
  expect(sessionStorage.getItem(key)).toBe("pending");
  expect(mock.history.post).toHaveLength(0);
});
