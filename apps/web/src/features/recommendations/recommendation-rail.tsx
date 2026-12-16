'use client';

import type { RecommendationItem } from '@sosyospark/contracts';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { EmptyBlock, InlineAlert, Panel, PanelHead, UserAvatar } from '../../components/ui';
import {
  authPath,
  campaignPath,
  eventPath,
  groupPath,
  organizationPath,
  publicUserPath,
} from '../auth/routes';
import type { Locale } from '../locale';
import { cachedRequest } from '../auth/client-request-cache';
import { fetchRecommendations, hideRecommendation } from '../survey/survey-api';

const copy = {
  tr: {
    title: 'Sana özel',
    events: 'Sana önerilen etkinlikler',
    groups: 'Önerilen gruplar',
    view: 'Göz At',
    dismiss: 'Yoksay',
    empty: 'Şu an gösterilecek kişiselleştirilmiş öneri yok.',
    hideError: 'Öneri gizlenirken bir sorun oluştu. Lütfen tekrar deneyin.',
  },
  en: {
    title: 'For you',
    events: 'Events for you',
    groups: 'Suggested groups',
    view: 'View',
    dismiss: 'Dismiss',
    empty: 'No personalized recommendations right now.',
    hideError: 'Failed to hide recommendation. Please try again.',
  },
  de: {
    title: 'Für dich',
    events: 'Veranstaltungen für dich',
    groups: 'Vorgeschlagene Gruppen',
    view: 'Ansehen',
    dismiss: 'Ignorieren',
    empty: 'Gerade keine personalisierten Empfehlungen.',
    hideError: 'Fehler beim Ausblenden der Empfehlung. Bitte versuchen Sie es erneut.',
  },
} as const;

function hrefFor(locale: Locale, item: RecommendationItem) {
  if (item.entityType === 'event' && item.slug) return eventPath(locale, item.slug);
  if (item.entityType === 'group' && item.slug) return groupPath(locale, item.slug);
  if (item.entityType === 'person' && item.slug) return publicUserPath(locale, item.slug);
  if (item.entityType === 'business' && item.slug) return organizationPath(locale, item.slug);
  if (item.entityType === 'campaign') return campaignPath(locale, item.publicId);
  return authPath(locale, 'explore');
}

export function RecommendationRail({
  locale,
  surface = 'rail',
}: {
  locale: Locale;
  surface?: 'rail' | 'discover' | 'calendar';
}) {
  const t = copy[locale];
  const [items, setItems] = useState<RecommendationItem[] | null>(null);
  const [hidingIds, setHidingIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [interestRevision, setInterestRevision] = useState(0);

  useEffect(() => {
    const refresh = () => setInterestRevision((current) => current + 1);
    window.addEventListener('member-interests-updated', refresh);
    return () => window.removeEventListener('member-interests-updated', refresh);
  }, []);

  useEffect(() => {
    let active = true;
    void cachedRequest(`recommendations:${surface}`, 30_000, () =>
      fetchRecommendations(surface, surface === 'discover' ? 12 : 4),
    )
      .then((result) => {
        if (active) setItems(result);
      })
      .catch(() => {
        if (active) setItems([]);
      });
    return () => {
      active = false;
    };
  }, [surface, interestRevision]);

  async function hide(item: RecommendationItem, reason?: string) {
    if (hidingIds.has(item.publicId)) return;
    setHidingIds((prev) => new Set(prev).add(item.publicId));
    setError(null);

    const previousItems = items;
    setItems((current) => (current ?? []).filter((entry) => entry.publicId !== item.publicId));

    try {
      if (reason) await hideRecommendation(item, reason);
      else await hideRecommendation(item);
    } catch {
      setItems(previousItems);
      setError(t.hideError);
    } finally {
      setHidingIds((prev) => {
        const next = new Set(prev);
        next.delete(item.publicId);
        return next;
      });
    }
  }

  if (items === null) return null;
  if (items.length === 0) {
    return surface === 'discover' ? <EmptyBlock title={t.empty} /> : null;
  }

  const events = items.filter((item) => item.entityType === 'event');
  const groups = items.filter((item) => item.entityType === 'group');
  const rest = items.filter((item) => item.entityType !== 'event' && item.entityType !== 'group');

  return (
    <div className="ss-stack">
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {events.length > 0 ? (
        <Panel>
          <PanelHead title={t.events} />
          <ul className="rec-list">
            {events.map((item) => (
              <RecommendationRow
                key={item.publicId}
                locale={locale}
                item={item}
                viewLabel={t.view}
                dismissLabel={t.dismiss}
                isHiding={hidingIds.has(item.publicId)}
                onHide={(reason) => void hide(item, reason)}
              />
            ))}
          </ul>
        </Panel>
      ) : null}
      {groups.length > 0 ? (
        <Panel>
          <PanelHead title={t.groups} />
          <ul className="rec-list">
            {groups.map((item) => (
              <RecommendationRow
                key={item.publicId}
                locale={locale}
                item={item}
                viewLabel={t.view}
                dismissLabel={t.dismiss}
                isHiding={hidingIds.has(item.publicId)}
                onHide={(reason) => void hide(item, reason)}
              />
            ))}
          </ul>
        </Panel>
      ) : null}
      {rest.length > 0 && surface === 'discover' ? (
        <Panel>
          <PanelHead title={t.title} />
          <ul className="rec-list">
            {rest.map((item) => (
              <RecommendationRow
                key={item.publicId}
                locale={locale}
                item={item}
                viewLabel={t.view}
                dismissLabel={t.dismiss}
                isHiding={hidingIds.has(item.publicId)}
                onHide={(reason) => void hide(item, reason)}
              />
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}

function RecommendationRow({
  locale,
  item,
  viewLabel,
  dismissLabel,
  isHiding,
  onHide,
}: {
  locale: Locale;
  item: RecommendationItem;
  viewLabel: string;
  dismissLabel: string;
  isHiding: boolean;
  onHide: (reason?: string) => void;
}) {
  const targetHref = hrefFor(locale, item);

  return (
    <li className="rec-item">
      <div className="rec-item__identity">
        {item.entityType === 'group' ? (
          <UserAvatar name={item.title} src={item.avatarUrl} size="md" />
        ) : null}
        <div className="rec-item__body">
          <Link href={targetHref} className="rec-item__title">
            {item.title}
          </Link>
          {item.reasons[0] ? <p className="rec-item__meta">{item.reasons[0].label}</p> : null}
        </div>
      </div>
      <div className="rec-item__actions">
        {item.entityType === 'event' && locale === 'tr' ? (
          <select
            aria-label="Gizleme nedeni (isteğe bağlı)"
            defaultValue=""
            disabled={isHiding}
            onChange={(e) => {
              if (e.target.value) onHide(e.target.value);
            }}
          >
            <option value="">Neden belirt ve gizle</option>
            <option value="time">Saat uygun değil</option>
            <option value="distance">Çok uzak</option>
            <option value="interest">İlgimi çekmiyor</option>
          </select>
        ) : null}
        <Link href={targetHref} className="ss-button ss-button--sm rec-item__btn-view">
          {viewLabel}
        </Link>
        <button
          type="button"
          className="ss-button ss-button--ghost ss-button--sm rec-item__btn-dismiss"
          disabled={isHiding}
          aria-disabled={isHiding}
          onClick={() => onHide()}
        >
          {dismissLabel}
        </button>
      </div>
    </li>
  );
}
