"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { getEvent, getEvents } from "@/api/events";
import { allPages } from "@/api/teams";
import { ResourceView, useResource } from "../club/Resource";
import { useInboxRefresh } from "../useInboxRefresh";
import { displayDateTime } from "./clubTime";


function useTrainingResource<T>(load: () => Promise<T>, scope: unknown) {
  const state = useResource(load, scope, true);
  useInboxRefresh(() => {
    if (state.resource.state === "ready" && !state.resource.refreshing) state.refreshInBackground();
  });
  return state;
}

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
  const summary = useTrainingResource(load, scope);
  return <ResourceView {...summary}>{({ event, participants }) => (
    event.canManage && event.status === "PUBLISHED"
      ? <p>Počítá se se všemi hráči na soupisce ({participants.filter(p => !p.withdrawn).length}).
        Omluveno předem: {participants.filter(p => !p.withdrawn && p.availability === "UNAVAILABLE").length}.</p>
      : <p className="subtle">Přehled tohoto tréninku už není dostupný.</p>
  )}</ResourceView>;
}

export function TrainingDashboard({ scope, admin, featuredId }: { scope: unknown; admin: boolean; featuredId?: string }) {
  const list = useTrainingResource(loadTrainings, scope);
  const [selected, setSelected] = useState("");
  return <ResourceView {...list}>{(events) => {
    if (!admin && !events.length) return null;
    const current = events.find((event) => event.id === selected) ?? events[0];
    return <section className="training-dashboard" aria-labelledby="training-dashboard-title">
      <h2 id="training-dashboard-title">Účast na tréninku</h2>
      {current ? <>
        <label className="field training-select">Trénink
          <select value={current.id} onChange={(event) => setSelected(event.target.value)}>
            {events.map(({ id, schedule }) => <option value={id} key={id}>
              {displayDateTime(schedule.startsAt)} · {schedule.title}
            </option>)}
          </select>
        </label>
        <TrainingSummary id={current.id} scope={scope} />
        {current.id !== featuredId && <Link className="text-button training-detail" href={`/events/${current.id}`}>Detail tréninku</Link>}
      </> : <p className="subtle">V příštích 30 dnech nemáte žádné zveřejněné tréninky ke správě.</p>}
    </section>;
  }}</ResourceView>;
}
