"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import { createConversation, getConversations, getConversationTeams, getTeamCandidates, type Candidate } from "@/api/conversations";
import { allPages } from "@/api/teams";
import { FormField } from "@/components/FormField";
import { FormError, SelectField } from "@/components/club/Fields";
import { EmptyState, Pagination, ResourceView, useResource } from "@/components/club/Resource";
import { useAuth } from "@/context/AuthContext";
import { CandidatePage } from "./CandidatePage";
import styles from "./ConversationViews.module.css";

const loadTeams = () => allPages(getConversationTeams);

function NewConversation() {
  const router = useRouter();
  const { user } = useAuth();
  const options = useResource(loadTeams, user?.id);
  const [team, setTeam] = useState("");
  const [selection, setSelection] = useState<Candidate[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const candidates = useCallback((page: number) => getTeamCandidates(team, page), [team]);

  function choose(candidate: Candidate, checked: boolean) {
    setSelection((selected) => checked ? [...selected, candidate] : selected.filter((item) => item.userId !== candidate.userId));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const { conversation } = await createConversation({
        teamSeasonId: team,
        title: String(form.get("title") ?? "").trim(),
        participantIds: selection.map(({ userId }) => userId),
      });
      router.push(`/messages/${conversation.id}`);
    } catch (failure) {
      setError(failure);
      setBusy(false);
    }
  }

  return <ResourceView {...options}>{(teams) => teams.length ? (
    <form className="club-form" onSubmit={(event) => void submit(event)}>
      <FormError error={error} />
      <div className="form-grid">
        <SelectField name="team" label="Sezónní tým" value={team} required disabled={busy} onChange={(event) => {
          setTeam(event.target.value);
          setSelection([]);
        }}>
          <option value="">Vyberte tým</option>
          {teams.map((option) => <option key={option.teamSeasonId} value={option.teamSeasonId}>{option.name} · {option.seasonName}</option>)}
        </SelectField>
        <FormField name="title" label="Název konverzace" required maxLength={160} disabled={busy} />
      </div>
      {team && <fieldset className={styles.selection} disabled={busy}>
        <legend>Účastníci</legend>
        <CandidatePage key={team} load={candidates} renderCandidate={(candidate) => <label>
          <input type="checkbox" checked={selection.some((item) => item.userId === candidate.userId)}
            onChange={(event) => choose(candidate, event.target.checked)} />
          {candidate.displayName}
        </label>} />
        {selection.length > 0 && <div>
          <p>Vybraní účastníci</p>
          <div className="actions">{selection.map((candidate) => <button key={candidate.userId} type="button"
            className="button button-secondary button-small" onClick={() => choose(candidate, false)}>
            Odebrat {candidate.displayName}
          </button>)}</div>
        </div>}
      </fieldset>}
      <button className="button" disabled={busy || selection.length === 0}>Založit konverzaci</button>
    </form>
  ) : <EmptyState>Pro založení konverzace potřebujete oprávnění v probíhající sezóně.</EmptyState>}</ResourceView>;
}

export function ConversationList() {
  const { user } = useAuth();
  const [page, setPage] = useState(0);
  const [creating, setCreating] = useState(false);
  const load = useCallback(() => getConversations(page), [page]);
  const result = useResource(load, user?.id);
  return <section className={`club-page ${styles.content}`}>
    <h1>Zprávy</h1>
    <div className="actions">
      <button type="button" className="button" aria-expanded={creating} onClick={() => setCreating((value) => !value)}>
        {creating ? "Skrýt formulář" : "Nová konverzace"}
      </button>
    </div>
    {creating && <section className="detail-card"><h2>Nová konverzace</h2><NewConversation /></section>}
    <ResourceView {...result}>{(data) => <>
      {data.items.length > 0 ? <div className="club-cards">{data.items.map((item) => <article className="detail-card" key={item.id}>
        <h2><Link href={`/messages/${item.id}`}>{item.title}</Link></h2>
        <p>{item.team.name} · {item.team.seasonName}</p>
        {item.readOnly && <p>Pouze ke čtení</p>}
      </article>)}</div> : <EmptyState>Zatím nemáte žádné dostupné konverzace.</EmptyState>}
      <Pagination page={page} result={data} changePage={setPage} />
    </>}</ResourceView>
  </section>;
}
