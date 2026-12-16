'use client';

import type { OrganizationStatus, SessionUser } from '@sosyospark/contracts';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Note, StatusTag } from '../../components/ui';
import { adCampaignsResponseSchema } from '@sosyospark/contracts';
import { fetchAuctions } from '../auctions/auctions-api';
import { promoCampaignsResponseSchema } from '@sosyospark/contracts';
import { purchaseJson } from '../finance/direct-purchases';
import type { Locale } from '../locale';
import { fetchManagedAnnouncements } from '../organizations/organizations-api';
import { operatorSectionLabels } from './operator-frame';
import {
  operatorNav,
  operatorSectionPath,
  operatorSettingsPath,
  requiresActiveOrganization,
  type OperatorKind,
  type OperatorSection,
} from './operator-routes';

const copy = {
  tr: {
    pending: 'Onay bekleniyor',
    pendingLead: 'Başvurunuz incelenir. Onaylanana kadar işletme yetkileri kapalıdır.',
    rejected: 'Reddedildi',
    changes: 'Değişiklik veya belge gerekiyor',
    draft: 'Başvuru henüz gönderilmedi',
    active: 'Hesap onaylandı',
    none: 'Bu hesaba bağlı kuruluş bulunamadı.',
    modules: 'İşletme araçları',
    institutionModules: 'Kurum araçları',
    campaigns: 'Aktif kampanya',
    ads: 'Aktif reklam',
    wallet: 'Katılım Haklarım',
    announcements: 'Duyuru',
    auctions: 'Açık ihale',
    events: 'Etkinlikler',
  },
  en: {
    pending: 'Waiting for approval',
    pendingLead: 'Your application is under review. Active powers stay closed until approval.',
    rejected: 'Rejected',
    changes: 'Changes or documents required',
    draft: 'Application not submitted yet',
    active: 'Account approved',
    none: 'No organization is linked to this account.',
    modules: 'Business tools',
    institutionModules: 'Institution tools',
    campaigns: 'Active campaigns',
    ads: 'Active ads',
    wallet: 'Participation Rights',
    announcements: 'Announcements',
    auctions: 'Open auctions',
    events: 'Events',
  },
  de: {
    pending: 'Wartet auf Freigabe',
    pendingLead: 'Ihr Antrag wird geprüft. Aktive Rechte bleiben bis zur Freigabe geschlossen.',
    rejected: 'Abgelehnt',
    changes: 'Änderungen oder Dokumente erforderlich',
    draft: 'Antrag noch nicht eingereicht',
    active: 'Konto freigegeben',
    none: 'Mit diesem Konto ist keine Organisation verknüpft.',
    modules: 'Unternehmenswerkzeuge',
    institutionModules: 'Institutionswerkzeuge',
    campaigns: 'Aktive Kampagnen',
    ads: 'Aktive Anzeigen',
    wallet: 'Teilnahmerechte',
    announcements: 'Mitteilungen',
    auctions: 'Offene Ausschreibungen',
    events: 'Veranstaltungen',
  },
} as const;

type HomeStats = {
  scheduled: number | null;
  activeCampaigns: number | null;
  activeAds: number | null;
  announcements: number | null;
  openAuctions: number | null;
  availableCredits: number | null;
  reservedCredits: number | null;
};

