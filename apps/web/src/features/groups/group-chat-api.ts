'use client';

import {
  createGroupChannelSchema,
  groupChannelResponseSchema,
  groupChannelsResponseSchema,
  groupChatMessageResponseSchema,
  groupChatMessagesResponseSchema,
  groupChatOkResponseSchema,
  groupChatRoomsResponseSchema,
  sendGroupChatMessageSchema,
  updateGroupChannelSchema,
  type GroupChannel,
  type GroupChatMessage,
  type GroupChatRoom,
  type GroupChannelsResponse,
} from '@sosyospark/contracts';
import { throwChatApiError } from '../chat/chat-safety';

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const requestInit: RequestInit = {
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...init?.headers },
    credentials: 'include',
    ...init,
  };
  if (!init?.method || init.method === 'GET') requestInit.cache = 'no-store';
  const response = await fetch(path, requestInit);
  if (!response.ok) await throwChatApiError(response);
  return (await response.json()) as T;
}

export async function fetchGroupChatRooms(): Promise<GroupChatRoom[]> {
  return groupChatRoomsResponseSchema.parse(await json('/api/v1/group-chats')).rooms;
}

export async function fetchGroupChannels(slug: string): Promise<GroupChannelsResponse> {
  return groupChannelsResponseSchema.parse(await json(`/api/v1/groups/${slug}/channels`));
}

export async function createGroupChannel(slug: string, channelSlug: string, topic?: string | null) {
  const body = createGroupChannelSchema.parse({ slug: channelSlug, topic: topic ?? null });
  return groupChannelResponseSchema.parse(
    await json(`/api/v1/groups/${slug}/channels`, { method: 'POST', body: JSON.stringify(body) }),
  ).channel;
}

export async function updateGroupChannelTopic(
  slug: string,
  channelSlug: string,
  topic: string | null,
) {
  const body = updateGroupChannelSchema.parse({ topic });
  return groupChannelResponseSchema.parse(
    await json(`/api/v1/groups/${slug}/channels/${channelSlug}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  ).channel;
}

export async function setGroupChannelStatus(
  slug: string,
  channelSlug: string,
  status: 'active' | 'archived',
) {
  const body = updateGroupChannelSchema.parse({ status });
  return groupChannelResponseSchema.parse(
    await json(`/api/v1/groups/${slug}/channels/${channelSlug}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  ).channel;
}

export async function fetchGroupChatMessages(slug: string, channelSlug: string, cursor?: string) {
  const params = new URLSearchParams({ limit: '40' });
  if (cursor) params.set('cursor', cursor);
  return groupChatMessagesResponseSchema.parse(
    await json(`/api/v1/groups/${slug}/channels/${channelSlug}/messages?${params.toString()}`),
  );
}

export async function sendGroupChatMessage(
  slug: string,
  channelSlug: string,
  body: string,
  replyToPublicId?: string | null,
): Promise<GroupChatMessage> {
  const payload = sendGroupChatMessageSchema.parse({
    body,
    replyToPublicId: replyToPublicId ?? null,
  });
  return groupChatMessageResponseSchema.parse(
    await json(`/api/v1/groups/${slug}/channels/${channelSlug}/messages`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  ).message;
}

export async function markGroupChannelRead(slug: string, channelSlug: string) {
  groupChatOkResponseSchema.parse(
    await json(`/api/v1/groups/${slug}/channels/${channelSlug}/read`, { method: 'POST' }),
  );
}

export async function moderateGroupChatMessage(
  slug: string,
  channelSlug: string,
  publicId: string,
) {
  groupChatOkResponseSchema.parse(
    await json(`/api/v1/groups/${slug}/channels/${channelSlug}/messages/${publicId}`, {
      method: 'DELETE',
    }),
  );
}

export type { GroupChannel, GroupChatMessage, GroupChatRoom };
