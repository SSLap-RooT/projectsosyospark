'use client';

import type { UserBadge } from '@sosyospark/contracts';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const [tipPosition, setTipPosition] = useState({ top: 0, left: 0 });

  useLayoutEffect(() => {
    if (!open) return;
    function positionTip() {
      const button = buttonRef.current;
      const tip = tipRef.current;
      if (!button || !tip) return;
      const rect = button.getBoundingClientRect();
      const { width, height } = tip.getBoundingClientRect();
      const below = rect.bottom + 8;
      const top = below + height <= window.innerHeight - 8 ? below : rect.top - height - 8;
      setTipPosition({
        top: Math.max(8, Math.min(top, window.innerHeight - height - 8)),
        left: Math.max(
          8,
          Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 8),
        ),
      });
    }
    positionTip();
    window.addEventListener('resize', positionTip);
    window.addEventListener('scroll', positionTip, true);
    return () => {
      window.removeEventListener('resize', positionTip);
      window.removeEventListener('scroll', positionTip, true);
    };
  }, [open]);

  const showTip = () => setOpen(true);

  return (
    <span className="profile-badge-icon">
      <button
        ref={buttonRef}
        type="button"
        className="profile-badge-icon__button"
        aria-describedby={open ? tipId : undefined}
        aria-expanded={open}
        onMouseEnter={showTip}
        onMouseLeave={() => setOpen(false)}
        onFocus={showTip}
        onBlur={() => setOpen(false)}
        onClick={showTip}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false);
        }}
      >
        {badge.iconUrl ? (
          <img src={badge.iconUrl} alt="" width={36} height={36} />
        ) : (
          <span className="profile-badge-icon__fallback" aria-hidden="true">
            <BadgeGlyph category={badge.category} />
          </span>
        )}
        <span className="ss-sr-only">{badge.name[locale]}</span>
      </button>
      {open
        ? createPortal(
            <span
              ref={tipRef}
              id={tipId}
              role="tooltip"
              className="profile-badge-icon__tip"
              style={{ top: tipPosition.top, left: tipPosition.left }}
            >
              <strong>{badge.name[locale]}</strong>
              <span>{badge.description[locale]}</span>
              <span>
                {messages.social.badgeEarned.replace('{date}', formatDate(badge.earnedAt, locale))}
              </span>
            </span>,
            document.body,
          )
        : null}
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
