"use client";

import { useState } from "react";
import { saveNomination, type ClubEvent, type Nomination, type Participant } from "@/api/events";
import { RecordDrawer } from "../club/RecordDrawer";
import { eventError } from "./EventForm";
import { availabilityLabels, nominationLabels } from "./labels";

type Change = { playerId: string; version: string; nomination: Nomination };

export function NominationEditor({ event, participants, reload, busy }: {
  event: ClubEvent; participants: Participant[]; reload: (message?: string) => void; busy: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [changes, setChanges] = useState<Record<string, Change>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const players = participants.filter((p) => !p.withdrawn);
  const entries = Object.values(changes);
  const stale = entries.filter((entry) => !players.some((p) => p.playerId === entry.playerId && p.version === entry.version));
  const count = (choice: Nomination) => players.filter((p) => (changes[p.playerId]?.nomination ?? p.nomination) === choice).length;
  function close() {
    setOpen(false);
    setChanges({});
    setError("");
  }
  async function save() {
    if (saving || busy || stale.length || !entries.length) return;
    setSaving(true);
    try {
      await saveNomination(event.id, event.version, entries);
      close();
      reload("Návrh nominace uložen.");
    } catch (failure) {
      setError(eventError(failure));
      reload();
    } finally {
      setSaving(false);
    }
  }
  if (!players.length) return null;
  return <>
    <button className="button button-secondary" disabled={busy} onClick={() => setOpen(true)}>Připravit nominaci</button>
    <RecordDrawer title="Nominace týmu" open={open} onClose={close}>
      <form className="club-form nomination-form" aria-busy={saving} onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <div className="nomination-summary">
          <strong aria-live="polite">Nominovaní: {count("SELECTED")} · Náhradníci: {count("RESERVE")}</strong>
          <p>Hráči uvidí změny až po zveřejnění.</p>
        </div>
        <div className="nomination-list">
          {players.map((player) => <label className="field nomination-choice" key={player.playerId} data-changed={!!changes[player.playerId] || undefined}>
            <span>{player.name}<small className="cell-meta">
              {player.availability ? availabilityLabels[player.availability] : "Bez odpovědi"}
              {changes[player.playerId] && changes[player.playerId].version !== player.version && " · Údaje se změnily"}
            </small></span>
            <select disabled={saving} value={changes[player.playerId]?.nomination ?? player.nomination ?? ""}
              onChange={(e) => {
                const nomination = e.target.value as Nomination | "";
                const next = { ...changes };
                if (!nomination || nomination === player.nomination) delete next[player.playerId];
                else next[player.playerId] = { playerId: player.playerId, version: player.version, nomination };
                setChanges(next);
              }}>
              {!player.nomination && <option value="">Bez návrhu</option>}
              {Object.entries(nominationLabels).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </label>)}
        </div>
        {error && <p role="alert">{error}</p>}
        {stale.length > 0 && <button className="text-button" type="button" onClick={() => {
          const next = { ...changes };
          for (const entry of stale) delete next[entry.playerId];
          setChanges(next);
          setError("");
        }}>Načíst aktuální údaje u změněných hráčů ({stale.length})</button>}
        <div className="actions">
          <button className="button" disabled={saving || busy || !!stale.length || !entries.length}>Uložit návrh ({entries.length})</button>
          <button type="button" className="text-button" data-drawer-cancel onClick={close}>Zrušit</button>
        </div>
      </form>
    </RecordDrawer>
  </>;
}
