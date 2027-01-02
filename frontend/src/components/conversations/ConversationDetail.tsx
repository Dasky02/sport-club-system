"use client";

import { clubZone } from "@/components/events/clubTime";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { ApiError } from "@/api/api";
import {
  addParticipant, getConversation, getConversationCandidates, getMessages, readMessages, removeParticipant, sendMessage,
  type ConversationDetail as Detail, type ConversationMessage,
} from "@/api/conversations";
import { ClubIcon } from "@/components/ClubIcon";
import { FormError } from "@/components/club/Fields";
import { RecordDrawer } from "@/components/club/RecordDrawer";
import { EmptyState, ResourceView, useResource } from "@/components/club/Resource";
import { clubDateKey, displayDateTime, displayTime } from "@/components/events/clubTime";
import { useAuth } from "@/context/AuthContext";
import { refreshBadge, useInboxRefresh } from "../useInboxRefresh";
import { CandidatePage } from "./CandidatePage";
import { ChatAvatar, useReloadConversations } from "./ConversationList";
import styles from "./ConversationViews.module.css";

const dayLabel = new Intl.DateTimeFormat("cs-CZ", { dateStyle: "long", timeZone: clubZone });

function MessageHistory({ id, readOnly, refreshDetail, refresh }: { id: string; readOnly: boolean; refreshDetail: () => void; refresh: number }) {
  const { user } = useAuth();
  const bodyInput = useId();
  const reloadList = useReloadConversations();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const pending = useRef<{ id: string; body: string } | null>(null);
  const newer = useRef(true);
  const [readingHistory, setReadingHistory] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const history = useRef<{ items: ConversationMessage[]; hasOlder: boolean } | null>(null);
  const acknowledged = useRef(new Set<string>());
  const anchor = useRef<{ element: HTMLElement; top: number } | null>(null);
  const jump = useRef(false);
  const sending = useRef(false);
  const load = useCallback(async () => {
    const previous = history.current;
    if (!previous?.items.length) {
      const first = await getMessages(id);
      return { items: first.items.reverse(), hasOlder: first.totalPages > 1 };
    }
    if (anchor.current) {
      const older = await getMessages(id, { before: previous.items[0].id });
      return { items: [...older.items.reverse(), ...previous.items], hasOlder: older.totalPages > 1 };
    }
    const items = [...previous.items];
    for (;;) {
      const next = await getMessages(id, { after: items[items.length - 1].id });
      items.push(...next.items);
      if (next.totalPages <= 1 || !next.items.length) break;
    }
    return { items, hasOlder: previous.hasOlder };
  }, [id]);
  const { resource, reload } = useResource(load, user?.id, true);
  const refreshing = resource.state === "ready" && !!resource.refreshing;

  useEffect(() => {
    if (refresh) reload();
  }, [refresh, reload]);
  useInboxRefresh(() => {
    if (!readOnly && !refreshing && newer.current && !sending.current) reload();
  });

  // Mark only incoming messages that actually intersect the visible timeline.
  useEffect(() => {
    const root = scroller.current;
    if (!root || resource.state !== "ready" || refreshing || resource.refreshError) return;
    const unread = new Set(resource.data.items
      .filter((item) => item.unread && item.authorId !== user?.id && !acknowledged.current.has(item.id))
      .map((item) => item.id));
    if (!unread.size) return;
    const visible = new Set<string>();
    let active = true;
    async function acknowledge() {
      if (document.hidden || !active) return;
      const ids = [...visible].filter((key) => !acknowledged.current.has(key));
      for (let i = 0; active && i < ids.length; i += 100) {
        const batch = ids.slice(i, i + 100);
        batch.forEach((key) => acknowledged.current.add(key));
        try {
          await readMessages(id, batch);
          refreshBadge("messages");
          if (active) reloadList();
        } catch (failure) {
          batch.forEach((key) => acknowledged.current.delete(key));
          if (active) setError(failure);
          return;
        }
      }
    }
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const key = entry.target.getAttribute("data-message");
        if (!key) continue;
        if (entry.isIntersecting) visible.add(key);
        else visible.delete(key);
      }
      void acknowledge();
    }, { root });
    root.querySelectorAll<HTMLElement>("[data-message]").forEach((node) => {
      if (unread.has(node.dataset.message ?? "")) observer.observe(node);
    });
    document.addEventListener("visibilitychange", acknowledge);
    return () => {
      active = false;
      observer.disconnect();
      document.removeEventListener("visibilitychange", acknowledge);
    };
  }, [id, resource, refreshing, reloadList, user?.id]);

  useLayoutEffect(() => {
    const region = scroller.current;
    // Retained data is rendered once more while the older page is in flight.
    if (refreshing) return;
    const previous = anchor.current;
    anchor.current = null;
    if (resource.state !== "ready" || !region) {
      history.current = null;
      return;
    }
    history.current = resource.data;
    if (resource.refreshError) return;
    if (previous && region.contains(previous.element)) {
      region.scrollTop += previous.element.getBoundingClientRect().top - previous.top;
    } else if (newer.current) {
      if (jump.current) {
        jump.current = false;
        region.scrollTo({ top: region.scrollHeight, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
      } else region.scrollTop = region.scrollHeight;
    }
  }, [resource, refreshing]);

  function loadOlder() {
    const region = scroller.current;
    if (refreshing || !region) return;
    // Keep the text in place even when a day heading or the older button disappears.
    const element = region.querySelector<HTMLElement>("ol li p[data-message]");
    if (element) anchor.current = { element, top: element.getBoundingClientRect().top };
    newer.current = false;
    reload();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current || readOnly || !draft.trim()) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      const body = draft.trim();
      const message = pending.current?.body === body ? pending.current : { id: crypto.randomUUID(), body };
      pending.current = message;
      await sendMessage(id, message);
      pending.current = null;
      reloadList();
      setDraft("");
      newer.current = true;
      anchor.current = null;
      reload();
    } catch (failure) {
      if (failure instanceof ApiError && (failure.status === 404 || failure.code === "CONVERSATION_READ_ONLY")) {
        refreshDetail();
        reload();
      } else {
        setError(failure);
      }
    } finally {
      sending.current = false;
      setBusy(false);
      composer.current?.focus();
    }
  }

  const failed = resource.state === "error";
  return <>
    <section className={styles.timeline} aria-label="Historie zpráv" tabIndex={0} ref={scroller} onScroll={(event) => {
      const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
      newer.current = scrollHeight - scrollTop - clientHeight < 70;
      setReadingHistory(!newer.current);
    }}>
      <ResourceView resource={resource} reload={reload}>{({ items, hasOlder }) => <>
        {hasOlder && <button className={`button button-secondary button-small ${styles.older}`} type="button" disabled={refreshing}
          onClick={loadOlder}>{refreshing ? "Načítám…" : "Načíst starší zprávy"}</button>}
        {items.length > 0 ? <ol className={styles.history}>{items.map((message, index) => {
          const own = message.authorId === user?.id;
          const previous = items[index - 1];
          const newDay = !previous || clubDateKey(previous.sentAt) !== clubDateKey(message.sentAt);
          const newGroup = newDay || previous.authorId !== message.authorId;
          return <li key={message.id} data-own={own} className={styles.entry}>
            {newDay && <p className={styles.day}>{dayLabel.format(new Date(message.sentAt))}</p>}
            <div className={styles.messageRow}>
              {!own && <span className={styles.messageAvatar}>{newGroup && <ChatAvatar name={message.authorName} />}</span>}
              <div className={styles.messageContent}>
                {newGroup && <strong className={styles.author}>{own ? "Vy" : message.authorName}</strong>}
                <p data-message={message.id} className={styles.message}>{message.body}</p>
                <time dateTime={message.sentAt} title={displayDateTime(message.sentAt)}>{displayTime(message.sentAt)}</time>
              </div>
            </div>
          </li>;
        })}</ol> : <EmptyState>V této konverzaci zatím nejsou zprávy.</EmptyState>}
      </>}</ResourceView>
    </section>
    {readingHistory && <button className={styles.jump} type="button" onClick={() => {
      newer.current = true;
      jump.current = true;
      reload();
    }}>K nejnovějším zprávám ↓</button>}
    {readOnly ? <p className={styles.readOnly}>Sezóna skončila nebo je archivovaná. Zprávy můžete jen číst. <Link href="/help/zpravy">Proč?</Link></p> : !failed &&
      <form className={styles.composer} aria-busy={busy} onSubmit={(event) => void submit(event)}>
      <FormError error={error} />
      <label className="visually-hidden" htmlFor={bodyInput}>Nová zpráva</label>
      <textarea id={bodyInput} ref={composer} name="body" placeholder="Napište zprávu…" value={draft} required maxLength={5000} rows={2}
        readOnly={busy} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (draft.trim()) event.currentTarget.form?.requestSubmit();
          }
        }} />
      <button className={`button ${styles.iconButton}`} aria-label="Odeslat zprávu" disabled={busy || !draft.trim()}>
        <ClubIcon name="send" />
      </button>
    </form>}
  </>;
}

