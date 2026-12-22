"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { getFeeOverview, searchFees, updateFee, type FeeAssessment, type FeeStatus } from "@/api/fees";
import { ClubIcon } from "@/components/ClubIcon";
import { AdminPageHeader } from "@/components/club/AdminPageHeader";
import { DataTable, GridValidationError, type TableSearch, type GridValues, type TableColumn } from "@/components/club/DataTable";
import { ResourceView, useResource } from "@/components/club/Resource";
import { useSaveNotice } from "@/components/SaveNotice";
import { useAuth } from "@/context/AuthContext";
import { useInboxRefresh } from "../useInboxRefresh";
import { clubToday } from "../club/Fields";
import { FeeForm, moneyPattern, readAmount } from "./FeeForm";

export const feeStatus: Record<FeeStatus, string> = {
  UNPAID: "Nezaplaceno", PARTIALLY_PAID: "Částečně zaplaceno", PAID: "Zaplaceno", CANCELLED: "Zrušeno",
};
const feeStatusOptions = Object.entries(feeStatus).map(([value, label]) => ({ value, label }));

export function feeMoney(value: string, currency: string) {
  const [whole, fraction = "00"] = value.split(".");
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0")},${fraction.padEnd(2, "0")}\u00a0${currency}`;
}

export function feeDate(value: string) {
  const [year, month, day] = value.split("-");
  return `${Number(day)}. ${Number(month)}. ${year}`;
}

export function feeMoneySort(value: string, currency: string) {
  const [whole, fraction = ""] = value.split(".");
  return `${currency} ${whole.padStart(12, "0")}.${fraction.padEnd(2, "0")}`;
}

export function FeeWorkspace({ personal, overdue }: { personal: boolean; overdue: boolean }) {
  const { user, context } = useAuth();
  const admin = user?.role === "ADMIN" && context?.capabilities.includes("MANAGE_CLUB");
  return <FeeOverview key={admin && !personal ? "club" : "own"} administrator={admin && !personal}
    initialOverdue={overdue} />;
}

