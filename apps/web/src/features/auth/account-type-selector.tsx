'use client';

import Link from 'next/link';
import { IconBuilding, IconShield, IconUser } from '../../components/icons';
import { authPath } from '../auth/routes';
import type { Locale, Messages } from '../locale';

const copy = {
  tr: {
    title: "SosyoSpark'a nasıl katılmak istiyorsun?",
    lead: 'Hesap türün girişten sonra gideceğin uygulamayı belirler. Üyeler sosyal ağı, işletmeler ve kurumlar kendi panellerini kullanır.',
    member: 'Üye',
    memberLead: 'Şehrindeki insanlarla tanış ve etkinliklere katıl.',
    business: 'İşletme',
    businessLead: 'İşletmeni ve kampanyalarını yönet.',
    institution: 'Kurum',
    institutionLead: 'Kurum profilini ve etkinliklerini yönet.',
  },
  en: {
    title: 'How do you want to join SosyoSpark?',
    lead: 'Your account type decides which app you enter after login. Members use the social network; businesses and institutions use their own panels.',
    member: 'Member',
    memberLead: 'Meet people in your city and join events.',
    business: 'Business',
    businessLead: 'Manage your business and campaigns.',
    institution: 'Institution',
    institutionLead: 'Manage your institution profile and events.',
  },
  de: {
    title: 'Wie möchten Sie SosyoSpark beitreten?',
    lead: 'Der Kontotyp bestimmt, welche Anwendung Sie nach der Anmeldung sehen. Mitglieder nutzen das soziale Netz, Unternehmen und Institutionen ihre eigenen Bereiche.',
    member: 'Mitglied',
    memberLead: 'Lernen Sie Menschen in Ihrer Stadt kennen und nehmen Sie an Events teil.',
    business: 'Unternehmen',
    businessLead: 'Verwalten Sie Ihr Unternehmen und Ihre Kampagnen.',
    institution: 'Institution',
    institutionLead: 'Verwalten Sie Ihr Institutionsprofil und Ihre Events.',
  },
} as const;

export function AccountTypeSelector({ locale, messages }: { locale: Locale; messages: Messages }) {
  const t = copy[locale];
  const options = [
    {
      href: authPath(locale, 'registerMember'),
      title: t.member,
      lead: t.memberLead,
      Icon: IconUser,
    },
    {
      href: authPath(locale, 'registerBusiness'),
      title: t.business,
      lead: t.businessLead,
      Icon: IconBuilding,
    },
    {
      href: authPath(locale, 'registerInstitution'),
      title: t.institution,
      lead: t.institutionLead,
      Icon: IconShield,
    },
  ];

  return (
    <div className="account-type">
      <p className="auth-form__hint">{t.lead}</p>
      <div className="account-type__grid">
        {options.map((option) => (
          <Link key={option.href} className="account-type__card" href={option.href}>
            <option.Icon size={22} />
            <strong>{option.title}</strong>
            <span>{option.lead}</span>
          </Link>
        ))}
      </div>
      <p className="auth-form__social-note">
        <Link href={authPath(locale, 'login')}>{messages.auth.goToLogin}</Link>
      </p>
    </div>
  );
}
