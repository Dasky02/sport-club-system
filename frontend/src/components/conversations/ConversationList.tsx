"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createConversation, getConversations, getConversationTeams, getTeamCandidates, type Candidate } from "@/api/conversations";
import { allPages } from "@/api/teams";
import { FormField } from "@/components/FormField";
import { ClubIcon } from "@/components/ClubIcon";
import { RecordDrawer } from "@/components/club/RecordDrawer";
import { FormError, SelectField } from "@/components/club/Fields";
import { EmptyState, ResourceView, useResource } from "@/components/club/Resource";
import { useAuth } from "@/context/AuthContext";
import { useInboxRefresh } from "../useInboxRefresh";
import { CandidatePage } from "./CandidatePage";
import styles from "./ConversationViews.module.css";

const loadTeams = () => allPages(getConversationTeams);
const loadConversations = () => allPages(getConversations);
const ConversationListContext = createContext<() => void>(() => {});
export const useReloadConversations = () => useContext(ConversationListContext);

export function ChatAvatar({ name, className }: { name: string; className?: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join("");
  return <span aria-hidden="true" className={`${styles.avatar} ${className ?? ""}`}>{initials}</span>;
}

function NewConversation({ created }: { created: () => void }) {
  const router = useRouter();
  const { user } = useAuth();
  const options = useResource(loadTeams, user?.id);
  const [team, setTeam] = useState("");
  const [selection, setSelection] = useState<Candidate[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const submitting = useRef(false);
  const candidates = useCallback((page: number) => getTeamCandidates(team, page), [team]);

  function choose(candidate: Candidate, checked: boolean) {
    setSelection((selected) => {
      const others = selected.filter((item) => item.userId !== candidate.userId);
      return checked ? [...others, candidate] : others;
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !team || !selection.length) return;
    const form = new FormData(event.currentTarget);
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const { conversation } = await createConversation({
        teamSeasonId: team,
        title: String(form.get("title") ?? "").trim(),
        participantIds: selection.map(({ userId }) => userId),
      });
      created();
      router.push(`/messages/${conversation.id}`);
    } catch (failure) {
      setError(failure);
      submitting.current = false;
      setBusy(false);
    }
  }

  return <ResourceView {...options}>{(teams) => teams.length ? (
    <form className="club-form" aria-busy={busy} onSubmit={(event) => void submit(event)}>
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

const searchText = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("cs");

export function ConversationShell({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { conversationId } = useParams<{ conversationId?: string }>();
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const result = useResource(loadConversations, user?.id, true);
  useInboxRefresh(result.reload);
  const needle = searchText(query.trim());
  return <ConversationListContext.Provider value={result.reload}>
    <section className={`club-page ${styles.content}`}>
      <div className={styles.workspace} data-thread={!!conversationId}>
        <aside className={styles.inbox} aria-label="Seznam konverzací">
          <div className={styles.inboxHeader}>
            <div className={styles.inboxTitle}>
              {conversationId ? <h2>Zprávy</h2> : <h1>Zprávy</h1>}
              <button type="button" className={`button ${styles.iconButton}`} aria-label="Nová konverzace"
                aria-haspopup="dialog" onClick={() => setCreating(true)}><ClubIcon name="plus" /></button>
            </div>
            <label className={styles.search}>
              <ClubIcon name="search" /><span className="visually-hidden">Hledat konverzace</span>
              <input type="search" placeholder="Hledat konverzace" value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
          </div>
          <div className={styles.inboxScroll}>
            <ResourceView {...result}>{(items) => {
              const matches = items.filter((item) => searchText(`${item.title} ${item.team.name} ${item.team.seasonName}`).includes(needle));
              return matches.length ? <nav className={styles.conversations} aria-label="Konverzace">
                {matches.map((item) => <Link key={item.id} className={styles.conversation}
                  aria-current={item.id === conversationId ? "page" : undefined} aria-label={item.unreadCount ? item.title + ", nepřečteno " + item.unreadCount : item.title} href={`/messages/${item.id}`}>
                  <ChatAvatar name={item.title} />
                  <span className={styles.conversationText}><strong>{item.title}</strong>
                    <span>{item.team.name} · {item.team.seasonName}</span>
                    {item.readOnly && <span>Pouze ke čtení</span>}
                  </span>
                  {item.unreadCount > 0 && <span className="unread-badge">{item.unreadCount}</span>}
                </Link>)}
              </nav> : <EmptyState>{needle ? "Žádná konverzace neodpovídá hledání." : "Zatím nemáte žádné dostupné konverzace."}</EmptyState>;
            }}</ResourceView>
          </div>
        </aside>
        <div className={styles.threadPane}>{children}</div>
      </div>
      <RecordDrawer title="Nová konverzace" open={creating} onClose={() => setCreating(false)}>
        {creating && <NewConversation created={() => { setCreating(false); result.reload(); }} />}
      </RecordDrawer>
    </section>
  </ConversationListContext.Provider>;
}
