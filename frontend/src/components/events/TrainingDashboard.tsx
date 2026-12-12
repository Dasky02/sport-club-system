"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { getEvent, getEvents } from "@/api/events";
import { allPages } from "@/api/teams";
import { EmptyState, ResourceView, useResource } from "../club/Resource";
import { displayDateTime } from "./clubTime";
import { TrainingAttendance } from "./TrainingAttendance";

async function loadTrainings() {
  const now = new Date();
  const from = now.toISOString();
  const to = new Date(now.getTime() + 30 * 86_400_000).toISOString();
  const events = await allPages((page, size) => getEvents({ type: "TRAINING", from, to, page, size }));
  return events.filter(({ status, canManage, schedule }) =>
    canManage && status === "PUBLISHED" && Date.parse(schedule.startsAt) > now.getTime());
}

function TrainingSummary({ id, scope }: { id: string; scope: unknown }) {
  const load = useCallback(() => getEvent(id), [id]);
  const summary = useResource(load, scope);
  return <ResourceView {...summary}>{({ event, participants }) => (
    event.canManage && event.status === "PUBLISHED"
      ? <>
        <TrainingAttendance participants={participants} started={false} />
        <Link className="text-button training-detail-link" href={`/events/${event.id}`}>Detail tréninku →</Link>
      </>
      : <EmptyState>Přehled tohoto tréninku už není dostupný.</EmptyState>
  )}</ResourceView>;
}

export function TrainingDashboard({ scope, admin }: { scope: unknown; admin: boolean }) {
  const list = useResource(loadTrainings, scope);
  const [selected, setSelected] = useState("");
  return <ResourceView {...list}>{(events) => {
    if (!admin && !events.length) return null;
    const current = events.find((event) => event.id === selected) ?? events[0];
    return <section className="detail-card training-dashboard" aria-labelledby="training-dashboard-title">
      <h2 id="training-dashboard-title">Účast na tréninku</h2>
      {current ? <>
        <label className="field training-select">Nejbližší tréninky
          <select value={current.id} onChange={(event) => setSelected(event.target.value)}>
            {events.map(({ id, schedule }) => <option value={id} key={id}>
              {displayDateTime(schedule.startsAt)} · {schedule.title}
            </option>)}
          </select>
        </label>
        <TrainingSummary id={current.id} scope={scope} />
      </> : <EmptyState>V příštích 30 dnech nemáte žádné zveřejněné tréninky ke správě.</EmptyState>}
    </section>;
  }}</ResourceView>;
}
