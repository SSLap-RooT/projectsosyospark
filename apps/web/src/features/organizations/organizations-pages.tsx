'use client';

import { businessHandleIssue } from '@sosyospark/contracts';
import {
  BusinessLocation,
  CoordinateField,
  type BusinessPoint,
} from '../operator/business-location';
import { BusinessHandleField, businessHandleCopy } from '../operator/business-handle-field';
import { BusinessReviewsPanel } from '../reviews/reviews-panel';
import { reviewsCopy } from '../reviews/reviews-copy';

import { UploadGuidance } from '../uploads/upload-guidance';

import { amenityLabels } from './amenity-labels';

import type {
  OrganizationAmenity,
  OrganizationAnnouncement,
  OrganizationDocument,
  OrganizationGalleryImage,
  OrganizationManage,
  OrganizationMember,
  OrganizationMenuCategory,
  OrganizationType,
  Post,
  PromoCampaign,
  PublicOrganizationProfile,
  BusinessFacilities,
} from '@sosyospark/contracts';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { OrganizationCard } from '../../components/entity-cards';
import { formatDate, formatFileSize, formatMoney } from '../../components/format';
import {
  IconBuilding,
  IconCard,
  IconChild,
  IconDocument,
  IconExternalLink,
  IconGavel,
  IconGlobe,
  IconImage,
  IconMail,
  IconMapPin,
  IconMegaphone,
  IconMusic,
  IconPhone,
  IconPlus,
  IconSettings,
  IconSmoke,
  IconSnowflake,
  IconSparkle,
  IconTag,
  IconUserCheck,
  IconUserPlus,
  IconUsers,
  IconWaiter,
  IconWallet,
  IconWifi,
  IconWine,
} from '../../components/icons';
import { StatusBadge } from '../../components/status-badge';
import {
  CardSkeleton,
  EmptyBlock,
  ErrorBlock,
  InlineAlert,
  Note,
  Panel,
  PanelBody,
  PanelHead,
  RetryButton,
  RowSkeleton,
  StatusTag,
  TabNav,
  TabStrip,
  UserAvatar,
} from '../../components/ui';
import { PostCard } from '../feed/post-card';
import { fetchCampaigns } from '../campaigns/campaigns-api';
import { fetchClientSession } from '../auth/client-session';
import { authPath, campaignPath, organizationManagePath, organizationPath } from '../auth/routes';
import { usePanelLinks } from '../operator/operator-links';
import { OperatorApplicationPage } from '../operator/operator-application';
import { getMessages, type Locale } from '../locale';
import { BookmarkButton } from '../saved/bookmark-button';
import {
  BUSINESS_FACILITY_BOOLEAN_KEYS,
  businessFacilitiesCopy,
  publicSmokingValue,
} from './business-facilities';
import {
  changeOrganizationMemberRole,
  createOrganization,
  createOrganizationProfile,
  fetchFollowingOrganizations,
  fetchManage,
  fetchMine,
  fetchOrganization,
  fetchOrganizationAnnouncements,
  fetchOrganizationPosts,
  fetchOrganizationMenu,
  fetchOrganizationGallery,
  fetchManagedMenu,
  fetchManagedAmenities,
  fetchManagedGallery,
  createMenuCategory,
  createMenuItem,
  updateOrganizationAmenities,
  uploadOrganizationCover,
  uploadOrganizationGalleryImage,
  deleteOrganizationGalleryImage,
  createOrganizationPost,
  deleteOrganizationPost,
  updateOpeningHours,
  fetchManagedAnnouncements,
  createOrganizationAnnouncement,
  publishOrganizationAnnouncement,
  archiveOrganizationAnnouncement,
  fetchOrganizationDocuments,
  fetchOrganizationMembers,
  fetchOrganizations,
  followOrganization,
  inviteOrganizationMember,
  revokeOrganizationMember,
  submitOrganization,
  unfollowOrganization,
  uploadOrganizationDocument,
  updateOrganization,
  updateOrganizationProfile,
  uploadOrganizationLogo,
  OrganizationsApiError,
} from './organizations-api';

const copy = {
  tr: {
    title: 'İşletmeler',
    lead: 'Konumundaki aktif işletmeler ve kurumlar.',
    apply: 'İşletme başvurusu',
    applyLead: 'Başvurun yönetim onayına gider; onaydan sonra profil yayına alınır.',
    savedApplications: 'Devam edebileceğin başvurular',
    draftSaved: 'Başvurun taslak olarak kaydedildi. İşletmelerim bölümünden devam edebilirsin.',
    continueDraft: 'Başvuruya devam et',
    documentRequired: 'Onaya göndermek için gerekli başvuru belgesini yükle.',
    logoRequired: 'Onaya göndermek için işletme logosunu yükle.',
    mine: 'İşletmelerim',
    following: 'Takip ettiklerim',
    empty: 'Konumuna uygun aktif işletme yok.',
    emptyFollowing: 'Henüz işletme takip etmiyorsun.',
    emptyMine: 'Henüz işletme başvurun yok.',
    follow: 'Takip et',
    unfollow: 'Takibi bırak',
    followers: 'takipçi',
    detail: 'Profili gör',
    followNote: 'İşletmelerle arkadaş olunmaz; takip edilir.',
    type: 'Tür',
    allTypes: 'Tümü',
    legalName: 'Yasal ad',
    displayName: 'Görünen ad',
    description: 'Açıklama',
    registrationNumber: 'Kayıt no',
    taxNumber: 'Vergi no',
    save: 'Kaydet',
    submit: 'Onaya gönder',
    branches: 'Şubeler ve profiller',
    documents: 'Belgeler',
    staff: 'Personel',
    upload: 'Belge yükle',
    documentType: 'Belge türü',
    invite: 'Davet gönder',
    email: 'E-posta',
    role: 'Rol',
    branchName: 'Şube adı',
    createBranch: 'Şube oluştur',
    manage: 'Yönet',
    wallet: 'Katılım Haklarım',
    ads: 'Reklamlar',
    campaigns: 'Kampanyalar',
    auctions: 'İhaleler',
    contact: 'İletişim',
    announcements: 'Duyurular',
    about: 'Hakkında',
    posts: 'Gönderiler',
    menu: 'Menü',
    facilities: 'İmkanlar',
    gallery: 'Galeri',
    emptyAnnouncements: 'Yayınlanmış duyuru yok.',
    emptyPosts: 'Henüz paylaşım yok.',
    emptyMenu: 'Henüz menü yayınlanmadı.',
    emptyFacilities: 'Bu işletme henüz imkan belirtmedi.',
    emptyGallery: 'Galeride henüz görsel yok.',
    emptyCampaigns: 'Aktif kampanya yok.',
    allCategories: 'Tümü',
    businessInfo: 'İşletme Bilgileri',
    institutionInfo: 'Kurum Bilgileri',
    contactInfo: 'İletişim',
    facilitiesSummary: 'İmkanlar & Özellikler',
    location: 'Konum',
    noDescription: 'Henüz detaylı bir açıklama girilmedi.',
    hours: 'Çalışma saatleri',
    verified: 'Doğrulanmış işletme',
    verifiedInstitution: 'Doğrulanmış kurum',
    profileLoadError: 'Profil yüklenemedi.',
    tabLoadError: 'Bu bölüm yüklenemedi. Lütfen yeniden deneyin.',
    closedDay: 'Kapalı',
    createAnnouncement: 'Duyuru oluştur',
    publish: 'Yayınla',
    archive: 'Arşivle',
    titleLabel: 'Başlık',
    bodyLabel: 'Metin',
    draft: 'Taslak',
    published: 'Yayında',
    archived: 'Arşiv',
    address: 'Adres',
    phone: 'Telefon',
    website: 'Web sitesi',
    error: 'İşlem tamamlanamadı.',
    financeNote: 'Finans işlemleri yalnız işletme sahibi ve yöneticileri tarafından yapılabilir.',
    pendingNote: 'İşletme başvurun inceleniyor.',
    changesNote: 'Yönetim düzeltme istedi. Belgeleri güncelleyip yeniden gönder.',
    rejectedNote: 'İşletme başvurun reddedildi.',
    identity: 'İşletme',
    visuals: 'Görseller',
    review: 'Kontrol ve gönder',
    next: 'Devam',
    back: 'Geri',
    logoLater:
      'Bilgilerinizi kaydettikten sonra kuruluş yönetiminde logonuzu ve belgelerinizi tamamlayıp başvuruyu onaya gönderebilirsiniz. Kapak görseli onay sonrası eklenir.',
    types: {
      business: 'İşletme',
      municipality: 'Belediye',
      university: 'Üniversite',
      institution: 'Kurum',
    } as Record<string, string>,
    documentTypes: {
      tax_certificate: 'Vergi levhası',
      official_authorization: 'Yetki belgesi',
      registration_document: 'Kayıt belgesi',
      other: 'Diğer',
    } as Record<string, string>,
    roles: { owner: 'Sahip', admin: 'Yönetici', staff: 'Personel' } as Record<string, string>,
  },
  en: {
    title: 'Businesses',
    lead: 'Active businesses and institutions in your area.',
    apply: 'Business application',
    applyLead: 'Applications go to admin review; the profile is published after approval.',
    savedApplications: 'Applications you can continue',
    draftSaved: 'Your application is saved as a draft. Continue from My organizations at any time.',
    continueDraft: 'Continue application',
    documentRequired: 'Upload the required application document before submitting.',
    logoRequired: 'Upload the organization logo before submitting.',
    mine: 'My businesses',
    following: 'Following',
    empty: 'No active organizations for your location.',
    emptyFollowing: 'You are not following any organization yet.',
    emptyMine: 'You have no organization applications yet.',
    follow: 'Follow',
    unfollow: 'Unfollow',
    followers: 'followers',
    detail: 'View profile',
    followNote: 'Organizations are followed, not friended.',
    type: 'Type',
    allTypes: 'All',
    legalName: 'Legal name',
    displayName: 'Display name',
    description: 'Description',
    registrationNumber: 'Registration no',
    taxNumber: 'Tax no',
    save: 'Save',
    submit: 'Submit for review',
    branches: 'Branches and profiles',
    documents: 'Documents',
    staff: 'Staff',
    upload: 'Upload document',
    documentType: 'Document type',
    invite: 'Send invite',
    email: 'Email',
    role: 'Role',
    branchName: 'Branch name',
    createBranch: 'Create branch',
    manage: 'Manage',
    wallet: 'Participation Rights',
    ads: 'Ads',
    campaigns: 'Campaigns',
    auctions: 'Auctions',
    contact: 'Contact',
    announcements: 'Announcements',
    about: 'About',
    posts: 'Posts',
    menu: 'Menu',
    facilities: 'Facilities',
    gallery: 'Gallery',
    emptyAnnouncements: 'No published announcements.',
    emptyPosts: 'No posts yet.',
    emptyMenu: 'No menu published yet.',
    emptyFacilities: 'This business has not listed facilities yet.',
    emptyGallery: 'No gallery images yet.',
    emptyCampaigns: 'No active campaigns.',
    allCategories: 'All',
    businessInfo: 'Business Details',
    institutionInfo: 'Institution Details',
    contactInfo: 'Contact',
    facilitiesSummary: 'Amenities & Facilities',
    location: 'Location',
    noDescription: 'No detailed description provided yet.',
    hours: 'Opening hours',
    verified: 'Verified business',
    verifiedInstitution: 'Verified institution',
    profileLoadError: 'Profile could not be loaded.',
    tabLoadError: 'This section could not be loaded. Please try again.',
    closedDay: 'Closed',
    createAnnouncement: 'Create announcement',
    publish: 'Publish',
    archive: 'Archive',
    titleLabel: 'Title',
    bodyLabel: 'Body',
    draft: 'Draft',
    published: 'Published',
    archived: 'Archived',
    address: 'Address',
    phone: 'Phone',
    website: 'Website',
    error: 'Action could not be completed.',
    financeNote: 'Only owners and admins can run finance operations.',
    pendingNote: 'Your organization application is under review.',
    changesNote: 'The admin team requested changes. Update the documents and submit again.',
    rejectedNote: 'Your organization application was rejected.',
    identity: 'Organization',
    visuals: 'Brand',
    review: 'Review and submit',
    next: 'Continue',
    back: 'Back',
    logoLater:
      'After saving these details, complete your logo and documents in organization management and submit for review. A cover photo can be added after approval.',
    types: {
      business: 'Business',
      municipality: 'Municipality',
      university: 'University',
      institution: 'Institution',
    } as Record<string, string>,
    documentTypes: {
      tax_certificate: 'Tax certificate',
      official_authorization: 'Official authorization',
      registration_document: 'Registration document',
      other: 'Other',
    } as Record<string, string>,
    roles: { owner: 'Owner', admin: 'Admin', staff: 'Staff' } as Record<string, string>,
  },
  de: {
    title: 'Unternehmen',
    lead: 'Aktive Unternehmen und Institutionen an deinem Standort.',
    apply: 'Unternehmensantrag',
    applyLead: 'Anträge werden geprüft, bevor das Profil veröffentlicht wird.',
    savedApplications: 'Fortsetzbare Anträge',
    draftSaved:
      'Dein Antrag ist als Entwurf gespeichert. Du kannst ihn unter Meine Organisationen fortsetzen.',
    continueDraft: 'Antrag fortsetzen',
    documentRequired: 'Lade vor dem Einreichen das erforderliche Dokument hoch.',
    logoRequired: 'Lade vor dem Einreichen das Logo der Organisation hoch.',
    mine: 'Meine Unternehmen',
    following: 'Gefolgt',
    empty: 'Keine aktiven Organisationen für deinen Standort.',
    emptyFollowing: 'Du folgst noch keiner Organisation.',
    emptyMine: 'Du hast noch keine Organisationsanträge.',
    follow: 'Folgen',
    unfollow: 'Nicht mehr folgen',
    followers: 'Follower',
    detail: 'Profil ansehen',
    followNote: 'Organisationen werden gefolgt, nicht befreundet.',
    type: 'Typ',
    allTypes: 'Alle',
    legalName: 'Rechtlicher Name',
    displayName: 'Anzeigename',
    description: 'Beschreibung',
    registrationNumber: 'Registrierungsnr.',
    taxNumber: 'Steuernr.',
    save: 'Speichern',
    submit: 'Zur Prüfung senden',
    branches: 'Filialen und Profile',
    documents: 'Dokumente',
    staff: 'Personal',
    upload: 'Dokument hochladen',
    documentType: 'Dokumenttyp',
    invite: 'Einladung senden',
    email: 'E-Mail',
    role: 'Rolle',
    branchName: 'Filialname',
    createBranch: 'Filiale erstellen',
    manage: 'Verwalten',
    wallet: 'Teilnahmerechte',
    ads: 'Anzeigen',
    campaigns: 'Kampagnen',
    auctions: 'Ausschreibungen',
    contact: 'Kontakt',
    announcements: 'Mitteilungen',
    about: 'Über uns',
    emptyAnnouncements: 'Keine veröffentlichten Mitteilungen.',
    posts: 'Beiträge',
    menu: 'Menü',
    facilities: 'Ausstattung',
    gallery: 'Galerie',
    emptyPosts: 'Noch keine Beiträge.',
    emptyMenu: 'Noch keine Speisekarte veröffentlicht.',
    emptyFacilities: 'Dieses Unternehmen hat noch keine Ausstattung angegeben.',
    emptyGallery: 'Noch keine Galeriebilder.',
    emptyCampaigns: 'Keine aktiven Kampagnen.',
    allCategories: 'Alle',
    businessInfo: 'Unternehmensdaten',
    institutionInfo: 'Institutionsdaten',
    contactInfo: 'Kontakt',
    facilitiesSummary: 'Ausstattung & Service',
    location: 'Standort',
    noDescription: 'Noch keine detaillierte Beschreibung hinzugefügt.',
    hours: 'Öffnungszeiten',
    verified: 'Verifiziertes Unternehmen',
    verifiedInstitution: 'Verifizierte Institution',
    profileLoadError: 'Profil konnte nicht geladen werden.',
    tabLoadError: 'Dieser Bereich konnte nicht geladen werden. Bitte erneut versuchen.',
    closedDay: 'Geschlossen',
    createAnnouncement: 'Mitteilung erstellen',
    publish: 'Veröffentlichen',
    archive: 'Archivieren',
    titleLabel: 'Titel',
    bodyLabel: 'Text',
    draft: 'Entwurf',
    published: 'Veröffentlicht',
    archived: 'Archiviert',
    address: 'Adresse',
    phone: 'Telefon',
    website: 'Website',
    error: 'Aktion konnte nicht abgeschlossen werden.',
    financeNote: 'Finanzvorgänge sind nur für Eigentümer und Admins möglich.',
    pendingNote: 'Dein Organisationsantrag wird geprüft.',
    changesNote:
      'Die Verwaltung hat Änderungen angefordert. Dokumente aktualisieren und erneut senden.',
    rejectedNote: 'Dein Organisationsantrag wurde abgelehnt.',
    identity: 'Organisation',
    visuals: 'Marke',
    review: 'Prüfen und senden',
    next: 'Weiter',
    back: 'Zurück',
    logoLater:
      'Ergänzen Sie nach dem Speichern Logo und Dokumente in der Organisationsverwaltung und reichen Sie den Antrag ein. Ein Titelbild kann nach der Freigabe hinzugefügt werden.',
    types: {
      business: 'Unternehmen',
      municipality: 'Gemeinde',
      university: 'Universität',
      institution: 'Institution',
    } as Record<string, string>,
    documentTypes: {
      tax_certificate: 'Steuerbescheinigung',
      official_authorization: 'Offizielle Vollmacht',
      registration_document: 'Registrierungsdokument',
      other: 'Sonstiges',
    } as Record<string, string>,
    roles: { owner: 'Eigentümer', admin: 'Admin', staff: 'Personal' } as Record<string, string>,
  },
} as const;

