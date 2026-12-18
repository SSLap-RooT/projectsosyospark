'use client';

import { IconClock, IconMapPin, IconTicket } from '../../components/icons';
import type { ReactNode } from 'react';
import { DEFAULT_EVENT_COVER } from '@sosyospark/contracts';
import type {
  PublicBusinessCatalog,
  PublicCampaignPreview,
  PublicEventPreview,
  PublicGroupPreview,
  PublicOrganizationPreview,
  PublicPostPreview,
  PublicProfilePreview,
} from '@sosyospark/contracts';
import { UserAvatar } from '../../components/ui';
import { formatMoney } from '../../components/format';
import { StatusBadge } from '../../components/status-badge';
import { authPath, campaignPath, organizationPath, publicUserPath } from '../auth/routes';
import { eventCategoryDisplay } from '../events/events-pages';
import { getMessages } from '../locale/messages';
import {
  GuestActionProvider,
  GuestButton,
  GuestLink,
  GuestProfileTabs,
  GuestTabs,
} from './guest-login-dialog';
import type { Locale } from '../locale';
import businessStyles from './public-business-catalog.module.css';

/**
 * Real <a> to another public entity. GuestLink is a button that opens the login
 * dialog, so on its own it gives a crawler no edge to follow.
 */
function EntityLink({
  href,
  children,
  className,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <a className={className ?? 'ss-link'} href={href}>
      {children}
    </a>
  );
}

type Copy = {
  about: string;
  agenda: string;
  posts: string;
  postsEmpty: string;
  participation: string;
  capacity: string;
  deadline: string;
  fee: string;
  free: string;
  attendance: string;
  attendanceSelf: string;
  location: string;
  venue: string;
  address: string;
  province: string;
  participants: string;
  join: string;
  tickets: string;
  pastEvent: string;
  aboutGroup: string;
  members: string;
  groupPosts: string;
  joinNote: string;
  follow: string;
  followers: string;
  verified: string;
  message: string;
  addressLabel: string;
  phone: string;
  website: string;
  aboutBusiness: string;
  getCode: string;
  visitBusiness: string;
  terms: string;
  how: string;
  how1: string;
  how2: string;
  how3: string;
  tabPosts: string;
  tabAbout: string;
  tabMembers: string;
  tabEvents: string;
  tabAnnouncements: string;
  tabCampaigns: string;
  tabMenu: string;
  tabFacilities: string;
  tabGallery: string;
  tabReviews: string;
  memberSince: string;
  friends: string;
  interests: string;
  badges: string;
  likes: string;
  comments: string;
  addFriend: string;
  tabProfileFriends: string;
  tabProfileGroups: string;
  tabProfileInterests: string;
  none: string;
  backToCampaigns: string;
  categories: {
    food: string;
    beverage: string;
    retail: string;
    services: string;
    events: string;
    other: string;
  };
};

