import { apiClient, mutateWithCsrf } from "./api";
import type { PageResponse } from "./types";

export type ValueType = "INTEGER" | "DECIMAL" | "BOOLEAN" | "TEXT";
export type Aggregation = "SUM" | "AVG" | "MIN" | "MAX" | "COUNT" | "COUNT_TRUE" | "NONE";
export type Specification = {
  name: string; valueType: ValueType; aggregation: Aggregation; unit: string | null; minValue: string | null; maxValue: string | null;
};
export type DefinitionVersion = { id: string; revision: number; specification: Specification };
export type StatisticDefinition = {
  id: string; sportId: string; sportName: string; version: string; active: boolean; lockedAt: string | null; current: DefinitionVersion;
};
export type StatisticInput = {
  playerId: string; statisticDefinitionId: string; statisticDefinitionVersionId: string;
  integerValue: string | null; decimalValue: string | null; booleanValue: boolean | null; textValue: string | null;
};
export type RecordedStatistic = { value: StatisticInput; playerName: string; name: string; valueType: ValueType; unit: string | null };
export type StatisticOptions = { definitions: StatisticDefinition[]; players: { id: string; name: string }[] };
type Aggregated = {
  definitionId: string; name: string; sportName: string; valueType: ValueType; aggregation: Aggregation;
  unit: string | null; value: string | null; sampleCount: string;
};
export type Statistics = {
  played: string; values: Aggregated[]; seasons: { id: string; name: string }[];
  teamTotals: { wins: string; draws: string; losses: string; scoreFor: string; scoreAgainst: string } | null;
};

const path = "/statistic-definitions";
export async function getDefinitions(page: number, size = 20, sportId?: string) {
  return (await apiClient.get<PageResponse<StatisticDefinition>>(path, { params: { page, size, sportId } })).data;
}
export async function getDefinitionVersions(id: string, page: number) {
  return (await apiClient.get<PageResponse<DefinitionVersion>>(`${path}/${id}/versions`, { params: { page } })).data;
}
export const createDefinition = (body: { sportId: string; specification: Specification }) =>
  mutateWithCsrf<StatisticDefinition, typeof body>("POST", path, body);
export const appendDefinitionVersion = (id: string, body: { version: string; specification: Specification }) =>
  mutateWithCsrf<StatisticDefinition, typeof body>("POST", `${path}/${id}/versions`, body);
export const setDefinitionActive = (id: string, body: { version: string; active: boolean }) =>
  mutateWithCsrf<StatisticDefinition, typeof body>("PATCH", `${path}/${id}/active`, body);
export async function getStatistics(target: "players" | "team-seasons", id: string, seasonId?: string) {
  return (await apiClient.get<Statistics>(`/${target}/${encodeURIComponent(id)}/statistics`, { params: { seasonId } })).data;
}
