import type { AccountContext, UserResponse } from "@/api/types";

export const audiences = ["all", "guest", "pending", "member", "standard", "setup", "admin", "coach", "player", "guardian", "child"] as const;
type Audience = typeof audiences[number];
export type Chapter = {
  id: string;
  title: string;
  order: number;
  audience: Audience[];
  section?: string;
  steps: string[];
  markdown?: string;
  faq?: { question: string; answer: string }[];
};

export function groups(user: UserResponse | null, context: AccountContext | null, setup: boolean) {
  const result = new Set<Audience>(["all"]);
  if (!user) return result.add("guest");
  if (user.profileState === "PENDING") return result.add("pending");
  result.add("member");
  if (context?.ownPlayerId) result.add("player");
  if (user.accountType === "CHILD") return result.add("child");
  result.add("standard");
  if (setup) result.add("setup");
  if (context?.capabilities.includes("MANAGE_CLUB")) result.add("admin");
  if (context?.teamContexts.some((team) => team.coach)) result.add("coach");
  if (context?.children.length) result.add("guardian");
  return result;
}
