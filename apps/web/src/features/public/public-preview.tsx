import Link from 'next/link';
import type {
  PublicCampaignPreview,
  PublicEventPreview,
  PublicGroupPreview,
  PublicOrganizationPreview,
  PublicPostPreview,
  PublicProfilePreview,
} from '@sosyospark/contracts';
import { authPath } from '../auth/routes';
import type { Locale } from '../locale';

type LabelKey =
  | 'loginCta'
  | 'venue'
  | 'address'
  | 'capacity'
  | 'members'
  | 'posts'
  | 'verified'
  | 'phone'
  | 'website'
  | 'dates'
  | 'friends'
  | 'interests'
  | 'badges'
  | 'likes'
  | 'comments'
  | 'event'
  | 'memberSince';

const LABELS: Record<Locale, Record<Exclude<LabelKey, 'memberSince'>, string>> &
  Record<Locale, { memberSince: (value: string) => string }> = {
  tr: {
    loginCta: 'Katılmak, takip etmek ve yer almak için giriş yap',
    venue: 'Mekan',
    address: 'Adres',
    capacity: 'Kontenjan',
    members: 'üye',
    posts: 'gönderi',
    verified: 'Doğrulandı',
    phone: 'Telefon',
    website: 'Web sitesi',
    dates: 'Tarih',
    friends: 'arkadaş',
    interests: 'İlgi alanları',
    badges: 'Rozetler',
    likes: 'beğeni',
    comments: 'yorum',
    event: 'Etkinlik',
    memberSince: (value: string) => `Üyelik başlangıcı: ${value}`,
  },
  en: {
    loginCta: 'Log in to join, follow and participate',
    venue: 'Venue',
    address: 'Address',
    capacity: 'Capacity',
    members: 'members',
    posts: 'posts',
    verified: 'Verified',
    phone: 'Phone',
    website: 'Website',
    dates: 'Dates',
    friends: 'friends',
    interests: 'Interests',
    badges: 'Badges',
    likes: 'likes',
    comments: 'comments',
    event: 'Event',
    memberSince: (value: string) => `Member since ${value}`,
  },
  de: {
    loginCta: 'Melde dich an, um beizutreten, zu folgen und teilzunehmen',
    venue: 'Veranstaltungsort',
    address: 'Adresse',
    capacity: 'Kapazität',
    members: 'Mitglieder',
    posts: 'Beiträge',
    verified: 'Verifiziert',
    phone: 'Telefon',
    website: 'Webseite',
    dates: 'Termine',
    friends: 'Freunde',
    interests: 'Interessen',
    badges: 'Abzeichen',
    likes: 'Gefällt-mir-Angaben',
    comments: 'Kommentare',
    event: 'Veranstaltung',
    memberSince: (value: string) => `Mitglied seit ${value}`,
  },
};

/**
 * Logged-out visitors keep reading the page; every action funnels into the
 * login screen and returns here afterwards.
 */
export function loginWithReturn(locale: Locale, returnPath: string): string {
  return `${authPath(locale, 'login')}?returnUrl=${encodeURIComponent(returnPath)}`;
}

function LoginCta({ locale, returnPath }: { locale: Locale; returnPath: string }) {
  return (
    <p className="ss-note">
      <Link
        className="ss-button ss-button--primary ss-button--sm"
        href={loginWithReturn(locale, returnPath)}
      >
        {LABELS[locale].loginCta}
      </Link>
    </p>
  );
}

function Meta({ children }: { children: React.ReactNode }) {
  return <p className="ss-caption">{children}</p>;
}

