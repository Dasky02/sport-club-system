import { apiClient, mutateWithCsrf } from "./api";
import type { CompetitionConfiguration, Metric, RankingCriterion } from "./competitions";
import type { EventStatus } from "./events";
import type { ResultRevision } from "./matchResults";
import type { PageResponse } from "./types";

export type StandingRow = {
  teamSeasonId: string; displayName: string; rank: number; played: number; wins: number; draws: number;
  losses: number; points: string; scoreFor: string; scoreAgainst: string;
};
export type Tie = { teams: string[]; decisionId: string | null };
export type Standings = {
  id: string; competitionName: string; seasonName: string; resultsRevision: string;
  criteria: RankingCriterion[];
  headToHeadMissingPolicy: CompetitionConfiguration["headToHeadMissingPolicy"];
  headToHeadMeetingsPerPair: number; restartHeadToHeadOnSubgroup: boolean;
  canDecide: boolean; rows: StandingRow[]; ties: Tie[];
  steps: { metric: Metric; evaluation: "SPLIT" | "SKIPPED_INCOMPLETE"; teams: string[] }[];
};
export type CompetitionMatch = {
  eventId: string; title: string; startsAt: string; status: EventStatus;
  homeName: string; awayName: string; score: ResultRevision["score"];
};
type TeamCompetition = { id: string; competitionName: string };
export type TieDecision = {
  id: string; resultsRevision: string; supersedesDecisionId: string | null; reason: string; decidedAt: string;
  teamSeasonIds: string[];
};
type DecisionRequest = Pick<TieDecision, "resultsRevision" | "supersedesDecisionId" | "reason" | "teamSeasonIds">;

const path = (id: string) => `/competition-seasons/${encodeURIComponent(id)}`;
export async function getStandings(id: string) {
  return (await apiClient.get<Standings>(`${path(id)}/standings`)).data;
}
export async function getCompetitionMatches(id: string, page: number) {
  return (await apiClient.get<PageResponse<CompetitionMatch>>(`${path(id)}/matches`, { params: { page, size: 20 } })).data;
}
export async function getTeamCompetitions(id: string, page: number) {
  return (await apiClient.get<PageResponse<TeamCompetition>>(`/team-seasons/${encodeURIComponent(id)}/competitions`, { params: { page, size: 20 } })).data;
}
export async function getTieDecisions(id: string, page: number) {
  return (await apiClient.get<PageResponse<TieDecision>>(`${path(id)}/standings/tie-decisions`, { params: { page, size: 20 } })).data;
}
export const decideTie = (id: string, body: DecisionRequest) =>
  mutateWithCsrf<Standings, DecisionRequest>("POST", `${path(id)}/standings/tie-decisions`, body);
