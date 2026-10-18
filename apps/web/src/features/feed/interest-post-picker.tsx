'use client';

import type { PostEligibilityResponse } from '@sosyospark/contracts';
import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import { IconChevronRight, IconEdit } from '../../components/icons';
import { authPath } from '../auth/routes';
import type { Locale, Messages } from '../locale';

export function InterestPostPicker({
  eligibility,
  locale,
  messages,
  onSelect,
  onManage,
  compactList = false,
}: {
  eligibility: PostEligibilityResponse;
  locale: Locale;
  messages: Messages;
  onSelect: (publicId: string) => void;
  onManage?: () => void;
  compactList?: boolean;
}) {
  const listId = useId();
  const list = useRef<HTMLUListElement>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const remaining = Math.max(
    0,
    eligibility.interestPostsDailyLimit - eligibility.interestPostsToday,
  );
  const quota = messages.feed.composeRemainingInterestPosts
    .replace('{remaining}', String(remaining))
    .replace('{max}', String(eligibility.interestPostsDailyLimit));
  function scroll(direction: number) {
    const element = list.current;
    if (!element) return;
    element.scrollBy({
      left: direction * Math.max(160, element.clientWidth * 0.8),
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  }
  return (
    <section
      className={`interest-picker${compactList ? ' interest-picker--compact-list' : ''}`}
      aria-label={messages.feed.composeSelectInterest}
    >
      <div className="interest-picker__heading">
        <h3>{messages.feed.composeSelectInterest}</h3>
        <Link
          className="interest-picker__manage"
          href={authPath(locale, 'interestSettings')}
          {...(onManage ? { onClick: onManage } : {})}
        >
          <IconEdit size={15} />
          {messages.feed.composeManageInterests}
        </Link>
      </div>
      <div className="interest-picker__toolbar">
        <p className="interest-picker__quota" role="status">
          {quota}
        </p>
        {!compactList && eligibility.interests.length > 1 ? (
          <div className="interest-picker__navigation">
            <button
              type="button"
              aria-label={messages.feed.composeScrollPrevious}
              aria-controls={listId}
              onClick={() => scroll(-1)}
            >
              <IconChevronRight className="interest-picker__previous" size={18} />
            </button>
            <button
              type="button"
              aria-label={messages.feed.composeScrollNext}
              aria-controls={listId}
              onClick={() => scroll(1)}
            >
              <IconChevronRight size={18} />
            </button>
          </div>
        ) : null}
      </div>
      {eligibility.interests.length === 0 ? (
        <p className="interest-picker__empty">{messages.feed.composeInterestSetup}</p>
      ) : (
        <ul
          className="interest-picker__list"
          id={listId}
          ref={list}
          aria-label={messages.feed.composeSelectInterest}
        >
          {eligibility.interests.map((interest) => (
            <li key={interest.publicId}>
              {compactList ? (
                <label className="interest-picker__option">
                  <input
                    type="radio"
                    name={listId}
                    value={interest.publicId}
                    checked={pendingId === interest.publicId}
                    disabled={remaining <= 0}
                    onChange={() => setPendingId(interest.publicId)}
                  />
                  <span className="interest-picker__name">{interest.name}</span>
                </label>
              ) : (
                <button
                  className="interest-picker__option"
                  type="button"
                  disabled={remaining <= 0}
                  onClick={() => onSelect(interest.publicId)}
                >
                  <span className="event-feed-composer__interest-thumb" aria-hidden="true">
                    {interest.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="interest-picker__name">{interest.name}</span>
                  <IconChevronRight size={16} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {compactList ? (
        <button
          type="button"
          className="ss-button ss-button--primary"
          disabled={
            !pendingId ||
            remaining <= 0 ||
            !eligibility.interests.some((item) => item.publicId === pendingId)
          }
          onClick={() => {
            if (pendingId) onSelect(pendingId);
          }}
        >
          {locale === 'tr' ? 'Devam et' : locale === 'de' ? 'Weiter' : 'Continue'}
        </button>
      ) : null}
    </section>
  );
}
