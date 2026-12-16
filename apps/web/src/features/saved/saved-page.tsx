'use client';
import { shareablePlan, planInvitation } from '@sosyospark/contracts';
import { useContinuation } from '../use-continuation';

import type { SavedEntityType, SavedItem } from '@sosyospark/contracts';
import { useEffect, useState } from 'react';
import { EventCard, GroupCard, OrganizationCard } from '../../components/entity-cards';
import {
  EmptyBlock,
  ErrorBlock,
  PageContainer,
  PageHeader,
  Panel,
  RetryButton,
  RowSkeleton,
} from '../../components/ui';
import { CampaignCard } from '../campaigns/campaigns-pages';
import { eventCategoryDisplay } from '../events/events-pages';
import { PostCard } from '../feed/post-card';
import type { Locale, Messages } from '../locale';
import { BookmarkButton } from './bookmark-button';
import { fetchSavedItems } from './saved-api';

const tabs: Array<{ id: 'all' | SavedEntityType; label: (t: Messages['saved']) => string }> = [
  { id: 'all', label: (t) => t.all },
  { id: 'post', label: (t) => t.posts },
  { id: 'event', label: (t) => t.events },
  { id: 'group', label: (t) => t.groups },
  { id: 'organization', label: (t) => t.businesses },
  { id: 'campaign', label: (t) => t.campaigns },
];

export function SavedPage({ locale, messages }: { locale: Locale; messages: Messages }) {
  const t = messages.saved;
  const [tab, setTab] = useState<'all' | SavedEntityType>('all');
  const [items, setItems] = useState<SavedItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const paging = useContinuation(locale);
  const [plans, pick] = useState<string[]>([]);
  const [share, setShare] = useState('');
  async function load(nextPage?: string) {
    const request = paging.start(nextPage);
    if (!nextPage) {
      pick([]);
      setShare('');
    }
    if (!nextPage) setItems(null);
    setError(null);
    try {
      const result = await fetchSavedItems(tab === 'all' ? undefined : tab, nextPage);
      if (!request.active()) return;
      request.done(result.nextCursor);
      setItems((old) =>
        nextPage
          ? [...new Map([...(old ?? []), ...result.items].map((v) => [v.publicId, v])).values()]
          : result.items,
      );
    } catch {
      if (!request.active()) return;
      request.fail();
      if (nextPage) return;
      setError(t.error);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  return (
    <PageContainer>
      <PageHeader title={t.title} lead={t.lead} />
      <div className="ss-chips" role="tablist" aria-label={t.title}>
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`ss-chip${tab === item.id ? ' is-active' : ''}`}
            aria-pressed={tab === item.id}
            onClick={() => setTab(item.id)}
          >
            {item.label(t)}
          </button>
        ))}
      </div>
      {error ? (
        <ErrorBlock
          title={messages.shell.errorTitle}
          description={error}
          actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
        />
      ) : null}
      {items === null && !error ? (
        <Panel>
          <RowSkeleton count={5} />
        </Panel>
      ) : null}
      {items && items.length === 0 ? <EmptyBlock title={t.empty} /> : null}
      {items && items.length > 0 ? (
        <div className="saved-stack">
          {items.some((x) => x.event && shareablePlan(x.event)) ? (
            <details className="ss-card">
              <summary>Arkadaşınla plan yap · {plans.length}/3</summary>
              {items.map(({ event: e }) =>
                e && shareablePlan(e) ? (
                  <p key={e.publicId}>
                    <label>
                      <input
                        type="checkbox"
                        checked={plans.includes(e.slug)}
                        disabled={!plans.includes(e.slug) && plans.length >= 3}
                        onChange={() => {
                          setShare('');
                          pick((prev) =>
                            prev.includes(e.slug)
                              ? prev.filter((s) => s !== e.slug)
                              : [...prev, e.slug].slice(0, 3),
                          );
                        }}
                      />
                      {e.title}
                    </label>
                  </p>
                ) : null,
              )}
              <button
                type="button"
                disabled={!plans.length}
                className="ss-button"
                onClick={() => {
                  const value = planInvitation(window.location.origin, plans);
                  setShare(value);
                  if (navigator.share) void navigator.share({ text: value }).catch(() => {});
                }}
              >
                Hangisine gidelim?
              </button>
              {share ? (
                <textarea aria-label="Paylaşım bağlantıları" readOnly value={share} />
              ) : null}
            </details>
          ) : null}
          {items.map((item) => (
            <SavedItemView
              key={`${item.entityType}:${item.publicId}`}
              item={item}
              locale={locale}
              messages={messages}
            />
          ))}
        </div>
      ) : null}
      {paging.more(load)}
    </PageContainer>
  );
}

function SavedItemView({
  item,
  locale,
  messages,
}: {
  item: SavedItem;
  locale: Locale;
  messages: Messages;
}) {
  if (item.post) {
    return <PostCard post={item.post} locale={locale} messages={messages} allowRepost={false} />;
  }
  if (item.event) {
    return (
      <EventCard
        event={item.event}
        locale={locale}
        messages={messages}
        labels={{
          category: eventCategoryDisplay(
            locale,
            item.event.category.slug,
            item.event.category.nameKey,
          ),
          detail: messages.groups.detail,
          remaining: messages.groups.members,
        }}
        extra={
          <BookmarkButton
            entityType="event"
            publicId={item.event.publicId}
            messages={messages}
            compact
          />
        }
      />
    );
  }
  if (item.group) {
    return (
      <GroupCard
        group={item.group}
        locale={locale}
        messages={messages}
        labels={{
          category: item.group.category.nameKey,
          members: messages.groups.members,
          scope:
            item.group.scope === 'province'
              ? messages.groups.scopeProvince
              : messages.groups.scopeDistrict,
          detail: messages.groups.detail,
        }}
        extra={
          <BookmarkButton
            entityType="group"
            publicId={item.group.publicId}
            messages={messages}
            compact
          />
        }
      />
    );
  }
  if (item.organization) {
    return (
      <OrganizationCard
        organization={item.organization}
        locale={locale}
        labels={{
          type: messages.explore.businesses,
          followers: messages.shell.memberCount,
          detail: messages.shell.viewAll,
        }}
        extra={
          <BookmarkButton
            entityType="organization"
            publicId={item.organization.publicId}
            messages={messages}
            compact
          />
        }
      />
    );
  }
  if (item.campaign) {
    return <CampaignCard campaign={item.campaign} locale={locale} />;
  }
  return null;
}
