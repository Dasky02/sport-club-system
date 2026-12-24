"use client";

import { useCallback, useState } from "react";
import { getEvent, saveAvailability, type Availability, type Participant } from "@/api/events";
import { ResourceView, useResource } from "../club/Resource";
import { useInboxRefresh } from "../useInboxRefresh";
import { displayDateTime } from "./clubTime";
import { availabilityLabels, nominationLabels } from "./labels";
import { mapErrorToMessage } from "@/api/errorMapper";

function Reply({ id, player, update, reload }: {
  id: string;
  player: Participant;
  update: (saved: Participant) => void;
  reload: () => void;
}) {
  const [draft, setDraft] = useState<{ answer: Availability; comment: string; version: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const conflict = draft && draft.version !== player.version;
  async function submit() {
    if (!draft || conflict || saving) return;
    setSaving(true);
    setError("");
    try {
      const result = await saveAvailability(id, player.playerId, {
        version: draft.version, availability: draft.answer, availabilityComment: draft.comment,
      });
      update(result);
      setDraft(null);
    } catch (failure) {
      setError(mapErrorToMessage(failure));
      reload();
    } finally {
      setSaving(false);
    }
  }
  return <section className="reply-row" aria-label={player.name}>
    <div>
      <strong>{player.name}</strong>
      <p role="status">{player.availability ? availabilityLabels[player.availability] : "Bez odpovědi"}
        {player.publishedNomination && " · " + nominationLabels[player.publishedNomination]}</p>
    </div>
    {!draft ? <button type="button" className="button button-secondary button-small"
      onClick={() => setDraft({ answer: player.availability ?? "AVAILABLE", comment: player.availabilityComment ?? "", version: player.version })}>
      {player.availability ? "Změnit odpověď" : "Odpovědět"}
    </button> : <form className="club-form" aria-busy={saving} onSubmit={(event) => {
      event.preventDefault();
      void submit();
    }}>
      <fieldset disabled={saving} className="drawer-fields">
        <legend>Dostupnost · {player.name}</legend>
        <div className="actions">
          {(Object.keys(availabilityLabels) as Availability[]).map((answer) =>
            <button type="button" key={answer} className="text-button quick-filter" aria-pressed={draft.answer === answer}
              onClick={() => setDraft({ ...draft, answer })}>{availabilityLabels[answer]}</button>)}
        </div>
        <label className="field">Poznámka<input value={draft.comment} maxLength={500}
          onChange={(event) => setDraft({ ...draft, comment: event.target.value })} /></label>
        {conflict && <p role="alert">Odpověď se změnila. Zavřete úpravu a zkontrolujte aktuální odpověď.</p>}
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button className="button" disabled={!!conflict}>{saving ? "Ukládám…" : "Uložit odpověď"}</button>
          <button type="button" className="text-button" onClick={() => { setDraft(null); setError(""); }}>Zrušit</button>
        </div>
      </fieldset>
    </form>}
  </section>;
}

export function AvailabilityReplies({ id, userId }: { id: string; userId: string }) {
  const load = useCallback(async () => {
    const details = await getEvent(id);
    return { ...details, checkedAt: Date.now() };
  }, [id]);
  const state = useResource(load, userId, true);
  useInboxRefresh(() => {
    if (state.resource.state === "ready" && !state.resource.refreshing) state.refreshInBackground();
  });
  return <ResourceView {...state}>{({ event, participants, checkedAt }) => {
    const deadline = event.schedule.availabilityDeadline ?? event.schedule.startsAt;
    const players = participants.filter((p) => p.canAnswer && !p.withdrawn);
    if (!players.length || event.status !== "PUBLISHED" || checkedAt > Date.parse(deadline)) return null;
    return <div className="availability-replies">
      <p className="subtle">Odpověď do {displayDateTime(deadline)}</p>
      {players.map((player) => <Reply key={player.playerId} id={id} player={player} reload={state.reload}
        update={(saved) => state.update((current) => ({ ...current,
          participants: current.participants.map((p) => p.playerId === saved.playerId ? saved : p),
        }))} />)}
    </div>;
  }}</ResourceView>;
}
