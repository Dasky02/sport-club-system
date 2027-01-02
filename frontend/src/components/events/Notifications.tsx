"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { deleteNotices, getNotifications, getUnreadCount, markAllNoticesRead, markNoticeRead } from "@/api/events";
import { useAuth } from "@/context/AuthContext";
import { Pagination, ResourceView, useResource } from "@/components/club/Resource";
import { refreshBadge, useInboxRefresh } from "../useInboxRefresh";
import { eventError } from "./EventForm";
import { NoticeList, UndoButton } from "./NoticeList";

export function Notifications() {
  const { user } = useAuth();
  const [page, setPage] = useState(0);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  const list = useCallback(async () => {
    const [items, unread] = await Promise.all([getNotifications(page), getUnreadCount()]);
    const newest = page && items.items.length ? await getNotifications(0, 1) : items;
    return { items, unread, through: newest.items[0]?.deliveredAt };
  }, [page]);
  const inbox = useResource(list, user?.id, true);
  const pages = inbox.resource.state === "ready" ? inbox.resource.data.items.totalPages : undefined;
  // Deleting the last item can remove the current page.
  if (pages !== undefined && page > 0 && page >= pages) setPage(Math.max(0, pages - 1));
  useInboxRefresh(() => {
    if (!pending && inbox.resource.state === "ready" && !inbox.resource.refreshing) inbox.reload();
  });
  const timers = useRef(new Map<string, number>());
  const [deleting, setDeleting] = useState<Record<string, number>>({});
  const reload = useRef(inbox.reload);
  useLayoutEffect(() => { reload.current = inbox.reload; }, [inbox.reload]);
  useEffect(() => {
    const active = timers.current;
    return () => {
      active.forEach(timer => window.clearTimeout(timer));
      active.clear();
    };
  }, [user?.id]);

  function clearDeletion(id: string) {
    window.clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setDeleting(current => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  function remove(id = "all") {
    if (inbox.resource.state !== "ready" || !inbox.resource.data.through || timers.current.has(id)) return;
    const through = inbox.resource.data.through;
    const deadline = Date.now() + 10_000;
    setError("");
    setDeleting(current => ({ ...current, [id]: deadline }));
    const timer = window.setTimeout(async () => {
      setDeleting(current => ({ ...current, [id]: 0 }));
      try {
        await deleteNotices(id === "all" ? undefined : id, through);
        refreshBadge("notifications");
        if (id === "all") setPage(0);
        reload.current();
      } catch (failure) { setError(eventError(failure)); }
      finally { clearDeletion(id); }
    }, 10_000);
    timers.current.set(id, timer);
  }
  const read = async (id: string) => {
    setPending(id); setError("");
    try {
      if (id === "all") await markAllNoticesRead();
      else await markNoticeRead(id);
      refreshBadge("notifications");
      const readAt = new Date().toISOString();
      inbox.update(({ items, unread, through }) => ({
        through,
        items: { ...items, items: items.items.map((notice) => !notice.readAt && (id === "all" || notice.id === id) ? { ...notice, readAt } : notice) },
        unread: id === "all" ? 0 : Math.max(0, unread - 1),
      }));
      inbox.reload();
    }
    catch (failure) { setError(eventError(failure)); }
    finally { setPending(null); }
  };
  return <section className="club-page event-page">
    <h1>Oznámení</h1>
    {error && <p className="message message-error" role="alert">{error}</p>}
    <ResourceView {...inbox}>{({ items, unread }) => <>
      <div className="notice-toolbar">
        <p role="status" className="subtle">Nepřečtená oznámení: {unread}</p>
        {unread > 0 && <button className="button button-small" type="button" disabled={pending !== null}
          onClick={() => void read("all")}>{pending === "all" ? "Ukládám…" : "Označit vše jako přečtené"}</button>}
        {deleting.all ? <UndoButton deadline={deleting.all} cancel={() => clearDeletion("all")} /> :
          !!items.items.length && <button className="button button-secondary button-small notice-delete"
            disabled={Object.keys(deleting).length > 0} onClick={() => remove()}>Smazat vše</button>}
      </div>
      <NoticeList remove={remove} notices={items.items} admin={user?.role === "ADMIN"} markRead={(id) => void read(id)} pending={pending} deleting={deleting} cancel={clearDeletion} />
      {items.totalPages > 1 && <Pagination page={page} result={items} changePage={setPage} />}
    </>}</ResourceView>
  </section>;
}
