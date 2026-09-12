import type { SocialCompatibility, UserSummary } from '@sosyospark/contracts';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { IconMapPin } from '../../components/icons';
import { UserAvatar } from '../../components/ui';
import { publicUserPath } from '../auth/routes';
import type { Locale } from '../locale';

export interface PersonLike {
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  location?: { provinceName: string; districtName: string } | null;
}

const compatibilityLabels: Record<
  Locale,
  Record<SocialCompatibility['level'], string>
> = {
  tr: {
    very_compatible: 'Çok Uyumlu',
    compatible: 'Uyumlu',
    some_common_points: 'Bazı Ortak Noktalar',
  },
  en: {
    very_compatible: 'Highly Compatible',
    compatible: 'Compatible',
    some_common_points: 'Some Common Ground',
  },
  de: {
    very_compatible: 'Sehr passend',
    compatible: 'Passend',
    some_common_points: 'Einige Gemeinsamkeiten',
  },
};

const commonPointsLabels: Record<Locale, string> = {
  tr: 'Ortak noktalarınız',
  en: 'Things you have in common',
  de: 'Eure Gemeinsamkeiten',
};

export function SocialCompatibilitySummary({
  compatibility,
  locale,
}: {
  compatibility: SocialCompatibility;
  locale: Locale;
}) {
  return (
    <div className="social-compatibility">
      <span className="social-compatibility__level">
        {compatibilityLabels[locale][compatibility.level]}
      </span>
      {compatibility.commonInterests.length > 0 ? (
        <div className="social-compatibility__common">
          <span>{commonPointsLabels[locale]}</span>
          <ul>
            {compatibility.commonInterests.map((interest) => (
              <li key={interest}>{interest}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

export function toPerson(user: UserSummary): PersonLike {
  return {
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatar.avatarUrl,
    location: user.location,
  };
}

/**
 * Avatar-led people row shared by friends, requests, members and search results.
 */
export function UserRow({
  person,
  locale,
  meta,
  actions,
}: {
  person: PersonLike;
  locale: Locale;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  const href = publicUserPath(locale, person.username);
  return (
    <div className="user-row">
      <UserAvatar name={person.displayName} src={person.avatarUrl} size="md" href={href} />
      <div className="user-row__text">
        <Link className="user-row__name" href={href}>
          {person.displayName}
        </Link>
        <span className="user-row__handle">@{person.username}</span>
        {meta ? (
          <span className="user-row__meta">{meta}</span>
        ) : person.location ? (
          <span className="user-row__meta">
            <IconMapPin size={13} />
            {person.location.districtName} · {person.location.provinceName}
          </span>
        ) : null}
      </div>
      {actions ? <div className="user-row__actions">{actions}</div> : null}
    </div>
  );
}

/** Grid tile variant used for friends previews and discovery grids. */
export function UserCard({
  person,
  locale,
  meta,
  compatibility,
  actions,
}: {
  person: PersonLike;
  locale: Locale;
  meta?: ReactNode;
  compatibility?: ReactNode;
  actions?: ReactNode;
}) {
  const href = publicUserPath(locale, person.username);
  return (
    <article className="user-card">
      <div className="user-card__body">
        <UserAvatar
          name={person.displayName}
          src={person.avatarUrl}
          size="lg"
          href={href}
          className="user-card__avatar"
        />
        <div className="user-card__identity">
          <Link className="user-card__name" href={href}>
            {person.displayName}
          </Link>
          <span className="user-card__handle">@{person.username}</span>
        </div>
      </div>
      {person.location || meta ? (
        <div className="user-card__details">
          {person.location ? (
            <span className="user-card__meta">
              <IconMapPin size={14} />
              <span>
                {person.location.districtName} · {person.location.provinceName}
              </span>
            </span>
          ) : null}
          {meta ? <span className="user-card__meta user-card__meta--context">{meta}</span> : null}
        </div>
      ) : null}
      {compatibility}
      {actions ? <div className="user-card__actions">{actions}</div> : null}
    </article>
  );
}