export function OperatorHome({
  locale,
  kind,
  user,
}: {
  locale: Locale;
  kind: OperatorKind;
  user: SessionUser;
}) {
  const t = copy[locale];
  const org = user.managedOrganization;
  const status = org?.status ?? 'draft';
  const active = status === 'active';
  const [attempt, retry] = useState(0);
  const [stats, setStats] = useState<HomeStats | null>(null);

  useEffect(() => {
    if (!org || !active || kind !== 'business') return;
    let cancelled = false;
    void Promise.all([
      purchaseJson(
        `/api/v1/campaigns/manage?organizationPublicId=${org.publicId}&profile=${org.profilePublicId}`,
      )
        .then((x) => promoCampaignsResponseSchema.parse(x))
        .catch(() => null),
      purchaseJson('/api/v1/ads/mine')
        .then((x) =>
          adCampaignsResponseSchema.parse(x).totals?.find((v) => v.profile === org.profilePublicId),
        )
        .catch(() => null),
      fetchManagedAnnouncements(org.publicId).catch(() => null),
      fetchAuctions({ limit: 20 }).catch(() => null),
      purchaseJson(`/api/v1/organizations/${org.profilePublicId}/participation-rights`).catch(
        () => null,
      ),
    ]).then(([campaigns, ads, announcements, auctions, rights]) => {
      if (cancelled) return;
      setStats({
        activeCampaigns: campaigns?.activeCount ?? null,
        activeAds: ads?.active ?? null,
        scheduled: ads?.scheduled ?? null,
        announcements: announcements?.filter((item) => item.status === 'published').length ?? null,
        openAuctions: auctions?.openCount ?? null,
        availableCredits: rights?.account.availableCredits ?? null,
        reservedCredits: rights?.account.reservedCredits ?? null,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [attempt, active, kind, org]);

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">
            {kind === 'business'
              ? locale === 'en'
                ? 'Business panel'
                : locale === 'de'
                  ? 'Unternehmensbereich'
                  : 'İşletme Paneli'
              : locale === 'en'
                ? 'Institution panel'
                : locale === 'de'
                  ? 'Institutionsbereich'
                  : 'Kurum Paneli'}
          </h1>
          <p className="ss-head__lead">{org?.displayName ?? t.none}</p>
        </div>
        {org ? <StatusTag>{statusLabel(locale, status)}</StatusTag> : null}
      </header>

      {org ? (
        <StatusNote locale={locale} status={status} reason={org.rejectionReason} />
      ) : (
        <Note>{t.none}</Note>
      )}

      {kind === 'business' && active && stats ? (
        <div className="operator-home__stats">
          {Object.values(stats).includes(null) ? (
            <button onClick={() => retry((n) => n + 1)}>Bazı bilgiler alınamadı · Yenile</button>
          ) : null}
          <Link
            href={operatorSectionPath(locale, kind, 'campaigns') + '?active=1'}
            className="operator-home__stat"
          >
            <strong>{stats.activeCampaigns ?? '—'}</strong>
            <span>{t.campaigns}</span>
          </Link>
          <Link
            href={operatorSectionPath(locale, kind, 'ads') + '?period=active'}
            className="operator-home__stat"
          >
            <strong>{stats.activeAds ?? '—'}</strong>
            <span>{t.ads}</span>
          </Link>
          <Link
            href={operatorSectionPath(locale, kind, 'ads') + '?period=scheduled'}
            className="operator-home__stat"
          >
            <strong>{stats.scheduled ?? '—'}</strong>
            <span>
              {locale === 'tr'
                ? 'Planlanan reklam'
                : locale === 'de'
                  ? 'Geplante Anzeigen'
                  : 'Scheduled ads'}
            </span>
          </Link>
          <Link href={operatorSectionPath(locale, kind, 'wallet')} className="operator-home__stat">
            <strong>{stats.availableCredits ?? '—'}</strong>
            <span>{t.wallet}</span>
            <span>
              Kullanılabilir: {stats.availableCredits ?? '—'} · Blokede:{' '}
              {stats.reservedCredits ?? '—'}
            </span>
          </Link>
          <Link
            href={operatorSectionPath(locale, kind, 'auctions') + '?open=1'}
            className="operator-home__stat"
          >
            <strong>{stats.openAuctions ?? '—'}</strong>
            <span>{t.auctions}</span>
          </Link>
        </div>
      ) : null}

      <section className="operator-home__modules">
        <h2 className="operator-home__modules-title">
          {kind === 'institution' ? t.institutionModules : t.modules}
        </h2>
        <div className="operator-home__grid">
          {operatorNav(kind)
            .filter((section) => section !== 'home')
            .map((section) => {
              const locked = requiresActiveOrganization(section) && !active;
              const href =
                section === 'settings'
                  ? operatorSettingsPath(locale, kind, 'general')
                  : operatorSectionPath(locale, kind, section);
              const label = operatorSectionLabels[locale][section];
              return locked ? (
                <div key={section} className="operator-home__card operator-home__card--locked">
                  <strong>{label}</strong>
                  <span>{t.pending}</span>
                </div>
              ) : (
                <Link key={section} className="operator-home__card" href={href}>
                  <strong>{label}</strong>
                  <span>{sectionHint(locale, section, stats)}</span>
                </Link>
              );
            })}
        </div>
      </section>
    </div>
  );
}

function sectionHint(locale: Locale, section: OperatorSection, stats: HomeStats | null): string {
  void locale;
  if (!stats) return '';
  if (section === 'campaigns') return String(stats.activeCampaigns ?? '—');
  if (section === 'ads') return String(stats.activeAds ?? '—');
  if (section === 'announcements') return String(stats.announcements ?? '—');
  if (section === 'auctions') return String(stats.openAuctions ?? '—');
  if (section === 'wallet' && stats.availableCredits != null) {
    return `${stats.availableCredits ?? '—'} Hak`;
  }
  return '';
}

function StatusNote({
  locale,
  status,
  reason,
}: {
  locale: Locale;
  status: OrganizationStatus;
  reason: string | null;
}) {
  const t = copy[locale];
  if (status === 'active') return <Note>{t.active}</Note>;
  if (status === 'pending_approval') return <Note>{`${t.pending}. ${t.pendingLead}`}</Note>;
  if (status === 'rejected') {
    return (
      <Note>
        {t.rejected}
        {reason ? ` — ${reason}` : ''}
      </Note>
    );
  }
  if (status === 'changes_requested') {
    return (
      <Note>
        {t.changes}
        {reason ? ` — ${reason}` : ''}
      </Note>
    );
  }
  return <Note>{t.draft}</Note>;
}

function statusLabel(locale: Locale, status: OrganizationStatus): string {
  const map: Record<Locale, Record<string, string>> = {
    tr: {
      draft: 'Taslak',
      pending_approval: 'Onay bekleniyor',
      active: 'Onaylandı',
      rejected: 'Reddedildi',
      changes_requested: 'Değişiklik gerekiyor',
      suspended: 'Askıya alındı',
      closed: 'Kapalı',
    },
    en: {
      draft: 'Draft',
      pending_approval: 'Waiting for approval',
      active: 'Approved',
      rejected: 'Rejected',
      changes_requested: 'Changes requested',
      suspended: 'Suspended',
      closed: 'Closed',
    },
    de: {
      draft: 'Entwurf',
      pending_approval: 'Wartet auf Freigabe',
      active: 'Freigegeben',
      rejected: 'Abgelehnt',
      changes_requested: 'Änderungen erforderlich',
      suspended: 'Gesperrt',
      closed: 'Geschlossen',
    },
  };
  return map[locale][status] ?? status;
}
