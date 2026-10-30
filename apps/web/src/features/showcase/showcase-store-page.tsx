'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { PublicUserProfile, ShowcaseItemsResponse } from '@sosyospark/contracts';
import {
  EmptyBlock,
  ErrorBlock,
  PageContainer,
  Panel,
  PanelBody,
  PanelHead,
  RetryButton,
  RowSkeleton,
  UserAvatar,
} from '../../components/ui';
import { IconMapPin, IconShoppingBag } from '../../components/icons';
import { formatDate } from '../../components/format';
import { myShowcasePath, publicUserPath } from '../auth/routes';
import { getMessages, type Locale } from '../locale';
import { fetchPublicProfile } from '../social/social-api';
import { fetchPublicShowcase } from './showcase-api';
import { ShowcaseGrid } from './showcase-grid';
const copy = {
  tr: {
    profile: 'Profilini gör',
    search: 'Vitrinde ürün ara',
    products: 'Ürünler',
    about: 'Vitrin hakkında',
    error: 'Vitrin şu anda görüntülenemiyor.',
  },
  en: {
    profile: 'View profile',
    search: 'Search showcase products',
    products: 'Products',
    about: 'About this showcase',
    error: 'This showcase is currently unavailable.',
  },
  de: {
    profile: 'Profil ansehen',
    search: 'Produkte suchen',
    products: 'Produkte',
    about: 'Über dieses Schaufenster',
    error: 'Dieses Schaufenster ist derzeit nicht verfügbar.',
  },
} as const;

/** Full store view; the existing profile tab remains available as a compact preview. */
export function ShowcaseStorePage({ locale, username }: { locale: Locale; username: string }) {
  const messages = getMessages(locale),
    t = copy[locale];
  const [data, setData] = useState<{
    profile: PublicUserProfile;
    showcase: ShowcaseItemsResponse;
  } | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  useEffect(() => {
    let active = true;
    setData(null);
    setError(false);
    setQuery('');
    void Promise.all([fetchPublicProfile(username), fetchPublicShowcase(username)])
      .then(([profile, showcase]) => {
        if (!active) return;
        if (profile.viewer.blockedByViewer || profile.viewer.blocksViewer) {
          setError(true);
          return;
        }
        setData({ profile, showcase });
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [username, attempt]);
  if (error)
    return (
      <PageContainer>
        <ErrorBlock
          title={t.error}
          actions={
            <RetryButton label={messages.shell.retry} onClick={() => setAttempt((n) => n + 1)} />
          }
        />
      </PageContainer>
    );
  if (!data)
    return (
      <PageContainer>
        <Panel>
          <RowSkeleton count={3} />
        </Panel>
      </PageContainer>
    );
  const { profile, showcase } = data;
  const items = showcase.items.filter((item) =>
    ['active', 'reserved', 'sold'].includes(item.status),
  );
  const filtered = items.filter((item) =>
    item.title.toLocaleLowerCase(locale).includes(query.trim().toLocaleLowerCase(locale)),
  );
  return (
    <PageContainer>
      <section className="showcase-store">
        <header className="showcase-store__header">
          <div className="showcase-store__cover">
            {profile.coverUrl ? <img src={profile.coverUrl} alt="" /> : null}
          </div>
          <div className="showcase-store__identity">
            <UserAvatar name={profile.displayName} src={profile.avatar.avatarUrl} size="2xl" />
            <div>
              <p className="ss-muted-text">{messages.showcase.tabShowcase}</p>
              <h1>{profile.displayName}</h1>
              {profile.location ? (
                <p className="showcase-store__location">
                  <IconMapPin size={16} />
                  {profile.location.districtName} · {profile.location.provinceName}
                </p>
              ) : null}
            </div>
            <div className="ss-btn-row">
              <Link
                className="ss-button ss-button--secondary"
                href={publicUserPath(locale, username)}
              >
                {t.profile}
              </Link>
              {showcase.isOwner ? (
                <Link className="ss-button ss-button--primary" href={myShowcasePath(locale)}>
                  {messages.showcase.manageShowcase}
                </Link>
              ) : null}
            </div>
          </div>
        </header>
        <div className="showcase-store__layout">
          <aside>
            <Panel>
              <PanelHead title={t.about} />
              <PanelBody>
                {profile.bio ? <p className="showcase-store__bio">{profile.bio}</p> : null}
                <p className="ss-muted-text">
                  {messages.social.memberSince}: {formatDate(profile.memberSince, locale)}
                </p>
                <p>
                  <IconShoppingBag size={16} /> {items.length} {t.products}
                </p>
              </PanelBody>
            </Panel>
          </aside>
          <div className="showcase-store__products">
            <Panel>
              <PanelBody>
                <label className="ss-label" htmlFor="showcase-store-search">
                  {t.search}
                </label>
                <input
                  id="showcase-store-search"
                  type="search"
                  className="ss-input"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </PanelBody>
            </Panel>
            {filtered.length ? (
              <ShowcaseGrid
                locale={locale}
                messages={messages}
                items={filtered}
                username={username}
              />
            ) : (
              <EmptyBlock
                icon={<IconShoppingBag size={28} />}
                title={messages.showcase.emptyTitle}
                description={messages.showcase.emptyProfileShowcase}
              />
            )}
          </div>
        </div>
      </section>
    </PageContainer>
  );
}
