"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { cancelFee, getFee, type FeeDetail as Detail } from "@/api/fees";
import { EmptyState, ResourceView, useResource } from "@/components/club/Resource";
import { FormError } from "@/components/club/Fields";
import { displayDateTime } from "@/components/events/clubTime";
import { useAuth } from "@/context/AuthContext";
import { feeDate, feeMoney, feeStatus } from "./FeeOverview";
import { FeeForm } from "./FeeForm";
import { CancelPaymentForm, PaymentForm } from "./PaymentForms";

function FeeContent({ detail, administrator, reload }: { detail: Detail; administrator: boolean; reload: () => void }) {
  const { assessment: fee, payments } = detail;
  const { user } = useAuth();
  const [editing, setEditing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [paymentToCancel, setPaymentToCancel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [paymentUnresolved, setPaymentUnresolved] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const canEdit = administrator && fee.status !== "CANCELLED";
  const money = (amount: string) => feeMoney(amount, fee.currency);

  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      await cancelFee(fee.id, fee.version);
      reload();
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <div className="actions">
      <Link className="text-button" href={administrator ? "/admin/fees" : "/fees"}>{administrator ? "Všechny předpisy" : "Moje příspěvky"}</Link>
      {!administrator && user?.role === "ADMIN" && <Link className="text-button" href={`/admin/fees/${fee.id}`}>Spravovat předpis</Link>}
      {administrator && <button className="button button-secondary button-small" type="button" disabled={paymentUnresolved} onClick={reload}>Načíst aktuální stav</button>}
    </div>
    <h1>{fee.title}</h1>
    <p>{fee.personName} · {fee.seasonName}</p>
    <section className="detail-card" aria-label="Stav předpisu">
      <h2>{feeStatus[fee.status]}</h2>
      <p>Splatnost <time dateTime={fee.dueOn}>{feeDate(fee.dueOn)}</time></p>
      <p>Předepsáno {money(fee.amount)} · Uhrazeno {money(fee.paidAmount)}</p>
      <p><strong>Zůstatek {money(fee.balance)}</strong></p>
      {canEdit && <div className="actions">
        <button className="button button-secondary" type="button" disabled={paymentUnresolved} aria-expanded={editing} onClick={() => setEditing((value) => !value)}>Upravit předpis</button>
        {fee.status === "UNPAID" && <button className="button button-secondary" type="button" disabled={paymentUnresolved} aria-expanded={cancelling} onClick={() => setCancelling((value) => !value)}>Zrušit předpis</button>}
      </div>}
      {cancelling && !paymentUnresolved && <div className="club-section">
        <p>Zrušený předpis zůstane v historii a dál se nebude upomínat.</p>
        <FormError error={error} />
        <button className="button button-danger" type="button" disabled={busy} onClick={() => void cancel()}>Potvrdit zrušení předpisu</button>
      </div>}
    </section>
    {editing && !paymentUnresolved && <section className="club-section"><h2>Úprava předpisu</h2><FeeForm fee={fee} onSaved={reload} /></section>}
    {canEdit && fee.status !== "PAID" && <section className="club-section detail-card">
      <h2>Nová úhrada</h2>
      <PaymentForm fee={fee} onSaved={reload} onUnresolvedChange={setPaymentUnresolved} />
    </section>}
    <section className="club-section">
      <h2>Historie úhrad</h2>
      {payments.length ? <div className="club-cards">{payments.map((payment) => (
        <article className="detail-card" key={payment.id}>
          <h3>{money(payment.amount)}</h3>
          <p>Přijato <time dateTime={payment.paidOn}>{feeDate(payment.paidOn)}</time></p>
          {payment.reference && <p>Reference {payment.reference}</p>}
          {payment.cancelledAt ? <>
            <p>Stornováno <time dateTime={payment.cancelledAt}>{displayDateTime(payment.cancelledAt)}</time></p>
            {payment.cancellationReason && <p>Důvod storna: {payment.cancellationReason}</p>}
          </> : canEdit && <button className="button button-secondary button-small" type="button" disabled={paymentUnresolved} aria-expanded={paymentToCancel === payment.id}
            onClick={() => setPaymentToCancel((current) => current === payment.id ? null : payment.id)}>Stornovat úhradu</button>}
          {paymentToCancel === payment.id && !paymentUnresolved && <CancelPaymentForm payment={payment} version={fee.version} onSaved={reload} />}
        </article>
      ))}</div> : <EmptyState>Zatím nebyla evidována žádná úhrada.</EmptyState>}
    </section>
  </>;
}

export function FeeDetail({ id, administrator = false }: { id: string; administrator?: boolean }) {
  const { user } = useAuth();
  const load = useCallback(() => getFee(id), [id]);
  const result = useResource(load, user?.id);
  return <section className="club-page">
    <ResourceView {...result}>{(detail) => <FeeContent detail={detail} administrator={administrator} reload={result.reload} />}</ResourceView>
  </section>;
}