export function FeeOverview({ administrator = false, playerId, initialOverdue = false }: {
  administrator?: boolean; playerId?: string; initialOverdue?: boolean;
}) {
  const { user, context } = useAuth();
  const manager = user?.role === "ADMIN" && context?.capabilities.includes("MANAGE_CLUB");
  const children = context?.children ?? [];
  const router = useRouter();
  const [overdue, setOverdue] = useState(initialOverdue);
  function toggleOverdue() {
    if (administrator) {
      const url = new URL(window.location.href);
      if (overdue) url.searchParams.delete("poSplatnosti");
      else url.searchParams.set("poSplatnosti", "1");
      window.history.replaceState(null, "", url);
    }
    setOverdue(!overdue);
  }
  const today = clubToday();
  const notify = useSaveNotice();
  const request = useRef<TableSearch | null>(null);
  const overdueFilter = useRef(initialOverdue);
  const load = useCallback(async () => {
    const current = request.current;
    const result = current
      ? await searchFees(administrator, playerId, { ...current, overdue: overdueFilter.current })
      : await getFeeOverview(0, administrator, playerId, 20);
    const count = Number(result.assessments.totalElements);
    return { rows: result.assessments.items, totals: result.totals, count, remote: !!current || count > 20 };
  }, [administrator, playerId]);
  const overview = useResource(load, user?.id, true);
  const reload = overview.refreshInBackground;
  const search = useCallback((next: TableSearch) => {
    if (JSON.stringify(request.current) === JSON.stringify(next) && overdueFilter.current === overdue) return;
    request.current = next;
    overdueFilter.current = overdue;
    reload();
  }, [overdue, reload]);
  useInboxRefresh(() => {
    if (!administrator && overview.resource.state === "ready" && !overview.resource.refreshing) overview.reload();
  });
  const base = administrator ? "/admin/fees" : "/fees";
  const canEdit = (fee: FeeAssessment | null) => !!fee && fee.status !== "CANCELLED";
  const columns: TableColumn<FeeAssessment>[] = [
    { id: "title", label: "Předpis", value: (fee) => fee.title, minWidth: 158, weight: 2.1,
      cell: (fee) => administrator ? <Link className="fee-title-cell"
        aria-label={`Detail předpisu ${fee.title}`} href={`${base}/${fee.id}${overdue ? "?poSplatnosti=1" : ""}`}>
        <span className="fee-detail-name">{fee.title}</span>
        <span className="fee-detail-arrow"><ClubIcon name="chevron" /></span>
      </Link> : <Link href={`${base}/${fee.id}`}>{fee.title}</Link>,
      edit: { label: "Název předpisu", initial: (fee) => fee?.title ?? "", maxLength: 160, when: canEdit } },
    { id: "person", label: "Osoba", value: (fee) => `${fee.personName} ${fee.seasonName}`, sortValue: (fee) => fee.personName, minWidth: 127,
      cell: (fee) => <>{fee.personName}<small className="cell-meta">{fee.seasonName}</small></> },
    { id: "dueOn", label: "Splatnost", value: (fee) => feeDate(fee.dueOn), sortValue: (fee) => fee.dueOn, minWidth: 98,
      edit: { label: "Splatnost", initial: (fee) => fee?.dueOn ?? "", type: "date", when: canEdit } },
    { id: "amount", label: "Předepsáno", value: (fee) => feeMoney(fee.amount, fee.currency), sortValue: (fee) => feeMoneySort(fee.amount, fee.currency), align: "right", minWidth: 114,
      edit: { label: "Částka předpisu", initial: (fee) => fee?.amount.replace(".", ",") ?? "", maxLength: 15, inputMode: "decimal", when: canEdit } },
    { id: "paid", label: "Uhrazeno", value: (fee) => feeMoney(fee.paidAmount, fee.currency), sortValue: (fee) => feeMoneySort(fee.paidAmount, fee.currency), align: "right", minWidth: 114 },
    { id: "balance", label: "Zůstatek", value: (fee) => feeMoney(fee.balance, fee.currency), sortValue: (fee) => feeMoneySort(fee.balance, fee.currency), align: "right", minWidth: 114 },
    { id: "status", label: "Stav", value: (fee) => feeStatus[fee.status], minWidth: 151,
      filterSelect: { value: (fee) => fee.status, options: feeStatusOptions },
      cell: (fee) => <span className="fee-status" data-status={fee.status}>{feeStatus[fee.status]}</span> },
  ];
  async function save(values: GridValues, fee: FeeAssessment | null) {
    if (!fee) return;
    const title = values.title.trim();
    const amount = readAmount(values.amount.trim());
    const errors: Record<string, string> = {};
    if (!title) errors.title = "Vyplňte název předpisu.";
    if (!values.dueOn) errors.dueOn = "Vyplňte datum splatnosti.";
    if (!new RegExp(`^${moneyPattern}$`).test(amount) || !(Number(amount) > 0)) errors.amount = "Zadejte kladnou částku s nejvýše dvěma desetinnými místy.";
    if (Object.keys(errors).length) throw new GridValidationError(errors);
    if (title === fee.title && values.dueOn === fee.dueOn && Number(amount) === Number(fee.amount)) return;
    const { personId, seasonId, currency } = fee;
    await updateFee(fee.id, { personId, seasonId, currency, title, amount, dueOn: values.dueOn }, fee.version);
    notify("Předpis byl uložen.");
    overview.reload();
  }
  return <section className="club-page fee-overview">
    {administrator ? <AdminPageHeader title="Členské příspěvky" /> : <h1>{playerId ? "Příspěvky dítěte" : "Moje příspěvky"}</h1>}
    {(manager || children.length > 0) && <nav className="fee-scopes" aria-label="Čí příspěvky zobrazit">
      {manager && <Link href="/fees" aria-current={administrator ? "page" : undefined}>Celý klub</Link>}
      <Link href={manager ? "/fees?moje=1" : "/fees"} aria-current={!administrator && !playerId ? "page" : undefined}>Moje příspěvky</Link>
      {children.map((child) => <Link key={child.playerId} href={`/my-children/${child.playerId}/fees`}
        aria-current={playerId === child.playerId ? "page" : undefined}>{child.displayName}</Link>)}
    </nav>}
    {playerId && <Link className="text-button" href={`/my-children/${playerId}`}>Zpět na profil dítěte</Link>}
    <ResourceView {...overview}>{({ rows, totals, count, remote }) => <div className="club-stack">
      {overdue && <p className="subtle">Součty zahrnují všechny předpisy. V seznamu jsou jen neuhrazené předpisy po splatnosti.</p>}
      {totals.length > 0 && <section className="fee-summary" aria-label="Součty příspěvků">
        {totals.map((total) => <dl className="fee-totals" key={total.currency} aria-label={total.currency}>
          <div><dt>Předepsáno</dt><dd>{feeMoney(total.amount, total.currency)}</dd></div>
          <div><dt>Uhrazeno</dt><dd>{feeMoney(total.paidAmount, total.currency)}</dd></div>
          <div className="fee-balance"><dt>Zbývá uhradit</dt><dd>{feeMoney(total.balance, total.currency)}</dd></div>
        </dl>)}
      </section>}
      <DataTable key={String(overdue)} title="Předpisy" server={remote ? { count, search } : undefined}
        rows={overdue && !remote ? rows.filter((fee) => fee.dueOn < today &&
        (fee.status === "PARTIALLY_PAID" || fee.status === "UNPAID")) : rows} columns={columns}
        toolbar={<button type="button" className="text-button quick-filter" aria-pressed={overdue}
          onClick={toggleOverdue}>Po splatnosti</button>}
        empty={overdue ? "Žádné neuhrazené předpisy po splatnosti." : "Žádné předpisy k zobrazení."}
        create={administrator ? { id: "novy-predpis", label: "Nový předpis" } : undefined}
        edit={administrator ? { save } : undefined}
        detail={administrator ? { panelTitle: () => "Nový předpis", render: (_fee, close) => <FeeForm onSaved={(fee) => {
          close(); notify("Předpis byl vystaven."); router.push(`${base}/${fee.id}`);
        }} /> } : undefined} />
    </div>}</ResourceView>
  </section>;
}
