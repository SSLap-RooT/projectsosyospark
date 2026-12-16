'use client';

import { AccountClosure } from './account-closure';
import { PlanPreferences } from '../discover/plan-preferences';
import { NeighborhoodSettings } from '../neighborhoods/preferences';
import type { NotificationPreferences, SessionUser, UserLocation } from '@sosyospark/contracts';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import {
  IconBell,
  IconCheck,
  IconGlobe,
  IconLock,
  IconMapPin,
  IconSun,
  IconUser,
} from '../../components/icons';
import {
  InlineAlert,
  Note,
  Panel,
  PanelBody,
  PanelHead,
  RowSkeleton,
  TabNav,
} from '../../components/ui';
import { ChangePasswordForm } from '../auth/change-password-form';
import { LocationSettings } from '../auth/location-settings';
import { ProfileEditForm } from '../auth/profile-edit-form';
import { InterestSettingsForm } from './interest-settings-form';
import { authPath } from '../auth/routes';
import type { Locale, Messages } from '../locale';
import { ThemeToggle } from '../theme/theme-toggle';
import { fetchNotificationPreferences, updateNotificationPreferences } from './settings-api';

const copy = {
  tr: {
    title: 'Ayarlar',
    account: 'Hesap',
    accountLead: 'Adın, kullanıcı adın ve profil bilgilerin.',
    privacy: 'Gizlilik',
    privacyLead: 'Soyadını gizleyebilir, profil görünürlüğünü sınırlayabilirsin.',
    location: 'Konum',
    locationLead: 'Mahalleni seçebilir, il ve ilçe bilgilerini buradan yönetebilirsin.',
    locationChange: 'İl / ilçe değişikliği',
    locationChangeLead:
      'Başka bir il veya ilçeye taşındığında değişiklik talebini buradan iletebilirsin.',
    password: 'Şifre',
    passwordLead: 'Hesabını güçlü bir şifre ile koru.',
    notifications: 'Bildirimler',
    notificationsLead: 'Hangi olaylarda bildirim almak istediğini seç.',
    language: 'Dil',
    languageLead: 'Arayüz dilini değiştir.',
    appearance: 'Görünüm',
    appearanceLead: 'Açık veya koyu temayı seç.',
    safety: 'Güvenlik ve şikâyetler',
    community: 'Yönetici başvuruları',
    saved: 'Ayarlar kaydedildi.',
    error: 'Ayarlar kaydedilemedi.',
    languageNote: 'Dil seçimi bağlantı adresini de değiştirir.',
    privacyNote: 'Adın, kullanıcı adın ve hakkımda bölümün yerel topluluğunda herkese görünür.',
    labels: {
      friendRequestReceived: 'Arkadaşlık isteği aldığımda',
      friendRequestAccepted: 'Arkadaşlık isteğim kabul edildiğinde',
      postLiked: 'Gönderim beğenildiğinde',
      postCommented: 'Gönderime yorum yapıldığında',
      postMentioned: 'Gönderide etiketlendiğimde',
      commentMentioned: 'Yorumda etiketlendiğimde',
      groupMembership: 'Grup üyeliği güncellendiğinde',
      eventUpdate: 'Etkinlik güncellendiğinde',
      organizationApproval: 'İşletme başvurum sonuçlandığında',
      organizationUpdates: 'Takip ettiğim kuruluş duyuru veya kampanya yayınladığında',
      adApproval: 'Reklam onayı sonuçlandığında',
      auctionResult: 'İhale sonucu belirlendiğinde',
      eftUpdate: 'Banka transferi durumu değiştiğinde',
      premiumUpdate: 'Premium üyeliğim değiştiğinde',
      moderationUpdate: 'Moderasyon kararı olduğunda',
    } as Record<string, string>,
  },
  en: {
    title: 'Settings',
    account: 'Account',
    accountLead: 'Your name, username and profile details.',
    privacy: 'Privacy',
    privacyLead: 'Hide your last name and limit profile visibility.',
    location: 'Location',
    locationLead: 'Choose your neighborhood and manage your province and district here.',
    locationChange: 'Change province / district',
    locationChangeLead:
      'Submit a change request here when you move to another province or district.',
    password: 'Password',
    passwordLead: 'Protect your account with a strong password.',
    notifications: 'Notifications',
    notificationsLead: 'Choose which events should notify you.',
    language: 'Language',
    languageLead: 'Change the interface language.',
    appearance: 'Appearance',
    appearanceLead: 'Choose light or dark theme.',
    safety: 'Safety and reports',
    community: 'Manager applications',
    saved: 'Settings saved.',
    error: 'Settings could not be saved.',
    languageNote: 'Changing the language also changes page addresses.',
    privacyNote: 'Your name, username, and bio are visible to everyone in your local community.',
    labels: {
      friendRequestReceived: 'When I receive a friend request',
      friendRequestAccepted: 'When my friend request is accepted',
      postLiked: 'When my post is liked',
      postCommented: 'When my post gets a comment',
      postMentioned: 'When I am mentioned in a post',
      commentMentioned: 'When I am mentioned in a comment',
      groupMembership: 'When group membership changes',
      eventUpdate: 'When an event is updated',
      organizationApproval: 'When my organization application is decided',
      organizationUpdates: 'When an organization I follow publishes an announcement or campaign',
      adApproval: 'When an ad review is decided',
      auctionResult: 'When an auction result is published',
      eftUpdate: 'When a bank transfer status changes',
      premiumUpdate: 'When my premium membership changes',
      moderationUpdate: 'When there is a moderation decision',
    } as Record<string, string>,
  },
  de: {
    title: 'Einstellungen',
    account: 'Konto',
    accountLead: 'Name, Benutzername und Profildaten.',
    privacy: 'Privatsphäre',
    privacyLead: 'Nachnamen verbergen und Profilsichtbarkeit einschränken.',
    location: 'Standort',
    locationLead: 'Wähle deine Nachbarschaft und verwalte hier deine Provinz und deinen Bezirk.',
    locationChange: 'Provinz / Bezirk ändern',
    locationChangeLead:
      'Beantrage hier eine Änderung, wenn du in eine andere Provinz oder einen anderen Bezirk ziehst.',
    password: 'Passwort',
    passwordLead: 'Schütze dein Konto mit einem starken Passwort.',
    notifications: 'Benachrichtigungen',
    notificationsLead: 'Wähle, worüber du benachrichtigt wirst.',
    language: 'Sprache',
    languageLead: 'Sprache der Oberfläche ändern.',
    appearance: 'Erscheinungsbild',
    appearanceLead: 'Helles oder dunkles Thema wählen.',
    safety: 'Sicherheit und Meldungen',
    community: 'Verwalterbewerbungen',
    saved: 'Einstellungen gespeichert.',
    error: 'Einstellungen konnten nicht gespeichert werden.',
    languageNote: 'Ein Sprachwechsel ändert auch die Adressen.',
    privacyNote:
      'Dein Name, Benutzername und deine Biografie sind für alle in deiner lokalen Community sichtbar.',
    labels: {
      friendRequestReceived: 'Wenn ich eine Freundschaftsanfrage erhalte',
      friendRequestAccepted: 'Wenn meine Anfrage angenommen wird',
      postLiked: 'Wenn mein Beitrag gefällt',
      postCommented: 'Wenn mein Beitrag kommentiert wird',
      postMentioned: 'Wenn ich in einem Beitrag erwähnt werde',
      commentMentioned: 'Wenn ich in einem Kommentar erwähnt werde',
      groupMembership: 'Wenn sich Gruppenmitgliedschaften ändern',
      eventUpdate: 'Wenn eine Veranstaltung aktualisiert wird',
      organizationApproval: 'Wenn mein Organisationsantrag entschieden wird',
      organizationUpdates:
        'Wenn eine abonnierte Organisation eine Mitteilung oder Kampagne veröffentlicht',
      adApproval: 'Wenn eine Anzeigenprüfung entschieden wird',
      auctionResult: 'Wenn ein Ausschreibungsergebnis vorliegt',
      eftUpdate: 'Wenn sich der Überweisungsstatus ändert',
      premiumUpdate: 'Wenn sich meine Premium-Mitgliedschaft ändert',
      moderationUpdate: 'Wenn es eine Moderationsentscheidung gibt',
    } as Record<string, string>,
  },
} as const;

