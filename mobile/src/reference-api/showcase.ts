// Generated from apps/web/src/features/showcase/showcase-api.ts; edit the sync adapter, not the web UI.
import { nativeFetch as fetch } from '../native-fetch';
import { API_ORIGIN } from '../runtime';
import {
  createShowcaseConversationRequestSchema,
  createShowcaseItemRequestSchema,
  myShowcaseItemsResponseSchema,
  sendShowcaseMessageRequestSchema,
  showcaseConversationsResponseSchema,
  showcaseItemResponseSchema,
  showcaseItemsResponseSchema,
  showcaseMessagesResponseSchema,
  updateShowcaseItemRequestSchema,
  type CreateShowcaseConversationRequest,
  type CreateShowcaseItemRequest,
  type MyShowcaseItemsResponse,
  type SendShowcaseMessageRequest,
  type ShowcaseConversation,
  type ShowcaseConversationsResponse,
  type ShowcaseItemDetail,
  type ShowcaseItemsResponse,
  type ShowcaseMessage,
  type ShowcaseMessagesResponse,
  type UpdateShowcaseItemRequest,
} from '@sosyospark/contracts';

export class ShowcaseApiError extends Error {
  constructor(
    public readonly code: string,
    message?: string,
    public readonly status: number = 400,
  ) {
    super(message || code);
    this.name = 'ShowcaseApiError';
  }
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let errorCode = 'SHOWCASE_REQUEST_FAILED';
    let errorMessage: string | undefined;
    try {
      const errorJson = (await response.json()) as { code?: string; message?: string };
      if (errorJson.code) errorCode = errorJson.code;
      if (errorJson.message) errorMessage = errorJson.message;
    } catch {
      // Non-JSON response
    }
    throw new ShowcaseApiError(errorCode, errorMessage, response.status);
  }
  return (await response.json()) as T;
}

async function jsonFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const requestInit: RequestInit = {
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...init?.headers,
    },
    credentials: 'include',
    ...init,
  };
  if (!init?.method || init.method === 'GET') {
    requestInit.cache = 'no-store';
  }
  const response = await fetch(path, requestInit);
  return handleResponse<T>(response);
}

export async function fetchPublicShowcase(username: string): Promise<ShowcaseItemsResponse> {
  const encoded = encodeURIComponent(username);
  const data = await jsonFetch(`/api/v1/showcase/items/user/${encoded}`);
  return showcaseItemsResponseSchema.parse(data);
}

export async function fetchShowcaseItem(publicId: string): Promise<ShowcaseItemDetail> {
  const encoded = encodeURIComponent(publicId);
  const data = await jsonFetch(`/api/v1/showcase/items/${encoded}`);
  return showcaseItemResponseSchema.parse(data).item;
}

export async function fetchMyShowcase(): Promise<MyShowcaseItemsResponse> {
  const data = await jsonFetch('/api/v1/showcase/items/mine');
  return myShowcaseItemsResponseSchema.parse(data);
}

export async function createShowcaseItem(
  input: CreateShowcaseItemRequest,
): Promise<ShowcaseItemDetail> {
  const body = createShowcaseItemRequestSchema.parse(input);
  const data = await jsonFetch('/api/v1/showcase/items', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return showcaseItemResponseSchema.parse(data).item;
}

export async function updateShowcaseItem(
  publicId: string,
  input: UpdateShowcaseItemRequest,
): Promise<ShowcaseItemDetail> {
  const body = updateShowcaseItemRequestSchema.parse(input);
  const encoded = encodeURIComponent(publicId);
  const data = await jsonFetch(`/api/v1/showcase/items/${encoded}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
  return showcaseItemResponseSchema.parse(data).item;
}

export async function publishShowcaseItem(publicId: string): Promise<ShowcaseItemDetail> {
  const encoded = encodeURIComponent(publicId);
  const data = await jsonFetch(`/api/v1/showcase/items/${encoded}/publish`, {
    method: 'POST',
  });
  return showcaseItemResponseSchema.parse(data).item;
}

export async function reserveShowcaseItem(publicId: string): Promise<ShowcaseItemDetail> {
  const encoded = encodeURIComponent(publicId);
  const data = await jsonFetch(`/api/v1/showcase/items/${encoded}/reserve`, {
    method: 'POST',
  });
  return showcaseItemResponseSchema.parse(data).item;
}

export async function soldShowcaseItem(publicId: string): Promise<ShowcaseItemDetail> {
  const encoded = encodeURIComponent(publicId);
  const data = await jsonFetch(`/api/v1/showcase/items/${encoded}/sold`, {
    method: 'POST',
  });
  return showcaseItemResponseSchema.parse(data).item;
}

export async function archiveShowcaseItem(publicId: string): Promise<ShowcaseItemDetail> {
  const encoded = encodeURIComponent(publicId);
  const data = await jsonFetch(`/api/v1/showcase/items/${encoded}/archive`, {
    method: 'POST',
  });
  return showcaseItemResponseSchema.parse(data).item;
}

export async function uploadShowcaseImage(
  publicId: string,
  file: File,
): Promise<{ imageId: string; sortOrder: number }> {
  const encoded = encodeURIComponent(publicId);
  const response = await fetch(`/api/v1/showcase/items/${encoded}/images`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': file.type || 'image/jpeg',
      'X-Upload-Filename': encodeURIComponent(file.name),
      Accept: 'application/json',
    },
    body: file,
  });
  return handleResponse<{ imageId: string; sortOrder: number }>(response);
}

export async function deleteShowcaseImage(
  publicId: string,
  imageId: string,
): Promise<{ ok: true }> {
  const encodedItem = encodeURIComponent(publicId);
  const encodedImg = encodeURIComponent(imageId);
  const data = await jsonFetch(`/api/v1/showcase/items/${encodedItem}/images/${encodedImg}`, {
    method: 'DELETE',
  });
  return data as { ok: true };
}

export async function createShowcaseConversation(
  input: CreateShowcaseConversationRequest,
): Promise<{ conversation: ShowcaseConversation }> {
  const body = createShowcaseConversationRequestSchema.parse(input);
  const data = await jsonFetch('/api/v1/showcase/conversations', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return data as { conversation: ShowcaseConversation };
}

export async function fetchShowcaseConversations(): Promise<ShowcaseConversationsResponse> {
  const data = await jsonFetch('/api/v1/showcase/conversations');
  return showcaseConversationsResponseSchema.parse(data);
}

export async function fetchShowcaseMessages(
  conversationPublicId: string,
): Promise<ShowcaseMessagesResponse> {
  const encoded = encodeURIComponent(conversationPublicId);
  const data = await jsonFetch(`/api/v1/showcase/conversations/${encoded}`);
  return showcaseMessagesResponseSchema.parse(data);
}

export async function sendShowcaseMessage(
  conversationPublicId: string,
  input: SendShowcaseMessageRequest,
): Promise<ShowcaseMessage> {
  const body = sendShowcaseMessageRequestSchema.parse(input);
  const encoded = encodeURIComponent(conversationPublicId);
  const data = await jsonFetch(`/api/v1/showcase/conversations/${encoded}/messages`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return data as ShowcaseMessage;
}

export async function markShowcaseConversationRead(
  conversationPublicId: string,
): Promise<{ ok: true }> {
  const encoded = encodeURIComponent(conversationPublicId);
  const data = await jsonFetch(`/api/v1/showcase/conversations/${encoded}/read`, {
    method: 'POST',
  });
  return data as { ok: true };
}
