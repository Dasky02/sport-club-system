import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { getFeeOverview, searchCoachedFees, searchFees, type FeeAssessment, type FeeStatus } from "@/api/fees";
import { completeUser } from "@/test/fixtures";
import { SaveNoticeProvider } from "../SaveNotice";
import { FeeOverview, FeeWorkspace } from "./FeeOverview";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/fees" }));
const roles = vi.hoisted(() => ({ admin: false, coach: false }));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({
  user: { ...completeUser, role: roles.admin ? "ADMIN" : "USER" },
  context: { teamContexts: [{ coach: roles.coach }], capabilities: roles.admin ? ["MANAGE_CLUB"] : [], children: [
    { playerId: "first", displayName: "První dítě" }, { playerId: "second", displayName: "Druhé dítě" },
  ] },
}) }));
vi.mock("@/api/fees", () => ({ getFeeOverview: vi.fn(), searchCoachedFees: vi.fn(), searchFees: vi.fn() }));

const fee = (id: string, title: string, status: FeeStatus): FeeAssessment => ({
    id, title, status, version: "1", personId: "person", personName: "Jana Nová",
    seasonId: "season", seasonName: "2026/27", currency: "CZK", dueOn: "2026-12-31",
    amount: "300.00", paidAmount: "0.00", balance: "300.00", hasPayments: false,
  });

it("vlastní předpisy zobrazí bez filtrů a opakování jména", async () => {
  vi.mocked(getFeeOverview).mockResolvedValue({
    assessments: { items: [fee("own", "Kemp", "UNPAID")], page: 0, size: 20, totalPages: 1, totalElements: "1" }, totals: [],
  });
  render(<SaveNoticeProvider><FeeOverview /></SaveNoticeProvider>);
  expect(await screen.findByRole("link", { name: "Kemp" })).toHaveAttribute("href", "/fees/own");
  expect(screen.queryByRole("searchbox")).toBeNull();
  expect(screen.queryByRole("button", { name: /Filtrovat|Po splatnosti/ })).toBeNull();
  expect(screen.queryByText("Jana Nová")).toBeNull();
});

it("kombinuje hledání v příspěvcích s přesným filtrem stavu", async () => {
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
  render(<SaveNoticeProvider><FeeOverview administrator /></SaveNoticeProvider>);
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
  expect(within(grid).getByRole("link", { name: /Trénink prosinec/ })).toBeVisible();
  await selectStatus("");
  expect(within(grid).getAllByRole("rowheader")).toHaveLength(3);
});

it("hledá na serveru i mimo první stránku bez stahování celé evidence", async () => {
  vi.mocked(getFeeOverview).mockClear().mockResolvedValue({
    assessments: { items: [fee("first", "Trénink", "PAID")], page: 0, size: 20, totalPages: 250, totalElements: "5000" },
    totals: [],
  });
  vi.mocked(searchFees).mockImplementation(async (_, __, { query }) => ({
    assessments: { items: [fee("target", query === "tabor" ? "Letní tábor" : "Trénink", "UNPAID")],
      page: 0, size: 20, totalPages: 1, totalElements: "1" },
    totals: [],
  }));
  render(<SaveNoticeProvider><FeeOverview administrator /></SaveNoticeProvider>);
  fireEvent.change(await screen.findByRole("searchbox"), { target: { value: "tabor" } });
  expect(await screen.findByText("Letní tábor")).toBeVisible();
  expect(searchFees).toHaveBeenLastCalledWith(true, undefined, expect.objectContaining({ query: "tabor", page: 0, size: 20 }));
  expect(getFeeOverview).toHaveBeenCalledTimes(1);
});

it("nabídne obě děti a správci otevře nejprve celý klub", async () => {
  vi.mocked(getFeeOverview).mockResolvedValue({
    assessments: { items: [], page: 0, size: 20, totalPages: 0, totalElements: "0" }, totals: [],
  });
  const workspace = (personal: boolean) => <SaveNoticeProvider><FeeWorkspace team={personal} overdue={false} /></SaveNoticeProvider>;
  const view = render(workspace(false));
  expect(await screen.findByRole("link", { name: "První dítě" })).toHaveAttribute("href", "/my-children/first/fees");
  expect(screen.getByRole("link", { name: "Druhé dítě" })).toHaveAttribute("href", "/my-children/second/fees");
  expect(screen.queryByText("Celý klub")).toBeNull();
  roles.admin = true;
  try {
    view.rerender(workspace(false));
    await screen.findByRole("heading", { name: "Členské příspěvky" });
    expect(getFeeOverview).toHaveBeenLastCalledWith(0, true, undefined, 20);
    expect(screen.queryByText("Moje příspěvky")).toBeNull();
  } finally { roles.admin = false; }
});

it.each([0, 1])("trenér začíná na týmech a osobní odkaz závisí na počtu předpisů (%i)", async count => {
  roles.coach = true;
  try {
    vi.mocked(getFeeOverview).mockResolvedValue({
      assessments: { items: [], page: 0, size: 1, totalPages: count, totalElements: String(count) }, totals: [],
    });
    vi.mocked(searchCoachedFees).mockResolvedValue({
      assessments: { items: [fee("1", "Týmový předpis", "UNPAID")], page: 0, size: 20, totalPages: 1, totalElements: "1" },
      totals: [],
    });
    render(<SaveNoticeProvider><FeeWorkspace team={false} overdue={false} /></SaveNoticeProvider>);
    expect(await screen.findByText("Týmový předpis")).toBeVisible();
    expect(screen.queryByRole("link", { name: "Týmový předpis" })).toBeNull();
    expect(screen.queryAllByRole("link", { name: "Moje příspěvky" })).toHaveLength(count);
  } finally { roles.coach = false; }
});

it("hledá částku se skupinami tisíců i bez nich a zachová měnu", async () => {
  const items = [
    { ...fee("large", "Kemp", "UNPAID"), amount: "1234.50" },
    fee("small", "Trénink", "UNPAID"),
  ];
  vi.mocked(getFeeOverview).mockResolvedValue({
    assessments: { items, page: 0, size: 20, totalPages: 1, totalElements: "2" }, totals: [],
  });
  render(<SaveNoticeProvider><FeeOverview administrator /></SaveNoticeProvider>);
  const grid = await screen.findByRole("grid", { name: "Předpisy" });
  const actor = userEvent.setup();
  await actor.click(screen.getByRole("button", { name: /^Filtrovat sloupec Předepsáno/ }));
  const input = within(await screen.findByRole("dialog")).getByLabelText("Předepsáno");
  for (const value of ["1 234,50", "1\u00a0234,50 CZK", "1234.50", "1234,50"]) {
    fireEvent.change(input, { target: { value } });
    expect(within(grid).getAllByRole("rowheader", { hidden: true })).toHaveLength(1);
    expect(within(grid).getByText("Kemp")).toBeInTheDocument();
  }
});
