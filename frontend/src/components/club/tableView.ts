import { createContext } from "react";
import type { TableSearch } from "./DataTable";

export const AdminTableScope = createContext<string | null>(null);
const prefix = "club:admin-table:";

export function readTableView(key: string): TableSearch | undefined {
  try {
    const raw = sessionStorage.getItem(prefix + key);
    if (!raw) return;
    const view = JSON.parse(raw);
    if (Number.isSafeInteger(view.page) && view.page >= 0 && [20, 50, 100].includes(view.size) &&
        typeof view.query === "string" && typeof view.filters === "object" && view.filters &&
        Object.values(view.filters).every(value => typeof value === "string") &&
        (view.sort === undefined || typeof view.sort === "string") && typeof view.descending === "boolean") {
      return view;
    }
  } catch {
    // Storage may be unavailable in private browsing.
  }
}

export function saveTableView(key: string, view: TableSearch) {
  try {
    sessionStorage.setItem(prefix + key, JSON.stringify(view));
  } catch {
    // The grid remains usable without storage.
  }
}

export function readSportFilter(scope: string) {
  try {
    return sessionStorage.getItem(prefix + scope + ":sport");
  } catch {
    return null;
  }
}

export function saveSportFilter(scope: string, sport: string) {
  try {
    sessionStorage.setItem(prefix + scope + ":sport", sport);
  } catch {
    // The filter works in memory when storage is disabled.
  }
}

export function clearTableViews() {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(prefix)) sessionStorage.removeItem(key);
    }
  } catch {
    // Storage disabled.
  }
}
