"use client";

import Link from "next/link";
import { getEvents, getNotifications, type ClubEvent } from "@/api/events";
import { useAuth } from "@/context/AuthContext";
import { AccessGate } from "./AccessGate";
import { ClubIcon } from "./ClubIcon";
import { LogoutButton } from "./LogoutButton";
import { EmptyState, ResourceView, useResource } from "./club/Resource";
import { displayDateTime } from "./events/clubTime";
import { statusLabels, typeLabels } from "./events/labels";
import { NoticeList } from "./events/NoticeList";
import { TrainingDashboard } from "./events/TrainingDashboard";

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

const loadRecentNotices = () => getNotifications(0, 5);

function DashboardOverview({ userId }: { userId: string }) {
  const { user, context } = useAuth();
  const agenda = useResource(loadAgenda, userId);
  const notices = useResource(loadRecentNotices, userId);

  return (
    <div className="dashboard-grid">
      <section className="detail-card" aria-labelledby="latest-notices-title">
        <div className="list-heading">
          <h2 id="latest-notices-title">Poslední oznámení</h2>
          <Link href="/notifications" className="text-button">Všechna oznámení</Link>
        </div>
        <ResourceView {...notices}>{({ items }) => <NoticeList notices={items} admin={user?.role === "ADMIN"} compact />}</ResourceView>
      </section>
      <section className="detail-card agenda" aria-labelledby="agenda-title">
        <div className="list-heading">
          <h2 id="agenda-title">Nejbližší akce</h2>
          <Link href="/calendar" className="text-button">Otevřít kalendář</Link>
        </div>
        <ResourceView {...agenda}>{(events) => events.length ? (
          <ul className="agenda-list">
            {events.map(({ id, type, status, schedule }) => (
              <li key={id}>
                <Link href={`/events/${id}`}>
                  <span className={`agenda-type agenda-${type.toLowerCase()}`}>{typeLabels[type]}</span>
                  <span className="agenda-info">
                    <strong>{schedule.title}</strong>
                    <small><time dateTime={schedule.startsAt}>{displayDateTime(schedule.startsAt)}</time>{schedule.location && ` · ${schedule.location}`}</small>
                  </span>
                  {status !== "PUBLISHED" && <span className="pill pill-inactive">{statusLabels[status]}</span>}
                  <ClubIcon name="chevron" />
                </Link>
              </li>
            ))}
          </ul>
        ) : <EmptyState>V příštích 30 dnech nemáte naplánované žádné akce.</EmptyState>}</ResourceView>
      </section>
      {(user?.role === "ADMIN" || (user?.accountType === "STANDARD" && !!context?.teamContexts.length)) &&
        <TrainingDashboard scope={context} admin={user.role === "ADMIN"} />}
    </div>
  );
}

export function Dashboard() {
  const { user } = useAuth();
  if (!user) return <AccessGate>{null}</AccessGate>;

  return (
    <AccessGate>
    <section className="dashboard">
      <div className="dashboard-heading dashboard-banner">
        <div><h1>Ahoj, {user.username}.</h1><p>{user.role === "ADMIN" ? "Administrátor" : user.accountType === "CHILD" ? "Dětský účet" : "Běžný uživatel"}</p></div>
        <LogoutButton />
      </div>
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
