'use client';

import type { UserBadge } from '@sosyospark/contracts';
import { useId, useState } from 'react';
import { formatDate } from '../../components/format';
import { IconCalendar, IconCheck, IconGroups, IconTag, IconUsers } from '../../components/icons';
import type { Locale, Messages } from '../locale';

export function ProfileBadgeRow({
  locale,
  messages,
  badges,
}: {
  locale: Locale;
  messages: Messages;
  badges: UserBadge[];
}) {
  if (badges.length === 0) return null;

  return (
    <div className="profile-badges">
      <p className="profile-badges__title">{messages.social.badgesTitle}</p>
      <ul className="profile-badges__row">
        {badges.map((badge) => (
          <li key={badge.slug}>
            <BadgeIconButton locale={locale} messages={messages} badge={badge} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function BadgeIconButton({
  locale,
  messages,
  badge,
}: {
  locale: Locale;
  messages: Messages;
  badge: UserBadge;
}) {
  const tipId = useId();
  const [open, setOpen] = useState(false);

  return (
    <span className="profile-badge-icon">
      <button
        type="button"
        className="profile-badge-icon__button"
        aria-describedby={open ? tipId : undefined}
        aria-expanded={open}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((value) => !value)}
      >
        {badge.iconUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={badge.iconUrl} alt="" width={36} height={36} />
        ) : (
          <span className="profile-badge-icon__fallback" aria-hidden="true">
            <BadgeGlyph category={badge.category} />
          </span>
        )}
        <span className="ss-sr-only">{badge.name[locale]}</span>
      </button>
      {open ? (
        <span id={tipId} role="tooltip" className="profile-badge-icon__tip">
          <strong>{badge.name[locale]}</strong>
          <span>{badge.description[locale]}</span>
          <span>
            {messages.social.badgeEarned.replace('{date}', formatDate(badge.earnedAt, locale))}
          </span>
        </span>
      ) : null}
    </span>
  );
}

function BadgeGlyph({ category }: { category: UserBadge['category'] }) {
  if (category === 'event') return <IconCalendar size={18} />;
  if (category === 'community') return <IconGroups size={18} />;
  if (category === 'campaign') return <IconTag size={18} />;
  if (category === 'social') return <IconUsers size={18} />;
  return <IconCheck size={18} />;
}
