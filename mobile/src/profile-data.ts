export const profileTabs = [
  ['posts', 'Gönderiler'],
  ['about', 'Hakkında'],
  ['friends', 'Arkadaşlar'],
  ['events', 'Etkinlikler'],
  ['groups', 'Gruplar'],
  ['stories', 'Hikâyeler'],
  ['interests', 'İlgi alanları'],
  ['showcase', 'Vitrin'],
] as const;
export type ProfileTab = (typeof profileTabs)[number][0];
export function profilePanelPath(username: string, tab: ProfileTab): string | null {
  const name = encodeURIComponent(username);
  switch (tab) {
    case 'posts':
      return `/api/v1/posts/profile/${name}?limit=10`;
    case 'friends':
      return `/api/v1/users/${name}/friends?limit=20`;
    case 'events':
      return `/api/v1/users/${name}/events`;
    case 'groups':
      return `/api/v1/users/${name}/groups`;
    case 'stories':
      return `/api/v1/stories/users/${name}/archive`;
    case 'showcase':
      return `/api/v1/showcase/items/user/${name}`;
    default:
      return null;
  }
}
export function appendUnique<T>(previous: T[], incoming: T[], key: (item: T) => string): T[] {
  const ids = new Set(previous.map(key));
  return [
    ...previous,
    ...incoming.filter((item) => {
      const id = key(item);
      if (ids.has(id)) return false;
      ids.add(id);
      return true;
    }),
  ];
}
