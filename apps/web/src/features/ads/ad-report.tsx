'use client';

import { useEffect, useState } from 'react';
import {
  advertiserReportSchema,
  type AdvertiserReport,
  type AdvertiserReportRow,
} from '@sosyospark/contracts';
import { formatDate, formatDateTime } from '../../components/format';
import { StatusBadge } from '../../components/status-badge';
import { Panel, PanelBody, PanelHead, RowSkeleton } from '../../components/ui';
import { getMessages, type Locale } from '../locale';
import styles from './ad-report.module.css';

const translations = {
  tr: {
    title: 'Reklam performansı',
    ad: 'Reklam',
    status: 'Durum',
    impressions: 'Gösterim',
    clicks: 'Tıklama',
    rate: 'Tıklama oranı',
    since: 'Ölçüm başlangıcı',
    asOf: 'Rapor zamanı',
    description:
      'Toplamlar, ölçümü en son başlayan en fazla 100 reklamı kapsar. Tıklama oranı, tıklamaların gösterimlere oranıdır.',
    empty: 'Bu işletme için henüz raporlanacak reklam yok.',
    error: 'Reklam raporu yüklenemedi.',
    refresh: 'Yenile',
    csv: 'CSV indir',
    inactive: 'Pasif',
    active: 'Yayında',
  },
  en: {
    title: 'Ad performance',
    ad: 'Ad',
    status: 'Status',
    impressions: 'Impressions',
    clicks: 'Clicks',
    rate: 'Click-through rate',
    since: 'Tracking start',
    asOf: 'Report generated',
    description:
      'Totals cover up to 100 ads with the most recent tracking start dates. The click-through rate divides clicks by impressions.',
    empty: 'There are no ads to report for this business yet.',
    error: 'The ad report could not be loaded.',
    refresh: 'Refresh',
    csv: 'Download CSV',
    inactive: 'Inactive',
    active: 'Live',
  },
  de: {
    title: 'Anzeigenleistung',
    ad: 'Anzeige',
    status: 'Status',
    impressions: 'Einblendungen',
    clicks: 'Klicks',
    rate: 'Klickrate',
    since: 'Messbeginn',
    asOf: 'Bericht erstellt',
    description:
      'Die Summen umfassen bis zu 100 Anzeigen mit dem jüngsten Messbeginn. Die Klickrate setzt Klicks ins Verhältnis zu Einblendungen.',
    empty: 'Für dieses Unternehmen gibt es noch keine Anzeigen im Bericht.',
    error: 'Der Anzeigenbericht konnte nicht geladen werden.',
    refresh: 'Aktualisieren',
    csv: 'CSV herunterladen',
    inactive: 'Inaktiv',
    active: 'Aktiv',
  },
} as const;

function rate(impressions: number, clicks: number, locale: Locale) {
  return impressions > 0
    ? new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 }).format(
        clicks / impressions,
      )
    : '—';
}

function csvCell(value: string) {
  const clean = /^\s*[=+\-@\t\r\n]/.test(value) ? `'${value}` : value;
  return `"${clean.replaceAll('"', '""')}"`;
}

function statusOf(ad: AdvertiserReportRow, locale: Locale) {
  const t = translations[locale];
  if (ad.status === 'active') return t.active;
  if (ad.status === 'inactive') return t.inactive;
  return getMessages(locale).states[ad.status] ?? ad.status.replaceAll('_', ' ');
}

