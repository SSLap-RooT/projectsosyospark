export type PushRoute =
  | { name: 'event'; slug: string }
  | { name: 'ticket'; id: string }
  | { name: 'friends'; incoming: true; requestId?: string }
  | { name: 'notifications' }
  | { name: 'conversation'; id: string }
  | { name: 'showcaseConversation'; id: string }
  | { name: 'groupChat'; group: string; channel: string };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const slug = /^[a-z0-9][a-z0-9-]{0,159}$/;
export function pushRoute(data?: Record<string, unknown> | null): PushRoute {
  if (data == null) return { name: 'notifications' };
  if (data.kind === 'event') {
    if (typeof data.ticketId === 'string' && uuid.test(data.ticketId))
      return { name: 'ticket', id: data.ticketId };
    if (typeof data.slug === 'string' && slug.test(data.slug))
      return { name: 'event', slug: data.slug };
  }
  if (data.kind === 'friend_request')
    return {
      name: 'friends',
      incoming: true,
      requestId:
        typeof data.requestId === 'string' && uuid.test(data.requestId)
          ? data.requestId
          : undefined,
    };
  if (
    data.kind === 'message' &&
    typeof data.showcaseConversationId === 'string' &&
    uuid.test(data.showcaseConversationId)
  )
    return { name: 'showcaseConversation', id: data.showcaseConversationId };
  if (
    data.kind === 'message' &&
    typeof data.conversationId === 'string' &&
    uuid.test(data.conversationId)
  )
    return { name: 'conversation', id: data.conversationId };
  if (
    data.kind === 'message' &&
    typeof data.groupSlug === 'string' &&
    typeof data.channelSlug === 'string' &&
    slug.test(data.groupSlug) &&
    slug.test(data.channelSlug)
  )
    return { name: 'groupChat', group: data.groupSlug, channel: data.channelSlug };
  return { name: 'notifications' };
}