const COPY: Record<Locale, Copy> = {
  tr: {
    about: 'Etkinlik hakkında',
    agenda: 'Neler olacak?',
    posts: 'Gönderiler',
    postsEmpty: 'Henüz gönderi yok.',
    participation: 'Katılım bilgisi',
    capacity: 'Kontenjan',
    deadline: 'Son kayıt',
    fee: 'Ücret',
    free: 'Ücretsiz',
    attendance: 'Katılım biçimi',
    attendanceSelf: 'Katılımcı kendisi işaretler',
    location: 'Konum ve mekan',
    venue: 'Mekan',
    address: 'Adres',
    province: 'İl',
    participants: 'Katılımcılar',
    join: 'Katıl',
    tickets: 'Biletlerim',
    pastEvent: 'Etkinlik sona erdi',
    aboutGroup: 'Grup hakkında',
    members: 'üye',
    groupPosts: 'gönderi',
    joinNote: 'Gruba katılarak paylaşım yapabilirsin.',
    follow: 'Takip et',
    followers: 'takipçi',
    verified: 'Onaylı',
    message: 'Mesaj gönder',
    addressLabel: 'Adres',
    phone: 'Telefon',
    website: 'Web sitesi',
    aboutBusiness: 'Hakkında',
    getCode: 'Kodu al',
    visitBusiness: 'İşletmeye git',
    terms: 'Kullanım şartları',
    how: 'Nasıl kullanılır',
    how1: 'Kampanyaya katılın ve kodunuzu alın.',
    how2: 'Kodu işletmede gösterin.',
    how3: 'İndirimi kullanın.',
    tabPosts: 'Gönderiler',
    tabAbout: 'Hakkında',
    tabMembers: 'Üyeler',
    tabEvents: 'Etkinlikler',
    tabAnnouncements: 'Duyurular',
    tabCampaigns: 'Kampanyalar',
    tabMenu: 'Menü',
    tabFacilities: 'Olanaklar',
    tabGallery: 'Galeri',
    tabReviews: 'Değerlendirmeler',
    memberSince: 'Üyelik başlangıcı',
    friends: 'arkadaş',
    interests: 'İlgi alanları',
    badges: 'Rozetler',
    likes: 'beğeni',
    comments: 'yorum',
    addFriend: 'Arkadaş ekle',
    tabProfileFriends: 'Arkadaşlar',
    tabProfileGroups: 'Gruplar',
    tabProfileInterests: 'İlgi alanları',
    none: '—',
    backToCampaigns: 'Kampanyalar',
    categories: {
      food: 'Yeme-içme',
      beverage: 'İçecek',
      retail: 'Perakende',
      services: 'Hizmet',
      events: 'Etkinlik',
      other: 'Diğer',
    },
  },
  en: {
    about: 'About this event',
    agenda: 'What happens',
    posts: 'Posts',
    postsEmpty: 'No posts yet.',
    participation: 'Participation',
    capacity: 'Capacity',
    deadline: 'Registration deadline',
    fee: 'Fee',
    free: 'Free',
    attendance: 'Attendance',
    attendanceSelf: 'Attendee marks themselves',
    location: 'Location and venue',
    venue: 'Venue',
    address: 'Address',
    province: 'Province',
    participants: 'Participants',
    join: 'Join',
    tickets: 'My tickets',
    pastEvent: 'This event has ended',
    aboutGroup: 'About this group',
    members: 'members',
    groupPosts: 'posts',
    joinNote: 'Join the group to post here.',
    follow: 'Follow',
    followers: 'followers',
    verified: 'Verified',
    message: 'Send message',
    addressLabel: 'Address',
    phone: 'Phone',
    website: 'Website',
    aboutBusiness: 'About',
    getCode: 'Get the code',
    visitBusiness: 'View business',
    terms: 'Terms of use',
    how: 'How to use',
    how1: 'Join the campaign and get your code.',
    how2: 'Show the code at the business.',
    how3: 'Use the discount.',
    tabPosts: 'Posts',
    tabAbout: 'About',
    tabMembers: 'Members',
    tabEvents: 'Events',
    tabAnnouncements: 'Announcements',
    tabCampaigns: 'Campaigns',
    tabMenu: 'Menu',
    tabFacilities: 'Facilities',
    tabGallery: 'Gallery',
    tabReviews: 'Reviews',
    memberSince: 'Member since',
    friends: 'friends',
    interests: 'Interests',
    badges: 'Badges',
    likes: 'likes',
    comments: 'comments',
    addFriend: 'Add friend',
    tabProfileFriends: 'Friends',
    tabProfileGroups: 'Groups',
    tabProfileInterests: 'Interests',
    none: '—',
    backToCampaigns: 'Campaigns',
    categories: {
      food: 'Food',
      beverage: 'Drinks',
      retail: 'Retail',
      services: 'Services',
      events: 'Events',
      other: 'Other',
    },
  },
  de: {
    about: 'Über diese Veranstaltung',
    agenda: 'Was passiert',
    posts: 'Beiträge',
    postsEmpty: 'Noch keine Beiträge.',
    participation: 'Teilnahme',
    capacity: 'Kapazität',
    deadline: 'Anmeldeschluss',
    fee: 'Gebühr',
    free: 'Kostenlos',
    attendance: 'Teilnahmeart',
    attendanceSelf: 'Teilnehmende markieren sich selbst',
    location: 'Ort und Veranstaltungsort',
    venue: 'Veranstaltungsort',
    address: 'Adresse',
    province: 'Provinz',
    participants: 'Teilnehmende',
    join: 'Beitreten',
    tickets: 'Meine Tickets',
    pastEvent: 'Die Veranstaltung ist beendet',
    aboutGroup: 'Über diese Gruppe',
    members: 'Mitglieder',
    groupPosts: 'Beiträge',
    joinNote: 'Tritt der Gruppe bei, um hier zu posten.',
    follow: 'Folgen',
    followers: 'Follower',
    verified: 'Verifiziert',
    message: 'Nachricht senden',
    addressLabel: 'Adresse',
    phone: 'Telefon',
    website: 'Webseite',
    aboutBusiness: 'Über',
    getCode: 'Code holen',
    visitBusiness: 'Zum Betrieb',
    terms: 'Nutzungsbedingungen',
    how: 'So funktioniert es',
    how1: 'An der Kampagne teilnehmen und den Code erhalten.',
    how2: 'Den Code im Betrieb zeigen.',
    how3: 'Den Rabatt nutzen.',
    tabPosts: 'Beiträge',
    tabAbout: 'Über',
    tabMembers: 'Mitglieder',
    tabEvents: 'Veranstaltungen',
    tabAnnouncements: 'Ankündigungen',
    tabCampaigns: 'Kampagnen',
    tabMenu: 'Menü',
    tabFacilities: 'Ausstattung',
    tabGallery: 'Galerie',
    tabReviews: 'Bewertungen',
    memberSince: 'Mitglied seit',
    friends: 'Freunde',
    interests: 'Interessen',
    badges: 'Abzeichen',
    likes: 'Gefällt-mir',
    comments: 'Kommentare',
    addFriend: 'Freund hinzufügen',
    tabProfileFriends: 'Freunde',
    tabProfileGroups: 'Gruppen',
    tabProfileInterests: 'Interessen',
    none: '—',
    backToCampaigns: 'Kampagnen',
    categories: {
      food: 'Essen',
      beverage: 'Getränke',
      retail: 'Einzelhandel',
      services: 'Dienste',
      events: 'Events',
      other: 'Sonstiges',
    },
  },
};

