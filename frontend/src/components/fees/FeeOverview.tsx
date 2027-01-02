"use client";

import { clubToday } from "@/components/events/clubTime";
import Link from "next/link";
import type { UserResponse } from "@/api/types";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { getFeeOverview, searchCoachedFees, searchFees, updateFee, type FeeAssessment, type FeeStatus } from "@/api/fees";
import { ClubIcon } from "@/components/ClubIcon";
import { AdminPageHeader } from "@/components/club/AdminPageHeader";
import { DataTable, GridValidationError, type TableSearch, type GridValues, type TableColumn } from "@/components/club/DataTable";
import { ResourceView, useResource } from "@/components/club/Resource";
import { useSaveNotice } from "@/components/SaveNotice";
import { useAuth } from "@/context/AuthContext";
import { useInboxRefresh } from "../useInboxRefresh";
import { FeeForm, moneyPattern, readAmount } from "./FeeForm";

export const feeStatus: Record<FeeStatus, string> = {
  UNPAID: "Nezaplaceno", PARTIALLY_PAID: "Částečně zaplaceno", PAID: "Zaplaceno", CANCELLED: "Zrušeno",
};
const feeStatusOptions = Object.entries(feeStatus).map(([value, label]) => ({ value, label }));

function moneySearch(text: string) {
  return text.replace(/(\d)\s+(?=\d)/g, "$1").replaceAll(".", ",");
}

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

export function FeeWorkspace({ team, personal, overdue }: { team: boolean; personal?: boolean; overdue: boolean }) {
  const { user, context } = useAuth();
  const admin = user?.role === "ADMIN" && context?.capabilities.includes("MANAGE_CLUB");
  const coach = context?.teamContexts?.some(t => t.coach);
  const coached = coach && (admin ? team : !personal);
  return <FeeOverview key={coached ? "team" : admin ? "club" : "own"} administrator={admin && !coached}
    coached={coached} initialOverdue={overdue} />;
}

export function FeeOverview(props: FeeProps) {
  const { user, context } = useAuth();
  const coach = user?.role !== "ADMIN" && context?.teamContexts?.some(t => t.coach);
  const loadOwn = useCallback(async () => {
    if (!coach) return true;
    const own = await getFeeOverview(0, false, undefined, 1);
    return Number(own.assessments.totalElements) > 0;
  }, [coach]);
  const own = useResource(loadOwn, user?.id, true);
  useInboxRefresh(() => {
    if (coach && own.resource.state === "ready" && !own.resource.refreshing) own.refreshInBackground();
  });
  if (!coach) return <FeeList {...props} showOwn />;
  return <ResourceView {...own}>{hasOwn => {
    const coached = props.coached || (!props.playerId && !hasOwn);
    return <FeeList key={coached ? "team" : props.playerId ?? "own"} {...props} showOwn={hasOwn} coached={coached} />;
  }}</ResourceView>;
}

type FeeProps = { administrator?: boolean; playerId?: string; initialOverdue?: boolean; coached?: boolean };

// Keep search text out of URLs and browser storage. A new login gets a new user object.
type FeeView = {
  table: TableSearch & { scrollY: number; scrollLeft: number };
  overdue: boolean;
  remote: boolean;
  listUrl: string;
  detailPath: string;
};
const returnViews = new WeakMap<UserResponse, Map<string, FeeView>>();

export function feeListUrl(user: UserResponse | null, admin: boolean, feeId: string, child: string | null | undefined) {
  const view = user && returnViews.get(user)?.get(admin ? "club" : child ?? "own");
  return view?.detailPath === `${admin ? "/admin" : ""}/fees/${feeId}` ? view.listUrl : undefined;
}