export function downloadAdReport(report: AdvertiserReport, locale: Locale) {
  const t = translations[locale];
  const lines = [
    [t.ad, t.status, t.since, t.impressions, t.clicks, t.rate, t.asOf],
    ...report.ads.map((ad) => [
      ad.title,
      statusOf(ad, locale),
      ad.trackingStartedAt,
      String(ad.impressions),
      String(ad.clicks),
      rate(ad.impressions, ad.clicks, locale),
      report.generatedAt,
    ]),
  ];
  const csv = '\uFEFF' + lines.map((row) => row.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `sosyospark-ads-${report.generatedAt.slice(0, 10)}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AdMetrics({
  impressions,
  clicks,
  locale,
}: {
  impressions: number;
  clicks: number;
  locale: Locale;
}) {
  const t = translations[locale];
  const number = new Intl.NumberFormat(locale);
  return (
    <dl className={styles.metrics}>
      <div>
        <dt>{t.impressions}</dt>
        <dd>{number.format(impressions)}</dd>
      </div>
      <div>
        <dt>{t.clicks}</dt>
        <dd>{number.format(clicks)}</dd>
      </div>
      <div>
        <dt>{t.rate}</dt>
        <dd>{rate(impressions, clicks, locale)}</dd>
      </div>
    </dl>
  );
}

export function AdReport({ profileId, locale }: { profileId: string; locale: Locale }) {
  const t = translations[locale];
  const [report, setReport] = useState<AdvertiserReport | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [period, filter] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setReport(null);
    setError(false);
    const selected = new URLSearchParams(window.location.search).get('period');
    const period = selected === 'active' || selected === 'scheduled' ? selected : '';
    filter(period);
    void fetch(
      `/api/v1/manual-ads/report/${encodeURIComponent(profileId)}${period ? '?period=' + period : ''}`,
      {
        credentials: 'include',
        cache: 'no-store',
        signal: controller.signal,
      },
    )
      .then(async (response) => {
        if (!response.ok) throw new Error('Report unavailable');
        const result = advertiserReportSchema.parse(await response.json());
        if (!controller.signal.aborted) setReport(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [profileId, retry]);

  const totals = report?.ads.reduce(
    (result, ad) => ({
      impressions: result.impressions + ad.impressions,
      clicks: result.clicks + ad.clicks,
    }),
    { impressions: 0, clicks: 0 },
  );

  return (
    <Panel>
      <PanelHead
        title={
          period
            ? t.title +
              ' · ' +
              (period === 'active'
                ? t.active
                : locale === 'tr'
                  ? 'Planlanan'
                  : locale === 'de'
                    ? 'Geplant'
                    : 'Scheduled')
            : t.title
        }
        description={t.description}
        actions={
          <>
            <button
              type="button"
              className="ss-button ss-button--secondary"
              onClick={() => setRetry((value) => value + 1)}
            >
              {t.refresh}
            </button>
            {report?.ads.length ? (
              <button
                type="button"
                className="ss-button ss-button--secondary"
                onClick={() => downloadAdReport(report, locale)}
              >
                {t.csv}
              </button>
            ) : null}
          </>
        }
      />
      <PanelBody>
        {period ? (
          <a href={window.location.pathname}>
            {locale === 'tr' ? 'Tüm reklamlar' : locale === 'de' ? 'Alle Anzeigen' : 'All ads'}
          </a>
        ) : null}
        {error ? <p role="alert">{t.error}</p> : !report ? <RowSkeleton count={2} /> : null}
        {report?.ads.length === 0 ? <p>{t.empty}</p> : null}
        {report?.ads.length && totals ? (
          <>
            <AdMetrics {...totals} locale={locale} />
            <p>
              {t.asOf}{' '}
              <time dateTime={report.generatedAt}>
                {formatDateTime(report.generatedAt, locale)}
              </time>
            </p>
            <ul className={styles.rows}>
              {report.ads.map((ad) => (
                <li key={ad.publicId}>
                  <h3>{ad.title}</h3>
                  {ad.source === 'manual' ? (
                    <span className="ss-tag">{statusOf(ad, locale)}</span>
                  ) : (
                    <StatusBadge status={ad.status} messages={getMessages(locale)} />
                  )}
                  <AdMetrics impressions={ad.impressions} clicks={ad.clicks} locale={locale} />
                  <p>
                    {t.since}{' '}
                    <time dateTime={ad.trackingStartedAt}>
                      {formatDate(ad.trackingStartedAt, locale)}
                    </time>
                  </p>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </PanelBody>
    </Panel>
  );
}

export function AdminAdReport({ ad, locale }: { ad: AdvertiserReportRow; locale: Locale }) {
  return (
    <div>
      <AdMetrics impressions={ad.impressions} clicks={ad.clicks} locale={locale} />
      <button
        type="button"
        className="ss-button ss-button--secondary"
        onClick={() =>
          downloadAdReport({ ads: [ad], generatedAt: new Date().toISOString() }, locale)
        }
      >
        {translations[locale].csv}
      </button>
    </div>
  );
}