function formatDate(value: string, locale: Locale): string {
  return new Date(value).toLocaleDateString(locale === 'tr' ? 'tr-TR' : locale, {
    timeZone: 'Europe/Istanbul',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatDateTime(value: string, locale: Locale): string {
  return new Date(value).toLocaleString(locale === 'tr' ? 'tr-TR' : locale, {
    timeZone: 'Europe/Istanbul',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Category keys are seeded as translation keys; unknown slugs must still read as words. */
function categoryFallback(nameKey: string, slug: string): string {
  const tail = nameKey.split('.').pop() ?? slug;
  return tail
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .replace(/^./, (char) => char.toUpperCase());
}

function Panel({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section className="ss-panel" id={id}>
      <div className="ss-panel__head">
        <h2>{title}</h2>
      </div>
      <div className="ss-panel__body">{children}</div>
    </section>
  );
}

function Facts({ rows }: { rows: Array<[string, React.ReactNode]> }) {
  return (
    <dl className="event-facts">
      {rows.map(([term, value]) => (
        <div key={term}>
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
  const t = COPY[locale];
  const now = Date.now();
  const closed =
    preview.status !== 'published' ||
    Date.parse(preview.registrationDeadline) < now ||
    (preview.eventType === 'scheduled'
      ? Date.parse(preview.startsAt) <= now
      : Date.parse(preview.startsAt) > now);
  const lang = locale === 'tr' ? 0 : locale === 'en' ? 1 : 2;
  const attendance = {
    self_present: t.attendanceSelf,
    event_code: ['Etkinlik kodu', 'Event code', 'Veranstaltungscode'][lang],
    organizer: ['Organizatör onayı', 'Organizer confirmation', 'Bestätigung durch Veranstalter'][
      lang
    ],
    ticket: ['Kişisel bilet', 'Personal ticket', 'Persönliches Ticket'][lang],
  }[preview.attendanceMode ?? 'organizer'];
  const method = preview.attendanceMode ? attendance : '—';
  const ended = preview.status === 'completed' || Date.parse(preview.endsAt) <= Date.now();
  const filled = Math.min(
    100,
    Math.round((preview.confirmedCount / Math.max(preview.capacity, 1)) * 100),
  );
  return (
    <GuestActionProvider locale={locale} returnPath={`/etkinlikler/${preview.slug}`}>
      <div className="ss-page event-page">
        <section className="event-hero">
          <div className="event-hero__cover-image">
            <img
              src={preview.coverUrl || DEFAULT_EVENT_COVER}
              alt={preview.title}
              width={1200}
              height={525}
            />
          </div>
          <div className="event-hero__body">
            <div className="event-hero__tags">
              <span className="ss-tag ss-tag--brand">
                {eventCategoryDisplay(locale, preview.categorySlug, preview.categoryNameKey)}
              </span>
              <span className="ss-tag">{t.free}</span>
              <span className="ss-tag ss-tag--brand">{method}</span>
            </div>
            <h1 className="event-hero__title">{preview.title}</h1>
            <div className="event-hero__meta">
              <span>
                {preview.organizerGroupSlug ? (
                  <EntityLink href={`/gruplar/${preview.organizerGroupSlug}`}>
                    <strong>{preview.organizerDisplayName}</strong>
                  </EntityLink>
                ) : preview.organizerUsername ? (
                  <EntityLink href={`/kullanici/${preview.organizerUsername}`}>
                    <strong>{preview.organizerDisplayName}</strong>
                  </EntityLink>
                ) : (
                  <strong>{preview.organizerDisplayName}</strong>
                )}
              </span>
              <span>{formatDateTime(preview.startsAt, locale)}</span>
              <span>{preview.venueName ?? preview.provinceName}</span>
              <span>
                {preview.confirmedCount} / {preview.capacity}
              </span>
            </div>
            <div className="event-hero__actions">
              {ended ? (
                <span className="ss-tag">{t.pastEvent}</span>
              ) : closed ? (
                <span className="ss-tag">
                  {['Kayıt kapandı', 'Registration closed', 'Anmeldung geschlossen'][lang]}
                </span>
              ) : (
                <>
                  <GuestButton>
                    {preview.remainingCapacity === 0
                      ? ['Yedek sıraya gir', 'Join waitlist', 'Zur Warteliste'][lang]
                      : t.join}
                  </GuestButton>
                  <GuestLink>{t.tickets}</GuestLink>
                </>
              )}
            </div>
          </div>
        </section>

        <div className="event-layout">
          <div className="event-layout__main">
            {preview.summary || preview.description ? (
              <Panel title={t.about}>
                {preview.summary ? <p className="event-section__lead">{preview.summary}</p> : null}
                {preview.description ? (
                  <p className="event-section__prose">{preview.description}</p>
                ) : null}
              </Panel>
            ) : null}

            {preview.agendaText ? (
              <Panel title={t.agenda}>
                <p className="event-section__prose">{preview.agendaText}</p>
              </Panel>
            ) : null}

            <Panel title={t.posts}>
              <GuestLink>
                {locale === 'tr'
                  ? 'Gönderileri görmek için giriş yap'
                  : locale === 'en'
                    ? 'Sign in to see posts'
                    : 'Anmelden, um Beiträge zu sehen'}
              </GuestLink>
            </Panel>
          </div>

          <aside className="event-layout__aside">
            <Panel title={t.participation}>
              <Facts
                rows={[
                  [t.capacity, `${preview.confirmedCount} / ${preview.capacity}`],
                  [t.deadline, formatDateTime(preview.registrationDeadline, locale)],
                  [t.fee, t.free],
                  [t.attendance, method],
                ]}
              />
              <div className="capacity" style={{ marginTop: '0.75rem' }}>
                <div className="ss-progress">
                  <span className="ss-progress__bar" style={{ width: `${filled}%` }} />
                </div>
              </div>
            </Panel>

            <Panel title={t.location}>
              <Facts
                rows={[
                  [t.venue, preview.venueName ?? t.none],
                  [t.address, preview.addressText ?? t.none],
                  [
                    t.province,
                    `${preview.districtName ? `${preview.districtName} · ` : ''}${preview.provinceName}`,
                  ],
                ]}
              />
            </Panel>

            <Panel title={t.participants}>
              <ul className="event-people">
                <li>
                  <UserAvatar name={preview.organizerDisplayName} size="sm" />
                  {preview.organizerGroupSlug ? (
                    <EntityLink href={`/gruplar/${preview.organizerGroupSlug}`}>
                      {preview.organizerDisplayName}
                    </EntityLink>
                  ) : preview.organizerUsername ? (
                    <EntityLink href={`/kullanici/${preview.organizerUsername}`}>
                      {preview.organizerDisplayName}
                    </EntityLink>
                  ) : (
                    <span>{preview.organizerDisplayName}</span>
                  )}
                </li>
              </ul>
            </Panel>
          </aside>
        </div>
      </div>
    </GuestActionProvider>
  );
}

export function PublicGroupPreviewPage({
  locale,
  preview,
}: {
  locale: Locale;
  preview: PublicGroupPreview;
}) {
  const t = COPY[locale];
  return (
    <GuestActionProvider locale={locale} returnPath={`/gruplar/${preview.slug}`}>
      <div className="ss-page">
        <section className="detail">
          <div className="detail__hero">
            <div className="detail__cover">
              {preview.coverUrl ? (
                <img src={preview.coverUrl} alt="" width={1200} height={200} />
              ) : null}
            </div>
            <div className="detail__main">
              <div className="detail__topline">
                <div className="detail__avatar detail__avatar--group">
                  <UserAvatar name={preview.name} src={preview.avatarUrl} size="2xl" ring />
                </div>
                <div className="detail__ident">
                  <h1 className="detail__title">{preview.name}</h1>
                  <div className="detail__facts">
                    <span>{categoryFallback(preview.categoryNameKey, preview.categorySlug)}</span>
                    <span>
                      <strong>{preview.memberCount}</strong> {t.members}
                    </span>
                    <span>
                      <strong>{preview.postCount}</strong> {t.groupPosts}
                    </span>
                  </div>
                </div>
                <div className="detail__actions">
                  <GuestButton>{t.join}</GuestButton>
                </div>
              </div>
            </div>
          </div>

          <GuestTabs
            label={preview.name}
            items={[
              { id: 'posts', label: t.tabPosts },
              { id: 'about', label: t.tabAbout },
              { id: 'members', label: t.tabMembers },
              { id: 'events', label: t.tabEvents },
            ]}
          />
        </section>

        <div className="profile-layout">
          <aside className="profile-aside">
            <Panel title={t.aboutGroup}>
              <p className="ss-head__lead" style={{ margin: 0 }}>
                {preview.description}
              </p>
            </Panel>
          </aside>
          <div className="profile-timeline">
            <p className="ss-note">{t.joinNote}</p>
            <Panel title={t.posts}>
              <GuestLink>
                {locale === 'tr'
                  ? 'Gönderileri görmek için giriş yap'
                  : locale === 'en'
                    ? 'Sign in to see posts'
                    : 'Anmelden, um Beiträge zu sehen'}
              </GuestLink>
            </Panel>
          </div>
        </div>
      </div>
    </GuestActionProvider>
  );
}

export function PublicOrganizationPreviewPage({
  locale,
  preview,
  catalog,
}: {
  locale: Locale;
  preview: PublicOrganizationPreview;
  catalog: PublicBusinessCatalog | null;
}) {
  const t = COPY[locale];
  const isBusiness = preview.type === 'business';
  return (
    <GuestActionProvider locale={locale} returnPath={organizationPath(locale, preview.slug)}>
      <div className="ss-page biz-profile">
        <header className="biz-header">
          <div
            className="biz-header__cover"
            style={preview.coverUrl ? { backgroundImage: `url(${preview.coverUrl})` } : undefined}
          />
          <div className="biz-header__body">
            <div className="biz-header__top">
              <div className="biz-header__logo-wrap">
                {preview.logoUrl ? (
                  <img
                    className="biz-header__logo"
                    src={preview.logoUrl}
                    alt={preview.displayName}
                    width={104}
                    height={104}
                  />
                ) : (
                  <div className="biz-header__avatar-fallback">
                    <UserAvatar name={preview.displayName} size="xl" />
                  </div>
                )}
              </div>
              <div className="biz-header__actions">
                <GuestButton>{t.follow}</GuestButton>
              </div>
            </div>

            <div className="biz-header__info">
              <div className="biz-header__identity">
                <div className="biz-header__title-row">
                  <h1 className="biz-header__title">{preview.displayName}</h1>
                  {preview.type === 'business' ? (
                    <span className="ss-muted" style={{ overflowWrap: 'anywhere' }}>
                      @{preview.slug}
                    </span>
                  ) : null}
                  {preview.verified ? (
                    <span className="ss-tag ss-tag--brand">{t.verified}</span>
                  ) : null}
                </div>
                <div className="biz-header__meta">
                  <span className="biz-header__meta-item">
                    {preview.districtName} · {preview.provinceName}
                  </span>
                  <span className="biz-header__meta-dot">·</span>
                  <span className="biz-header__meta-item">
                    <strong>{preview.followerCount}</strong> {t.followers}
                  </span>
                </div>
              </div>

              {preview.description ? (
                <p className="biz-header__description">{preview.description}</p>
              ) : null}

              <div className="biz-header__facts">
                {preview.addressText ? (
                  <div className="biz-header__fact">
                    <span className="biz-fact__label">{t.addressLabel}</span>
                    <span>{preview.addressText}</span>
                  </div>
                ) : null}
                {preview.publicPhone ? (
                  <div className="biz-header__fact">
                    <span className="biz-fact__label">{t.phone}</span>
                    <span>{preview.publicPhone}</span>
                  </div>
                ) : null}
                {preview.websiteUrl ? (
                  <div className="biz-header__fact">
                    <span className="biz-fact__label">{t.website}</span>
                    <span>{preview.websiteUrl.replace(/^https?:\/\//, '')}</span>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </header>

        {isBusiness ? (
          <div className="biz-tabs-wrap">
            <nav className="ss-tabnav" aria-label={preview.displayName}>
              <a className="ss-tabnav__item" href="#about">
                {t.tabAbout}
              </a>
              <a className="ss-tabnav__item" href="#menu">
                {t.tabMenu}
              </a>
              <a className="ss-tabnav__item" href="#gallery">
                {t.tabGallery}
              </a>
              <a className="ss-tabnav__item" href="#campaigns">
                {t.tabCampaigns}
              </a>
              <GuestButton className="ss-tabnav__item">{t.tabReviews}</GuestButton>
            </nav>
          </div>
        ) : (
          <div className="biz-tabs-wrap">
            <GuestTabs
              label={preview.displayName}
              items={[
                { id: 'posts', label: t.tabPosts },
                { id: 'about', label: t.tabAbout },
                { id: 'announcements', label: t.tabAnnouncements },
                { id: 'campaigns', label: t.tabCampaigns },
                { id: 'menu', label: t.tabMenu },
                { id: 'facilities', label: t.tabFacilities },
                { id: 'gallery', label: t.tabGallery },
                { id: 'reviews', label: t.tabReviews },
              ]}
            />
          </div>
        )}

        <div className="profile-layout biz-profile-layout">
          <div className={`profile-timeline ${businessStyles.sections}`}>
            <Panel id="about" title={t.aboutBusiness}>
              <p className="ss-muted-text">{preview.description ?? t.none}</p>
            </Panel>
            {isBusiness ? <PublicBusinessSections locale={locale} catalog={catalog} /> : null}
          </div>
          <aside className="biz-profile-aside">
            <Panel title={t.addressLabel}>
              <Facts
                rows={[
                  [t.addressLabel, preview.addressText ?? t.none],
                  [t.province, `${preview.districtName} · ${preview.provinceName}`],
                  [t.phone, preview.publicPhone ?? t.none],
                ]}
              />
            </Panel>
          </aside>
        </div>
      </div>
    </GuestActionProvider>
  );
}

const businessCatalogCopy = {
  tr: {
    menu: 'İşletme henüz menü yayımlamadı.',
    gallery: 'İşletme henüz fotoğraf yayımlamadı.',
    campaigns: 'Şu anda aktif kampanya yok.',
    unavailable: 'İşletme bilgileri şu anda yüklenemiyor.',
    ends: 'Bitiş tarihi',
    photo: 'İşletme fotoğrafı',
  },
  en: {
    menu: 'The business has yet to publish its menu.',
    gallery: 'The business has yet to publish photos.',
    campaigns: 'There are currently no active offers.',
    unavailable: 'Business information is temporarily unavailable.',
    ends: 'Ends',
    photo: 'Business photo',
  },
  de: {
    menu: 'Der Betrieb hat noch keine Speisekarte veröffentlicht.',
    gallery: 'Der Betrieb hat noch keine Fotos veröffentlicht.',
    campaigns: 'Derzeit gibt es keine aktiven Angebote.',
    unavailable: 'Die Betriebsinformationen sind vorübergehend nicht verfügbar.',
    ends: 'Endet am',
    photo: 'Foto des Betriebs',
  },
};

function PublicBusinessSections({
  locale,
  catalog,
}: {
  locale: Locale;
  catalog: PublicBusinessCatalog | null;
}) {
  const t = COPY[locale];
  const copy = businessCatalogCopy[locale];
  const menu = catalog?.menu.filter((category) => category.items.length > 0);
  return (
    <>
      <Panel id="menu" title={t.tabMenu}>
        {menu?.length ? (
          menu.map((category) => (
            <div key={category.publicId} className={businessStyles.category}>
              <h3>{category.name}</h3>
              <ul className={businessStyles.rows}>
                {category.items.map((item) => (
                  <li key={item.publicId}>
                    {item.imageUrl ? (
                      <img src={item.imageUrl} alt="" width={64} height={64} loading="lazy" />
                    ) : null}
                    <div>
                      <strong>{item.name}</strong>
                      {item.description ? <p>{item.description}</p> : null}
                    </div>
                    <span className={businessStyles.price}>
                      {formatMoney(item.priceKurus, locale)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))
        ) : (
          <p className="ss-muted-text">{catalog ? copy.menu : copy.unavailable}</p>
        )}
      </Panel>
      <Panel id="gallery" title={t.tabGallery}>
        {catalog?.gallery.length ? (
          <ul className={businessStyles.gallery}>
            {catalog.gallery.map((image, index) => (
              <li key={image.publicId}>
                <a href={image.imageUrl}>
                  <img
                    src={image.imageUrl}
                    alt={image.altText || `${copy.photo} ${index + 1}`}
                    width={320}
                    height={240}
                    loading="lazy"
                  />
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ss-muted-text">{catalog ? copy.gallery : copy.unavailable}</p>
        )}
      </Panel>
      <Panel id="campaigns" title={t.tabCampaigns}>
        {catalog?.campaigns.length ? (
          <ul className={businessStyles.offers}>
            {catalog.campaigns.map((campaign) => (
              <li key={campaign.publicId}>
                <EntityLink href={campaignPath(locale, campaign.publicId)}>
                  {campaign.title}
                </EntityLink>
                <strong>{campaign.benefitText}</strong>
                <p>
                  {copy.ends}{' '}
                  <time dateTime={campaign.endsAt}>{formatDate(campaign.endsAt, locale)}</time>
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ss-muted-text">{catalog ? copy.campaigns : copy.unavailable}</p>
        )}
      </Panel>
    </>
  );
}

export function PublicCampaignPreviewPage({
  locale,
  preview,
}: {
  locale: Locale;
  preview: PublicCampaignPreview;
}) {
  const t = COPY[locale];
  return (
    <GuestActionProvider locale={locale} returnPath={campaignPath(locale, preview.publicId)}>
      <div className="ss-page campaign-detail-page">
        <article className="campaign-detail">
          <EntityLink className="ss-head__back" href={authPath(locale, 'campaigns')}>
            {t.backToCampaigns}
          </EntityLink>

          <div className="campaign-detail__showcase">
            {preview.imageUrl ? (
              <div className="campaign-detail__hero">
                <img src={preview.imageUrl} alt={preview.title} width={1200} height={675} />
              </div>
            ) : null}

            <div className="campaign-detail__summary">
              <header className="campaign-detail__intro">
                <div className="campaign-detail__intro-row">
                  <span className="campaign-detail__org">
                    {preview.organizationLogoUrl ? (
                      <img src={preview.organizationLogoUrl} alt="" width={36} height={36} />
                    ) : (
                      <span className="campaign-card__initials" aria-hidden="true">
                        {preview.organizationName.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                    <EntityLink href={organizationPath(locale, preview.organizationSlug)}>
                      {preview.organizationName}
                    </EntityLink>
                  </span>
                  <StatusBadge status={preview.status} messages={getMessages(locale)} />
                </div>
                <span className="campaign-detail__kicker">{t.categories[preview.category]}</span>
                <h1 className="campaign-detail__title">{preview.title}</h1>
                <div className="campaign-detail__offer-badge">
                  <IconTicket size={22} />
                  {preview.benefitText}
                </div>
                <div className="campaign-detail__facts">
                  <span>
                    <IconClock size={16} /> {formatDate(preview.startsAt, locale)} –{' '}
                    {formatDate(preview.endsAt, locale)}
                  </span>
                  <span>
                    <IconMapPin size={16} />{' '}
                    {preview.districtName ? `${preview.districtName} · ` : ''}
                    {preview.provinceName}
                  </span>
                </div>
              </header>
              <div className="campaign-detail__cta">
                <GuestButton className="ss-button ss-button--primary">{t.getCode}</GuestButton>
                <EntityLink
                  className="ss-button ss-button--secondary"
                  href={organizationPath(locale, preview.organizationSlug)}
                >
                  {t.visitBusiness}
                </EntityLink>
              </div>
            </div>
          </div>

          {preview.description ? (
            <section className="campaign-detail__section">
              <h2>{t.aboutBusiness}</h2>
              <p className="campaign-detail__prose">{preview.description}</p>
            </section>
          ) : null}

          <section className="campaign-detail__section">
            <h2>{t.terms}</h2>
            <p className="campaign-detail__prose">{preview.termsText}</p>
          </section>

          <section className="campaign-detail__section">
            <h2>{t.how}</h2>
            <ol className="campaign-detail__steps">
              <li>
                <span>1</span>
                <div>{t.how1}</div>
              </li>
              <li>
                <span>2</span>
                <div>{t.how2}</div>
              </li>
              <li>
                <span>3</span>
                <div>{t.how3}</div>
              </li>
            </ol>
          </section>
        </article>
      </div>
    </GuestActionProvider>
  );
}

export function PublicProfilePreviewPage({
  locale,
  preview,
  children,
}: {
  locale: Locale;
  preview: PublicProfilePreview;
  children?: ReactNode;
}) {
  const t = COPY[locale];
  return (
    <GuestActionProvider locale={locale} returnPath={publicUserPath(locale, preview.username)}>
      <div className="ss-page">
        <section className="profile" aria-label={preview.displayName}>
          <div className="profile__cover">
            {preview.coverUrl ? (
              <img src={preview.coverUrl} alt="" width={1200} height={136} />
            ) : null}
          </div>
          <div className="profile__main">
            <div className="profile__topline">
              <div className="profile__avatar">
                <UserAvatar
                  name={preview.displayName}
                  src={preview.avatar.avatarUrl}
                  size="2xl"
                  ring
                />
              </div>
              <div className="profile__ident">
                <h1 className="profile__name">
                  <span className="profile__name-text">{preview.displayName}</span>
                </h1>
                <p className="profile__handle">@{preview.username}</p>
                {preview.location ? (
                  <p className="profile__fact profile__fact--location profile__location">
                    {preview.location.districtName} · {preview.location.provinceName}
                  </p>
                ) : null}
                <span className="profile__fact profile__fact--membership">
                  {t.memberSince}: {formatDate(preview.memberSince, locale)}
                </span>
              </div>
              <div className="profile__side">
                {preview.friendCount !== null ? (
                  <div className="profile__stat">
                    <strong>{preview.friendCount}</strong>
                    <span>{t.friends}</span>
                  </div>
                ) : null}
                <div className="profile__actions">
                  <GuestButton>{t.addFriend}</GuestButton>
                  <GuestLink>{t.message}</GuestLink>
                </div>
              </div>
            </div>
          </div>
          <div className="profile__tabs">
            <GuestProfileTabs
              label={preview.displayName}
              locale={locale}
              items={[
                { id: 'posts', label: t.tabPosts },
                { id: 'about', label: t.tabAbout },
                { id: 'friends', label: t.tabProfileFriends },
                { id: 'groups', label: t.tabProfileGroups },
                { id: 'interests', label: t.tabProfileInterests },
              ]}
            />
          </div>
        </section>

        <div className="profile-layout">
          <aside className="profile-aside">
            <Panel title={t.tabAbout}>
              <p className="ss-head__lead" style={{ margin: 0 }}>
                {preview.bio ?? t.none}
              </p>
            </Panel>
            {preview.interests.length ? (
              <Panel title={t.interests}>
                <p className="ss-head__lead" style={{ margin: 0 }}>
                  {preview.interests.map((item) => item.name).join(', ')}
                </p>
              </Panel>
            ) : null}
            {preview.badges.length ? (
              <Panel title={t.badges}>
                <p className="ss-head__lead" style={{ margin: 0 }}>
                  {preview.badges.map((badge) => badge.name[locale]).join(', ')}
                </p>
              </Panel>
            ) : null}
          </aside>
          <div className="profile-timeline">
            {children ?? (
              <Panel title={t.posts}>
                <GuestLink>
                  {locale === 'tr'
                    ? 'Gönderileri görmek için giriş yap'
                    : locale === 'en'
                      ? 'Sign in to see posts'
                      : 'Anmelden, um Beiträge zu sehen'}
                </GuestLink>
              </Panel>
            )}
          </div>
        </div>
      </div>
    </GuestActionProvider>
  );
}

export function PublicPostPreviewPage({
  locale,
  preview,
}: {
  locale: Locale;
  preview: PublicPostPreview;
}) {
  const t = COPY[locale];
  return (
    <GuestActionProvider locale={locale} returnPath={`/gonderi/${preview.publicId}`}>
      <div className="ss-page">
        <article className="ss-panel">
          <div className="ss-panel__body">
            <div className="ss-cluster">
              <UserAvatar
                name={preview.author.displayName}
                src={preview.author.avatarUrl}
                size="sm"
              />
              <div>
                <strong>
                  <EntityLink href={`/kullanici/${preview.author.username}`}>
                    {preview.author.displayName}
                  </EntityLink>
                </strong>
                <p className="ss-caption" style={{ margin: 0 }}>
                  @{preview.author.username} · {formatDateTime(preview.publishedAt, locale)} ·{' '}
                  {preview.provinceName}
                  {preview.districtName ? ` · ${preview.districtName}` : ''}
                  {preview.organization ? ` · ${preview.organization.name}` : ''}
                </p>
              </div>
            </div>

            {preview.body ? <p className="event-section__prose">{preview.body}</p> : null}

            {preview.event ? (
              <p className="ss-caption">
                {t.tabEvents}: {preview.event.title}
              </p>
            ) : null}

            {preview.media.map((item) =>
              item.mediaType === 'image' ? (
                // width/height come from the stored media row, so the browser can
                // reserve the right box before the image arrives. Only set when the
                // API actually recorded a size; guessing would misreport the ratio.
                <img
                  key={item.id}
                  src={item.url}
                  alt=""
                  loading="lazy"
                  width={item.width && item.height ? item.width : undefined}
                  height={item.width && item.height ? item.height : undefined}
                />
              ) : (
                <video key={item.id} src={item.url} controls preload="metadata" />
              ),
            )}

            <div className="ss-cluster" style={{ marginTop: '0.75rem' }}>
              <GuestLink className="ss-button ss-button--ghost ss-button--sm">
                {preview.likeCount} {t.likes}
              </GuestLink>
              <GuestLink className="ss-button ss-button--ghost ss-button--sm">
                {preview.commentCount} {t.comments}
              </GuestLink>
            </div>
          </div>
        </article>

        <Panel title={t.comments}>
          <GuestLink>
            {locale === 'tr'
              ? 'Gönderileri görmek için giriş yap'
              : locale === 'en'
                ? 'Sign in to see posts'
                : 'Anmelden, um Beiträge zu sehen'}
          </GuestLink>
        </Panel>
      </div>
    </GuestActionProvider>
  );
}
