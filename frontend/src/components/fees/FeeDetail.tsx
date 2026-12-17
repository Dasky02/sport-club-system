"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { cancelFee, getFee, type FeeDetail as Detail, type FeePayment } from "@/api/fees";
import { DataTable, type TableColumn } from "@/components/club/DataTable";
import { RecordDrawer } from "@/components/club/RecordDrawer";
import { ResourceView, useResource } from "@/components/club/Resource";
import { FormError } from "@/components/club/Fields";
import { displayDateTime } from "@/components/events/clubTime";
import { useAuth } from "@/context/AuthContext";
import { useSaveNotice } from "@/components/SaveNotice";
import { feeDate, feeMoney, feeMoneySort, feeStatus } from "./FeeOverview";
import { FeeForm } from "./FeeForm";
import { CancelPaymentForm, PaymentForm } from "./PaymentForms";

function FeeContent({ detail, administrator, reload }: { detail: Detail; administrator: boolean; reload: () => void }) {
  const { assessment: fee, payments, childPlayerId } = detail;
  const { user } = useAuth();
  const notify = useSaveNotice();
  const [editing, setEditing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [paymentToCancel, setPaymentToCancel] = useState<FeePayment | null>(null);
  const [busy, setBusy] = useState(false);
  const [paymentUnresolved, setPaymentUnresolved] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const canEdit = administrator && fee.status !== "CANCELLED";
  const childFees = !administrator && childPlayerId ? `/my-children/${encodeURIComponent(childPlayerId)}/fees` : null;
  const money = (amount: string) => feeMoney(amount, fee.currency);
  const saved = (message: string) => { notify(message); reload(); };
  const columns: TableColumn<FeePayment>[] = [
    { id: "paidOn", label: "Datum přijetí", value: (payment) => feeDate(payment.paidOn), sortValue: (payment) => payment.paidOn, minWidth: 140 },
    { id: "amount", label: "Částka", value: (payment) => money(payment.amount), sortValue: (payment) => feeMoneySort(payment.amount, fee.currency), minWidth: 130 },
    { id: "status", label: "Stav", minWidth: 150,
      value: (payment) => payment.cancelledAt ? `Stornováno ${displayDateTime(payment.cancelledAt)}` : "Evidováno",
      sortValue: (payment) => payment.cancelledAt ? "Stornováno" : "Evidováno",
      cell: (payment) => payment.cancelledAt ? <><span className="pill pill-inactive">Stornováno</span>
        <time className="cell-meta" dateTime={payment.cancelledAt}>{displayDateTime(payment.cancelledAt)}</time></> : <span className="pill">Evidováno</span> },
  ];
  if (administrator) columns.push(
    { id: "reference", label: "Reference", value: (payment) => payment.reference ?? "—", minWidth: 130 },
    { id: "reason", label: "Důvod storna", value: (payment) => payment.cancellationReason ?? "—", minWidth: 160 },
  );

  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      await cancelFee(fee.id, fee.version);
      saved("Předpis byl zrušen.");
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <div className="actions">
      <Link className="back-link" href={administrator ? "/admin/fees" : childFees ?? "/fees"}>
        {administrator ? "← Všechny předpisy" : childFees ? "← Zpět na příspěvky dítěte" : "← Moje příspěvky"}
      </Link>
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
    <RecordDrawer title="Úprava předpisu" open={editing && !paymentUnresolved} onClose={() => setEditing(false)}>
      {editing && <FeeForm fee={fee} onSaved={() => { setEditing(false); saved("Předpis byl uložen."); }} />}
    </RecordDrawer>
    {canEdit && fee.status !== "PAID" && <section className="club-section detail-card">
      <h2>Nová úhrada</h2>
      <PaymentForm fee={fee} onSaved={() => saved("Úhrada byla zapsána.")} onUnresolvedChange={setPaymentUnresolved} />
    </section>}
    <section className="club-section">
      <DataTable title="Historie úhrad" rows={payments} columns={columns} empty="Zatím nebyla evidována žádná úhrada."
        actions={canEdit ? (payment, busy) => !payment.cancelledAt &&
          <button type="button" className="text-button" disabled={busy || paymentUnresolved}
            onClick={() => setPaymentToCancel(payment)}>Stornovat úhradu</button> : undefined} />
    </section>
    <RecordDrawer title="Storno úhrady" open={paymentToCancel !== null} onClose={() => setPaymentToCancel(null)}>
      {paymentToCancel && <><p>{money(paymentToCancel.amount)} · {feeDate(paymentToCancel.paidOn)}</p>
        <CancelPaymentForm payment={paymentToCancel} version={fee.version} onSaved={() => { setPaymentToCancel(null); saved("Úhrada byla stornována."); }} />
      </>}
    </RecordDrawer>
  </>;
}

export function FeeDetail({ id, administrator = false }: { id: string; administrator?: boolean }) {
  const { user } = useAuth();
  const load = useCallback(() => getFee(id), [id]);
  const result = useResource(load, user?.id, true);
  return <section className="club-page">
    <ResourceView {...result}>{(detail) => <FeeContent key={detail.assessment.version} detail={detail} administrator={administrator} reload={result.reload} />}</ResourceView>
  </section>;
}
