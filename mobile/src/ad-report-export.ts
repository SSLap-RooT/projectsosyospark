import type { AdvertiserReport } from '@sosyospark/contracts';
import { featureCopy } from './feature-copy';
import { catalogs, type Locale } from './catalog';

const cell = (value: string) =>
  `"${(/^\s*[=+\-@\t\r\n]/.test(value) ? `'${value}` : value).replaceAll('"', '""')}"`;
export function adReportCsv(report: AdvertiserReport, locale: Locale) {
  const t = featureCopy.adReport[locale];
  const rows = [
    [t.ad, t.status, t.since, t.impressions, t.clicks, t.rate, t.asOf],
    ...report.ads.map((ad) => [
      ad.title,
      (catalogs[locale].states as Record<string, string>)[ad.status] ?? ad.status,
      ad.trackingStartedAt,
      String(ad.impressions),
      String(ad.clicks),
      ad.impressions
        ? new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 }).format(
            ad.clicks / ad.impressions,
          )
        : '—',
      report.generatedAt,
    ]),
  ];
  return '\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n');
}
export async function shareAdReport(report: AdvertiserReport, locale: Locale) {
  const [{ File, Paths }, Sharing, { getSession }] = await Promise.all([
    import('expo-file-system'),
    import('expo-sharing'),
    import('./runtime'),
  ]);
  const session = await getSession();
  if (!session || !(await Sharing.isAvailableAsync())) throw new Error('EXPORT_UNAVAILABLE');
  const file = new File(Paths.cache, `sosyospark-ads-${Date.now()}.csv`);
  try {
    await file.create();
    await file.write(adReportCsv(report, locale));
    if ((await getSession())?.token !== session.token) throw new Error('EXPORT_UNAVAILABLE');
    await Sharing.shareAsync(file.uri, {
      mimeType: 'text/csv',
      dialogTitle: featureCopy.adReport[locale].csv,
    });
  } finally {
    if (file.exists) await file.delete();
  }
}
