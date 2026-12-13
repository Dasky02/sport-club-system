"use client";

import { useCallback, useState } from "react";
import { getNotifications, getUnreadCount, markNoticeRead } from "@/api/events";
import { useAuth } from "@/context/AuthContext";
import { Pagination, ResourceView, useResource } from "@/components/club/Resource";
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
  const read = async (id: string) => {
    setPending(id); setError("");
    try {
      await markNoticeRead(id);
      const readAt = new Date().toISOString();
      inbox.update(({ items, unread }) => ({
        items: { ...items, items: items.items.map((notice) => notice.id === id ? { ...notice, readAt } : notice) },
        unread: Math.max(0, unread - 1),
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
      <p role="status">Nepřečtená oznámení: {unread}</p>
      <NoticeList notices={items.items} admin={user?.role === "ADMIN"} markRead={(id) => void read(id)} pending={pending} />
      {items.totalPages > 1 && <Pagination page={page} result={items} changePage={setPage} />}
    </>}</ResourceView>
  </section>;
}
