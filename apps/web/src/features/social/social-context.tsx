import type { PersonSocialContext } from '@sosyospark/contracts';
import type { Messages } from '../locale';

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
}

export function socialContextLines(
  context: PersonSocialContext | null | undefined,
  t: Messages['social'],
): string[] {
  if (!context) return [];
  const lines: string[] = [];
  if (context.mutualFriendsCount > 0) {
    lines.push(fill(t.mutualFriends, { n: context.mutualFriendsCount }));
  }
  if (context.sharedGroupsCount > 0) {
    lines.push(fill(t.sharedGroups, { n: context.sharedGroupsCount }));
  }
  if (context.sharedEventTitle) {
    lines.push(fill(t.sharedEventNamed, { title: context.sharedEventTitle }));
  } else if (context.sharedEventsCount > 0) {
    lines.push(fill(t.sharedEvents, { n: context.sharedEventsCount }));
  }
  return lines;
}

export function SocialContextText({
  context,
  messages,
}: {
  context: PersonSocialContext | null | undefined;
  messages: Messages;
}) {
  const lines = socialContextLines(context, messages.social);
  if (lines.length === 0) return null;
  return <span className="social-context">{lines.join(' · ')}</span>;
}

export function fillSocialLabel(template: string, count: number): string {
  return fill(template, { n: count });
}
