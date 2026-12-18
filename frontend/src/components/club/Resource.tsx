"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ApiError } from "@/api/api";
import { mapErrorToMessage } from "@/api/errorMapper";
import { ResourceError } from "../ResourceError";
import { ClubIcon } from "../ClubIcon";
import { ErrorNotice } from "../SaveNotice";
import type { PageResponse } from "@/api/types";

export type Resource<T> =
  | { state: "loading" }
  | { state: "ready"; data: T; refreshing?: boolean; background?: boolean; refreshError?: unknown }
  | { state: "error"; error: unknown };

export function useResource<T>(load: () => Promise<T>, scope: unknown = null, retainOnReload = false) {
  const [revision, setRevision] = useState(0);
  const [stored, setStored] = useState<{ load: typeof load; scope: unknown; resource: Resource<T> }>({ load, scope, resource: { state: "loading" } });
  const sequence = useRef(0);
  useEffect(() => {
    const ticket = ++sequence.current;
    let active = true;
    void load().then(
      (data) => { if (active && ticket === sequence.current) setStored({ load, scope, resource: { state: "ready", data } }); },
      (error: unknown) => {
        if (!active || ticket !== sequence.current) return;
        const accessChanged = error instanceof ApiError && [401, 403, 404].includes(error.status);
        setStored((current) => retainOnReload && !accessChanged && current.load === load && current.scope === scope && current.resource.state === "ready"
          ? { load, scope, resource: { state: "ready", data: current.resource.data, refreshError: error } }
          : { load, scope, resource: { state: "error", error } });
      },
    );
    return () => { active = false; };
  }, [load, revision, scope, retainOnReload]);
  const startReload = useCallback((background: boolean) => {
    sequence.current += 1;
    setStored((current) => retainOnReload && current.load === load && current.scope === scope && current.resource.state === "ready"
      ? { load, scope, resource: { state: "ready", data: current.resource.data, refreshing: true, background } }
      : { load, scope, resource: { state: "loading" } });
    setRevision((value) => value + 1);
  }, [load, scope, retainOnReload]);
  const reload = useCallback(() => startReload(false), [startReload]);
  const refreshInBackground = useCallback(() => startReload(true), [startReload]);
  const update = useCallback((apply: (data: T) => T) => {
    setStored((current) => current.load === load && current.scope === scope && current.resource.state === "ready"
      ? { load, scope, resource: { ...current.resource, data: apply(current.resource.data) } }
      : current);
  }, [load, scope]);
  const resource: Resource<T> = stored.load === load && stored.scope === scope ? stored.resource : { state: "loading" };
  return { resource, reload, refreshInBackground, update };
}

export function ResourceView<T>({ resource, reload, children }: { resource: Resource<T>; reload: () => void; children: (data: T) => ReactNode }) {
  if (resource.state === "loading") return <p className="resource-loading" role="status">Načítám data…</p>;
  if (resource.state === "error") return <ResourceError error={resource.error} onRetry={reload} />;
  return <>
    {children(resource.data)}
    {resource.refreshError != null && <ErrorNotice occurrence={resource.refreshError}
      message={`Údaje se nepodařilo obnovit. ${mapErrorToMessage(resource.refreshError)}`}
      action={<button className="text-button" type="button" onClick={reload}>Zkusit znovu</button>} />}
  </>;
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
