"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ResourceError } from "../ResourceError";
import { ClubIcon } from "../ClubIcon";
import type { PageResponse } from "@/api/types";

export type Resource<T> = { state: "loading" } | { state: "ready"; data: T } | { state: "error"; error: unknown };

export function useResource<T>(load: () => Promise<T>, scope: unknown = null, retainOnReload = false) {
  const [revision, setRevision] = useState(0);
  const [stored, setStored] = useState<{ load: typeof load; scope: unknown; resource: Resource<T> }>({ load, scope, resource: { state: "loading" } });
  const sequence = useRef(0);
  useEffect(() => {
    const ticket = ++sequence.current;
    let active = true;
    void load().then(
      (data) => { if (active && ticket === sequence.current) setStored({ load, scope, resource: { state: "ready", data } }); },
      (error: unknown) => { if (active && ticket === sequence.current) setStored({ load, scope, resource: { state: "error", error } }); },
    );
    return () => { active = false; };
  }, [load, revision, scope]);
  const reload = useCallback(() => {
    sequence.current += 1;
    setStored((current) => retainOnReload && current.load === load && current.scope === scope && current.resource.state === "ready"
      ? current
      : { load, scope, resource: { state: "loading" } });
    setRevision((value) => value + 1);
  }, [load, scope, retainOnReload]);
  const resource: Resource<T> = stored.load === load && stored.scope === scope ? stored.resource : { state: "loading" };
  return { resource, reload };
}

export function ResourceView<T>({ resource, reload, children }: { resource: Resource<T>; reload: () => void; children: (data: T) => ReactNode }) {
  if (resource.state === "loading") return <p className="resource-loading" role="status">Načítám data…</p>;
  if (resource.state === "error") return <ResourceError error={resource.error} onRetry={reload} />;
  return children(resource.data);
}

const countFormat = new Intl.NumberFormat("cs-CZ");

export function Pagination({ page, result, changePage }: { page: number; result: PageResponse<unknown>; changePage: (page: number) => void }) {
  if (page === 0 && result.totalPages <= 1) {
    return result.totalPages === 1 ? <span className="result-count">Celkem {result.totalElements}</span> : null;
  }
  const offset = result.page * result.size;
  const start = result.items.length ? offset + 1 : 0;
  const end = result.items.length ? offset + result.items.length : 0;
  return <nav className="pagination" aria-label="Stránkování">
    <span className="pagination-range" aria-live="polite">{countFormat.format(start)}–{countFormat.format(end)} z {countFormat.format(BigInt(result.totalElements))}</span>
    <div className="pagination-actions">
      <button type="button" className="pagination-button" aria-label="Předchozí stránka" disabled={page === 0} onClick={() => changePage(page - 1)}>
        <ClubIcon name="chevron" />
      </button>
      <button type="button" className="pagination-button" aria-label="Další stránka" disabled={page + 1 >= result.totalPages} onClick={() => changePage(page + 1)}>
        <ClubIcon name="chevron" />
      </button>
    </div>
  </nav>;
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="empty-state"><p>{children}</p></div>;
}
