"use client";

import Dialog from "@mui/material/Dialog";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { cancelFee, getFee, type FeeDetail as Detail, type FeePayment } from "@/api/fees";
import { DataTable, type TableColumn } from "@/components/club/DataTable";
import { ClubIcon } from "@/components/ClubIcon";
import { RecordDrawer } from "@/components/club/RecordDrawer";
import { ResourceView, useResource } from "@/components/club/Resource";
import { FormError } from "@/components/club/Fields";
import { displayDateTime } from "@/components/events/clubTime";
import { useAuth } from "@/context/AuthContext";
import { useSaveNotice } from "@/components/SaveNotice";
import { feeListUrl, feeDate, feeMoney, feeMoneySort, feeStatus } from "./FeeOverview";
import { forgetPayment, paymentKey, pendingPayment } from "./paymentRecovery";
import { FeeForm } from "./FeeForm";
import { CancelPaymentForm, PaymentForm } from "./PaymentForms";

function FeeContent({ detail, administrator, returnOverdue, reload }: {
  detail: Detail; administrator: boolean; returnOverdue: boolean; reload: () => void;
}) {
  const { assessment: fee, payments, childPlayerId } = detail;
  const { user } = useAuth();
  const notify = useSaveNotice();
  const [editing, setEditing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [paymentToCancel, setPaymentToCancel] = useState<FeePayment | null>(null);
  const [busy, setBusy] = useState(false);
  const [paymentUnresolved, setPaymentUnresolved] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const recoveryKey = administrator && user ? paymentKey(user.id, fee.id) : null;
  const [previousId] = useState(() => recoveryKey && pendingPayment(recoveryKey));
  const recovered = payments.find((payment) => payment.id === previousId);
  useEffect(() => {
    if (recoveryKey && recovered) forgetPayment(recoveryKey, recovered.id);
  }, [recoveryKey, recovered]);
  const canEdit = administrator && fee.status !== "CANCELLED";
  const canRecord = canEdit && fee.status !== "PAID";
  const returnUrl = feeListUrl(user, administrator, fee.id, childPlayerId);
  const adminFees = returnOverdue ? "/admin/fees?poSplatnosti=1" : "/admin/fees";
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
      setCancelling(false);
      saved("Předpis byl zrušen.");
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <div className="fee-detail-nav actions">
      <Link className="back-link" href={returnUrl ?? (administrator ? adminFees : childFees ?? "/fees?moje=1")}>
        {returnOverdue ? "← Po splatnosti" : administrator ? "← Všechny předpisy" : childFees ? "← Zpět na příspěvky dítěte" : "← Moje příspěvky"}
      </Link>
      {!administrator && user?.role === "ADMIN" && <Link className="text-button" href={`/admin/fees/${fee.id}`}>Spravovat předpis</Link>}
      {administrator && <button className="text-button" type="button" disabled={paymentUnresolved} onClick={reload}>Načíst aktuální stav</button>}
    </div>
    <header className="fee-detail-header">
      <div>
        <h1>{fee.title}</h1>
        <p>{fee.personName} · {fee.seasonName}</p>
      </div>
      {canEdit && <div className="actions">
        <button className="button button-secondary button-small" type="button" disabled={paymentUnresolved} aria-expanded={editing}
          onClick={() => setEditing((value) => !value)}><ClubIcon name="pencil" /> Upravit předpis</button>
        {fee.status === "UNPAID" && <button className="button button-secondary button-small cancel-assessment" type="button"
          disabled={paymentUnresolved} aria-haspopup="dialog" onClick={() => { setError(null); setCancelling(true); }}>Zrušit předpis</button>}
      </div>}
    </header>
    <Dialog open={cancelling && !paymentUnresolved} onClose={() => { if (!busy) setCancelling(false); }}
      fullWidth maxWidth="xs" aria-labelledby="cancel-fee-title">
      <section className="cancel-fee-dialog" aria-busy={busy}>
        <h2 id="cancel-fee-title">Zrušit předpis?</h2>
        <div className="cancel-fee-summary"><strong>{fee.title}</strong><span>{fee.personName} · {fee.seasonName}</span>
          <b>{money(fee.amount)}</b></div>
        <p>Předpis zůstane v historii jako zrušený. Částka se už nebude započítávat do zůstatku k úhradě.</p>
        <FormError error={error} />
        <div className="actions">
          <button type="button" autoFocus className="button button-secondary" disabled={busy} onClick={() => setCancelling(false)}>Ponechat předpis</button>
          <button className="button button-danger" type="button" disabled={busy} onClick={() => void cancel()}>{busy ? "Ruším…" : "Zrušit předpis"}</button>
        </div>
      </section>
    </Dialog>
    {recovered && <p className="event-guidance" role="status">
      Předchozí úhrada {money(recovered.amount)} z {feeDate(recovered.paidOn)} je v historii
      {recovered.cancelledAt ? " jako stornovaná." : ". Další zápis vytvoří novou úhradu."}
    </p>}
    <div className="fee-payment-layout" data-can-record={canRecord || undefined}>
      <section className="fee-payment-summary" data-status={fee.status} aria-label="Stav předpisu">
        <h2 className="fee-payment-status"><ClubIcon name="wallet" /> {feeStatus[fee.status]}</h2>
        <dl>
          <div className="fee-payment-balance"><dt>Zbývá uhradit</dt><dd>{money(fee.balance)}</dd></div>
          <div><dt>Předepsáno</dt><dd>{money(fee.amount)}</dd></div>
          <div><dt>Uhrazeno</dt><dd>{money(fee.paidAmount)}</dd></div>
          <div><dt>Splatnost</dt><dd><time dateTime={fee.dueOn}>{feeDate(fee.dueOn)}</time></dd></div>
        </dl>
      </section>
      {canRecord && <section className="fee-payment-entry" aria-labelledby="new-payment-title">
        <h2 id="new-payment-title">Nová úhrada</h2>
        <PaymentForm fee={fee} recoveryKey={recoveryKey} retryId={recovered ? null : previousId} onSaved={() => saved("Úhrada byla zapsána.")} onUnresolvedChange={setPaymentUnresolved} />
      </section>}
    </div>
    <RecordDrawer title="Úprava předpisu" open={editing && !paymentUnresolved} onClose={() => setEditing(false)}>
      {editing && <FeeForm fee={fee} onSaved={() => { setEditing(false); saved("Předpis byl uložen."); }} />}
    </RecordDrawer>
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

export function FeeDetail({ id, administrator = false, returnOverdue = false }: { id: string; administrator?: boolean; returnOverdue?: boolean }) {
  const { user } = useAuth();
  const load = useCallback(() => getFee(id), [id]);
  const result = useResource(load, user?.id, true);
  return <section className="club-page">
    <ResourceView {...result}>{(detail) => <FeeContent key={detail.assessment.id + ":" + detail.assessment.version} detail={detail} administrator={administrator} returnOverdue={returnOverdue} reload={result.reload} />}</ResourceView>
  </section>;
}