function Facts({ rows }: { rows: Array<[string, React.ReactNode]> }) {
  return (
    <dl className="ss-dl">
      {rows.map(([term, value]) => (
        <div key={term} className="ss-dl__row">
          <dt>{term}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PublicEventPreviewPage({
  locale,
  preview,
}: {
  locale: Locale;
  preview: PublicEventPreview;
}) {
  const t = LABELS[locale];
  return (
    <div className="ss-page event-page">
      <section className="event-hero">
        {preview.coverUrl ? (
          <div className="event-hero__cover-image">
            <img src={preview.coverUrl} alt={preview.title} loading="eager" />
          </div>
        ) : null}
        <div className="event-hero__body">
          <h1 className="event-hero__title">{preview.title}</h1>
          <Meta>
            {new Date(preview.startsAt).toLocaleString(locale)} · {preview.organizerDisplayName} ·{' '}
            {preview.provinceName}
            {preview.districtName ? ` · ${preview.districtName}` : ''}
          </Meta>
          <p>{preview.description}</p>
          {preview.summary ? <p>{preview.summary}</p> : null}
          {preview.agendaText ? <p>{preview.agendaText}</p> : null}
          <Facts
            rows={[
              [t.venue, preview.venueName ?? '—'],
              [t.address, preview.addressText ?? '—'],
              [t.capacity, `${preview.confirmedCount}/${preview.capacity}`],
            ]}
          />
          <LoginCta locale={locale} returnPath={`/etkinlikler/${preview.slug}`} />
        </div>
      </section>
    </div>
  );
}

export function PublicGroupPreviewPage({
  locale,
  preview,
}: {
  locale: Locale;
  preview: PublicGroupPreview;
}) {
  const t = LABELS[locale];
  return (
    <div className="ss-page event-page">
      <section className="event-hero">
        {preview.coverUrl ? (
          <div className="event-hero__cover-image">
            <img src={preview.coverUrl} alt={preview.name} loading="eager" />
          </div>
        ) : null}
        <div className="event-hero__body">
          <h1 className="event-hero__title">{preview.name}</h1>
          <Meta>
            {preview.memberCount} {t.members} · {preview.postCount} {t.posts}
          </Meta>
          <p>{preview.description}</p>
          <LoginCta locale={locale} returnPath={`/gruplar/${preview.slug}`} />
        </div>
      </section>
    </div>
  );
}

export function PublicOrganizationPreviewPage({
  locale,
  preview,
}: {
  locale: Locale;
  preview: PublicOrganizationPreview;
}) {
  const t = LABELS[locale];
  return (
    <div className="ss-page event-page">
      <section className="event-hero">
        {preview.coverUrl ? (
          <div className="event-hero__cover-image">
            <img src={preview.coverUrl} alt={preview.displayName} loading="eager" />
          </div>
        ) : null}
        <div className="event-hero__body">
          <h1 className="event-hero__title">{preview.displayName}</h1>
          <Meta>
            {preview.provinceName} · {preview.districtName}
            {preview.verified ? ` · ${t.verified}` : ''}
          </Meta>
          {preview.description ? <p>{preview.description}</p> : null}
          <Facts
            rows={[
              ...(preview.addressText
                ? [[t.address, preview.addressText] as [string, React.ReactNode]]
                : []),
              ...(preview.publicPhone
                ? [[t.phone, preview.publicPhone] as [string, React.ReactNode]]
                : []),
              ...(preview.websiteUrl
                ? [
                    [
                      t.website,
                      <a key="w" href={preview.websiteUrl} rel="noopener noreferrer nofollow">
                        {preview.websiteUrl}
                      </a>,
                    ] as [string, React.ReactNode],
                  ]
                : []),
            ]}
          />
          <LoginCta locale={locale} returnPath={`/isletmeler/${preview.slug}`} />
        </div>
      </section>
    </div>
  );
}

export function PublicCampaignPreviewPage({
  locale,
  preview,
}: {
  locale: Locale;
  preview: PublicCampaignPreview;
}) {
  const t = LABELS[locale];
  return (
    <div className="ss-page event-page">
      <section className="event-hero">
        {preview.imageUrl ? (
          <div className="event-hero__cover-image">
            <img src={preview.imageUrl} alt={preview.title} loading="eager" />
          </div>
        ) : null}
        <div className="event-hero__body">
          <h1 className="event-hero__title">{preview.title}</h1>
          <Meta>
            {preview.organizationName} · {preview.provinceName}
            {preview.districtName ? ` · ${preview.districtName}` : ''}
          </Meta>
          <p>{preview.description}</p>
          <p>{preview.benefitText}</p>
          <p className="ss-note">{preview.termsText}</p>
          <Facts
            rows={[
              [
                t.dates,
                `${new Date(preview.startsAt).toLocaleDateString(locale)} – ${new Date(preview.endsAt).toLocaleDateString(locale)}`,
              ],
            ]}
          />
          <LoginCta locale={locale} returnPath={`/kampanyalar/${preview.publicId}`} />
        </div>
      </section>
    </div>
  );
}

export function PublicProfilePreviewPage({
  locale,
  preview,
}: {
  locale: Locale;
  preview: PublicProfilePreview;
}) {
  const t = LABELS[locale];
  return (
    <div className="ss-page event-page">
      <section className="event-hero">
        {preview.coverUrl ? (
          <div className="event-hero__cover-image">
            <img src={preview.coverUrl} alt={preview.displayName} loading="eager" />
          </div>
        ) : null}
        <div className="event-hero__body">
          <h1 className="event-hero__title">{preview.displayName}</h1>
          <Meta>
            @{preview.username}
            {preview.location
              ? ` · ${preview.location.provinceName} · ${preview.location.districtName}`
              : ''}
            {preview.friendCount !== null ? ` · ${preview.friendCount} ${t.friends}` : ''}
          </Meta>
          {preview.bio ? <p>{preview.bio}</p> : null}
          {preview.interests.length ? (
            <Facts rows={[[t.interests, preview.interests.map((item) => item.name).join(', ')]]} />
          ) : null}
          {preview.badges.length ? (
            <Facts
              rows={[[t.badges, preview.badges.map((badge) => badge.name[locale]).join(', ')]]}
            />
          ) : null}
          <Meta>{t.memberSince(new Date(preview.memberSince).toLocaleDateString(locale))}</Meta>
          <LoginCta locale={locale} returnPath={`/kullanici/${preview.username}`} />
        </div>
      </section>
    </div>
  );
}

export function PublicPostPreviewPage({
  locale,
  preview,
}: {
  locale: Locale;
  preview: PublicPostPreview;
}) {
  const t = LABELS[locale];
  return (
    <div className="ss-page event-page">
      <section className="event-hero">
        <div className="event-hero__body">
          <h1 className="event-hero__title">{preview.author.displayName}</h1>
          <Meta>
            @{preview.author.username} · {new Date(preview.publishedAt).toLocaleString(locale)} ·{' '}
            {preview.provinceName}
            {preview.districtName ? ` · ${preview.districtName}` : ''}
            {preview.organization ? ` · ${preview.organization.name}` : ''}
          </Meta>
          {preview.body ? <p>{preview.body}</p> : null}
          {preview.event ? (
            <Meta>
              {t.event}: {preview.event.title}
            </Meta>
          ) : null}
          {preview.media.map((item) =>
            item.mediaType === 'image' ? (
              <img key={item.id} src={item.url} alt="" loading="lazy" />
            ) : (
              <video key={item.id} src={item.url} controls preload="metadata" />
            ),
          )}
          <Meta>
            {preview.likeCount} {t.likes} · {preview.commentCount} {t.comments}
          </Meta>
          <LoginCta locale={locale} returnPath={`/gonderi/${preview.publicId}`} />
        </div>
      </section>
    </div>
  );
}