type SettingsSection =
  | 'interests'
  | 'account'
  | 'location'
  | 'password'
  | 'notifications'
  | 'language'
  | 'appearance'
  | 'safety'
  | 'community';

export function settingsTabs(locale: Locale, active: SettingsSection) {
  const t = copy[locale];
  return [
    { href: authPath(locale, 'profileEdit'), label: t.account, active: active === 'account' },
    {
      href: authPath(locale, 'interestSettings'),
      label: locale === 'tr' ? 'İlgi alanları' : locale === 'de' ? 'Interessen' : 'Interests',
      active: active === 'interests',
    },
    {
      href: authPath(locale, 'locationSettings'),
      label: t.location,
      active: active === 'location',
    },
    { href: authPath(locale, 'security'), label: t.password, active: active === 'password' },
    {
      href: authPath(locale, 'notificationSettings'),
      label: t.notifications,
      active: active === 'notifications',
    },
    {
      href: authPath(locale, 'languageSettings'),
      label: t.language,
      active: active === 'language',
    },
    {
      href: authPath(locale, 'appearanceSettings'),
      label: t.appearance,
      active: active === 'appearance',
    },
    { href: authPath(locale, 'myReports'), label: t.safety, active: active === 'safety' },
    {
      href: authPath(locale, 'communityApplications'),
      label: t.community,
      active: active === 'community',
    },
  ];
}

