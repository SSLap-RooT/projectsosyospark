import Link from 'next/link';
import type {
  PublicCampaignPreview,
  PublicEventPreview,
  PublicGroupPreview,
  PublicOrganizationPreview,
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
  | 'dates';

const LABELS: Record<Locale, Record<LabelKey, string>> = {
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
  },
};

function LoginCta({ locale }: { locale: Locale }) {
  return (
    <p className="ss-note">
      <Link className="ss-button ss-button--primary ss-button--sm" href={authPath(locale, 'login')}>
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
          <LoginCta locale={locale} />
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
          <LoginCta locale={locale} />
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
          <LoginCta locale={locale} />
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
          <LoginCta locale={locale} />
        </div>
      </section>
    </div>
  );
}
