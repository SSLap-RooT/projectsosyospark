import type { Metadata } from 'next';
import { permanentRedirect } from 'next/navigation';
import { cache } from 'react';
import { publicProfilePreviewResponseSchema } from '@sosyospark/contracts';
import { publicUserPath } from '../auth/routes';
import { getMessages, type Locale } from '../locale';
import { loadPublicNews } from '../news/public-news-fetch';
import { NewsCards, publicNewsCopy } from '../news/public-news';
import { JsonLd } from '../seo/json-ld';
import { buildEntityMetadata, profileDescription, profileJsonLd } from '../seo/public-metadata';
import { AuthenticatedAppShell } from '../shell/authenticated-app-shell';
import { PublicProfilePage } from '../social/social-pages';
import { PublicDetailGate, publicApiBase } from './public-detail-gate';
import { PublicProfilePreviewPage } from './public-preview';
import { siteOrigin } from './site-origin';

export type PublicProfileRouteProps = { params: Promise<{ username: string }> };

const loadProfile = cache(async (username: string) => {
  const response = await fetch(`${publicApiBase()}/profiles/${encodeURIComponent(username)}`, {
    cache: 'no-store',
  });
  if (response.status === 404 || response.status === 400) return null;
  if (!response.ok) throw new Error(`Public profile returned HTTP ${response.status}`);
  return publicProfilePreviewResponseSchema.parse(await response.json()).profile;
});

export async function publicProfileMetadata(
  locale: Locale,
  { params }: PublicProfileRouteProps,
): Promise<Metadata> {
  const profile = await loadProfile((await params).username);
  if (!profile) return { robots: { index: false, follow: false } };
  return buildEntityMetadata({
    kind: 'profile',
    locale,
    slug: profile.username,
    title: profile.displayName,
    description: profileDescription({
      locale,
      displayName: profile.displayName,
      bio: profile.bio,
      provinceName: profile.location?.provinceName ?? null,
      memberSince: profile.memberSince,
    }),
    image: profile.coverUrl ?? profile.avatar.avatarUrl,
    type: 'profile',
  });
}

export async function PublicProfileRoute({
  locale,
  params,
}: PublicProfileRouteProps & { locale: Locale }) {
  const { username } = await params;
  const profile = await loadProfile(username);
  if (profile && username !== profile.username) {
    permanentRedirect(publicUserPath(locale, profile.username));
  }
  const messages = getMessages(locale);
  return (
    <>
      {profile ? (
        <JsonLd
          data={profileJsonLd({
            origin: await siteOrigin(),
            locale,
            username: profile.username,
            displayName: profile.displayName,
            description: profile.bio,
            image: profile.coverUrl ?? profile.avatar.avatarUrl,
            dateCreated: profile.memberSince,
          })}
        />
      ) : null}
      <PublicDetailGate
        locale={locale}
        active="profile"
        authed={
          <AuthenticatedAppShell
            locale={locale}
            messages={messages}
            returnPath={publicUserPath(locale, username)}
            active="profile"
          >
            <PublicProfilePage locale={locale} messages={messages} username={username} />
          </AuthenticatedAppShell>
        }
        fetchPreview={async () => {
          if (!profile) return null;
          const articles = await loadPublicNews({ publisher: profile.username, limit: 4 });
          return {
            provinceLabel: profile.location?.provinceName ?? '',
            districtLabel: profile.location?.districtName ?? '',
            node: (
              <PublicProfilePreviewPage locale={locale} preview={profile}>
                {articles?.entries.length ? (
                  <section>
                    <h2>{publicNewsCopy[locale].profileArticles}</h2>
                    <NewsCards locale={locale} items={articles.entries} />
                  </section>
                ) : null}
              </PublicProfilePreviewPage>
            ),
          };
        }}
      />
    </>
  );
}