function SettingsSurface({
  locale,
  active,
  title,
  lead,
  icon,
  children,
  chrome = 'member',
}: {
  locale: Locale;
  active: SettingsSection;
  title: string;
  lead: string;
  icon: ReactNode;
  children: ReactNode;
  chrome?: 'member' | 'plain';
}) {
  const t = copy[locale];
  if (chrome === 'plain') {
    return (
      <div className="operator-settings__section">
        <h2 className="operator-settings__section-title">{title}</h2>
        <p className="operator-settings__section-lead">{lead}</p>
        {children}
      </div>
    );
  }
  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <span className="ss-head__eyebrow">{t.title}</span>
          <h1 className="ss-head__title">{title}</h1>
          <p className="ss-head__lead">{lead}</p>
        </div>
        <div className="ss-head__actions">
          <span className="ss-head__icon" aria-hidden="true">
            {icon}
          </span>
        </div>
      </header>
      <TabNav items={settingsTabs(locale, active)} label={t.title} />
      {children}
    </div>
  );
}

export function InterestSettingsPage({ locale, messages }: { locale: Locale; messages: Messages }) {
  return (
    <SettingsSurface
      locale={locale}
      active="interests"
      title={messages.profile.interestsLabel}
      lead={messages.profile.interestsHint}
      icon={<IconCheck size={24} />}
    >
      <Panel>
        <PanelBody>
          <InterestSettingsForm locale={locale} messages={messages} />
        </PanelBody>
      </Panel>
    </SettingsSurface>
  );
}

export function AccountSettingsPage({
  locale,
  messages,
  user,
}: {
  locale: Locale;
  messages: Messages;
  user: SessionUser;
}) {
  const t = copy[locale];
  return (
    <SettingsSurface
      locale={locale}
      active="account"
      title={t.account}
      lead={t.accountLead}
      icon={<IconUser size={20} />}
    >
      <Panel>
        <PanelBody>
          <ProfileEditForm locale={locale} messages={messages} user={user} />
        </PanelBody>
      </Panel>
      <Note icon={<IconLock size={18} />}>{t.privacyNote}</Note>
      <AccountClosure />
    </SettingsSurface>
  );
}

export function LocationSettingsPage({
  locale,
  messages,
  initialLocation,
}: {
  locale: Locale;
  messages: Messages;
  initialLocation: UserLocation | null;
}) {
  const t = copy[locale];
  return (
    <SettingsSurface
      locale={locale}
      active="location"
      title={t.location}
      lead={t.locationLead}
      icon={<IconMapPin size={20} />}
    >
      {initialLocation && <NeighborhoodSettings locale={locale} />}
      <Panel>
        <PanelHead title={t.locationChange} description={t.locationChangeLead} />
        <PanelBody>
          <LocationSettings locale={locale} messages={messages} initialLocation={initialLocation} />
        </PanelBody>
      </Panel>
    </SettingsSurface>
  );
}

export function SecuritySettingsPage({ locale, messages }: { locale: Locale; messages: Messages }) {
  const t = copy[locale];
  return (
    <SettingsSurface
      locale={locale}
      active="password"
      title={t.password}
      lead={t.passwordLead}
      icon={<IconLock size={20} />}
    >
      <Panel>
        <PanelBody>
          <ChangePasswordForm locale={locale} messages={messages} />
        </PanelBody>
      </Panel>
    </SettingsSurface>
  );
}

