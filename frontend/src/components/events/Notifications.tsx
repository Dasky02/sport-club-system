"use client";

import { useCallback, useState } from "react";
import { getNotifications, getUnreadCount, markAllNoticesRead, markNoticeRead } from "@/api/events";
import { useAuth } from "@/context/AuthContext";
import { Pagination, ResourceView, useResource } from "@/components/club/Resource";
import { refreshBadge, useInboxRefresh } from "../useInboxRefresh";
import { eventError } from "./EventForm";
import { NoticeList } from "./NoticeList";

export function Notifications() {
  const { user } = useAuth();
  const [page, setPage] = useState(0);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  const list = useCallback(async () => {
    const [items, unread] = await Promise.all([getNotifications(page), getUnreadCount()]);
    return { items, unread };
  }, [page]);
  const inbox = useResource(list, user?.id, true);
  useInboxRefresh(() => {
    if (!pending && inbox.resource.state === "ready" && !inbox.resource.refreshing) inbox.reload();
  });
  const read = async (id: string) => {
    setPending(id); setError("");
    try {
      if (id === "all") await markAllNoticesRead();
      else await markNoticeRead(id);
      refreshBadge("notifications");
      const readAt = new Date().toISOString();
      inbox.update(({ items, unread }) => ({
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
        {unread > 0 && <button className="text-button" type="button" disabled={pending !== null}
          onClick={() => void read("all")}>{pending === "all" ? "Ukládám…" : "Označit vše jako přečtené"}</button>}
      </div>
      <NoticeList notices={items.items} admin={user?.role === "ADMIN"} markRead={(id) => void read(id)} pending={pending} />
      {items.totalPages > 1 && <Pagination page={page} result={items} changePage={setPage} />}
    </>}</ResourceView>
  </section>;
}
