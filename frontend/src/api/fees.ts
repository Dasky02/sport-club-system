import { apiClient, mutateWithCsrf } from "./api";
import type { PageResponse } from "./types";

export type FeeStatus = "UNPAID" | "PARTIALLY_PAID" | "PAID" | "CANCELLED";
export type FeeInput = {
  personId: string;
  seasonId: string;
  title: string;
  amount: string;
  currency: string;
  dueOn: string;
};
export type FeeAssessment = FeeInput & {
  id: string;
  version: string;
  personName: string;
  seasonName: string;
  paidAmount: string;
  balance: string;
  status: FeeStatus;
  hasPayments: boolean;
};
export type PaymentInput = {
  id: string;
  amount: string;
  paidOn: string;
  reference: string | null;
  assessmentVersion: string;
};
export type FeePayment = Omit<PaymentInput, "assessmentVersion"> & {
  assessmentId: string;
  recordedAt: string;
  recordedBy: string | null;
  cancelledAt: string | null;
  cancelledBy: string | null;
  cancellationReason: string | null;
};
export type FeeOverview = {
  assessments: PageResponse<FeeAssessment>;
  totals: { currency: string; amount: string; paidAmount: string; balance: string }[];
};
export type FeeDetail = { assessment: FeeAssessment; payments: FeePayment[]; childPlayerId?: string | null };
type Version = { assessmentVersion: string };
const feePath = (id: string) => `/fees/${encodeURIComponent(id)}`;
const paymentPath = (id: string) => `/payments/${encodeURIComponent(id)}`;

export type FeeSearch = {
  page: number; size: number; query: string; filters: Record<string, string>;
  sort?: string; descending: boolean; overdue: boolean;
};

export function searchCoachedFees(search: FeeSearch) {
  return mutateWithCsrf<FeeOverview, FeeSearch>("POST", "/me/coached/fees/search", search);
}

export function searchFees(administrator: boolean, playerId: string | undefined, search: FeeSearch) {
  const path = administrator ? "/fees" : playerId ? `/me/children/${encodeURIComponent(playerId)}/fees` : "/me/fees";
  return mutateWithCsrf<FeeOverview, FeeSearch>("POST", path + "/search", search);
}

export async function getFeeOverview(page: number, administrator: boolean, playerId?: string, size?: number) {
  const path = administrator ? "/fees" : playerId ? `/me/children/${encodeURIComponent(playerId)}/fees` : "/me/fees";
  return (await apiClient.get<FeeOverview>(path, { params: { page, size } })).data;
}

export const getFee = async (id: string) => (await apiClient.get<FeeDetail>(feePath(id))).data;
export const getPayment = async (id: string) => (await apiClient.get<FeePayment>(paymentPath(id))).data;
export const createFee = (body: FeeInput) => mutateWithCsrf<FeeAssessment, FeeInput>("POST", "/fees", body);
export const updateFee = (id: string, assessment: FeeInput, assessmentVersion: string) =>
  mutateWithCsrf<FeeAssessment, Version & { assessment: FeeInput }>("PUT", feePath(id), { assessment, assessmentVersion });
export const cancelFee = (id: string, assessmentVersion: string) =>
  mutateWithCsrf<FeeAssessment, Version>("POST", `${feePath(id)}/cancel`, { assessmentVersion });
export const recordPayment = (id: string, body: PaymentInput) =>
  mutateWithCsrf<FeePayment, PaymentInput>("POST", `${feePath(id)}/payments`, body);
export const cancelPayment = (id: string, cancellationReason: string, assessmentVersion: string) =>
  mutateWithCsrf<FeePayment, Version & { cancellationReason: string }>("POST", `${paymentPath(id)}/cancel`, {
    cancellationReason, assessmentVersion,
  });
