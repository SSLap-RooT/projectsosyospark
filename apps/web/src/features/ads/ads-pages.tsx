'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { formatDate, formatMoney } from '../../components/format';
import { StatusBadge } from '../../components/status-badge';
import { InlineAlert, Panel, PanelBody, RowSkeleton } from '../../components/ui';
import { getMessages, type Locale } from '../locale';
import { usePanelLinks } from '../operator/operator-links';
import { advertisingContactPath, supportCopy } from '../support/support-copy';
import { fetchAd, fetchMyAds } from './ads-api';
import { AdReport } from './ad-report';

type Campaign = Awaited<ReturnType<typeof fetchAd>>;

function AdvertisingContact({ locale }: { locale: Locale }) {
  const t = supportCopy[locale];
  return (
    <Panel>
      <PanelBody>
        <h1>{t.ads}</h1>
        <p>{t.adLead}</p>
        <Link className="ss-button ss-button--primary" href={advertisingContactPath(locale)}>
          {t.advertise}
        </Link>
      </PanelBody>
    </Panel>
  );
}

export function CreateAdPage({
  locale = 'tr',
}: {
  locale?: Locale;
  organizationProfilePublicId: string;
}) {
  return <AdvertisingContact locale={locale} />;
}

export function AdsListPage({
  organizationProfilePublicId,
  locale = 'tr',
}: {
  organizationProfilePublicId: string;
  locale?: Locale;
}) {
  const t = supportCopy[locale];
  const links = usePanelLinks(locale);
  const [campaigns, setCampaigns] = useState<Campaign[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    void fetchMyAds()
      .then((items) => {
        if (active)
          setCampaigns(
            items.filter(
              (item) => item.organizationProfilePublicId === organizationProfilePublicId,
            ),
          );
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [organizationProfilePublicId]);
  return (
    <div className="ss-page">
      <AdvertisingContact locale={locale} />
      <AdReport
        key={organizationProfilePublicId}
        profileId={organizationProfilePublicId}
        locale={locale}
      />
      <h2>
        {locale === 'tr'
          ? 'Geçmiş kampanyalar'
          : locale === 'en'
            ? 'Previous campaigns'
            : 'Frühere Kampagnen'}
      </h2>
      {error ? (
        <InlineAlert>{t.error}</InlineAlert>
      ) : campaigns === null ? (
        <RowSkeleton count={3} />
      ) : campaigns.length === 0 ? (
        <p>{t.empty}</p>
      ) : (
        <Panel>
          <ul className="ss-rows">
            {campaigns.map((campaign) => (
              <li key={campaign.publicId}>
                <Link
                  className="ss-row"
                  href={links.adDetail(organizationProfilePublicId, campaign.publicId)}
                >
                  <span>{campaign.title}</span>
                  <span>
                    {formatDate(campaign.startsAt, locale)} ·{' '}
                    {formatMoney(campaign.priceKurus, locale)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

export function AdDetailPage({
  publicId,
  locale = 'tr',
}: {
  publicId: string;
  locale?: Locale;
  organizationPublicId?: string;
}) {
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    setCampaign(null);
    setError(false);
    void fetchAd(publicId)
      .then((item) => {
        if (active) setCampaign(item);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [publicId]);
  return (
    <div className="ss-page">
      <AdvertisingContact locale={locale} />
      {error ? (
        <InlineAlert>{supportCopy[locale].error}</InlineAlert>
      ) : !campaign ? (
        <RowSkeleton count={3} />
      ) : (
        <Panel>
          <PanelBody>
            <h2>{campaign.title}</h2>
            <p>{campaign.body}</p>
            <StatusBadge status={campaign.status} messages={getMessages(locale)} />
            <p>
              {formatDate(campaign.startsAt, locale)} — {formatDate(campaign.endsAt, locale)}
            </p>
            <p>{formatMoney(campaign.priceKurus, locale)}</p>
          </PanelBody>
        </Panel>
      )}
    </div>
  );
}
