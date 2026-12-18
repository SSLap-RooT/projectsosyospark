import type { z } from 'zod';
import type { premiumHistoryResponseSchema } from './premium.js';

type Entry = z.infer<typeof premiumHistoryResponseSchema>['history'][number];
const actions: Record<string, [string, string, string]> = {
  purchased: ['Premium satın alındı', 'Premium purchased', 'Premium gekauft'],
  extended: ['Premium süresi uzatıldı', 'Premium extended', 'Premium verlängert'],
  renewed: ['Premium yenilendi', 'Premium renewed', 'Premium erneuert'],
  expired: ['Premium süresi doldu', 'Premium expired', 'Premium abgelaufen'],
  cancelled: ['Premium iptal edildi', 'Premium cancelled', 'Premium gekündigt'],
  refunded: [
    'Premium ödemesi iade edildi',
    'Premium payment refunded',
    'Premium-Zahlung erstattet',
  ],
  admin_granted: [
    'Yönetici Premium üyelik tanımladı',
    'Admin granted Premium',
    'Premium von der Verwaltung aktiviert',
  ],
  admin_extended: [
    'Yönetici Premium süresini uzattı',
    'Admin extended Premium',
    'Premium von der Verwaltung verlängert',
  ],
  admin_replaced: [
    'Önceki üyelik dönemi yenisiyle değiştirildi',
    'Previous membership period replaced',
    'Bisherigen Zeitraum ersetzt',
  ],
  admin_revoked: [
    'Yönetici Premium üyeliği sonlandırdı',
    'Admin ended Premium',
    'Premium von der Verwaltung beendet',
  ],
};
export function premiumHistoryDetails(item: Entry, locale: 'tr' | 'en' | 'de') {
  const i = locale === 'tr' ? 0 : locale === 'de' ? 2 : 1;
  const title = Object.hasOwn(actions, item.eventType)
    ? actions[item.eventType]![i]
    : ['Premium üyelik hareketi', 'Premium activity', 'Premium-Aktivität'][i]!;
  const plan =
    item.planCode === 'monthly'
      ? ['Aylık', 'Monthly', 'Monatlich'][i]
      : item.planCode === 'yearly'
        ? ['Yıllık', 'Yearly', 'Jährlich'][i]
        : null;
  const source =
    item.source === 'admin'
      ? ['Yönetici işlemi', 'Administration', 'Verwaltung'][i]
      : item.source === 'google_play'
        ? 'Google Play'
        : item.source === 'purchase'
          ? ['Satın alma', 'Purchase', 'Kauf'][i]
          : null;
  const period = ['Kayıtlı üyelik dönemi', 'Recorded membership period', 'Erfasster Zeitraum'][i]!;
  const note =
    item.eventType === 'admin_replaced'
      ? [
          'Bu dönem için yeni bir üyelik kaydı oluşturuldu.',
          'A new membership record replaced this period.',
          'Für diesen Zeitraum wurde ein neuer Eintrag erstellt.',
        ][i]
      : null;
  return { title, plan, source, period, note };
}