type OrgCopy = (typeof copy)[Locale];

function orgTabs(locale: Locale, t: OrgCopy, active: 'all' | 'following' | 'mine') {
  return [
    { href: authPath(locale, 'organizations'), label: t.title, active: active === 'all' },
    {
      href: authPath(locale, 'followingOrganizations'),
      label: t.following,
      active: active === 'following',
    },
    { href: authPath(locale, 'myOrganizations'), label: t.mine, active: active === 'mine' },
  ];
}

function OrgGrid({
  items,
  locale,
  t,
}: {
  items: PublicOrganizationProfile[];
  locale: Locale;
  t: OrgCopy;
}) {
  return (
    <div className="ss-cards">
      {items.map((item) => (
        <OrganizationCard
          key={item.publicId}
          organization={item}
          locale={locale}
          labels={{
            type: t.types[item.type] ?? item.type,
            followers: t.followers,
            detail: t.detail,
          }}
          extra={
            <BookmarkButton
              entityType="organization"
              publicId={item.publicId}
              messages={getMessages(locale)}
              compact
            />
          }
        />
      ))}
    </div>
  );
}

export function OrganizationsListPage({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [items, setItems] = useState<PublicOrganizationProfile[] | null>(null);
  const [type, setType] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setItems(null);
    try {
      const result = await fetchOrganizations(
        type ? { limit: 20, type: type as OrganizationType } : { limit: 20 },
      );
      setItems(result.organizations);
    } catch {
      setItems([]);
      setError(t.error);
    }
  }, [t.error, type]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.title}</h1>
          <p className="ss-head__lead">{t.lead}</p>
        </div>
        <div className="ss-head__actions">
          <Link
            className="ss-button ss-button--primary ss-button--sm"
            href={authPath(locale, 'organizationApply')}
          >
            <IconPlus size={16} />
            {t.apply}
          </Link>
        </div>
      </header>

      <TabNav items={orgTabs(locale, t, 'all')} label={t.title} />

      <nav className="ss-chips" aria-label={t.type}>
        {['', 'business', 'municipality', 'university', 'institution'].map((value) => (
          <button
            key={value || 'all'}
            type="button"
            className={`ss-chip${type === value ? ' is-active' : ''}`}
            aria-pressed={type === value}
            onClick={() => setType(value)}
          >
            {value ? (t.types[value] ?? value) : t.allTypes}
          </button>
        ))}
      </nav>

      {error ? (
        <ErrorBlock
          title={messages.shell.errorTitle}
          description={error}
          actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
        />
      ) : items === null ? (
        <CardSkeleton />
      ) : items.length === 0 ? (
        <EmptyBlock icon={<IconBuilding size={24} />} title={t.empty} description={t.lead} />
      ) : (
        <OrgGrid items={items} locale={locale} t={t} />
      )}
    </div>
  );
}

export function FollowingOrganizationsPage({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [items, setItems] = useState<PublicOrganizationProfile[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetchFollowingOrganizations({ limit: 30 })
      .then((result) => setItems(result.organizations))
      .catch(() => {
        setItems([]);
        setError(t.error);
      });
  }, [t.error]);

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.following}</h1>
          <p className="ss-head__lead">{t.followNote}</p>
        </div>
      </header>

      <TabNav items={orgTabs(locale, t, 'following')} label={t.title} />

      {error ? (
        <ErrorBlock title={messages.shell.errorTitle} description={error} />
      ) : items === null ? (
        <CardSkeleton />
      ) : items.length === 0 ? (
        <EmptyBlock
          icon={<IconBuilding size={24} />}
          title={t.emptyFollowing}
          description={t.lead}
          actions={
            <Link
              className="ss-button ss-button--secondary ss-button--sm"
              href={authPath(locale, 'organizations')}
            >
              {t.title}
            </Link>
          }
        />
      ) : (
        <OrgGrid items={items} locale={locale} t={t} />
      )}
    </div>
  );
}

type BusinessTab =
  'posts' | 'about' | 'announcements' | 'campaigns' | 'menu' | 'facilities' | 'gallery' | 'reviews';

const weekdayLabels: Record<Locale, string[]> = {
  tr: ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'],
  en: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  de: ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'],
};

const facilityIcons = {
  capacity: IconUsers,
  service: IconWaiter,
  hasInternet: IconWifi,
  smokingAllowed: IconSmoke,
  hasKidsArea: IconChild,
  hasAlcoholService: IconWine,
  hasAirConditioning: IconSnowflake,
  hasMusic: IconMusic,
} as const;

