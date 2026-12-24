import { useLayoutEffect, useRef } from "react";
import Link from "next/link";
import type { Notice } from "@/api/events";
import { EmptyState } from "@/components/club/Resource";
import { displayDateTime } from "./clubTime";
import { noticeLabels } from "./labels";

export function UndoButton({ deadline, cancel, title }: { deadline: number; cancel: () => void; title?: string }) {
  const button = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    button.current?.style.setProperty("--undo-delay", Math.min(0, deadline - Date.now() - 10_000) + "ms");
  }, [deadline]);
  return <button ref={button} type="button" className="button button-small notice-undo"
    aria-label={title ? "Vrátit zpět " + title : "Vrátit zpět vše"} onClick={cancel}>Vrátit zpět</button>;
}

export function NoticeList({ notices, admin, compact = false, markRead, remove, pending, deleting = {}, cancel }: {
  notices: Notice[];
  admin: boolean;
  compact?: boolean;
  remove?: (id: string) => void;
  markRead?: (id: string) => void;
  pending?: string | null;
  deleting?: Record<string, number>;
  cancel?: (id: string) => void;
}) {
  if (!notices.length) return <EmptyState>Zatím nemáte žádná oznámení.</EmptyState>;

  const Heading = compact ? "h3" : "h2";
  return <ul className={compact ? "notice-list notice-preview" : "notice-list"}>
    {notices.map((notice) => {
      const deadline = deleting[notice.id];
      const unread = notice.readAt === null;
      const href = notice.feeAssessmentId
        ? `${admin ? "/admin/fees" : "/fees"}/${encodeURIComponent(notice.feeAssessmentId)}`
        : notice.eventId ? `/events/${encodeURIComponent(notice.eventId)}` : null;
      return <li data-deleting={deleting.all !== undefined || deadline !== undefined} className={`notice${unread ? " notice-unread" : ""}`} key={notice.id}>
        <div>
          <Heading>{href ? <Link href={href}>{notice.title}</Link> : notice.title}</Heading>
          <p className="notice-meta">
            {noticeLabels[notice.type]} · <time dateTime={notice.deliveredAt}>{displayDateTime(notice.deliveredAt)}</time>
            {unread && (compact ? <span className="notice-indicator"><span className="visually-hidden">Nepřečteno</span></span>
              : <>{" · "}<span className="notice-unread-label">Nepřečteno</span></>)}
          </p>
          {(!compact || !href) && <p className="notice-body">{notice.body}</p>}
        </div>
        {unread && markRead && <button className="button button-secondary button-small" type="button"
          disabled={pending === notice.id || pending === "all"} onClick={() => markRead(notice.id)}>
          {pending === notice.id ? "Ukládám…" : "Označit jako přečtené"}
        </button>}
        {deadline && cancel ? <UndoButton title={notice.title} deadline={deadline} cancel={() => cancel(notice.id)} /> :
          remove && <button type="button" className="button button-secondary button-small notice-delete" disabled={deadline === 0 || deleting.all !== undefined} aria-label={`Smazat oznámení ${notice.title}`}
          onClick={() => remove(notice.id)}>Smazat</button>}
      </li>;
    })}
  </ul>;
}
