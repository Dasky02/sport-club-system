import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { getFeeOverview, type FeeAssessment, type FeeStatus } from "@/api/fees";
import { completeUser } from "@/test/fixtures";
import { SaveNoticeProvider } from "../SaveNotice";
import { FeeOverview } from "./FeeOverview";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: completeUser }) }));
vi.mock("@/api/fees", () => ({ getFeeOverview: vi.fn() }));

it("kombinuje hledání v příspěvcích s přesným filtrem stavu", async () => {
  const fee = (id: string, title: string, status: FeeStatus): FeeAssessment => ({
    id, title, status, version: "1", personId: "person", personName: "Jana Nová",
    seasonId: "season", seasonName: "2026/27", currency: "CZK", dueOn: "2026-12-31",
    amount: "300.00", paidAmount: "0.00", balance: "300.00", hasPayments: false,
  });
  const items = [
    fee("paid", "Trénink prosinec", "PAID"),
    fee("unpaid", "Trénink leden", "UNPAID"),
    fee("partial", "Trénink únor", "PARTIALLY_PAID"),
    fee("camp", "Soustředění", "PAID"),
  ];
  vi.mocked(getFeeOverview).mockResolvedValue({
    assessments: { items, page: 0, size: 100, totalPages: 1, totalElements: "4" }, totals: [],
  });

  const actor = userEvent.setup();
  render(<SaveNoticeProvider><FeeOverview /></SaveNoticeProvider>);
  const grid = await screen.findByRole("grid", { name: "Předpisy" });
  fireEvent.change(screen.getByRole("searchbox", { name: "Hledat v tabulce" }), { target: { value: "trenink" } });
  expect(within(grid).getAllByRole("rowheader")).toHaveLength(3);

  async function selectStatus(value: string) {
    await actor.click(screen.getByRole("button", { name: /^Filtrovat sloupec Stav/ }));
    const dialog = within(await screen.findByRole("dialog", { name: "Filtr sloupce Stav" }));
    await actor.selectOptions(dialog.getByRole("combobox", { name: "Stav" }), value);
    await actor.keyboard("{Escape}");
  }

  await selectStatus("PAID");
  expect(within(grid).getAllByRole("rowheader")).toHaveLength(1);
  expect(within(grid).getByRole("link", { name: "Trénink prosinec" })).toBeVisible();
  await selectStatus("");
  expect(within(grid).getAllByRole("rowheader")).toHaveLength(3);
});