function Participants({ detail, changed }: { detail: Detail; changed: () => void }) {
  const { user } = useAuth();
  const router = useRouter();
  const reloadList = useReloadConversations();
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
      setAdding(false);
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
      if (userId === user?.id) { refreshBadge("messages"); reloadList(); router.replace("/messages"); }
      else { setConfirmation(null); changed(); }
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  return <section className={styles.people} aria-label="Účastníci konverzace" aria-busy={busy}>
    <FormError error={error} />
    <p className="subtle">Psaní se automaticky uzavře s koncem nebo archivací sezóny. <Link href="/help/bezpecnost">Přístup a soukromí zpráv</Link></p>
    <ul className={styles.participants}>{participants.map((participant) => <li key={participant.userId}>
      <span className={styles.person}><ChatAvatar name={participant.displayName} />{participant.displayName}{participant.userId === user?.id && " (vy)"}</span>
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
      <p>Dříve odeslané zprávy zůstanou ostatním. Při novém přidání budou vidět jen zprávy od návratu.</p>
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
  const result = useResource(load, user?.id, true);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [refresh, setRefresh] = useState(0);
  return <ResourceView {...result}>{(detail) => <>
    <header className={styles.threadHeader}>
      <Link href="/messages" className={`${styles.iconButton} ${styles.mobileBack}`} aria-label="Zpět na zprávy"><ClubIcon name="back" /></Link>
      <ChatAvatar name={detail.conversation.title} className={styles.headerAvatar} />
      <div className={styles.threadTitle}>
        <h1>{detail.conversation.title}</h1>
        <p>{detail.conversation.team.name} · {detail.conversation.team.seasonName}</p>
      </div>
      <button type="button" className={styles.iconButton} aria-label="Obnovit zprávy" title="Obnovit zprávy"
        onClick={() => setRefresh((value) => value + 1)}><ClubIcon name="refresh" /></button>
      <button type="button" className={styles.iconButton} aria-label="Účastníci konverzace" title="Účastníci konverzace"
        aria-haspopup="dialog" onClick={() => setPeopleOpen(true)}><ClubIcon name="team" /></button>
    </header>
    <MessageHistory key={user?.id + ":" + id} id={id} readOnly={detail.conversation.readOnly} refreshDetail={result.reload} refresh={refresh} />
    <RecordDrawer title="Účastníci konverzace" open={peopleOpen} onClose={() => setPeopleOpen(false)}>
      {peopleOpen && <Participants detail={detail} changed={result.reload} />}
    </RecordDrawer>
  </>}</ResourceView>;
}
