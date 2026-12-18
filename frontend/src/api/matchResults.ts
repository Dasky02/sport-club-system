import { apiClient, mutateWithCsrf } from "./api";
import type { PageResponse } from "./types";
import type { RecordedStatistic, StatisticInput, StatisticOptions } from "./statistics";

export type Ending = "REGULATION" | "OVERTIME" | "SHOOTOUT";
export type Decision = "REGULAR" | "FORFEIT_HOME" | "FORFEIT_AWAY";
export type Part = { phase: Ending; homeScore: number; awayScore: number };
export type ResultInput = {
  decision: Decision;
  ending: Ending | null;
  homeScore: number | null;
  awayScore: number | null;
  shootoutWinnerHome: boolean | null;
  parts: Part[];
};
export type ResultRevision = {
  id: string;
  revision: number;
  status: "DRAFT" | "CONFIRMED" | "ANNULLED";
  supersedesRevisionId: string | null;
  score: Omit<ResultInput, "parts" | "homeScore" | "awayScore"> & { homeScore: number; awayScore: number } | null;
  parts: Part[];
  createdAt: string;
  finalizedAt: string | null;
  correctionReason: string | null;
  statistics?: RecordedStatistic[];
};
export type AttendanceIssue = {
  playerId: string; missingAttendance: boolean; missingPlayed: boolean; invalidMembership: boolean;
};
export type ResultHistory = {
  matchVersion: string | null;
  latestFinalRevisionId: string | null;
  canEdit: boolean;
  canAnnul: boolean;
  requiresCorrectionReason: boolean;
  format: {
    scoreMode: "SUM_SCORE" | "WON_PARTS";
    periodLabel: string;
    periodsRequired: boolean;
    regulationPeriodCount: number | null;
    allowOvertime: boolean;
    allowShootout: boolean;
  } | null;
  draft: ResultRevision | null;
  active: ResultRevision | null;
  history: PageResponse<ResultRevision>;
  statisticOptions?: StatisticOptions | null;
  attendanceIssues?: AttendanceIssue[];
};

type Version = { matchVersion: string };
type SaveDraft = Version & {
  supersedesRevisionId: string | null; correctionReason: string | null; result: ResultInput; statistics?: StatisticInput[];
};
type Annul = Version & { supersedesRevisionId: string; correctionReason: string };

const path = (id: string) => `/matches/${id}/result-revisions`;

export async function getMatchResults(id: string, page: number) {
  return (await apiClient.get<ResultHistory>(path(id), { params: { page, size: 20 } })).data;
}
export const saveMatchResult = (id: string, body: SaveDraft) => mutateWithCsrf<ResultHistory, SaveDraft>("PUT", `${path(id)}/draft`, body);
export const confirmMatchResult = (id: string, revisionId: string, matchVersion: string) =>
  mutateWithCsrf<ResultHistory, Version>("POST", `${path(id)}/${revisionId}/confirm`, { matchVersion });
export const discardMatchDraft = (id: string, revisionId: string, matchVersion: string) =>
  mutateWithCsrf<ResultHistory, Version>("DELETE", `${path(id)}/${revisionId}`, { matchVersion });
export const annulMatchResult = (id: string, body: Annul) =>
  mutateWithCsrf<ResultHistory, Annul>("POST", `${path(id)}/annul`, body);