const PREFERENCE_ORDER: (keyof NotificationPreferences)[] = [
  'friendRequestReceived',
  'friendRequestAccepted',
  'postLiked',
  'postCommented',
  'postMentioned',
  'commentMentioned',
  'groupMembership',
  'eventUpdate',
  'organizationApproval',
  'organizationUpdates',
  'adApproval',
  'auctionResult',
  'eftUpdate',
  'premiumUpdate',
  'moderationUpdate',
];

/** Never surface a raw preference key if the catalog falls behind the backend. */
function preferenceLabel(t: (typeof copy)[Locale], key: keyof NotificationPreferences): string {
  return (
    t.labels[key] ??
    key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (char) => char.toUpperCase())
  );
}

export function NotificationSettingsPage({
  locale,
  chrome = 'member',
}: {
  locale: Locale;
  chrome?: 'member' | 'plain';
}) {
  const t = copy[locale];
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(false);
    void fetchNotificationPreferences()
      .then((value) => {
        setPreferences(value);
        setError(null);
      })
      .catch(() => {
        setError(t.error);
        setPreferences(null);
      })
      .finally(() => setLoaded(true));
  }, [t.error]);

  async function toggle(key: keyof NotificationPreferences, value: boolean) {
    if (!preferences || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const optimistic = { ...preferences, [key]: value };
    setPreferences(optimistic);
    try {
      setPreferences(await updateNotificationPreferences({ [key]: value }));
      setNotice(t.saved);
    } catch {
      setPreferences(preferences);
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsSurface
      locale={locale}
      active="notifications"
      title={t.notifications}
      lead={t.notificationsLead}
      icon={<IconBell size={20} />}
      chrome={chrome}
    >
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}

      <Panel>
        {!loaded ? (
          <RowSkeleton count={6} />
        ) : preferences === null ? null : (
          <ul className="ss-rows">
            {PREFERENCE_ORDER.map((key) => (
              <li key={key}>
                <label className="ss-toggle-row">
                  <span className="ss-toggle-row__text">{preferenceLabel(t, key)}</span>
                  <input
                    type="checkbox"
                    className="ss-switch"
                    checked={preferences[key]}
                    disabled={busy}
                    suppressHydrationWarning
                    onChange={(event) => void toggle(key, event.target.checked)}
                  />
                </label>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {chrome === 'member' ? (
        <Panel>
          <PanelBody>
            <PlanPreferences />
          </PanelBody>
        </Panel>
      ) : null}
    </SettingsSurface>
  );
}

export function LanguageSettingsPage({
  locale,
  chrome = 'member',
  localeHref,
}: {
  locale: Locale;
  chrome?: 'member' | 'plain';
  localeHref?: (next: Locale) => string;
}) {
  const t = copy[locale];
  const options: { value: Locale; label: string; href: string }[] = [
    {
      value: 'tr',
      label: 'Türkçe',
      href: localeHref?.('tr') ?? authPath('tr', 'languageSettings'),
    },
    {
      value: 'en',
      label: 'English',
      href: localeHref?.('en') ?? authPath('en', 'languageSettings'),
    },
    {
      value: 'de',
      label: 'Deutsch',
      href: localeHref?.('de') ?? authPath('de', 'languageSettings'),
    },
  ];

  return (
    <SettingsSurface
      locale={locale}
      active="language"
      title={t.language}
      lead={t.languageLead}
      icon={<IconGlobe size={20} />}
      chrome={chrome}
    >
      <Panel>
        <ul className="ss-rows">
          {options.map((option) => (
            <li key={option.value}>
              <Link className="ss-row ss-row--link" href={option.href}>
                <div className="ss-row__main">
                  <span className="ss-row__title">{option.label}</span>
                </div>
                <div className="ss-row__aside">
                  {option.value === locale ? <IconCheck size={18} /> : null}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
      <Note icon={<IconGlobe size={18} />}>{t.languageNote}</Note>
    </SettingsSurface>
  );
}

export function AppearanceSettingsPage({
  locale,
  chrome = 'member',
}: {
  locale: Locale;
  chrome?: 'member' | 'plain';
}) {
  const t = copy[locale];
  return (
    <SettingsSurface
      locale={locale}
      active="appearance"
      title={t.appearance}
      lead={t.appearanceLead}
      icon={<IconSun size={20} />}
      chrome={chrome}
    >
      <Panel padded>
        <ThemeToggle locale={locale} />
      </Panel>
    </SettingsSurface>
  );
}
