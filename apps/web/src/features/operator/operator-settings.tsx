'use client';

import type { SessionUser } from '@sosyospark/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { IconBell, IconGlobe, IconLock, IconSun, IconUser } from '../../components/icons';
import { Panel, PanelBody } from '../../components/ui';
import { ChangePasswordForm } from '../auth/change-password-form';
import { BusinessLocation } from './business-location';
import { OperatorAccountForm } from './operator-account-form';
import type { Locale, Messages } from '../locale';
import { LanguageSettingsPage, NotificationSettingsPage } from '../settings/settings-pages';
import { ThemeToggle } from '../theme/theme-toggle';
import {
  OPERATOR_SETTINGS_SECTIONS,
  operatorSettingsPath,
  parseOperatorSettingsSection,
  type OperatorKind,
  type OperatorSettingsSection,
} from './operator-routes';

const copy = {
  tr: {
    title: 'Ayarlar',
    lead: 'Hesabınızın görünümünü, bildirimlerini ve güvenliğini yönetin.',
    nav: 'Ayar bölümleri',
    general: 'Genel',
    generalLead: 'Açık veya koyu temayı seçin. Tercih hesabınıza kaydedilir.',
    account: 'Hesap',
    notifications: 'Bildirimler',
    security: 'Güvenlik',
    language: 'Dil',
  },
  en: {
    title: 'Settings',
    lead: 'Manage appearance, notifications, and security for your account.',
    nav: 'Settings sections',
    general: 'General',
    generalLead: 'Choose light or dark theme. The preference is saved to your account.',
    account: 'Account',
    notifications: 'Notifications',
    security: 'Security',
    language: 'Language',
  },
  de: {
    title: 'Einstellungen',
    lead: 'Erscheinungsbild, Benachrichtigungen und Sicherheit Ihres Kontos verwalten.',
    nav: 'Einstellungsbereiche',
    general: 'Allgemein',
    generalLead: 'Helles oder dunkles Thema wählen. Die Einstellung wird am Konto gespeichert.',
    account: 'Konto',
    notifications: 'Benachrichtigungen',
    security: 'Sicherheit',
    language: 'Sprache',
  },
} as const;

const icons: Record<OperatorSettingsSection, typeof IconSun> = {
  general: IconSun,
  account: IconUser,
  notifications: IconBell,
  security: IconLock,
  language: IconGlobe,
};

export function OperatorSettingsPage({
  locale,
  kind,
  extra,
  user,
  messages,
}: {
  locale: Locale;
  kind: OperatorKind;
  extra: string[];
  user: SessionUser;
  messages: Messages;
}) {
  const t = copy[locale];
  const router = useRouter();
  const section = parseOperatorSettingsSection(locale, extra) ?? 'general';
  const Icon = icons[section];

  return (
    <div className="ss-page operator-settings">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.title}</h1>
          <p className="ss-head__lead">{t.lead}</p>
        </div>
        <div className="ss-head__actions">
          <span className="ss-head__icon" aria-hidden="true">
            <Icon size={20} />
          </span>
        </div>
      </header>

      <label className="operator-settings__select-wrap">
        <span className="ss-visually-hidden">{t.nav}</span>
        <select
          className="operator-settings__select"
          value={section}
          onChange={(event) => {
            router.push(
              operatorSettingsPath(locale, kind, event.target.value as OperatorSettingsSection),
            );
          }}
        >
          {OPERATOR_SETTINGS_SECTIONS.map((item) => (
            <option key={item} value={item}>
              {t[item]}
            </option>
          ))}
        </select>
      </label>

      <nav className="operator-settings__nav" aria-label={t.nav}>
        {OPERATOR_SETTINGS_SECTIONS.map((item) => (
          <Link
            key={item}
            href={operatorSettingsPath(locale, kind, item)}
            className={
              item === section ? 'operator-settings__link is-active' : 'operator-settings__link'
            }
            aria-current={item === section ? 'page' : undefined}
          >
            {t[item]}
          </Link>
        ))}
      </nav>

      {section === 'general' ? (
        <div className="operator-settings__section">
          <h2 className="operator-settings__section-title">{t.general}</h2>
          <p className="operator-settings__section-lead">{t.generalLead}</p>
          <Panel padded>
            <ThemeToggle locale={locale} />
          </Panel>
        </div>
      ) : null}
      {section === 'account' ? (
        <Panel>
          <PanelBody>
            <OperatorAccountForm locale={locale} user={user} />
            {user.managedOrganization?.type === 'business' &&
            user.managedOrganization.status === 'active' &&
            ['owner', 'admin'].includes(user.managedOrganization.viewerRole ?? '') ? (
              <BusinessLocation
                key={user.managedOrganization.profilePublicId}
                profile={user.managedOrganization.profilePublicId}
              />
            ) : null}
          </PanelBody>
        </Panel>
      ) : null}
      {section === 'notifications' ? (
        <NotificationSettingsPage locale={locale} chrome="plain" />
      ) : null}
      {section === 'security' ? (
        <Panel>
          <PanelBody>
            <ChangePasswordForm locale={locale} messages={messages} compact />
          </PanelBody>
        </Panel>
      ) : null}
      {section === 'language' ? (
        <LanguageSettingsPage
          locale={locale}
          chrome="plain"
          localeHref={(next) => operatorSettingsPath(next, kind, 'language')}
        />
      ) : null}
    </div>
  );
}
