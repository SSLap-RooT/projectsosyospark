'use client';

import {
  createDmConversationSchema,
  dmConversationResponseSchema,
  dmConversationsResponseSchema,
  dmMessageResponseSchema,
  dmMessagesResponseSchema,
  dmOkResponseSchema,
  messageUnreadCountsSchema,
  sendDmMessageSchema,
  type DmConversation,
  type DmMessage,
  type MessageUnreadCounts,
} from '@sosyospark/contracts';
import { throwChatApiError } from '../chat/chat-safety';
import { cachedRequest } from '../auth/client-request-cache';

const MESSAGE_UNREAD_CACHE_KEY = 'unread:messages';
const UNREAD_MAX_AGE_MS = 30_000;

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

export async function fetchUnreadCounts(
  options: { force?: boolean } = {},
): Promise<MessageUnreadCounts> {
  return cachedRequest(
    MESSAGE_UNREAD_CACHE_KEY,
    UNREAD_MAX_AGE_MS,
    async () => messageUnreadCountsSchema.parse(await json('/api/v1/messages/unread-counts')),
    options,
  );
}

export async function fetchConversationPage(cursor?: string, q?: string) {
  const params = new URLSearchParams({ limit: '30' });
  if (q) params.set('q', q);
  if (cursor) params.set('cursor', cursor);
  return dmConversationsResponseSchema.parse(await json(`/api/v1/conversations?${params}`));
}

export async function fetchConversations() {
  return (await fetchConversationPage()).conversations;
}

export async function fetchConversation(publicId: string): Promise<DmConversation> {
  return dmConversationResponseSchema.parse(await json(`/api/v1/conversations/${publicId}`))
    .conversation;
}

export async function openConversation(username: string): Promise<DmConversation> {
  const body = createDmConversationSchema.parse({ username });
  return dmConversationResponseSchema.parse(
    await json('/api/v1/conversations', { method: 'POST', body: JSON.stringify(body) }),
  ).conversation;
}

export async function openEventConversation(slug: string): Promise<DmConversation> {
  return dmConversationResponseSchema.parse(
    await json(`/api/v1/events/${encodeURIComponent(slug)}/conversation`, { method: 'POST' }),
  ).conversation;
}

export async function fetchDmMessages(publicId: string, cursor?: string) {
  const params = new URLSearchParams({ limit: '30' });
  if (cursor) params.set('cursor', cursor);
  return dmMessagesResponseSchema.parse(
    await json(`/api/v1/conversations/${publicId}/messages?${params.toString()}`),
  );
}

export async function sendDmMessage(publicId: string, body: string): Promise<DmMessage> {
  const payload = sendDmMessageSchema.parse({ body });
  return dmMessageResponseSchema.parse(
    await json(`/api/v1/conversations/${publicId}/messages`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  ).message;
}

export async function markConversationRead(publicId: string, messagePublicId?: string) {
  dmOkResponseSchema.parse(
    await json(`/api/v1/conversations/${publicId}/read`, {
      method: 'POST',
      body: JSON.stringify({ messagePublicId }),
    }),
  );
}
