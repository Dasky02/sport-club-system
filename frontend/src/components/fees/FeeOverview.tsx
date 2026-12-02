"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { getFeeOverview, type FeeStatus } from "@/api/fees";
import { EmptyState, Pagination, ResourceView, useResource } from "@/components/club/Resource";
import { useAuth } from "@/context/AuthContext";
import { FeeForm } from "./FeeForm";

export const feeStatus: Record<FeeStatus, string> = {
  UNPAID: "Nezaplaceno", PARTIALLY_PAID: "Částečně zaplaceno", PAID: "Zaplaceno", CANCELLED: "Zrušeno",
};

export function feeMoney(value: string, currency: string) {
  const [whole, fraction = "00"] = value.split(".");
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0")},${fraction.padEnd(2, "0")}\u00a0${currency}`;
}

export function feeDate(value: string) {
  const [year, month, day] = value.split("-");
  return `${Number(day)}. ${Number(month)}. ${year}`;
}

export function FeeOverview({ administrator = false, playerId }: { administrator?: boolean; playerId?: string }) {
  const { user } = useAuth();
  const router = useRouter();
  const [page, setPage] = useState(0);
  const [creating, setCreating] = useState(false);
  const load = useCallback(() => getFeeOverview(page, administrator, playerId), [page, administrator, playerId]);
  const overview = useResource(load, user?.id);
  const base = administrator ? "/admin/fees" : "/fees";
  return <section className="club-page">
    <h1>{playerId ? "Příspěvky dítěte" : administrator ? "Členské příspěvky" : "Moje příspěvky"}</h1>
    {playerId && <Link className="text-button" href={`/my-children/${playerId}`}>Zpět na profil dítěte</Link>}
    {administrator && <div className="actions">
      <button className="button" type="button" aria-expanded={creating} onClick={() => setCreating((value) => !value)}>
        {creating ? "Skrýt nový předpis" : "Nový předpis"}
      </button>
    </div>}
    {creating && <section className="detail-card"><h2>Nový předpis</h2><FeeForm onSaved={(fee) => router.push(`${base}/${fee.id}`)} /></section>}
    <ResourceView {...overview}>{({ assessments, totals }) => <>
      {totals.length > 0 && <section className="club-section" aria-label="Součty příspěvků">
        <h2>Součty podle měny</h2>
        <div className="club-cards">{totals.map((total) => <article className="detail-card" key={total.currency}>
          <h3>{total.currency}</h3>
          <p>Předepsáno {feeMoney(total.amount, total.currency)} · Uhrazeno {feeMoney(total.paidAmount, total.currency)}</p>
          <p><strong>Zbývá {feeMoney(total.balance, total.currency)}</strong></p>
        </article>)}</div>
      </section>}
      <section className="club-section" aria-label="Předpisy">
        <h2>Předpisy</h2>
        {assessments.items.length ? <div className="club-cards">{assessments.items.map((fee) => (
          <article className="detail-card" key={fee.id}>
            <h3><Link href={`${base}/${fee.id}`}>{fee.title}</Link></h3>
            <p>{fee.personName} · {fee.seasonName}</p>
            <p>{feeStatus[fee.status]} · Splatnost <time dateTime={fee.dueOn}>{feeDate(fee.dueOn)}</time></p>
            <p>Zůstatek {feeMoney(fee.balance, fee.currency)}</p>
          </article>
        ))}</div> : <EmptyState>Žádné předpisy k zobrazení.</EmptyState>}
        <Pagination page={page} result={assessments} changePage={setPage} />
      </section>
    </>}</ResourceView>
  </section>;
}
