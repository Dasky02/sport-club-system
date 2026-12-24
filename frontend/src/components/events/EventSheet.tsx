import type { EventDetails, Participant } from "@/api/events";
import { displayDateTime, displayTime } from "./clubTime";
import { attendanceLabels, availabilityLabels, nominationLabels } from "./labels";

const order = ["SELECTED", "RESERVE", "NOT_SELECTED", null] as const;

export function EventSheet({ details, participants }: { details: EventDetails; participants: Participant[] }) {
  const { event, match, teams } = details;
  const { schedule } = event;
  const training = event.type === "TRAINING";
  const rows = participants.filter(p => !p.withdrawn);
  if (!rows.length) return null;
  if (!training) rows.sort((a, b) => order.indexOf(a.nomination) - order.indexOf(b.nomination));
  const names = new Map(teams.map(t => [t.id, t.name]));
  const teamNames = [...new Set(rows.map(p => names.get(p.teamSeasonId)).filter(Boolean))];
  const title = training ? "Docházka na trénink" : "Soupiska zápasu";
  return <>
    <button type="button" className="button button-secondary button-small" onClick={() => window.print()}>
      {training ? "Vytisknout docházku" : "Vytisknout soupisku"} / PDF
    </button>
    <section className="event-sheet">
      <header>
        <p>{title} · {rows.length} hráčů</p>
        <h2>{match ? `${match.homeTeamName} – ${match.awayTeamName}` : schedule.title}</h2>
        <strong>{[match?.competitionName, ...teamNames].filter(Boolean).join(" · ")}</strong>
        <p>{displayDateTime(schedule.startsAt)} – {displayTime(schedule.endsAt)}{schedule.location && ` · ${schedule.location}`}</p>
      </header>
      {!training && rows.some(p => p.nomination !== p.publishedNomination) &&
        <p>* Návrh se liší od zveřejněné nominace.</p>}
      <table>
        <thead><tr><th>Č.</th><th>Hráč</th>
          {training ? <><th>Odpověď</th><th>Docházka</th></> : <><th>Nominace</th><th>Dostupnost</th></>}
          <th>Poznámka</th>
        </tr></thead>
        <tbody>{rows.map((p, index) => <tr key={p.playerId}>
          <td>{index + 1}</td><th scope="row">{p.name}{teamNames.length > 1 && <small>{names.get(p.teamSeasonId)}</small>}</th>
          {training ? <><td>{p.availability ? availabilityLabels[p.availability] : "–"}</td>
            <td>{p.attendance ? attendanceLabels[p.attendance] : ""}</td></> : <>
            <td>{p.nomination ? nominationLabels[p.nomination] : "Bez rozhodnutí"}{p.nomination !== p.publishedNomination && " *"}</td>
            <td>{p.availability ? availabilityLabels[p.availability] : "Bez odpovědi"}</td>
          </>}
          <td />
        </tr>)}</tbody>
      </table>
      <footer>Trenér / podpis</footer>
    </section>
  </>;
}
