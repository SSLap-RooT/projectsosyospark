'use client';

import { memberBadgesResponseSchema, type MemberBadge } from '@sosyospark/contracts';
import { useEffect, useState } from 'react';
import { IconCheck, IconLock, IconSparkle, IconVerified } from '../../components/icons';
import {
  EmptyBlock,
  ErrorBlock,
  PageContainer,
  PageHeader,
  RetryButton,
  RowSkeleton,
} from '../../components/ui';
import { formatDate } from '../../components/format';
import { badgeGoal, badgeRequirementCopy } from '../admin/admin-badges-copy';
import type { Locale, Messages } from '../locale';
import styles from './badges-page.module.css';

export function BadgesPage({ locale, messages }: { locale: Locale; messages: Messages }) {
  const [badges, setBadges] = useState<MemberBadge[] | null>(null);
  const [failed, setFailed] = useState(false);
  const copy = {
    tr: {
      lead: 'Rozetlerini keşfet, hangilerine sahip olduğunu ve nasıl kazanıldıklarını gör.',
      all: 'Tüm rozetler',
      owned: 'Kazandıklarım',
      locked: 'Henüz kazanılmadı',
      how: 'Nasıl kazanılır?',
      empty: 'Bu bölümde gösterilecek rozet bulunmuyor.',
      collection: 'Rozet koleksiyonun',
      progress: (earned: number, total: number) => `${total} rozetten ${earned} tanesini kazandın.`,
      categories: {
        event: 'Etkinlik',
        community: 'Topluluk',
        social: 'Sosyal',
        campaign: 'Kampanya',
      },
    },
    en: {
      lead: 'Discover badges, see which you own and how to earn them.',
      all: 'All badges',
      owned: 'Earned',
      locked: 'Not earned yet',
      how: 'How to earn it',
      empty: 'There are no badges to show in this section.',
      collection: 'Your badge collection',
      progress: (earned: number, total: number) => `You have earned ${earned} of ${total} badges.`,
      categories: {
        event: 'Event',
        community: 'Community',
        social: 'Social',
        campaign: 'Campaign',
      },
    },
    de: {
      lead: 'Entdecke Abzeichen und erfahre, welche du besitzt und wie du sie erhältst.',
      all: 'Alle Abzeichen',
      owned: 'Erworben',
      locked: 'Noch nicht erworben',
      how: 'So erhältst du es',
      empty: 'In diesem Bereich gibt es keine Abzeichen.',
      collection: 'Deine Abzeichensammlung',
      progress: (earned: number, total: number) =>
        `Du hast ${earned} von ${total} Abzeichen erworben.`,
      categories: {
        event: 'Veranstaltung',
        community: 'Community',
        social: 'Sozial',
        campaign: 'Kampagne',
      },
    },
  }[locale];
  const [ownedOnly, setOwnedOnly] = useState(false);
  async function load() {
    setFailed(false);
    try {
      const response = await fetch('/api/v1/badges', {
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) throw new Error('load');
      setBadges(memberBadgesResponseSchema.parse(await response.json()).badges);
    } catch {
      setFailed(true);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  const visible = (badges ?? []).filter((badge) => !ownedOnly || badge.earnedAt);
  const earnedCount = badges?.filter((badge) => badge.earnedAt).length ?? 0;
  const totalCount = badges?.length ?? 0;
  const completion = totalCount > 0 ? Math.round((earnedCount / totalCount) * 100) : 0;
  return (
    <PageContainer className={styles.page}>
      <PageHeader title={messages.social.badgesTitle} lead={copy.lead} />
      <section className={styles.overview} aria-labelledby="badge-collection-title">
        <div className={styles.overviewIcon} aria-hidden="true">
          <IconVerified size={28} />
        </div>
        <div className={styles.overviewCopy}>
          <h2 id="badge-collection-title">{copy.collection}</h2>
          <p>{copy.progress(earnedCount, totalCount)}</p>
          <div
            className={styles.progress}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={Math.max(totalCount, 1)}
            aria-valuenow={earnedCount}
            aria-label={copy.collection}
            aria-valuetext={copy.progress(earnedCount, totalCount)}
          >
            <span style={{ width: `${completion}%` }} />
          </div>
        </div>
        <strong className={styles.overviewCount} aria-hidden="true">
          {earnedCount}
          <span>/{totalCount}</span>
        </strong>
      </section>
      <div className={styles.filters} aria-label={messages.social.badgesTitle}>
        <button
          type="button"
          className={!ownedOnly ? styles.filterActive : undefined}
          aria-pressed={!ownedOnly}
          onClick={() => setOwnedOnly(false)}
        >
          {copy.all}
          <span>{totalCount}</span>
        </button>
        <button
          type="button"
          className={ownedOnly ? styles.filterActive : undefined}
          aria-pressed={ownedOnly}
          onClick={() => setOwnedOnly(true)}
        >
          {copy.owned}
          <span>{earnedCount}</span>
        </button>
      </div>
      {failed ? (
        <ErrorBlock
          title={messages.shell.errorTitle}
          description={messages.shell.errorBody}
          actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
        />
      ) : badges === null ? (
        <RowSkeleton count={4} />
      ) : visible.length === 0 ? (
        <EmptyBlock title={messages.social.badgesTitle} description={copy.empty} />
      ) : (
        <ul className={styles.list}>
          {visible.map((badge) => (
            <li key={badge.slug}>
              <article
                className={`${styles.card} ${badge.earnedAt ? styles.earned : styles.locked}`}
              >
                <div className={styles.cardTop}>
                  <div className={styles.icon}>
                    {badge.iconUrl ? (
                      <img src={badge.iconUrl} alt="" width={56} height={56} loading="lazy" />
                    ) : (
                      <IconSparkle size={28} />
                    )}
                  </div>
                  <span className={styles.status}>
                    {badge.earnedAt ? (
                      <>
                        <IconCheck size={16} />
                        {messages.social.badgeEarned.replace(
                          '{date}',
                          formatDate(badge.earnedAt, locale),
                        )}
                      </>
                    ) : (
                      <>
                        <IconLock size={14} />
                        {copy.locked}
                      </>
                    )}
                  </span>
                </div>
                <div className={styles.cardBody}>
                  <span className={styles.category}>{copy.categories[badge.category]}</span>
                  <h2>{badge.name[locale]}</h2>
                  <p className={styles.description}>{badge.description[locale]}</p>
                </div>
                <div className={styles.condition}>
                  <strong>{copy.how}</strong>
                  <p>
                    {badge.requirementType === 'local_news_approved_count' ? (
                      badge.description[locale]
                    ) : (
                      <>
                        {badgeGoal(locale, badge.requirementType, badge.requirementThreshold)}.{' '}
                        {badgeRequirementCopy[locale][badge.requirementType].help}
                      </>
                    )}
                  </p>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
    </PageContainer>
  );
}