function FeeList({ showOwn, administrator = false, playerId, initialOverdue = false, coached = false }: FeeProps & { showOwn: boolean }) {
  const { user, context } = useAuth();
  const manager = user?.role === "ADMIN" && context?.capabilities.includes("MANAGE_CLUB");
  const coach = context?.teamContexts?.some(t => t.coach);
  const children = context?.children ?? [];
  const router = useRouter();
  const personal = !administrator && !coached && !playerId;
  const scope = administrator ? "club" : coached ? "team" : playerId ?? "own";
  const [saved] = useState(() => user ? returnViews.get(user)?.get(scope) : undefined);
  const [overdue, setOverdue] = useState(!personal && (initialOverdue || !!saved?.overdue));
  const request = useRef<TableSearch | null>(saved?.remote ? {
    page: saved.table.page, size: saved.table.size, query: saved.table.query, filters: saved.table.filters,
    sort: saved.table.sort, descending: saved.table.descending,
  } : null);
  const overdueFilter = useRef(overdue);
  const view = useRef<TableSearch | null>(null);
  const rememberView = useCallback((value: TableSearch) => { view.current = value; }, []);
  function leaving(link: HTMLAnchorElement) {
    if (!user || !view.current) return;
    const views = returnViews.get(user) ?? new Map<string, FeeView>();
    const scrollLeft = link.closest(".MuiDataGrid-virtualScroller")?.scrollLeft ?? 0;
    views.set(scope, {
      table: { ...view.current, scrollY: window.scrollY, scrollLeft },
      overdue, remote: !!request.current,
      listUrl: location.pathname + location.search, detailPath: link.pathname,
    });
    returnViews.set(user, views);
  }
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
  const load = useCallback(async () => {
    const current = request.current;
    const result = coached
      ? await searchCoachedFees({ page: 0, size: 20, query: "", filters: {}, descending: false, ...current, overdue: overdueFilter.current })
      : current
      ? await searchFees(administrator, playerId, { ...current, overdue: overdueFilter.current })
      : await getFeeOverview(0, administrator, playerId, 20);
    const count = Number(result.assessments.totalElements);
    return { rows: result.assessments.items, totals: result.totals, count, remote: !!current || count > 20 };
  }, [administrator, playerId, coached]);
  const overview = useResource(load, user?.id, true);
  const reload = overview.refreshInBackground;
  const search = useCallback((next: TableSearch) => {
    if (JSON.stringify(request.current) === JSON.stringify(next) && overdueFilter.current === overdue) return;
    request.current = next;
    overdueFilter.current = overdue;
    reload();
  }, [overdue, reload]);
  useInboxRefresh(() => {
    if (!administrator && overview.resource.state === "ready" && !overview.resource.refreshing) overview.refreshInBackground();
  });
  const base = administrator ? "/admin/fees" : "/fees";
  const canEdit = (fee: FeeAssessment | null) => !!fee && fee.status !== "CANCELLED";
  const columns: TableColumn<FeeAssessment>[] = [
    { id: "title", label: "Předpis", value: (fee) => fee.title, minWidth: 158, weight: 2.1,
      cell: (fee) => coached ? <span title={fee.title}>{fee.title}</span> : administrator ? <Link onClick={event => leaving(event.currentTarget)} prefetch={false} title={fee.title} className="fee-title-cell"
        aria-label={`Detail předpisu ${fee.title}`} href={`${base}/${fee.id}${overdue ? "?poSplatnosti=1" : ""}`}>
        <span className="fee-detail-name">{fee.title}</span>
        <span className="fee-detail-arrow"><ClubIcon name="chevron" /></span>
      </Link> : <Link onClick={event => leaving(event.currentTarget)} prefetch={false} href={`${base}/${fee.id}`}>{fee.title}</Link>,
      edit: { label: "Název předpisu", initial: (fee) => fee?.title ?? "", maxLength: 160, when: canEdit } },
    { id: "person", label: "Osoba", value: (fee) => `${fee.personName} ${fee.seasonName}`, sortValue: (fee) => fee.personName, minWidth: 127,
      cell: (fee) => <div title={fee.personName + " · " + fee.seasonName}>{fee.personName}<small className="cell-meta">{fee.seasonName}</small></div> },
    { id: "dueOn", label: "Splatnost", value: (fee) => feeDate(fee.dueOn), sortValue: (fee) => fee.dueOn, minWidth: 98,
      edit: { label: "Splatnost", initial: (fee) => fee?.dueOn ?? "", type: "date", when: canEdit } },
    { id: "amount", normalizeSearch: moneySearch, label: "Předepsáno", value: (fee) => feeMoney(fee.amount, fee.currency), sortValue: (fee) => feeMoneySort(fee.amount, fee.currency), align: "right", minWidth: 114,
      edit: { label: "Částka předpisu", initial: (fee) => fee?.amount.replace(".", ",") ?? "", maxLength: 15, inputMode: "decimal", when: canEdit } },
    { id: "paid", normalizeSearch: moneySearch, label: "Uhrazeno", value: (fee) => feeMoney(fee.paidAmount, fee.currency), sortValue: (fee) => feeMoneySort(fee.paidAmount, fee.currency), align: "right", minWidth: 114 },
    { id: "balance", normalizeSearch: moneySearch, label: "Zůstatek", value: (fee) => feeMoney(fee.balance, fee.currency), sortValue: (fee) => feeMoneySort(fee.balance, fee.currency), align: "right", minWidth: 114 },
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
    overview.refreshInBackground();
  }
  return <section className="club-page fee-overview">
    {administrator ? <AdminPageHeader title="Členské příspěvky" /> : <h1>{coached ? "Příspěvky mých týmů" : playerId ? "Příspěvky dítěte" : "Moje příspěvky"}</h1>}
    {(coach || children.length > 0) && <nav className="fee-scopes" aria-label="Čí příspěvky zobrazit">
      {manager && <Link href="/fees" aria-current={administrator ? "page" : undefined}>Celý klub</Link>}
      {!manager && showOwn && <Link href={coach ? "/fees?moje=1" : "/fees"} aria-current={!coached && !playerId ? "page" : undefined}>Moje příspěvky</Link>}
      {coach && <Link href="/fees?tymy=1" aria-current={coached ? "page" : undefined}>Moje týmy</Link>}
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
      <DataTable desktopRowHeight={84} pageFilter={overdue} initialView={saved?.table} onViewChange={rememberView} title="Předpisy" server={remote ? { count, search } : undefined}
        rows={overdue && !remote ? rows.filter((fee) => fee.dueOn < today &&
        (fee.status === "PARTIALLY_PAID" || fee.status === "UNPAID")) : rows} hideFilters={personal}
        columns={personal ? columns.filter(column => ["title", "dueOn", "balance", "status"].includes(column.id)) : columns}
        toolbar={personal ? undefined : <button type="button" className="text-button quick-filter" aria-pressed={overdue}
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
