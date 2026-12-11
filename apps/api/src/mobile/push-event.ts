import type { RealtimeEvent } from '../realtime/realtime.service.js';

export function messagePushEvent(
  event: RealtimeEvent,
): { recipientUserId: string; key: string; data: Record<string, string> } | null {
  if (
    event.channel !== 'message' ||
    !event.recipientUserId ||
    !['message.created', 'group_chat.message.created'].includes(event.type)
  )
    return null;
  const message = event.payload.message as
    { publicId?: unknown; mine?: unknown; deleted?: unknown; body?: unknown } | undefined;
  if (
    !message ||
    message.mine !== false ||
    message.deleted === true ||
    typeof message.body !== 'string' ||
    !message.body.trim() ||
    typeof message.publicId !== 'string'
  )
    return null;
  const data: Record<string, string> = { kind: 'message', messageId: message.publicId };
  if (event.type === 'message.created' && typeof event.payload.conversationPublicId === 'string') {
    data.conversationId = event.payload.conversationPublicId;
  } else if (
    event.type === 'group_chat.message.created' &&
    typeof event.payload.groupSlug === 'string' &&
    typeof event.payload.channelSlug === 'string'
  ) {
    data.groupSlug = event.payload.groupSlug;
    data.channelSlug = event.payload.channelSlug;
  } else return null;
  return { recipientUserId: event.recipientUserId, key: `message:${message.publicId}`, data };
}
