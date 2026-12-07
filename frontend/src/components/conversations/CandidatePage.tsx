"use client";

import { useCallback, useState, type ReactNode } from "react";
import type { Candidate } from "@/api/conversations";
import type { PageResponse } from "@/api/types";
import { EmptyState, Pagination, ResourceView, useResource } from "@/components/club/Resource";
import { useAuth } from "@/context/AuthContext";
import styles from "./ConversationViews.module.css";

export function CandidatePage({ load, renderCandidate }: {
  load: (page: number) => Promise<PageResponse<Candidate>>;
  renderCandidate: (candidate: Candidate) => ReactNode;
}) {
  const { user } = useAuth();
  const [page, setPage] = useState(0);
  const fetchPage = useCallback(() => load(page), [load, page]);
  const result = useResource(fetchPage, user?.id);
  return <ResourceView {...result}>{(data) => <>
    {data.items.length ? <ul className={styles.participants}>
      {data.items.map((candidate) => <li key={candidate.userId}>{renderCandidate(candidate)}</li>)}
    </ul> : <EmptyState>Žádné další oprávněné účty.</EmptyState>}
    <Pagination page={page} result={data} changePage={setPage} />
  </>}</ResourceView>;
}
