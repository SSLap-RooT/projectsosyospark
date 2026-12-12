import { coverUrl } from '../cover-url.js';
export interface ProfileRow {
  userId: string;
  username: string;
  firstName: string;
  lastName: string;
  hideLastName: boolean;
  friendListVisibility?: 'public' | 'friends' | 'private';
  bio: string | null;
  avatarKey: string | null;
  coverKey?: string | null;
  createdAt: Date;
  themePreference?: 'light' | 'dark' | 'system' | null;
}

export interface PrivateProfileDto {
  userId: string;
  username: string;
  firstName: string;
  lastName: string | null;
  displayName: string;
  hideLastName: boolean;
  friendListVisibility?: 'public' | 'friends' | 'private';
  bio: string | null;
  avatarKey: string | null;
  avatarUrl: string | null;
  coverUrl: string | null;
  memberSince: string;
  email: string;
  themePreference: 'light' | 'dark';
}

/**
 * Soyadı gizliyse ilk harfi + yıldız maskesi üretir. Örn: "Şahin" -> "S****".
 */
export function maskLastName(lastName: string): string {
  const trimmed = lastName.trim();
  if (!trimmed) return '';
  const firstChar = trimmed.charAt(0);
  const stars = '*'.repeat(Math.max(1, trimmed.length - 1));
  return `${firstChar}${stars}`;
}

export function toPrivateProfileDto(profile: ProfileRow, email: string): PrivateProfileDto {
  const lastName = profile.hideLastName ? null : profile.lastName;
  const displayName = profile.hideLastName
    ? `${profile.firstName} ${maskLastName(profile.lastName)}`.trim()
    : `${profile.firstName} ${profile.lastName}`.trim();

  return {
    userId: profile.userId,
    username: profile.username,
    firstName: profile.firstName,
    lastName,
    displayName,
    hideLastName: profile.hideLastName,
    friendListVisibility: profile.friendListVisibility ?? 'public',
    bio: profile.bio,
    avatarKey: null,
    avatarUrl: profile.avatarKey ? `/api/v1/profile/avatar/${profile.userId}` : null,
    coverUrl: coverUrl(profile.userId, profile.coverKey),
    memberSince: profile.createdAt.toISOString(),
    email,
    themePreference: profile.themePreference === 'dark' ? 'dark' : 'light',
  };
}
