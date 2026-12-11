"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useId, useRef, useState, type FormEvent } from "react";
import { ApiError } from "@/api/api";
import {
  addParticipant, getConversation, getConversationCandidates, getMessages, removeParticipant, sendMessage,
  type ConversationDetail as Detail,
} from "@/api/conversations";
import { FormError } from "@/components/club/Fields";
import { EmptyState, Pagination, ResourceView, useResource } from "@/components/club/Resource";
import { displayDateTime } from "@/components/events/clubTime";
import { useAuth } from "@/context/AuthContext";
import { CandidatePage } from "./CandidatePage";
import styles from "./ConversationViews.module.css";

function MessageHistory({ id, readOnly, refreshDetail }: { id: string; readOnly: boolean; refreshDetail: () => void }) {
  const { user } = useAuth();
  const bodyInput = useId();
  const [page, setPage] = useState(0);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const pending = useRef<{ id: string; body: string } | null>(null);
  const load = useCallback(() => getMessages(id, page), [id, page]);
  const result = useResource(load, user?.id);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = draft.trim();
      const message = pending.current?.body === body ? pending.current : { id: crypto.randomUUID(), body };
      pending.current = message;
      await sendMessage(id, message);
      pending.current = null;
      setDraft("");
      if (page === 0) result.reload();
      else setPage(0);
    } catch (failure) {
      if (failure instanceof ApiError && (failure.status === 404 || failure.code === "CONVERSATION_READ_ONLY")) {
        refreshDetail();
      } else {
        setError(failure);
      }
    } finally {
      setBusy(false);
    }
  }

  return <section className="club-section" aria-label="Historie zpráv">
    <div className="actions">
      <h2>Historie zpráv</h2>
      <button className="button button-secondary button-small" type="button" onClick={result.reload}>Obnovit zprávy</button>
    </div>
    <ResourceView {...result}>{(messages) => <>
      {messages.items.length > 0 ? <ol className={styles.history}>{[...messages.items].reverse().map((message) => (
        <li className="detail-card" key={message.id}>
          <strong>{message.authorName}</strong>
          <p><time dateTime={message.sentAt}>{displayDateTime(message.sentAt)}</time></p>
          <p className={styles.message}>{message.body}</p>
        </li>
      ))}</ol> : <EmptyState>Na této stránce zatím nejsou žádné dostupné zprávy.</EmptyState>}
      <Pagination page={page} result={messages} changePage={setPage} />
    </>}</ResourceView>
    {!readOnly && <form className="club-form detail-card" onSubmit={(event) => void submit(event)}>
      <FormError error={error} />
      <div className="field">
        <label htmlFor={bodyInput}>Nová zpráva</label>
        <textarea id={bodyInput} name="body" value={draft} required maxLength={5000} rows={4} disabled={busy}
          onChange={(event) => setDraft(event.target.value)} />
      </div>
      <button className="button" disabled={busy || draft.trim().length === 0}>Odeslat zprávu</button>
    </form>}
  </section>;
}

function Participants({ detail, changed }: { detail: Detail; changed: () => void }) {
  const { user } = useAuth();
  const router = useRouter();
  const { conversation, participants, canManageParticipants } = detail;
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState<{ userId: string; displayName: string } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const candidates = useCallback((page: number) => getConversationCandidates(conversation.id, page), [conversation.id]);

  async function add(userId: string) {
    setBusy(true);
    setError(null);
    try {
      await addParticipant(conversation.id, userId);
      changed();
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  async function remove(userId: string) {
    setBusy(true);
    setError(null);
    try {
      await removeParticipant(conversation.id, userId);
      if (userId === user?.id) router.replace("/messages");
      else changed();
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  return <section className="club-section detail-card" aria-label="Účastníci konverzace">
    <h2>Účastníci</h2>
    <FormError error={error} />
    <ul className={styles.participants}>{participants.map((participant) => <li key={participant.userId}>
      <span>{participant.displayName}{participant.userId === user?.id && " (vy)"}</span>
      {canManageParticipants && participant.userId !== user?.id && (
        <button type="button" className="button button-secondary button-small" disabled={busy}
          onClick={() => setConfirmation(participant)}>Odebrat {participant.displayName}</button>
      )}
    </li>)}</ul>
    <div className="actions">
      {canManageParticipants && <button type="button" className="button button-secondary" disabled={busy} aria-expanded={adding}
        onClick={() => setAdding((value) => !value)}>Přidat účastníka</button>}
      {user && <button type="button" className="button button-secondary" disabled={busy}
        onClick={() => setConfirmation({ userId: user.id, displayName: "" })}>Opustit konverzaci</button>}
    </div>
    {confirmation && <div>
      <p>{confirmation.userId === user?.id
        ? "Po opuštění ztratíte přístup ke konverzaci i její historii."
        : `${confirmation.displayName} po odebrání ztratí přístup ke konverzaci i její historii.`}</p>
      <div className="actions">
        <button type="button" className="button" disabled={busy} onClick={() => void remove(confirmation.userId)}>
          {confirmation.userId === user?.id ? "Potvrdit odchod" : "Potvrdit odebrání"}
        </button>
        <button type="button" className="button button-secondary" disabled={busy} onClick={() => setConfirmation(null)}>Zpět</button>
      </div>
    </div>}
    {adding && <div>
      <h3>Oprávnění členové týmu</h3>
      <CandidatePage load={candidates} renderCandidate={(candidate) => <>
        <span>{candidate.displayName}</span>
        <button type="button" className="button button-secondary button-small" disabled={busy}
          onClick={() => void add(candidate.userId)}>Přidat {candidate.displayName}</button>
      </>} />
    </div>}
  </section>;
}

export function ConversationDetail({ id }: { id: string }) {
  const { user } = useAuth();
  const load = useCallback(() => getConversation(id), [id]);
  const result = useResource(load, user?.id);
  return <section className={`club-page ${styles.content}`}>
    <Link className="text-button" href="/messages">Zpět na zprávy</Link>
    <ResourceView {...result}>{(detail) => <>
      <h1>{detail.conversation.title}</h1>
      <p>{detail.conversation.team.name} · {detail.conversation.team.seasonName}</p>
      {detail.conversation.readOnly && <p>Konverzace sezóny je pouze ke čtení.</p>}
      <MessageHistory id={id} readOnly={detail.conversation.readOnly} refreshDetail={result.reload} />
      <Participants detail={detail} changed={result.reload} />
    </>}</ResourceView>
  </section>;
}
