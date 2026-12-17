"use client";

import Image from "next/image";
import Link from "next/link";
import { getEvents, getNotifications, type ClubEvent } from "@/api/events";
import { useAuth } from "@/context/AuthContext";
import { AccessGate } from "./AccessGate";
import { ClubIcon } from "./ClubIcon";
import { ResourceView, useResource } from "./club/Resource";
import { clubDateKey, displayDateTime, displayTime } from "./events/clubTime";
import { statusLabels, typeLabels } from "./events/labels";
import { NoticeList } from "./events/NoticeList";
import { TrainingDashboard } from "./events/TrainingDashboard";
import { useInboxRefresh } from "./useInboxRefresh";

async function loadAgenda() {
  const now = new Date();
  const until = new Date(now.getTime() + 30 * 86_400_000);
  const events: ClubEvent[] = [];
  for (let page = 0; events.length < 5; page += 1) {
    const result = await getEvents({ from: now.toISOString(), to: until.toISOString(), page, size: 30 });
    events.push(...result.items.filter(({ status }) => status === "PUBLISHED" || status === "DRAFT"));
    if (page + 1 >= result.totalPages) break;
  }
  return events.slice(0, 5);
}

const loadRecentNotices = () => getNotifications(0, 3);
const agendaDay = new Intl.DateTimeFormat("cs-CZ", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });

function NextEvent({ event }: { event?: ClubEvent }) {
  return <section className="next-event" aria-labelledby="next-event-title">
    <div className="next-event-content">
      {event ? <>
        <p className="next-event-label">Nejbližší akce</p>
        <h2 id="next-event-title">{event.schedule.title}</h2>
        <div className="next-event-meta">
          <time dateTime={event.schedule.startsAt}>{displayDateTime(event.schedule.startsAt)}</time>
          <span>{typeLabels[event.type]}{event.schedule.location && ` · ${event.schedule.location}`}</span>
          {event.status !== "PUBLISHED" && <span className="pill pill-inactive">{statusLabels[event.status]}</span>}
        </div>
        <Link href={`/events/${event.id}`} className="button">Detail akce <ClubIcon name="chevron" /></Link>
      </> : <>
        <h2 id="next-event-title">Nejbližší akce</h2>
        <p className="next-event-meta">V příštích 30 dnech nemáte naplánované žádné akce.</p>
      </>}
    </div>
    <div className="next-event-photo">
      <Image src="/club-training.webp" alt="" fill sizes="(max-width: 520px) 90vw, 25vw" />
    </div>
  </section>;
}

function AgendaList({ events }: { events: ClubEvent[] }) {
  const days = new Map<string, ClubEvent[]>();
  for (const event of events) {
    const date = clubDateKey(event.schedule.startsAt);
    const entries = days.get(date);
    if (entries) entries.push(event);
    else days.set(date, [event]);
  }
  return <ul className="agenda-days">
    {Array.from(days, ([date, day]) => <li key={date}>
      <time className="agenda-day" dateTime={date}>{agendaDay.format(new Date(date))}</time>
      <ul className="agenda-list">
        {day.map(({ id, type, status, schedule }) => <li key={id}>
          <Link href={`/events/${id}`}>
            <time className="agenda-time" dateTime={schedule.startsAt}>{displayTime(schedule.startsAt)}</time>
            <span className="agenda-info">
              <strong>{schedule.title}</strong>
              <small>{typeLabels[type]}{schedule.location && ` · ${schedule.location}`}</small>
            </span>
            {status !== "PUBLISHED" && <span className="pill pill-inactive">{statusLabels[status]}</span>}
            <ClubIcon name="chevron" />
          </Link>
        </li>)}
      </ul>
    </li>)}
  </ul>;
}

function DashboardOverview({ userId }: { userId: string }) {
  const { user, context } = useAuth();
  const agenda = useResource(loadAgenda, userId, true);
  const notices = useResource(loadRecentNotices, userId, true);
  useInboxRefresh(() => {
    if (notices.resource.state === "ready" && !notices.resource.refreshing) notices.reload();
  }, "notifications");
  useInboxRefresh(() => {
    if (agenda.resource.state === "ready" && !agenda.resource.refreshing) agenda.reload();
  });

  return (
    <div className="dashboard-grid">
      <div className="dashboard-agenda">
        <ResourceView {...agenda}>{([next, ...following]) => <>
          <NextEvent event={next} />
          {following.length > 0 && <section className="agenda" aria-labelledby="agenda-title">
            <h2 id="agenda-title">Další akce</h2>
            <AgendaList events={following} />
          </section>}
        </>}</ResourceView>
      </div>
      <div className="dashboard-activity">
        {(user?.role === "ADMIN" || (user?.accountType === "STANDARD" && context?.teamContexts.some(({ coach }) => coach))) &&
          <TrainingDashboard scope={context} admin={user.role === "ADMIN"}
            featuredId={agenda.resource.state === "ready" ? agenda.resource.data[0]?.id : undefined} />}
        <section className="dashboard-notices" aria-labelledby="latest-notices-title">
          <div className="list-heading">
            <h2 id="latest-notices-title">Oznámení</h2>
            <Link href="/notifications" className="text-button">Všechna</Link>
          </div>
          <ResourceView {...notices}>{({ items }) => <NoticeList notices={items} admin={user?.role === "ADMIN"} compact />}</ResourceView>
        </section>
      </div>
    </div>
  );
}

export function Dashboard() {
  const { user } = useAuth();
  if (!user) return <AccessGate>{null}</AccessGate>;

  return (
    <AccessGate>
    <section className="dashboard">
      <header className="dashboard-heading">
        <h1>Přehled</h1>
        {user.profileState === "COMPLETE" && <Link href="/calendar" className="button button-secondary">
          <ClubIcon name="calendar" /> Kalendář
        </Link>}
      </header>
      {user.profileState === "PENDING" ? (
        <section className="detail-card next-step">
          <h2>Doplňte osobní údaje</h2>
          <p>Po doplnění profilu se zobrazí kalendář a další funkce dostupné pro váš účet.</p>
          <Link className="button" href="/profile">Doplnit osobní údaje</Link>
        </section>
      ) : <DashboardOverview key={user.id} userId={user.id} />}
    </section>
    </AccessGate>
  );
}
