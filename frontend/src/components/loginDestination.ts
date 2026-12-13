const routes = new Set([
  "admin", "calendar", "competitions", "dashboard", "events", "fees", "help", "messages",
  "my-children", "notifications", "players", "profile", "setup", "teams",
]);

export function loginDestination(next: string | null, origin: string): string {
  if (!next?.startsWith("/") || next.startsWith("//") || next.includes("\\")) return "/dashboard";
  const url = new URL(next, origin);
  const [, route] = url.pathname.split("/");
  if (url.origin !== origin || !routes.has(route)) return "/dashboard";
  return url.pathname + url.search + url.hash;
}
