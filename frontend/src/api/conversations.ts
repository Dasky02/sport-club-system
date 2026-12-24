import { apiClient, mutateWithCsrf } from "./api";
import type { PageResponse } from "./types";

export type ConversationTeam = { teamSeasonId: string; name: string; seasonName: string };
export type Candidate = { userId: string; displayName: string };
export type Conversation = {
  id: string;
  title: string;
  team: ConversationTeam;
  createdBy: string;
  createdAt: string;
  readOnly: boolean;
  unreadCount: number;
};
export type ConversationDetail = {
  conversation: Conversation;
  participants: (Candidate & { joinedAt: string })[];
  canManageParticipants: boolean;
};
export type ConversationMessage = { id: string; authorId: string; authorName: string; sentAt: string; body: string; unread: boolean };
export type CreateConversation = { teamSeasonId: string; title: string; rosterTitle?: boolean; participantIds: string[] };

const root = "/conversations";
const path = (id: string) => `${root}/${encodeURIComponent(id)}`;
async function get<T>(url: string, page?: number, size?: number) {
  return (await apiClient.get<T>(url, { params: { page, size } })).data;
}

export const getConversations = (page: number, size?: number) => get<PageResponse<Conversation>>(root, page, size);
export const getConversationTeams = (page: number, size: number) =>
  get<PageResponse<ConversationTeam>>(`${root}/teams`, page, size);
export const getTeamCandidates = (teamId: string, page: number, playerId?: string) =>
  get<PageResponse<Candidate>>(`${root}/teams/${encodeURIComponent(teamId)}/candidates` + (playerId ? `?playerId=${encodeURIComponent(playerId)}` : ""), page);
export const getConversationCandidates = (id: string, page: number) =>
  get<PageResponse<Candidate>>(`${path(id)}/candidates`, page);
export const getConversation = (id: string) => get<ConversationDetail>(path(id));
export async function getMessages(id: string, cursor: { before?: string; after?: string } = {}) {
  const response = await apiClient.get<PageResponse<ConversationMessage>>(`${path(id)}/messages`, { params: cursor });
  return response.data;
}
export const createConversation = (body: CreateConversation) =>
  mutateWithCsrf<ConversationDetail, CreateConversation>("POST", root, body);
export const sendMessage = (id: string, message: { id: string; body: string }) =>
  mutateWithCsrf<ConversationMessage, typeof message>("POST", `${path(id)}/messages`, message);
export const addParticipant = (id: string, userId: string) =>
  mutateWithCsrf<ConversationDetail, { userId: string }>("POST", `${path(id)}/participants`, { userId });
export const removeParticipant = (id: string, userId: string) =>
  mutateWithCsrf<void>("DELETE", `${path(id)}/participants/${encodeURIComponent(userId)}`);

export const getUnreadMessages = async () => (await get<{ count: number }>(`${root}/unread-count`)).count;
export const readMessages = (id: string, messageIds: string[]) =>
  mutateWithCsrf<void, { messageIds: string[] }>("POST", `${path(id)}/read`, { messageIds });
