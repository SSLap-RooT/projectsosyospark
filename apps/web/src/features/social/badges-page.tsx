'use client';

import { memberBadgesResponseSchema, type MemberBadge } from '@sosyospark/contracts';
import { useEffect, useState } from 'react';
import { IconCheck, IconSparkle } from '../../components/icons';
import {
  EmptyBlock,
  ErrorBlock,
  PageContainer,
  PageHeader,
  Panel,
  PanelBody,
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
    },
    en: {
      lead: 'Discover badges, see which you own and how to earn them.',
      all: 'All badges',
      owned: 'Earned',
      locked: 'Not earned yet',
      how: 'How to earn it',
      empty: 'There are no badges to show in this section.',
    },
    de: {
      lead: 'Entdecke Abzeichen und erfahre, welche du besitzt und wie du sie erhältst.',
      all: 'Alle Abzeichen',
      owned: 'Erworben',
      locked: 'Noch nicht erworben',
      how: 'So erhältst du es',
      empty: 'In diesem Bereich gibt es keine Abzeichen.',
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
  return (
    <PageContainer>
      <PageHeader title={messages.social.badgesTitle} lead={copy.lead} />
      <div className="ss-btn-row" aria-label={messages.social.badgesTitle}>
        <button
          className="ss-button ss-button--secondary"
          aria-pressed={!ownedOnly}
          onClick={() => setOwnedOnly(false)}
        >
          {copy.all} ({badges?.length ?? 0})
        </button>
        <button
          className="ss-button ss-button--secondary"
          aria-pressed={ownedOnly}
          onClick={() => setOwnedOnly(true)}
        >
          {copy.owned} ({badges?.filter((badge) => badge.earnedAt).length ?? 0})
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
              <Panel>
                <PanelBody>
                  <div className={styles.heading}>
                    {badge.iconUrl ? (
                      <img src={badge.iconUrl} alt="" width={44} height={44} loading="lazy" />
                    ) : (
                      <IconSparkle size={36} />
                    )}
                    <h2>{badge.name[locale]}</h2>
                  </div>
                  <p className={styles.status}>
                    {badge.earnedAt ? (
                      <>
                        <IconCheck size={16} />
                        {messages.social.badgeEarned.replace(
                          '{date}',
                          formatDate(badge.earnedAt, locale),
                        )}
                      </>
                    ) : (
                      copy.locked
                    )}
                  </p>
                  <p>{badge.description[locale]}</p>
                  <p className={styles.condition}>
                    <strong>{copy.how}</strong>
                    <br />
                    {badge.requirementType === 'local_news_approved_count' ? (
                      badge.description[locale]
                    ) : (
                      <>
                        {badgeGoal(locale, badge.requirementType, badge.requirementThreshold)}.{' '}
                        {badgeRequirementCopy[locale][badge.requirementType].help}
                      </>
                    )}
                  </p>
                </PanelBody>
              </Panel>
            </li>
          ))}
        </ul>
      )}
    </PageContainer>
  );
}
