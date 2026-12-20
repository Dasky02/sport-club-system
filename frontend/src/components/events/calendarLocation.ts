export type CalendarLocation = Record<string, string | string[] | undefined>;

export function calendarQuery(location: CalendarLocation) {
  const query = new URLSearchParams();
  for (const key of ["month", "type", "team", "page"]) {
    const value = location[key];
    if (typeof value === "string" && value) query.set(key, value);
  }
  const search = query.toString();
  return search ? `?${search}` : "";
}