function BusinessFacilitiesGrid({
  locale,
  facilities,
}: {
  locale: Locale;
  facilities: BusinessFacilities;
}) {
  const t = businessFacilitiesCopy[locale];
  const items = [
    ...(facilities.maxCapacity == null
      ? []
      : [
          {
            key: 'capacity',
            icon: facilityIcons.capacity,
            label: t.capacityPublic,
            value: `${facilities.maxCapacity} ${t.capacityUnit}`,
          },
        ]),
    ...(facilities.serviceType
      ? [
          {
            key: 'service',
            icon: facilityIcons.service,
            label: t.servicePublic,
            value: t.service[facilities.serviceType],
          },
        ]
      : []),
    ...BUSINESS_FACILITY_BOOLEAN_KEYS.filter((key) => facilities[key]).map((key) => ({
      key,
      icon: facilityIcons[key],
      label: t.fields[key].publicLabel,
      value: null,
    })),
    ...facilities.customFacilities.map((label) => ({
      key: `custom-${label}`,
      icon: IconSparkle,
      label,
      value: null,
    })),
  ];

  if (!items.length) return <EmptyBlock title={t.empty} />;

  return (
    <div className="biz-facilities">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <article key={item.key} className="biz-facility">
            <span className="biz-facility__icon" aria-hidden="true">
              <Icon size={18} />
            </span>
            <div>
              <div className="biz-facility__label">{item.label}</div>
              {item.value ? <div className="biz-facility__value">{item.value}</div> : null}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function OrganizationAboutTab({
  item,
  locale,
}: {
  item: PublicOrganizationProfile;
  locale: Locale;
}) {
  const t = copy[locale];
  const ft = businessFacilitiesCopy[locale];
  const currentWeekday = new Date().getDay() === 0 ? 7 : new Date().getDay();

  const facilityBadges: Array<{
    key: string;
    icon: React.ComponentType<{ size?: number }>;
    label: string;
  }> = [];

  if (item.facilities?.declared) {
    if (item.facilities.maxCapacity) {
      facilityBadges.push({
        key: 'capacity',
        icon: IconUsers,
        label: `${ft.capacityPublic}: ${item.facilities.maxCapacity} ${ft.capacityUnit}`,
      });
    }
    if (item.facilities.serviceType) {
      facilityBadges.push({
        key: 'service',
        icon: IconWaiter,
        label: ft.service[item.facilities.serviceType],
      });
    }
    if (item.facilities.hasInternet) {
      facilityBadges.push({
        key: 'wifi',
        icon: IconWifi,
        label: ft.fields.hasInternet.publicLabel,
      });
    }
    if (item.facilities.hasAirConditioning) {
      facilityBadges.push({
        key: 'ac',
        icon: IconSnowflake,
        label: ft.fields.hasAirConditioning.publicLabel,
      });
    }
    if (item.facilities.hasMusic) {
      facilityBadges.push({
        key: 'music',
        icon: IconMusic,
        label: ft.fields.hasMusic.publicLabel,
      });
    }
    if (item.facilities.smokingAllowed) {
      facilityBadges.push({
        key: 'smoking',
        icon: IconSmoke,
        label: publicSmokingValue(locale, true),
      });
    }
    if (item.facilities.hasKidsArea) {
      facilityBadges.push({
        key: 'kids',
        icon: IconChild,
        label: ft.fields.hasKidsArea.publicLabel,
      });
    }
    if (item.facilities.hasAlcoholService) {
      facilityBadges.push({
        key: 'alcohol',
        icon: IconWine,
        label: ft.fields.hasAlcoholService.publicLabel,
      });
    }
    for (const label of item.facilities.customFacilities) {
      facilityBadges.push({ key: `custom-${label}`, icon: IconSparkle, label });
    }
  }

  if (item.amenities?.length) {
    for (const am of item.amenities) {
      if (
        (am.slug === 'wifi' && item.facilities?.hasInternet) ||
        (am.slug === 'kids_area' && item.facilities?.hasKidsArea) ||
        (am.slug === 'live_music' && item.facilities?.hasMusic)
      ) {
        continue;
      }
      const label = amenityLabels[am.slug]?.[locale] ?? am.nameKey;
      facilityBadges.push({
        key: `amenity-${am.slug}`,
        icon: IconSparkle,
        label,
      });
    }
  }

  return (
    <div className="biz-about-grid">
      <div className="biz-about-main">
        <section className="biz-about-section">
          <h2 className="biz-about-section__title">{t.about}</h2>
          {item.description ? (
            <div className="biz-about-prose">
              {item.description.split('\n\n').map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
          ) : (
            <p className="biz-about-empty-prose">{t.noDescription}</p>
          )}
        </section>

        {facilityBadges.length > 0 ? (
          <section className="biz-about-section">
            <h3 className="biz-about-section__subtitle">{t.facilitiesSummary}</h3>
            <div className="biz-about-amenities-wrap">
              {facilityBadges.map((badge) => {
                const Icon = badge.icon;
                return (
                  <span key={badge.key} className="biz-amenity-chip">
                    <Icon size={14} />
                    <span>{badge.label}</span>
                  </span>
                );
              })}
            </div>
          </section>
        ) : null}
      </div>

      <aside className="biz-about-sidebar">
        <section className="biz-info-card">
          <h3 className="biz-info-card__title">
            {item.type === 'business' ? t.businessInfo : t.institutionInfo}
          </h3>
          <div className="biz-info-rows">
            <div className="biz-info-row">
              <span className="biz-info-row__icon">
                <IconBuilding size={16} />
              </span>
              <div className="biz-info-row__content">
                <span className="biz-info-row__label">{t.type}</span>
                <span className="biz-info-row__val">{t.types[item.type] ?? item.type}</span>
              </div>
            </div>
            <div className="biz-info-row">
              <span className="biz-info-row__icon">
                <IconMapPin size={16} />
              </span>
              <div className="biz-info-row__content">
                <span className="biz-info-row__label">{t.location}</span>
                <span className="biz-info-row__val">
                  {item.district.name} · {item.province.name}
                </span>
              </div>
            </div>
          </div>
        </section>

        {item.addressText || item.publicPhone || item.publicEmail || item.websiteUrl ? (
          <section className="biz-info-card">
            <h3 className="biz-info-card__title">{t.contactInfo}</h3>
            <div className="biz-info-rows">
              {item.addressText ? (
                <div className="biz-info-row">
                  <span className="biz-info-row__icon">
                    <IconMapPin size={16} />
                  </span>
                  <div className="biz-info-row__content">
                    <span className="biz-info-row__label">{t.address}</span>
                    <span className="biz-info-row__val">{item.addressText}</span>
                  </div>
                </div>
              ) : null}
              {item.publicPhone ? (
                <div className="biz-info-row">
                  <span className="biz-info-row__icon">
                    <IconPhone size={16} />
                  </span>
                  <div className="biz-info-row__content">
                    <span className="biz-info-row__label">{t.phone}</span>
                    <span className="biz-info-row__val">
                      <a href={`tel:${item.publicPhone}`}>{item.publicPhone}</a>
                    </span>
                  </div>
                </div>
              ) : null}
              {item.publicEmail ? (
                <div className="biz-info-row">
                  <span className="biz-info-row__icon">
                    <IconMail size={16} />
                  </span>
                  <div className="biz-info-row__content">
                    <span className="biz-info-row__label">{t.email}</span>
                    <span className="biz-info-row__val">
                      <a href={`mailto:${item.publicEmail}`}>{item.publicEmail}</a>
                    </span>
                  </div>
                </div>
              ) : null}
              {item.websiteUrl ? (
                <div className="biz-info-row">
                  <span className="biz-info-row__icon">
                    <IconGlobe size={16} />
                  </span>
                  <div className="biz-info-row__content">
                    <span className="biz-info-row__label">{t.website}</span>
                    <span className="biz-info-row__val">
                      <a href={item.websiteUrl} target="_blank" rel="noreferrer noopener">
                        {item.websiteUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                        <IconExternalLink size={12} />
                      </a>
                    </span>
                  </div>
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        {item.openingHours?.days.length ? (
          <section className="biz-info-card">
            <h3 className="biz-info-card__title">{t.hours}</h3>
            <div className="biz-hours-table">
              {item.openingHours.days.map((day) => {
                const isToday = day.weekday === currentWeekday;
                return (
                  <div
                    key={day.weekday}
                    className={`biz-hours-row-item ${isToday ? 'is-today' : ''}`}
                  >
                    <span className="biz-hours-row-item__day">
                      {isToday ? <span className="biz-hours-today-indicator" /> : null}
                      <span>{weekdayLabels[locale][day.weekday - 1]}</span>
                    </span>
                    <span className={`biz-hours-row-item__val ${day.closed ? 'is-closed' : ''}`}>
                      {day.closed ? t.closedDay : `${day.open ?? '—'} – ${day.close ?? '—'}`}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}
      </aside>
    </div>
  );
}

function OrganizationMenuTab({
  menu,
  locale,
}: {
  menu: OrganizationMenuCategory[];
  locale: Locale;
}) {
  const t = copy[locale];
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  if (menu.length === 0) {
    return (
      <div className="biz-menu-empty">
        <p className="biz-menu-empty__text">{t.emptyMenu}</p>
      </div>
    );
  }

  const visibleCategories =
    selectedCategory === 'all'
      ? menu
      : menu.filter((category) => category.publicId === selectedCategory);

  return (
    <div className="biz-menu-wrap">
      {menu.length > 1 ? (
        <nav className="biz-menu-nav" aria-label={t.menu}>
          <button
            type="button"
            className={`biz-menu-chip ${selectedCategory === 'all' ? 'is-active' : ''}`}
            onClick={() => setSelectedCategory('all')}
          >
            {t.allCategories}
          </button>
          {menu.map((category) => (
            <button
              key={category.publicId}
              type="button"
              className={`biz-menu-chip ${selectedCategory === category.publicId ? 'is-active' : ''}`}
              onClick={() => setSelectedCategory(category.publicId)}
            >
              {category.name}
            </button>
          ))}
        </nav>
      ) : null}

      <div className="biz-menu-sections">
        {visibleCategories.map((category) => (
          <section key={category.publicId} className="biz-menu-category-section">
            <header className="biz-menu-category-header">
              <h2 className="biz-menu-category-title">{category.name}</h2>
            </header>
            <div className="biz-menu-items-list">
              {category.items.map((entry) => (
                <article key={entry.publicId} className="biz-menu-item-row">
                  {entry.imageUrl ? (
                    <img
                      className="biz-menu-item-thumb"
                      src={entry.imageUrl}
                      alt={entry.name}
                      loading="lazy"
                    />
                  ) : null}
                  <div className="biz-menu-item-info">
                    <h3 className="biz-menu-item-name">{entry.name}</h3>
                    {entry.description ? (
                      <p className="biz-menu-item-desc">{entry.description}</p>
                    ) : null}
                  </div>
                  <span className="biz-menu-item-price">
                    {formatMoney(entry.priceKurus, locale)}
                  </span>
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

const InlineBusinessGallery = dynamic(
  () => import('../operator/business-pages').then((module) => module.BusinessGalleryPage),
  { loading: () => <RowSkeleton count={2} /> },
);
const InlineBusinessAnnouncements = dynamic(
  () => import('../operator/business-pages').then((module) => module.BusinessAnnouncementsPage),
  { loading: () => <RowSkeleton count={2} /> },
);
const InlineBusinessCampaigns = dynamic(
  () => import('../campaigns/campaigns-pages').then((module) => module.OrganizationCampaignsPage),
  { loading: () => <RowSkeleton count={2} /> },
);

const profileToolsCopy = {
  tr: {
    cover: 'Kapak görselini değiştir',
    uploading: 'Yükleniyor…',
    coverSaved: 'Kapak görseli güncellendi.',
    coverError: 'Kapak yüklenemedi. Lütfen yeniden deneyin.',
    announcements: 'Tüm duyurular',
    campaigns: 'Tüm kampanyalar',
  },
  en: {
    cover: 'Change cover image',
    uploading: 'Uploading…',
    coverSaved: 'Cover image updated.',
    coverError: 'The cover could not be uploaded. Please try again.',
    announcements: 'All announcements',
    campaigns: 'All campaigns',
  },
  de: {
    cover: 'Titelbild ändern',
    uploading: 'Wird hochgeladen…',
    coverSaved: 'Titelbild aktualisiert.',
    coverError: 'Das Titelbild konnte nicht hochgeladen werden. Bitte erneut versuchen.',
    announcements: 'Alle Ankündigungen',
    campaigns: 'Alle Aktionen',
  },
} as const;

export function OrganizationDetailPage({ locale, slug }: { locale: Locale; slug: string }) {
  const t = copy[locale];
  const tools = profileToolsCopy[locale];
  const messages = getMessages(locale);
  const links = usePanelLinks(locale);
  const [item, setItem] = useState<PublicOrganizationProfile | null>(null);
  const [announcements, setAnnouncements] = useState<OrganizationAnnouncement[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [postsCursor, setPostsCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverNotice, setCoverNotice] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
  const generation = useRef(0);
  const [campaigns, setCampaigns] = useState<PromoCampaign[]>([]);
  const [menu, setMenu] = useState<OrganizationMenuCategory[]>([]);
  const [gallery, setGallery] = useState<OrganizationGalleryImage[]>([]);
  const [tab, setTab] = useState<BusinessTab>('posts');
  const [notFound, setNotFound] = useState(false);
  const [profileLoadError, setProfileLoadError] = useState(false);
  const [tabStates, setTabStates] = useState<
    Partial<Record<BusinessTab, 'loading' | 'ready' | 'error'>>
  >({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [isMember, setIsMember] = useState(true);

  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get('tab');
    if (
      [
        'posts',
        'about',
        'announcements',
        'campaigns',
        'menu',
        'facilities',
        'gallery',
        'reviews',
      ].includes(value ?? '')
    )
      setTab(value as BusinessTab);
    else setTab('posts');
  }, [slug]);

  useEffect(() => {
    if (tab !== 'announcements' || !announcements.length) return;
    const target = window.location.hash.slice(1);
    if (target.startsWith('announcement-'))
      document.getElementById(target)?.scrollIntoView({ block: 'center' });
  }, [tab, announcements]);

  const load = useCallback(async () => {
    const request = ++generation.current;
    setItem(null);
    setPosts([]);
    setPostsCursor(null);
    setLoadingMore(false);
    setBusy(false);
    setError(null);
    setCoverBusy(false);
    setAnnouncements([]);
    setCampaigns([]);
    setCoverNotice(null);
    setCoverError(null);
    setNotFound(false);
    setProfileLoadError(false);
    try {
      const [org, session] = await Promise.all([fetchOrganization(slug), fetchClientSession()]);
      if (request !== generation.current) return;
      setItem(org);
      setTabStates({});
      setIsMember(session.authenticated ? session.user.accountKind === 'member' : true);
    } catch (cause) {
      if (request !== generation.current) return;
      if (cause instanceof OrganizationsApiError && cause.status === 404) setNotFound(true);
      else setProfileLoadError(true);
    }
  }, [slug]);

  useEffect(() => {
    void load();
    return () => {
      generation.current += 1;
    };
  }, [load]);

  const loadTab = useCallback(
    async (selected: BusinessTab) => {
      const request = generation.current;
      setTabStates((current) => ({ ...current, [selected]: 'loading' }));
      try {
        switch (selected) {
          case 'posts': {
            const page = await fetchOrganizationPosts(slug);
            if (request !== generation.current) return;
            setPosts(page.posts);
            setPostsCursor(page.nextCursor);
            break;
          }
          case 'announcements': {
            const result = await fetchOrganizationAnnouncements(slug);
            if (request !== generation.current) return;
            setAnnouncements(result);
            break;
          }
          case 'campaigns': {
            const result = await fetchCampaigns({
              limit: 20,
              organizationSlug: slug,
              period: 'active',
            });
            if (request !== generation.current) return;
            setCampaigns(result.campaigns);
            break;
          }
          case 'menu': {
            const result = await fetchOrganizationMenu(slug);
            if (request !== generation.current) return;
            setMenu(result);
            break;
          }
          case 'gallery': {
            const result = await fetchOrganizationGallery(slug);
            if (request !== generation.current) return;
            setGallery(result);
            break;
          }
        }
        setTabStates((current) => ({ ...current, [selected]: 'ready' }));
      } catch {
        if (request !== generation.current) return;
        setTabStates((current) => ({ ...current, [selected]: 'error' }));
      }
    },
    [slug],
  );

  const ownerEditor = Boolean(
    item?.viewerCanManage && ['gallery', 'announcements', 'campaigns'].includes(tab),
  );
  const remoteTab = !ownerEditor && tab !== 'about' && tab !== 'facilities' && tab !== 'reviews';
  const tabState = tabStates[tab];
  useEffect(() => {
    if (item && remoteTab && !tabState) void loadTab(tab);
  }, [item, remoteTab, tab, tabState, loadTab]);

  useEffect(() => {
    if (item && item.type !== 'business' && (tab === 'facilities' || tab === 'reviews'))
      setTab('about');
  }, [item, tab]);

  const sidebarProfileId = item?.type === 'business' ? item.publicId : null;
  useEffect(() => {
    if (sidebarProfileId && tab === 'posts') {
      void loadTab('announcements');
      void loadTab('campaigns');
    }
  }, [sidebarProfileId, tab, loadTab]);

  async function morePosts() {
    if (!postsCursor || loadingMore) return;
    const request = generation.current;
    setLoadingMore(true);
    setError(null);
    try {
      const page = await fetchOrganizationPosts(slug, postsCursor);
      if (request !== generation.current) return;
      setPosts((current) => [
        ...current,
        ...page.posts.filter(
          (post) => !current.some((existing) => existing.publicId === post.publicId),
        ),
      ]);
      setPostsCursor(page.nextCursor);
    } catch {
      if (request === generation.current) setError(t.tabLoadError);
    } finally {
      if (request === generation.current) setLoadingMore(false);
    }
  }

  async function changeCover(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !item?.viewerCanManage || coverBusy) return;
    const profileId = item.publicId;
    const request = generation.current;
    setCoverBusy(true);
    setCoverNotice(null);
    setCoverError(null);
    try {
      const updated = await uploadOrganizationCover(item.organizationPublicId, file, profileId);
      if (request !== generation.current) return;
      const profile = updated.profiles.find((entry) => entry.publicId === profileId);
      if (!profile) throw new Error('Profile missing');
      const coverUrl = profile.coverUrl
        ? `${profile.coverUrl}${profile.coverUrl.includes('?') ? '&' : '?'}v=${Date.now()}`
        : null;
      setItem((current) => (current ? { ...current, coverUrl } : current));
      setCoverNotice(tools.coverSaved);
    } catch {
      if (request === generation.current) setCoverError(tools.coverError);
    } finally {
      if (request === generation.current) setCoverBusy(false);
    }
  }

  async function toggle() {
    if (!item || busy) return;
    const request = generation.current;
    setBusy(true);
    setError(null);
    try {
      const updated = item.followedByViewer
        ? await unfollowOrganization(slug)
        : await followOrganization(slug);
      if (request === generation.current) setItem(updated);
    } catch {
      if (request === generation.current) setError(t.error);
    } finally {
      if (request === generation.current) setBusy(false);
    }
  }

  if (notFound) {
    return (
      <div className="ss-page">
        <EmptyBlock
          title={messages.shell.notFoundTitle}
          description={messages.shell.notFoundBody}
          actions={
            <Link
              className="ss-button ss-button--secondary ss-button--sm"
              href={authPath(locale, 'organizations')}
            >
              {t.title}
            </Link>
          }
        />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="ss-page">
        <Panel>
          {profileLoadError ? (
            <ErrorBlock
              title={t.profileLoadError}
              actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
            />
          ) : (
            <RowSkeleton count={3} />
          )}
        </Panel>
      </div>
    );
  }

  const tabs: { id: BusinessTab; label: string }[] = [
    { id: 'posts', label: t.posts },
    { id: 'about', label: t.about },
    { id: 'announcements', label: t.announcements },
    { id: 'campaigns', label: t.campaigns },
    { id: 'menu', label: t.menu },
    ...(item.type === 'business' ? [{ id: 'facilities' as const, label: t.facilities }] : []),
    { id: 'gallery', label: t.gallery },
    ...(item.type === 'business'
      ? [{ id: 'reviews' as const, label: reviewsCopy[locale].business }]
      : []),
  ];

  return (
    <div className="ss-page biz-profile">
      <header className="biz-header">
        <div
          className="biz-header__cover"
          style={item.coverUrl ? { backgroundImage: `url(${item.coverUrl})` } : undefined}
        />
        {item.viewerCanManage ? (
          <label className={`biz-cover-picker${coverBusy ? ' is-busy' : ''}`}>
            <IconImage size={18} />
            <span>{coverBusy ? tools.uploading : tools.cover}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,.jpg,.jpeg,.png"
              className="ss-sr-only"
              aria-label={tools.cover}
              disabled={coverBusy}
              onChange={(event) => void changeCover(event)}
            />
          </label>
        ) : null}
        <div className="biz-header__body">
          <div className="biz-header__top">
            <div className="biz-header__logo-wrap">
              {item.logoUrl ? (
                <img className="biz-header__logo" src={item.logoUrl} alt={item.displayName} />
              ) : (
                <div className="biz-header__avatar-fallback">
                  <UserAvatar name={item.displayName} size="xl" />
                </div>
              )}
            </div>

            <div className="biz-header__actions">
              {isMember ? (
                <button
                  type="button"
                  className={`ss-button ss-button--sm ${item.followedByViewer ? 'ss-button--secondary' : 'ss-button--primary'}`}
                  disabled={busy}
                  onClick={() => void toggle()}
                >
                  {item.followedByViewer ? <IconUserCheck size={16} /> : <IconUserPlus size={16} />}
                  <span>{item.followedByViewer ? t.unfollow : t.follow}</span>
                </button>
              ) : null}
              {item.viewerCanManage ? (
                <Link
                  className="ss-button ss-button--secondary ss-button--sm"
                  href={links.profile(item.organizationPublicId)}
                >
                  <IconSettings size={16} />
                  <span>{t.manage}</span>
                </Link>
              ) : null}
            </div>
          </div>

          <div className="biz-header__info">
            <div className="biz-header__identity">
              <div className="biz-header__title-row">
                <h1 className="biz-header__title">{item.displayName}</h1>
                {item.type === 'business' ? (
                  <span className="ss-muted" style={{ overflowWrap: 'anywhere' }}>
                    @{item.slug}
                  </span>
                ) : null}
                {item.verified ? (
                  <StatusTag tone="brand" plain>
                    <IconBuilding size={14} />
                    {item.type === 'business' ? t.verified : t.verifiedInstitution}
                  </StatusTag>
                ) : null}
              </div>

              <div className="biz-header__meta">
                <span className="biz-header__meta-item">
                  <IconBuilding size={14} />
                  {t.types[item.type] ?? item.type}
                </span>
                <span className="biz-header__meta-dot">·</span>
                <span className="biz-header__meta-item">
                  <IconMapPin size={14} />
                  {item.district.name} · {item.province.name}
                </span>
                <span className="biz-header__meta-dot">·</span>
                <span className="biz-header__meta-item">
                  <IconUsers size={14} />
                  <strong>{item.followerCount}</strong> {t.followers}
                </span>
              </div>
            </div>

            {item.description ? (
              <p className="biz-header__description">{item.description}</p>
            ) : null}

            <div className="biz-header__facts">
              {item.addressText ? (
                <div className="biz-header__fact">
                  <IconMapPin size={14} />
                  <span className="biz-fact__label">{t.address}</span>
                  <span>{item.addressText}</span>
                </div>
              ) : null}
              {item.publicPhone ? (
                <div className="biz-header__fact">
                  <span className="biz-fact__label">{t.phone}</span>
                  <a href={`tel:${item.publicPhone}`}>{item.publicPhone}</a>
                </div>
              ) : null}
              {item.websiteUrl ? (
                <div className="biz-header__fact">
                  <span className="biz-fact__label">{t.website}</span>
                  <a href={item.websiteUrl} rel="noreferrer noopener" target="_blank">
                    {item.websiteUrl.replace(/^https?:\/\//, '')}
                  </a>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </header>
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {coverError ? <InlineAlert>{coverError}</InlineAlert> : null}
      {coverNotice ? <InlineAlert tone="success">{coverNotice}</InlineAlert> : null}

      <div className="biz-tabs-wrap">
        <TabStrip
          label={item.displayName}
          items={tabs.map((entry) => ({
            id: entry.id,
            label: entry.label,
            active: tab === entry.id,
            onSelect: () => setTab(entry.id),
          }))}
        />
      </div>

      {tab !== 'posts' && remoteTab && tabState === 'error' ? (
        <ErrorBlock
          title={t.tabLoadError}
          actions={<RetryButton label={messages.shell.retry} onClick={() => void loadTab(tab)} />}
        />
      ) : null}
      {tab !== 'posts' && remoteTab && (!tabState || tabState === 'loading') ? (
        <RowSkeleton count={3} />
      ) : null}

      {item.type === 'business' && tab === 'reviews' ? (
        <BusinessReviewsPanel locale={locale} slug={slug} />
      ) : null}
      {tab === 'posts' ? (
        <div className={item.type === 'business' ? 'profile-layout biz-profile-layout' : undefined}>
          {item.type === 'business' ? (
            <aside className="profile-aside biz-profile-aside" aria-label={item.displayName}>
              <BusinessReviewsPanel
                locale={locale}
                slug={slug}
                preview
                onShowAll={() => setTab('reviews')}
              />
              <Panel>
                <PanelHead title={t.announcements} />
                <PanelBody>
                  {tabStates.announcements === 'error' ? (
                    <ErrorBlock
                      title={t.tabLoadError}
                      actions={
                        <RetryButton
                          label={messages.shell.retry}
                          onClick={() => void loadTab('announcements')}
                        />
                      }
                    />
                  ) : tabStates.announcements !== 'ready' ? (
                    <RowSkeleton count={1} />
                  ) : announcements.length ? (
                    <div className="biz-sidebar-items">
                      {announcements.slice(0, 3).map((announcement) => (
                        <article key={announcement.publicId} className="biz-sidebar-note">
                          <small>
                            {formatDate(announcement.publishedAt ?? announcement.createdAt, locale)}
                          </small>
                          <h3>{announcement.title}</h3>
                          <p>{announcement.body}</p>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="ss-muted-text">{t.emptyAnnouncements}</p>
                  )}
                  <button
                    type="button"
                    className="ss-button ss-button--secondary ss-button--sm"
                    onClick={() => setTab('announcements')}
                  >
                    {tools.announcements}
                  </button>
                </PanelBody>
              </Panel>
              <Panel>
                <PanelHead title={t.campaigns} />
                <PanelBody>
                  {tabStates.campaigns === 'error' ? (
                    <ErrorBlock
                      title={t.tabLoadError}
                      actions={
                        <RetryButton
                          label={messages.shell.retry}
                          onClick={() => void loadTab('campaigns')}
                        />
                      }
                    />
                  ) : tabStates.campaigns !== 'ready' ? (
                    <RowSkeleton count={1} />
                  ) : campaigns.length ? (
                    <div className="biz-sidebar-items">
                      {campaigns.slice(0, 3).map((campaign) => (
                        <Link
                          key={campaign.publicId}
                          href={campaignPath(locale, campaign.publicId)}
                          className="biz-sidebar-campaign"
                        >
                          <h3>{campaign.title}</h3>
                          <p>{campaign.benefitText}</p>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="ss-muted-text">{t.emptyCampaigns}</p>
                  )}
                  <button
                    type="button"
                    className="ss-button ss-button--secondary ss-button--sm"
                    onClick={() => setTab('campaigns')}
                  >
                    {tools.campaigns}
                  </button>
                </PanelBody>
              </Panel>
            </aside>
          ) : null}
          <div className="profile-timeline">
            {tabState === 'error' ? (
              <ErrorBlock
                title={t.tabLoadError}
                actions={
                  <RetryButton label={messages.shell.retry} onClick={() => void loadTab('posts')} />
                }
              />
            ) : tabState !== 'ready' ? (
              <RowSkeleton count={3} />
            ) : posts.length ? (
              <div className="feed__list">
                {posts.map((post) => (
                  <PostCard
                    key={post.publicId}
                    post={post}
                    messages={messages}
                    locale={locale}
                    onDeleted={(publicId) => {
                      const request = generation.current;
                      setError(null);
                      void deleteOrganizationPost(item.organizationPublicId, publicId)
                        .then(() => {
                          if (request === generation.current)
                            setPosts((current) =>
                              current.filter((entry) => entry.publicId !== publicId),
                            );
                        })
                        .catch(() => {
                          if (request === generation.current) setError(t.tabLoadError);
                        });
                    }}
                  />
                ))}
                {postsCursor ? (
                  <button
                    type="button"
                    className="ss-button ss-button--secondary"
                    disabled={loadingMore}
                    onClick={() => void morePosts()}
                  >
                    {loadingMore ? messages.feed.loadingMore : messages.feed.loadMore}
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="biz-empty-card">
                <div className="biz-empty-card__icon">
                  <IconSparkle size={26} />
                </div>
                <h3 className="biz-empty-card__title">{t.emptyPosts}</h3>
              </div>
            )}
          </div>
        </div>
      ) : null}
      {ownerEditor && tab === 'gallery' ? (
        <InlineBusinessGallery
          key={item.publicId}
          locale={locale}
          publicId={item.organizationPublicId}
          profilePublicId={item.publicId}
          embedded
        />
      ) : null}
      {ownerEditor && tab === 'announcements' ? (
        <InlineBusinessAnnouncements
          key={item.publicId}
          locale={locale}
          publicId={item.organizationPublicId}
          embedded
        />
      ) : null}
      {ownerEditor && tab === 'campaigns' ? (
        <InlineBusinessCampaigns
          key={item.publicId}
          locale={locale}
          publicId={item.organizationPublicId}
          profilePublicId={item.publicId}
          embedded
        />
      ) : null}

      {tab === 'about' ? <OrganizationAboutTab item={item} locale={locale} /> : null}

      {!ownerEditor && tab === 'announcements' && tabState === 'ready' ? (
        announcements.length === 0 ? (
          <div className="biz-empty-card">
            <div className="biz-empty-card__icon">
              <IconMegaphone size={26} />
            </div>
            <h3 className="biz-empty-card__title">{t.emptyAnnouncements}</h3>
          </div>
        ) : (
          <div className="ss-stack">
            {announcements.map((announcement) => (
              <article key={announcement.publicId} className="announcement-card">
                <p className="announcement-card__kicker">
                  {formatDate(announcement.publishedAt ?? announcement.createdAt, locale)}
                </p>
                <h2
                  id={`announcement-${announcement.publicId}`}
                  className="announcement-card__title"
                >
                  {announcement.title}
                </h2>
                <p className="announcement-card__body">{announcement.body}</p>
              </article>
            ))}
          </div>
        )
      ) : null}

      {!ownerEditor && tab === 'campaigns' && tabState === 'ready' ? (
        campaigns.length === 0 ? (
          <div className="biz-empty-card">
            <div className="biz-empty-card__icon">
              <IconTag size={26} />
            </div>
            <h3 className="biz-empty-card__title">{t.emptyCampaigns}</h3>
          </div>
        ) : (
          <div className="ss-stack">
            {campaigns.map((campaign) => (
              <article key={campaign.publicId} className="announcement-card">
                <p className="announcement-card__kicker">{campaign.benefitText}</p>
                <h2 className="announcement-card__title">
                  <Link href={campaignPath(locale, campaign.publicId)}>{campaign.title}</Link>
                </h2>
                <p className="announcement-card__body">{campaign.description}</p>
              </article>
            ))}
          </div>
        )
      ) : null}

      {tab === 'menu' && tabState === 'ready' ? (
        <OrganizationMenuTab menu={menu} locale={locale} />
      ) : null}

      {tab === 'facilities' ? (
        !item.facilities?.declared ? (
          <div className="biz-empty-card">
            <div className="biz-empty-card__icon">
              <IconBuilding size={26} />
            </div>
            <h3 className="biz-empty-card__title">{t.emptyFacilities}</h3>
          </div>
        ) : (
          <BusinessFacilitiesGrid locale={locale} facilities={item.facilities} />
        )
      ) : null}

      {!ownerEditor && tab === 'gallery' && tabState === 'ready' ? (
        gallery.length === 0 ? (
          <div className="biz-empty-card">
            <div className="biz-empty-card__icon">
              <IconImage size={26} />
            </div>
            <h3 className="biz-empty-card__title">{t.emptyGallery}</h3>
          </div>
        ) : (
          <div className="biz-gallery">
            {gallery.map((image) => (
              <a key={image.publicId} href={image.imageUrl} target="_blank" rel="noreferrer">
                <img src={image.imageUrl} alt={image.altText ?? item.displayName} />
              </a>
            ))}
          </div>
        )
      ) : null}
    </div>
  );
}

export function OrganizationApplyPage({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const searchParams = useSearchParams();
  const preset = searchParams.get('type');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<OrganizationManage | null>(null);
  const [draft, setDraft] = useState<OrganizationManage | null>(null);
  const draftRef = useRef<OrganizationManage | null>(null);
  const [existing, setExisting] = useState<OrganizationManage[]>([]);
  const [documentSaved, setDocumentSaved] = useState(false);
  const [step, setStep] = useState(0);
  const [handle, setHandle] = useState('');
  const [mapLocation, setMapLocation] = useState<BusinessPoint | null>(null);
  const [orgType, setOrgType] = useState<OrganizationType>(
    preset === 'business' ||
      preset === 'municipality' ||
      preset === 'university' ||
      preset === 'institution'
      ? preset
      : 'business',
  );
  const [place, setPlace] = useState<string | null>(null);
  const steps = [t.identity, t.address, t.contact, t.visuals, t.documents, t.review];

  useEffect(() => {
    void fetchMine({ limit: 50 })
      .then((result) => setExisting(result.organizations))
      .catch(() => setError(t.error));
  }, [t.error]);

  useEffect(() => {
    void fetchClientSession().then((session) => {
      if (session.authenticated && session.user.location) {
        setPlace(`${session.user.location.districtName} · ${session.user.location.provinceName}`);
      }
    });
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const session = await fetchClientSession();
      if (!session.authenticated || !session.user.location) {
        setError(t.error);
        return;
      }
      const issue =
        orgType === 'business' && !draftRef.current ? businessHandleIssue(handle) : null;
      if (issue) {
        setError(businessHandleCopy[locale][issue]);
        return;
      }
      if (orgType === 'business' && !draftRef.current && !mapLocation) {
        setError('Google Haritalar koordinatlarını girip müşteri girişini doğrulayın.');
        return;
      }
      let organization = draftRef.current;
      if (!organization)
        organization = await createOrganization({
          type: orgType,
          ...(orgType === 'business'
            ? { businessHandle: handle, mapLocation: mapLocation ?? undefined }
            : {}),
          legalName: String(form.get('legalName') ?? ''),
          registrationNumber: String(form.get('registrationNumber') ?? '') || undefined,
          taxNumber: String(form.get('taxNumber') ?? '') || undefined,
          displayName: String(form.get('displayName') ?? ''),
          description: String(form.get('description') ?? '') || undefined,
          provinceId: session.user.location.provinceId,
          districtId: session.user.location.districtId,
          addressText: String(form.get('addressText') ?? '') || undefined,
          publicPhone: String(form.get('publicPhone') ?? '') || undefined,
          publicEmail: String(form.get('publicEmail') ?? '') || undefined,
          websiteUrl: String(form.get('websiteUrl') ?? '') || undefined,
        });
      draftRef.current = organization;
      setDraft(organization);
      await updateOrganization(organization.publicId, {
        legalName: String(form.get('legalName') ?? ''),
        ...(form.get('registrationNumber')
          ? { registrationNumber: String(form.get('registrationNumber')) }
          : {}),
        ...(form.get('taxNumber') ? { taxNumber: String(form.get('taxNumber')) } : {}),
      });
      organization = await updateOrganizationProfile(
        organization.publicId,
        organization.profiles[0]!.publicId,
        {
          displayName: String(form.get('displayName') ?? ''),
          description: String(form.get('description') ?? '') || null,
          addressText: String(form.get('addressText') ?? '') || null,
          publicPhone: String(form.get('publicPhone') ?? '') || null,
          publicEmail: String(form.get('publicEmail') ?? '') || null,
          websiteUrl: String(form.get('websiteUrl') ?? '') || null,
        },
      );
      draftRef.current = organization;
      setDraft(organization);
      const logoField = formElement.elements.namedItem('logo');
      const logo = logoField instanceof HTMLInputElement ? logoField.files?.[0] : null;
      if (logo instanceof File && logo.size > 0) {
        organization = await uploadOrganizationLogo(organization.publicId, logo);
        draftRef.current = organization;
        setDraft(organization);
        const input = formElement.elements.namedItem('logo');
        if (input instanceof HTMLInputElement) input.value = '';
      }
      const documentField = formElement.elements.namedItem('document');
      const file = documentField instanceof HTMLInputElement ? documentField.files?.[0] : null;
      if (file instanceof File && file.size > 0) {
        await uploadOrganizationDocument({
          publicId: organization.publicId,
          documentType:
            organization.type === 'business' ? 'tax_certificate' : 'official_authorization',
          file,
        });
        setDocumentSaved(true);
        const input = formElement.elements.namedItem('document');
        if (input instanceof HTMLInputElement) input.value = '';
      }
      if (step < steps.length - 1) {
        setStep((current) => current + 1);
        return;
      }
      const submitted = await submitOrganization(organization.publicId);
      if (submitted.status !== 'pending_approval') throw new Error('SUBMISSION_NOT_PENDING');
      setCreated(submitted);
    } catch (cause) {
      setError(
        cause instanceof OrganizationsApiError && cause.code === 'MAP_DISTRICT'
          ? 'Konum, kayıtlı il ve ilçe sınırlarında olmalıdır.'
          : cause instanceof OrganizationsApiError && cause.code === 'USERNAME_TAKEN'
            ? businessHandleCopy[locale].unavailable
            : cause instanceof OrganizationsApiError &&
                cause.code === 'ORGANIZATION_REQUIRED_DOCUMENT_MISSING'
              ? t.documentRequired
              : cause instanceof OrganizationsApiError &&
                  cause.code === 'ORGANIZATION_LOGO_REQUIRED'
                ? t.logoRequired
                : t.error,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <Link className="ss-head__back" href={authPath(locale, 'organizations')}>
            {t.title}
          </Link>
          <h1 className="ss-head__title">{t.apply}</h1>
          <p className="ss-head__lead">{t.applyLead}</p>
        </div>
      </header>

      {created ? (
        <Panel padded>
          <InlineAlert tone="success">
            {created.status === 'pending_approval' ? t.pendingNote : t.applyLead}
          </InlineAlert>
          <StatusBadge status={created.status} messages={getMessages(locale)} />
          <div className="ss-btn-row">
            <Link
              className="ss-button ss-button--primary ss-button--sm"
              href={organizationManagePath(locale, created.publicId)}
            >
              <IconSettings size={16} />
              {t.manage}
            </Link>
          </div>
        </Panel>
      ) : null}

      {error ? <InlineAlert>{error}</InlineAlert> : null}

      {created ? null : (
        <>
          {draft ? (
            <Note>
              <p>{t.draftSaved}</p>
              <Link href={organizationManagePath(locale, draft.publicId)}>{t.continueDraft}</Link>
            </Note>
          ) : existing.some(
              (entry) =>
                entry.type === orgType &&
                entry.profiles.some((profile) => profile.viewerRole === 'owner') &&
                ['draft', 'pending_approval', 'changes_requested', 'rejected'].includes(
                  entry.status,
                ),
            ) ? (
            <Panel>
              <PanelHead title={t.savedApplications} />
              <PanelBody>
                <ul className="ss-rows">
                  {existing
                    .filter(
                      (entry) =>
                        entry.type === orgType &&
                        entry.profiles.some((profile) => profile.viewerRole === 'owner') &&
                        ['draft', 'pending_approval', 'changes_requested', 'rejected'].includes(
                          entry.status,
                        ),
                    )
                    .map((entry) => (
                      <li key={entry.publicId}>
                        <Link href={organizationManagePath(locale, entry.publicId)}>
                          {entry.legalName} · {t.continueDraft}
                        </Link>
                        <StatusBadge status={entry.status} messages={getMessages(locale)} />
                      </li>
                    ))}
                </ul>
              </PanelBody>
            </Panel>
          ) : null}
          <ol className="ss-steps">
            {steps.map((label, index) => (
              <li
                key={label}
                className={index === step ? 'is-active' : index < step ? 'is-done' : ''}
              >
                {label}
              </li>
            ))}
          </ol>
          <Panel>
            <PanelHead title={steps[step] ?? t.apply} />
            <PanelBody>
              <form className="ss-form" onSubmit={(event) => void onSubmit(event)}>
                <div hidden={step !== 0}>
                  <div className="ss-form__grid">
                    <label className="ss-label">
                      {t.type}
                      <select
                        name="type"
                        value={orgType}
                        suppressHydrationWarning
                        disabled={preset === 'business' || Boolean(draft)}
                        onChange={(event) => {
                          setMapLocation(null);
                          setOrgType(event.target.value as OrganizationType);
                        }}
                      >
                        {preset === 'institution' ? (
                          <>
                            <option value="municipality">{t.types.municipality}</option>
                            <option value="university">{t.types.university}</option>
                            <option value="institution">{t.types.institution}</option>
                          </>
                        ) : preset === 'business' ? (
                          <option value="business">{t.types.business}</option>
                        ) : (
                          <>
                            <option value="business">{t.types.business}</option>
                            <option value="municipality">{t.types.municipality}</option>
                            <option value="university">{t.types.university}</option>
                            <option value="institution">{t.types.institution}</option>
                          </>
                        )}
                      </select>
                    </label>
                    <label className="ss-label">
                      {t.legalName}
                      <input
                        name="legalName"
                        required={step === 0}
                        minLength={2}
                        suppressHydrationWarning
                      />
                    </label>
                    {orgType === 'business' ? (
                      <BusinessHandleField
                        locale={locale}
                        value={handle}
                        application
                        disabled={busy || Boolean(draft)}
                        onChange={(value) => {
                          setHandle(value);
                          setError(null);
                        }}
                      />
                    ) : null}
                    {orgType === 'business' ? (
                      <CoordinateField disabled={busy || !!draft} onChange={setMapLocation} />
                    ) : null}
                    <label className="ss-label">
                      {t.displayName}
                      <input
                        name="displayName"
                        required={step === 0}
                        minLength={2}
                        suppressHydrationWarning
                      />
                    </label>
                  </div>
                  <label className="ss-label">
                    {t.description}
                    <textarea name="description" rows={4} suppressHydrationWarning />
                  </label>
                </div>
                <div hidden={step !== 1}>
                  <Note>{place ?? t.applyLead}</Note>
                  <label className="ss-label">
                    {t.address}
                    <textarea
                      name="addressText"
                      rows={3}
                      maxLength={500}
                      suppressHydrationWarning
                    />
                  </label>
                </div>
                <div hidden={step !== 2}>
                  <div className="ss-form__grid">
                    <label className="ss-label">
                      {t.phone}
                      <input name="publicPhone" maxLength={40} suppressHydrationWarning />
                    </label>
                    <label className="ss-label">
                      {t.email}
                      <input name="publicEmail" type="email" suppressHydrationWarning />
                    </label>
                    <label className="ss-label">
                      {t.website}
                      <input name="websiteUrl" type="url" suppressHydrationWarning />
                    </label>
                  </div>
                </div>
                <div hidden={step !== 3}>
                  <label className="ss-label">
                    {t.visuals}
                    <input name="logo" type="file" accept="image/jpeg,image/png" />
                  </label>
                  <UploadGuidance kind="avatar" locale={locale} />
                </div>
                <div hidden={step !== 4}>
                  <div className="ss-form__grid">
                    <label className="ss-label">
                      {t.registrationNumber}
                      <input name="registrationNumber" suppressHydrationWarning />
                    </label>
                    {orgType === 'business' ? (
                      <label className="ss-label">
                        {t.taxNumber}
                        <input name="taxNumber" suppressHydrationWarning />
                      </label>
                    ) : null}
                  </div>
                  <label className="ss-label">
                    {t.upload}
                    <span className="ss-label__hint">
                      {orgType === 'business'
                        ? t.documentTypes.tax_certificate
                        : t.documentTypes.official_authorization}
                    </span>
                    <input
                      name="document"
                      type="file"
                      accept="application/pdf,image/jpeg,image/png"
                      suppressHydrationWarning
                      required={step === 4 && !documentSaved}
                    />
                  </label>
                  <UploadGuidance kind="document" locale={locale} />
                </div>
                <div hidden={step !== 5}>
                  <Note>{t.applyLead}</Note>
                </div>
                <div className="ss-form__actions">
                  {step > 0 ? (
                    <button
                      type="button"
                      className="ss-button ss-button--secondary"
                      disabled={busy}
                      onClick={() => setStep((current) => current - 1)}
                    >
                      {t.back}
                    </button>
                  ) : null}
                  <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
                    {busy ? t.save : step < steps.length - 1 ? t.next : t.submit}
                  </button>
                </div>
              </form>
            </PanelBody>
          </Panel>
        </>
      )}
    </div>
  );
}

export function MyOrganizationsPage({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [items, setItems] = useState<OrganizationManage[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetchMine({ limit: 30 })
      .then((result) => setItems(result.organizations))
      .catch(() => {
        setItems([]);
        setError(t.error);
      });
  }, [t.error]);

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.mine}</h1>
          <p className="ss-head__lead">{t.applyLead}</p>
        </div>
        <div className="ss-head__actions">
          <Link
            className="ss-button ss-button--primary ss-button--sm"
            href={authPath(locale, 'organizationApply')}
          >
            <IconPlus size={16} />
            {t.apply}
          </Link>
        </div>
      </header>

      <TabNav items={orgTabs(locale, t, 'mine')} label={t.title} />

      {error ? (
        <ErrorBlock title={messages.shell.errorTitle} description={error} />
      ) : items === null ? (
        <Panel>
          <RowSkeleton count={2} />
        </Panel>
      ) : items.length === 0 ? (
        <EmptyBlock
          icon={<IconBuilding size={24} />}
          title={t.emptyMine}
          description={t.applyLead}
          actions={
            <Link
              className="ss-button ss-button--primary ss-button--sm"
              href={authPath(locale, 'organizationApply')}
            >
              {t.apply}
            </Link>
          }
        />
      ) : (
        <Panel>
          <ul className="ss-rows">
            {items.map((item) => (
              <li key={item.publicId}>
                <div className="ss-row">
                  <div className="ss-row__main">
                    <span className="ss-row__title">{item.legalName}</span>
                    <span className="ss-row__meta">
                      {t.types[item.type] ?? item.type} · {item.profiles.length} {t.branches}
                    </span>
                  </div>
                  <div className="ss-row__aside">
                    <StatusBadge status={item.status} messages={messages} />
                    <Link
                      className="ss-button ss-button--secondary ss-button--sm"
                      href={organizationManagePath(locale, item.publicId)}
                    >
                      <IconSettings size={16} />
                      {t.manage}
                    </Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

export type OrganizationManageSection =
  | 'status'
  | 'identity'
  | 'tools'
  | 'announcements'
  | 'visuals'
  | 'posts'
  | 'menu'
  | 'facilities'
  | 'hours'
  | 'gallery'
  | 'branches'
  | 'documents'
  | 'staff';

const ALL_MANAGE_SECTIONS: OrganizationManageSection[] = [
  'status',
  'identity',
  'tools',
  'announcements',
  'visuals',
  'posts',
  'menu',
  'facilities',
  'hours',
  'gallery',
  'branches',
  'documents',
  'staff',
];

export function OrganizationManagePage({
  locale,
  publicId,
  backHref,
  include = ALL_MANAGE_SECTIONS,
}: {
  locale: Locale;
  publicId: string;
  backHref?: string;
  include?: OrganizationManageSection[];
}) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const links = usePanelLinks(locale);
  const sections = include.join(',');
  const show = (section: OrganizationManageSection) => include.includes(section);
  const [item, setItem] = useState<OrganizationManage | null>(null);
  const [documents, setDocuments] = useState<OrganizationDocument[]>([]);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [announcements, setAnnouncements] = useState<OrganizationAnnouncement[]>([]);
  const [menu, setMenu] = useState<OrganizationMenuCategory[]>([]);
  const [amenities, setAmenities] = useState<OrganizationAmenity[]>([]);
  const [gallery, setGallery] = useState<OrganizationGalleryImage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const enabled = (section: OrganizationManageSection) => sections.split(',').includes(section);
    try {
      const manage = await fetchManage(publicId);
      setItem(manage);
      const owner = manage.profiles.some((profile) => profile.viewerRole === 'owner');
      if (
        owner &&
        enabled('identity') &&
        ['draft', 'pending_approval', 'changes_requested', 'rejected'].includes(manage.status)
      )
        return;
      const active = manage.status === 'active';
      const [docs, staff, notes, menuItems, facilityItems, images] = await Promise.all([
        enabled('documents') ? fetchOrganizationDocuments(publicId) : Promise.resolve([]),
        enabled('staff') ? fetchOrganizationMembers(publicId) : Promise.resolve([]),
        enabled('announcements') && active
          ? fetchManagedAnnouncements(publicId)
          : Promise.resolve([]),
        enabled('menu') ? fetchManagedMenu(publicId) : Promise.resolve([]),
        enabled('facilities') ? fetchManagedAmenities(publicId) : Promise.resolve([]),
        enabled('gallery') ? fetchManagedGallery(publicId) : Promise.resolve([]),
      ]);
      setDocuments(docs);
      setMembers(staff);
      setAnnouncements(notes);
      setMenu(menuItems);
      setAmenities(facilityItems);
      setGallery(images);
    } catch {
      setError(t.error);
    }
  }, [publicId, sections, t.error]);

  useEffect(() => void load(), [load]);

  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      await load();
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get('file');
    if (!(file instanceof File) || file.size === 0) return;
    await run(async () => {
      await uploadOrganizationDocument({
        publicId,
        documentType: String(data.get('documentType')) as 'tax_certificate',
        file,
      });
      form.reset();
    });
  }

  const [branchPoint, setBranchPoint] = useState<BusinessPoint | null>(null);
  const [branchKey, resetBranch] = useState(0);
  async function addBranch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    await run(async () => {
      const session = await fetchClientSession();
      if (!session.authenticated || !session.user.location) throw new Error('session');
      await createOrganizationProfile(publicId, {
        mapLocation: item?.type === 'business' ? (branchPoint ?? undefined) : undefined,
        displayName: String(data.get('displayName') ?? ''),
        provinceId: session.user.location.provinceId,
        districtId: session.user.location.districtId,
      });
      form.reset();
      setBranchPoint(null);
      resetBranch((n) => n + 1);
    });
  }

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    await run(async () => {
      await inviteOrganizationMember(publicId, {
        email: String(data.get('email') ?? ''),
        role: String(data.get('role')) === 'admin' ? 'admin' : 'staff',
      });
      form.reset();
      setNotice(t.invite);
    });
  }

  if (!item && error) {
    return (
      <div className="ss-page">
        <ErrorBlock
          title={error}
          actions={
            <RetryButton
              label={
                locale === 'en' ? 'Retry' : locale === 'de' ? 'Erneut versuchen' : 'Yeniden dene'
              }
              onClick={() => void load()}
            />
          }
        />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="ss-page">
        <Panel>
          <RowSkeleton count={3} />
        </Panel>
      </div>
    );
  }

  const viewerRole = item.profiles.find((profile) => profile.viewerRole)?.viewerRole ?? null;
  if (
    viewerRole === 'owner' &&
    show('identity') &&
    ['draft', 'pending_approval', 'changes_requested', 'rejected'].includes(item.status)
  ) {
    return <OperatorApplicationPage locale={locale} publicId={publicId} />;
  }
  const canFinance = viewerRole === 'owner' || viewerRole === 'admin';
  const profilePublicId = item.profiles[0]?.publicId ?? publicId;
  const toolsCopy =
    locale === 'en'
      ? {
          title: 'Business tools',
          wallet: 'Available and reserved rights',
          ads: 'Sponsored placements',
          auctions: 'Sealed-bid opportunities',
          campaigns: 'Offers and redemption',
        }
      : locale === 'de'
        ? {
            title: 'Unternehmenswerkzeuge',
            wallet: 'Verfügbare und reservierte Rechte',
            ads: 'Gesponserte Platzierungen',
            auctions: 'Verdeckte Ausschreibungen',
            campaigns: 'Angebote und Einlösung',
          }
        : {
            title: 'İşletme araçları',
            wallet: 'Kullanılabilir ve blokeli haklar',
            ads: 'Sponsorlu yayınlar',
            auctions: 'Kapalı teklif fırsatları',
            campaigns: 'Teklifler ve kod doğrulama',
          };

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <Link className="ss-head__back" href={backHref ?? links.home}>
            {t.mine}
          </Link>
          <h1 className="ss-head__title">{item.legalName}</h1>
          {item.status !== 'active' && show('documents') ? (
            <a href="#required-document">
              Gerekli belge ·{' '}
              {item.type === 'business'
                ? t.documentTypes.tax_certificate
                : t.documentTypes.official_authorization}{' '}
              ·{' '}
              {documents.some(
                (doc) =>
                  doc.documentType ===
                    (item.type === 'business' ? 'tax_certificate' : 'official_authorization') &&
                  ['pending', 'accepted'].includes(doc.status),
              )
                ? 'Yüklendi, inceleme durumunu kontrol et'
                : 'Belgeyi yükle'}
            </a>
          ) : null}
          <p className="ss-head__lead">{t.types[item.type] ?? item.type}</p>
        </div>
        <div className="ss-head__actions">
          <StatusBadge status={item.status} messages={messages} />
          {show('status') &&
          viewerRole === 'owner' &&
          ['draft', 'changes_requested', 'rejected'].includes(item.status) ? (
            <button
              type="button"
              className="ss-button ss-button--primary ss-button--sm"
              disabled={busy}
              onClick={() => void run(() => submitOrganization(publicId))}
            >
              {t.submit}
            </button>
          ) : null}
        </div>
      </header>

      {show('status') ? (
        <>
          {item.status === 'pending_approval' ? <Note>{t.pendingNote}</Note> : null}
          {item.status === 'changes_requested' ? <Note>{t.changesNote}</Note> : null}
          {item.status === 'rejected' ? (
            <Note>
              {t.rejectedNote}
              {item.rejectionReason ? ` — ${item.rejectionReason}` : ''}
            </Note>
          ) : null}
        </>
      ) : null}
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}

      {show('tools') ? (
        canFinance ? (
          <Panel>
            <PanelHead title={toolsCopy.title} />
            <PanelBody>
              <div className="operator-tools">
                <Link className="operator-tools__card" href={links.wallet(profilePublicId)}>
                  <strong>
                    <IconWallet size={16} /> {t.wallet}
                  </strong>
                  <span>{toolsCopy.wallet}</span>
                </Link>
                <Link className="operator-tools__card" href={links.campaigns(publicId)}>
                  <strong>
                    <IconTag size={16} /> {t.campaigns}
                  </strong>
                  <span>{toolsCopy.campaigns}</span>
                </Link>
                <Link className="operator-tools__card" href={links.ads(profilePublicId)}>
                  <strong>
                    <IconMegaphone size={16} /> {t.ads}
                  </strong>
                  <span>{toolsCopy.ads}</span>
                </Link>
                <Link className="operator-tools__card" href={links.auctions}>
                  <strong>
                    <IconGavel size={16} /> {t.auctions}
                  </strong>
                  <span>{toolsCopy.auctions}</span>
                </Link>
              </div>
            </PanelBody>
          </Panel>
        ) : (
          <Note icon={<IconCard size={18} />}>{t.financeNote}</Note>
        )
      ) : null}

      {show('announcements') && canFinance && item.status === 'active' ? (
        <Panel>
          <PanelHead title={t.announcements} description={`${announcements.length}`} />
          <PanelBody>
            <form
              className="ss-form"
              onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget;
                const data = new FormData(form);
                void run(async () => {
                  await createOrganizationAnnouncement(publicId, {
                    title: String(data.get('title') ?? ''),
                    body: String(data.get('body') ?? ''),
                  });
                  form.reset();
                });
              }}
            >
              <label className="ss-label">
                {t.titleLabel}
                <input name="title" required minLength={3} maxLength={120} />
              </label>
              <label className="ss-label">
                {t.bodyLabel}
                <textarea name="body" required minLength={3} maxLength={4000} rows={4} />
              </label>
              <div className="ss-form__actions">
                <button type="submit" className="ss-button ss-button--secondary" disabled={busy}>
                  {t.createAnnouncement}
                </button>
              </div>
            </form>
          </PanelBody>
          {announcements.length > 0 ? (
            <ul className="ss-rows">
              {announcements.map((announcement) => (
                <li key={announcement.publicId}>
                  <div className="ss-row">
                    <div className="ss-row__main">
                      <span className="ss-row__title">{announcement.title}</span>
                      <span className="ss-row__meta">
                        {announcement.status === 'published'
                          ? t.published
                          : announcement.status === 'archived'
                            ? t.archived
                            : t.draft}
                      </span>
                    </div>
                    <div className="ss-row__aside">
                      {announcement.status !== 'published' && announcement.status !== 'archived' ? (
                        <button
                          type="button"
                          className="ss-button ss-button--primary ss-button--sm"
                          disabled={busy}
                          onClick={() =>
                            void run(() =>
                              publishOrganizationAnnouncement(publicId, announcement.publicId),
                            )
                          }
                        >
                          {t.publish}
                        </button>
                      ) : null}
                      {announcement.status !== 'archived' ? (
                        <button
                          type="button"
                          className="ss-button ss-button--secondary ss-button--sm"
                          disabled={busy}
                          onClick={() =>
                            void run(() =>
                              archiveOrganizationAnnouncement(publicId, announcement.publicId),
                            )
                          }
                        >
                          {t.archive}
                        </button>
                      ) : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </Panel>
      ) : null}

      {canFinance && show('visuals') ? (
        <Panel>
          <PanelHead title={t.visuals} />
          <PanelBody>
            <form
              className="ss-form"
              onSubmit={(event) => {
                event.preventDefault();
                const file = new FormData(event.currentTarget).get('cover');
                if (file instanceof File && file.size > 0) {
                  void run(() => uploadOrganizationCover(publicId, file));
                }
              }}
            >
              <label className="ss-label">
                Cover
                <input name="cover" type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png" />
              </label>
              <UploadGuidance kind="businessCover" locale={locale} />
              <button type="submit" className="ss-button ss-button--secondary" disabled={busy}>
                {t.save}
              </button>
            </form>
          </PanelBody>
        </Panel>
      ) : null}
      {canFinance && show('posts') ? (
        <Panel>
          <PanelHead title={t.posts} />
          <PanelBody>
            <form
              className="ss-form"
              onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget;
                const body = String(new FormData(form).get('body') ?? '');
                void run(async () => {
                  await createOrganizationPost(publicId, {
                    body,
                    scope: 'district',
                    mediaTokens: [],
                  });
                  form.reset();
                });
              }}
            >
              <label className="ss-label">
                {t.bodyLabel}
                <textarea name="body" required minLength={1} maxLength={2000} rows={3} />
              </label>
              <button type="submit" className="ss-button ss-button--secondary" disabled={busy}>
                {t.save}
              </button>
            </form>
          </PanelBody>
        </Panel>
      ) : null}
      {canFinance && show('menu') ? (
        <Panel>
          <PanelHead title={t.menu} />
          <PanelBody>
            <form
              className="ss-form"
              onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget;
                void run(async () => {
                  await createMenuCategory(publicId, String(new FormData(form).get('name') ?? ''));
                  form.reset();
                });
              }}
            >
              <label className="ss-label">
                {t.displayName}
                <input name="name" required maxLength={80} />
              </label>
              <button type="submit" className="ss-button ss-button--secondary" disabled={busy}>
                {t.save}
              </button>
            </form>
            {menu.map((category) => (
              <form
                key={category.publicId}
                className="ss-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  const data = new FormData(event.currentTarget);
                  const lira = String(data.get('price') ?? '0').replace(',', '.');
                  const [whole = '0', fraction = '00'] = lira.split('.');
                  const priceKurus =
                    Number(whole) * 100 + Number(fraction.slice(0, 2).padEnd(2, '0'));
                  const description = String(data.get('description') ?? '').trim();
                  void run(() =>
                    createMenuItem(publicId, category.publicId, {
                      name: String(data.get('name') ?? ''),
                      ...(description ? { description } : {}),
                      priceKurus,
                    }),
                  );
                }}
              >
                <h3>{category.name}</h3>
                <input name="name" required maxLength={120} placeholder={t.displayName} />
                <input name="description" maxLength={400} placeholder={t.description} />
                <input name="price" inputMode="decimal" placeholder="0,00" />
                <button type="submit" className="ss-button ss-button--secondary" disabled={busy}>
                  {t.save}
                </button>
              </form>
            ))}
          </PanelBody>
        </Panel>
      ) : null}
      {canFinance && show('facilities') ? (
        <Panel>
          <PanelHead title={t.facilities} />
          <PanelBody>
            <form
              className="ss-form"
              onSubmit={(event) => {
                event.preventDefault();
                const selected = amenities
                  .filter((amenity) => {
                    const field = event.currentTarget.elements.namedItem(amenity.slug);
                    return field instanceof HTMLInputElement && field.checked;
                  })
                  .map((amenity) => amenity.slug);
                void run(() => updateOrganizationAmenities(publicId, selected));
              }}
            >
              {amenities.map((amenity) => (
                <label key={amenity.slug} className="ss-label">
                  <input type="checkbox" name={amenity.slug} defaultChecked={amenity.selected} />{' '}
                  {amenityLabels[amenity.slug]?.[locale] ?? amenity.slug}
                </label>
              ))}
              <button type="submit" className="ss-button ss-button--secondary" disabled={busy}>
                {t.save}
              </button>
            </form>
          </PanelBody>
        </Panel>
      ) : null}
      {canFinance && show('hours') ? (
        <Panel>
          <PanelHead title={t.hours} />
          <PanelBody>
            <form
              className="ss-form"
              onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget;
                const days = [1, 2, 3, 4, 5, 6, 7].map((weekday) => {
                  const closedField = form.elements.namedItem(`closed-${weekday}`);
                  const openField = form.elements.namedItem(`open-${weekday}`);
                  const closeField = form.elements.namedItem(`close-${weekday}`);
                  const closed = closedField instanceof HTMLInputElement && closedField.checked;
                  const open =
                    openField instanceof HTMLInputElement && openField.value
                      ? openField.value
                      : null;
                  const close =
                    closeField instanceof HTMLInputElement && closeField.value
                      ? closeField.value
                      : null;
                  return {
                    weekday,
                    closed,
                    open: closed ? null : open,
                    close: closed ? null : close,
                  };
                });
                void run(() => updateOpeningHours(publicId, { days }));
              }}
            >
              {weekdayLabels[locale].map((label, index) => {
                const weekday = index + 1;
                const current = item.profiles[0]?.openingHours?.days.find(
                  (day) => day.weekday === weekday,
                );
                return (
                  <div key={weekday} className="biz-hours-row">
                    <span>{label}</span>
                    <label className="ss-label">
                      <input
                        type="checkbox"
                        name={`closed-${weekday}`}
                        defaultChecked={current?.closed ?? false}
                      />{' '}
                      {t.closedDay}
                    </label>
                    <input
                      type="time"
                      name={`open-${weekday}`}
                      defaultValue={current?.open ?? '09:00'}
                    />
                    <input
                      type="time"
                      name={`close-${weekday}`}
                      defaultValue={current?.close ?? '18:00'}
                    />
                  </div>
                );
              })}
              <button type="submit" className="ss-button ss-button--secondary" disabled={busy}>
                {t.save}
              </button>
            </form>
          </PanelBody>
        </Panel>
      ) : null}
      {canFinance && show('gallery') ? (
        <Panel>
          <PanelHead title={t.gallery} />
          <PanelBody>
            <form
              className="ss-form"
              onSubmit={(event) => {
                event.preventDefault();
                const file = new FormData(event.currentTarget).get('image');
                if (file instanceof File && file.size > 0) {
                  void run(() => uploadOrganizationGalleryImage(publicId, file));
                }
              }}
            >
              <input
                name="image"
                type="file"
                accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                aria-label={t.upload}
              />
              <UploadGuidance kind="gallery" locale={locale} />
              <button type="submit" className="ss-button ss-button--secondary" disabled={busy}>
                {t.upload}
              </button>
            </form>
            <div className="biz-gallery">
              {gallery.map((image) => (
                <button
                  key={image.publicId}
                  type="button"
                  onClick={() =>
                    void run(() => deleteOrganizationGalleryImage(publicId, image.publicId))
                  }
                >
                  <img src={image.imageUrl} alt="" />
                </button>
              ))}
            </div>
          </PanelBody>
        </Panel>
      ) : null}

      {show('branches') ? (
        <Panel>
          <PanelHead title={t.branches} description={`${item.profiles.length}`} />
          {item.profiles.length > 0 ? (
            <ul className="ss-rows">
              {item.profiles.map((profile) => (
                <li key={profile.publicId}>
                  <div className="ss-row">
                    <div className="ss-row__main">
                      <span className="ss-row__title">
                        <Link href={organizationPath(locale, profile.slug)}>
                          {profile.displayName}
                        </Link>
                      </span>
                      <span className="ss-row__meta">
                        {profile.district.name} · {profile.province.name}
                        {profile.viewerRole ? ` · ${t.roles[profile.viewerRole]}` : ''}
                      </span>
                    </div>
                    <div className="ss-row__aside">
                      <StatusBadge status={profile.status} messages={messages} />
                    </div>
                  </div>
                  {item.type === 'business' &&
                  item.status === 'active' &&
                  profile.status === 'active' &&
                  ['owner', 'admin'].includes(profile.viewerRole ?? '') ? (
                    <BusinessLocation profile={profile.publicId} />
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          <PanelBody>
            <form className="ss-form" onSubmit={(event) => void addBranch(event)}>
              {item.type === 'business' ? (
                <CoordinateField key={branchKey} disabled={busy} onChange={setBranchPoint} />
              ) : null}
              <label className="ss-label">
                {t.branchName}
                <input name="displayName" required minLength={2} suppressHydrationWarning />
              </label>
              <div className="ss-form__actions">
                <button
                  type="submit"
                  className="ss-button ss-button--secondary"
                  disabled={busy || (item.type === 'business' && !branchPoint)}
                >
                  <IconPlus size={16} />
                  {t.createBranch}
                </button>
              </div>
            </form>
          </PanelBody>
        </Panel>
      ) : null}

      {show('documents') ? (
        <Panel>
          <span id="required-document" />
          <PanelHead title={t.documents} />
          {documents.length > 0 ? (
            <ul className="ss-rows">
              {documents.map((doc) => (
                <li key={doc.publicId}>
                  <div className="ss-row">
                    <div className="ss-row__main">
                      <span className="ss-row__title">
                        <IconDocument size={16} /> {t.documentTypes[doc.documentType]}
                      </span>
                      <span className="ss-row__meta" suppressHydrationWarning>
                        {formatFileSize(doc.sizeBytes)} · {formatDate(doc.createdAt, locale)}
                      </span>
                    </div>
                    <div className="ss-row__aside">
                      <StatusBadge status={doc.status} messages={messages} />
                      {doc.rejectionReason ? <p>{doc.rejectionReason}</p> : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <PanelBody>
              <p className="ss-head__lead" style={{ margin: 0 }}>
                {t.upload}
              </p>
            </PanelBody>
          )}
          <PanelBody>
            <form className="ss-form" onSubmit={(event) => void upload(event)}>
              <div className="ss-form__grid">
                <label className="ss-label">
                  {t.documentType}
                  <select name="documentType" suppressHydrationWarning>
                    <option value="tax_certificate">{t.documentTypes.tax_certificate}</option>
                    <option value="official_authorization">
                      {t.documentTypes.official_authorization}
                    </option>
                    <option value="registration_document">
                      {t.documentTypes.registration_document}
                    </option>
                    <option value="other">{t.documentTypes.other}</option>
                  </select>
                </label>
                <label className="ss-label">
                  {t.upload}
                  <input
                    name="file"
                    type="file"
                    accept="application/pdf,image/jpeg,image/png"
                    required
                    suppressHydrationWarning
                  />
                </label>
                <UploadGuidance kind="document" locale={locale} />
              </div>
              <div className="ss-form__actions">
                <button type="submit" className="ss-button ss-button--secondary" disabled={busy}>
                  <IconDocument size={16} />
                  {t.upload}
                </button>
              </div>
            </form>
          </PanelBody>
        </Panel>
      ) : null}

      {show('staff') ? (
        <Panel>
          <PanelHead title={t.staff} description={`${members.length}`} />
          {members.length > 0 ? (
            <ul className="ss-rows">
              {members.map((member) => (
                <li key={member.username}>
                  <div className="user-row">
                    <UserAvatar name={`${member.firstName} ${member.lastName}`} size="md" />
                    <div className="user-row__text">
                      <span className="user-row__name">
                        {member.firstName} {member.lastName}
                      </span>
                      <span className="user-row__handle">@{member.username}</span>
                      <span className="user-row__meta">
                        {t.roles[member.role] ?? member.role} ·{' '}
                        {messages.states[member.status] ?? member.status}
                      </span>
                    </div>
                    {viewerRole === 'owner' && member.role !== 'owner' ? (
                      <div className="user-row__actions">
                        <button
                          type="button"
                          className="ss-button ss-button--ghost ss-button--sm"
                          disabled={busy}
                          onClick={() =>
                            void run(() =>
                              changeOrganizationMemberRole(publicId, member.username, {
                                role: member.role === 'admin' ? 'staff' : 'admin',
                              }),
                            )
                          }
                        >
                          {member.role === 'admin' ? t.roles.staff : t.roles.admin}
                        </button>
                        <button
                          type="button"
                          className="ss-button ss-button--ghost ss-button--sm"
                          disabled={busy}
                          onClick={() =>
                            void run(() => revokeOrganizationMember(publicId, member.username))
                          }
                        >
                          {messages.shell.remove}
                        </button>
                      </div>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
          {viewerRole === 'owner' || viewerRole === 'admin' ? (
            <PanelBody>
              <form className="ss-form" onSubmit={(event) => void invite(event)}>
                <div className="ss-form__grid">
                  <label className="ss-label">
                    {t.email}
                    <input name="email" type="email" required suppressHydrationWarning />
                  </label>
                  <label className="ss-label">
                    {t.role}
                    <select name="role" suppressHydrationWarning>
                      <option value="staff">{t.roles.staff}</option>
                      <option value="admin">{t.roles.admin}</option>
                    </select>
                  </label>
                </div>
                <div className="ss-form__actions">
                  <button type="submit" className="ss-button ss-button--secondary" disabled={busy}>
                    <IconUserPlus size={16} />
                    {t.invite}
                  </button>
                </div>
              </form>
            </PanelBody>
          ) : null}
        </Panel>
      ) : null}
    </div>
  );
}
