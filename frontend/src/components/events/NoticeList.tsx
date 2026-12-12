import Link from "next/link";
import type { Notice } from "@/api/events";
import { EmptyState } from "@/components/club/Resource";
import { displayDateTime } from "./clubTime";
import { noticeLabels } from "./labels";

export function NoticeList({ notices, admin, compact = false, markRead, pending }: {
  notices: Notice[];
  admin: boolean;
  compact?: boolean;
  markRead?: (id: string) => void;
  pending?: string | null;
}) {
  if (!notices.length) return <EmptyState>Zatím nemáte žádná oznámení.</EmptyState>;

  const Heading = compact ? "h3" : "h2";
  return <ul className={compact ? "notice-list notice-preview" : "notice-list"}>
    {notices.map((notice) => {
      const unread = notice.readAt === null;
      const href = notice.feeAssessmentId
        ? `${admin ? "/admin/fees" : "/fees"}/${encodeURIComponent(notice.feeAssessmentId)}`
        : notice.eventId ? `/events/${encodeURIComponent(notice.eventId)}` : null;
      return <li className={`${compact ? "" : "detail-card "}notice${unread ? " notice-unread" : ""}`} key={notice.id}>
        <div>
          <p className="notice-meta">
            {noticeLabels[notice.type]} · <time dateTime={notice.deliveredAt}>{displayDateTime(notice.deliveredAt)}</time>
            {" · "}<span className={unread ? "notice-unread-label" : undefined}>{unread ? "Nepřečteno" : "Přečteno"}</span>
          </p>
          <Heading>{href ? <Link href={href}>{notice.title}</Link> : notice.title}</Heading>
          <p className="notice-body">{notice.body}</p>
        </div>
        {unread && markRead && <button className="button button-secondary button-small" type="button"
          disabled={pending != null} onClick={() => markRead(notice.id)}>
          {pending === notice.id ? "Ukládám…" : "Označit jako přečtené"}
        </button>}
      </li>;
    })}
  </ul>;
}
