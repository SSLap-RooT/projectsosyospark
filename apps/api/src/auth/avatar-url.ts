export function avatarUrl(userId: string, avatarKey: string | null | undefined): string | null {
  return avatarKey ? `/api/v1/profile/avatar/${userId}` : null;
}
