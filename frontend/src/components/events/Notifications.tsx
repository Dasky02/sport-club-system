"use client";

import { useCallback, useState } from "react";
import { useConfirmation } from "../ConfirmDialog";
import { deleteNotices, getNotifications, getUnreadCount, markAllNoticesRead, markNoticeRead } from "@/api/events";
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
  const { confirm, dialog } = useConfirmation();
  function remove(id?: string) {
    confirm({
      title: id ? "Smazat oznámení?" : "Smazat všechna oznámení?",
      description: "Smazání ve vaší schránce je nevratné. Ostatním příjemcům oznámení zůstane.",
      accept: id ? "Smazat" : "Smazat vše", cancel: "Ponechat",
      action: async () => {
        setPending(id ?? "all"); setError("");
        try {
          await deleteNotices(id);
          refreshBadge("notifications");
          if (page) setPage(0);
          else inbox.reload();
        } catch (failure) { setError(eventError(failure)); }
        finally { setPending(null); }
      },
    });
  }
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
    {dialog}
    <h1>Oznámení</h1>
    {error && <p className="message message-error" role="alert">{error}</p>}
    <ResourceView {...inbox}>{({ items, unread }) => <>
      <div className="notice-toolbar">
        <p role="status" className="subtle">Nepřečtená oznámení: {unread}</p>
        {unread > 0 && <button className="button button-small" type="button" disabled={pending !== null}
          onClick={() => void read("all")}>{pending === "all" ? "Ukládám…" : "Označit vše jako přečtené"}</button>}
        {!!items.items.length && <button className="button button-secondary button-small notice-delete" disabled={pending !== null} onClick={() => remove()}>Smazat vše</button>}
      </div>
      <NoticeList remove={remove} notices={items.items} admin={user?.role === "ADMIN"} markRead={(id) => void read(id)} pending={pending} />
      {items.totalPages > 1 && <Pagination page={page} result={items} changePage={setPage} />}
    </>}</ResourceView>
  </section>;
}
