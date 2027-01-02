"use client";

import { clubToday } from "@/components/events/clubTime";
import { useState, type FormEvent } from "react";
import { ApiError } from "@/api/api";
import { cancelPayment, getPayment, recordPayment, type FeeAssessment, type FeePayment, type PaymentInput } from "@/api/fees";
import { FormField } from "@/components/FormField";
import { FormError, ReasonField } from "@/components/club/Fields";
import { forgetPayment } from "./paymentRecovery";
import { moneyPattern, readAmount } from "./FeeForm";

function uncertain(error: unknown) {
  return !(error instanceof ApiError) || error.status === 0 || error.status >= 500;
}

function normalizedAmount(value: string) {
  const [whole, fraction = ""] = value.split(".");
  return `${whole.replace(/^0+(?=[0-9])/, "")}.${fraction.padEnd(2, "0")}`;
}

export function PaymentForm({ fee, onSaved, onUnresolvedChange, recoveryKey, retryId }: {
  recoveryKey?: string | null;
  retryId?: string | null;
  fee: FeeAssessment;
  onSaved: () => void;
  onUnresolvedChange: (unresolved: boolean) => void;
}) {
  const [pending, setPending] = useState<PaymentInput | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [status, setStatus] = useState("");
  const [amount, setAmount] = useState("");

  const entered = readAmount(amount);
  const remaining = new RegExp("^" + moneyPattern + "$").test(entered) && Number(entered) > 0
    ? Math.round(Number(fee.balance) * 100) - Math.round(Number(entered) * 100) : null;

  function complete(id: string) {
    if (recoveryKey) forgetPayment(recoveryKey, id);
    onSaved();
  }

  async function check(request: PaymentInput) {
    try {
      const saved = await getPayment(request.id);
      if (saved.assessmentId !== fee.id || normalizedAmount(saved.amount) !== normalizedAmount(request.amount)
          || saved.paidOn !== request.paidOn || saved.reference !== request.reference) {
        setPending(null);
        onUnresolvedChange(false);
        setError(new ApiError(409, "PAYMENT_ID_CONFLICT", ""));
        return;
      }
      complete(request.id);
    } catch (failure) {
      setStatus(failure instanceof ApiError && failure.status === 404
        ? "Platba zatím není evidována. Můžete ověřit stav znovu nebo zopakovat stejný zápis."
        : "Stav platby se nepodařilo ověřit. Zkuste ověření znovu nebo zopakujte stejný zápis.");
    }
  }

  async function run(request: PaymentInput, onlyCheck = false) {
    onUnresolvedChange(true);
    setBusy(true);
    setError(null);
    setStatus("");
    try {
      if (onlyCheck) {
        await check(request);
      } else {
        await recordPayment(fee.id, request);
        complete(request.id);
      }
    } catch (failure) {
      if (uncertain(failure)) {
        setPending(request);
        await check(request);
      } else {
        if (recoveryKey) forgetPayment(recoveryKey, request.id);
        setPending(null);
        onUnresolvedChange(false);
        setError(failure);
      }
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const request = pending ?? {
      id: retryId ?? crypto.randomUUID(),
      amount: readAmount(data.get("amount")),
      paidOn: String(data.get("paidOn")),
      reference: String(data.get("reference")).trim() || null,
      assessmentVersion: fee.version,
    };
    if (recoveryKey) {
      try {
        sessionStorage.setItem(recoveryKey, request.id);
      } catch {
        setStatus("Pro bezpečný zápis úhrady povolte úložiště prohlížeče a zkuste to znovu.");
        return;
      }
    }
    void run(request);
  }

  return <form className="club-form fee-payment-form" onSubmit={submit}>
    <FormError error={error} />
    {retryId && !pending && <p role="status">Předchozí zápis zatím v historii není. Zkontrolujte úhrady.
      Po opětovném zadání použijeme stejné číslo operace.</p>}
    {status && <p role="status">{status}</p>}
    <div className="form-grid">
      <div className="fee-payment-amount">
        <FormField name="amount" label="Částka úhrady" inputMode="decimal" pattern={moneyPattern} required
          value={amount} onChange={(event) => setAmount(event.target.value)} disabled={busy || pending !== null} />
        <button className="text-button" type="button" disabled={busy || pending !== null}
          onClick={() => setAmount(fee.balance.replace(".", ","))}>Doplnit zůstatek</button>
      </div>
      <FormField name="paidOn" label="Datum přijetí" type="date" defaultValue={clubToday()} max={clubToday()} required disabled={busy || pending !== null} />
      <div className="fee-payment-reference">
        <FormField name="reference" label="Reference platby" maxLength={160} disabled={busy || pending !== null} />
      </div>
    </div>
    <div className="actions">
      {remaining !== null && <span role="status">{remaining < 0 ? "Částka překračuje zůstatek." :
        "Po zápisu zbude " + (remaining / 100).toLocaleString("cs-CZ", { minimumFractionDigits: 2 }) + " " + fee.currency}</span>}
      <button className="button" disabled={busy || (!pending && remaining !== null && remaining < 0)}>{pending ? "Zopakovat stejný zápis" : "Zapsat úhradu"}</button>
      {pending && <button className="button button-secondary" type="button" disabled={busy} onClick={() => void run(pending, true)}>Ověřit stav platby</button>}
    </div>
  </form>;
}

export function CancelPaymentForm({ payment, version, onSaved }: { payment: FeePayment; version: string; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [status, setStatus] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason") ?? "").trim();
    setBusy(true);
    setError(null);
    setStatus("");
    try {
      await cancelPayment(payment.id, reason, version);
      onSaved();
    } catch (failure) {
      if (uncertain(failure)) {
        try {
          if ((await getPayment(payment.id)).cancelledAt) {
            onSaved();
            return;
          }
          setStatus("Platba je stále platná. Storno můžete zopakovat.");
        } catch {
          setStatus("Stav storna se nepodařilo ověřit. Před dalším zápisem načtěte aktuální předpis.");
        }
      } else {
        setError(failure);
      }
    } finally {
      setBusy(false);
    }
  }

  return <form className="club-form" aria-busy={busy} onSubmit={(event) => void submit(event)}>
    <FormError error={error} />
    {status && <p role="status">{status}</p>}
    <ReasonField label="Důvod storna" disabled={busy} />
    <button className="button button-danger" disabled={busy}>Potvrdit storno</button>
  </form>;
}
