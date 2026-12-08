import type { Locale } from '../locale';
import type { NeighborhoodCategory } from '@sosyospark/contracts';
export const tr = (locale: Locale, t: string, e: string, d: string) =>
  ({ tr: t, en: e, de: d })[locale];
export const hoodPath = (l: Locale) => tr(l, '/mahallem', '/en/neighborhood', '/de/nachbarschaft');
export const weeklyPath = (locale: Locale, id: string) =>
  tr(locale, '/ilcenin-sorusu/', '/en/district-question/', '/de/bezirksfrage/') + id;
export const weeklyHeading = (locale: Locale) =>
  tr(locale, 'İlçenin haftalık sorusu', 'District question of the week', 'Wochenfrage des Bezirks');
const labels: Record<string, [string, string, string]> = {
  alert: ['Uyarı', 'Alert', 'Warnung'],
  lost: ['Kayıp / bulundu', 'Lost / found', 'Fundbüro'],
  outage: ['Kesinti', 'Outage', 'Ausfall'],
  question: ['Soru', 'Question', 'Frage'],
  help: ['Yardım', 'Help', 'Hilfe'],
  lend: ['Ödünç / bedava', 'Lend / give', 'Leihen / schenken'],
  trade: ['Usta / esnaf önerisi', 'Local recommendations', 'Handwerker empfehlen'],
  notice: ['Duyuru', 'Notice', 'Ankündigung'],
  petition: ['Ortak dilekçe', 'Petition', 'Petition'],
  meet: ['Buluşma', 'Meetup', 'Treffen'],
  poll: ['Anket', 'Poll', 'Umfrage'],
  subject: ['Uyarı konusu', 'Alert topic', 'Warnungsthema'],
  place: ['Yer', 'Place', 'Ort'],
  status: ['Durum', 'Status', 'Status'],
  item: ['Eşya / canlı', 'Item or animal', 'Gegenstand / Tier'],
  utility: ['Hizmet', 'Utility', 'Versorgung'],
  time: ['Başlangıç saati', 'Start time', 'Beginn'],
  topic: ['Konu', 'Topic', 'Thema'],
  need: ['İhtiyaç', 'Need', 'Bedarf'],
  date: ['Tarih', 'Date', 'Datum'],
  mode: ['Tür', 'Type', 'Art'],
  profession: ['İş kolu', 'Trade', 'Branche'],
  kind: ['Duyuru türü', 'Notice type', 'Art'],
  authority: ['Muhatap kurum', 'Authority', 'Behörde'],
  request: ['Talep edilen işlem', 'Requested action', 'Anliegen'],
  when: ['Tarih ve saat', 'Date and time', 'Datum und Uhrzeit'],
  first: ['Seçenek 1', 'Option 1', 'Option 1'],
  second: ['Seçenek 2', 'Option 2', 'Option 2'],
  third: ['Seçenek 3 (isteğe bağlı)', 'Option 3 (optional)', 'Option 3 (optional)'],
  light: ['Aracın lambası açık', 'Car lights on', 'Autolicht an'],
  trunk: ['Bagaj açık', 'Open trunk', 'Kofferraum offen'],
  door: ['Kapı açık', 'Open door', 'Tür offen'],
  other: ['Diğer', 'Other', 'Sonstiges'],
  found: ['Bulundu', 'Found', 'Gefunden'],
  water: ['Su', 'Water', 'Wasser'],
  power: ['Elektrik', 'Power', 'Strom'],
  gas: ['Doğalgaz', 'Gas', 'Gas'],
  internet: ['İnternet', 'Internet', 'Internet'],
  traffic: ['Ulaşım', 'Transport', 'Verkehr'],
  environment: ['Çevre', 'Environment', 'Umwelt'],
  daily: ['Gündelik yaşam', 'Daily life', 'Alltag'],
  medicine: ['İlaç alma', 'Picking up medicine', 'Medikamente abholen'],
  moving: ['Taşınma', 'Moving', 'Umzug'],
  shopping: ['Alışveriş', 'Shopping', 'Einkauf'],
  borrow: ['Ödünç istiyorum', 'Borrow', 'Ausleihen'],
  give: ['Bedava veriyorum', 'Give away', 'Verschenken'],
  seek: ['Öneri istiyorum', 'Seeking advice', 'Empfehlung gesucht'],
  recommend: ['Öneriyorum', 'Recommending', 'Empfehlung'],
  meeting: ['Mahalle toplantısı', 'Neighborhood meeting', 'Nachbarschaftstreffen'],
  ceremony: ['Mevlit', 'Ceremony', 'Zeremonie'],
  wedding: ['Düğün', 'Wedding', 'Hochzeit'],
};
export function label(l: Locale, key: string) {
  return labels[key] ? tr(l, ...labels[key]) : key;
}
export function optionLabel(l: Locale, key: string) {
  if (key === 'lost') return tr(l, 'Kayıp', 'Lost', 'Verloren');
  if (key === 'lend') return tr(l, 'Ödünç veriyorum', 'Lending', 'Verleihen');
  return label(l, key);
}
export function actionLabel(l: Locale, c: NeighborhoodCategory) {
  return c === 'meet'
    ? tr(l, 'Katılıyorum', 'I’m attending', 'Ich nehme teil')
    : c === 'petition'
      ? tr(l, 'Destekliyorum', 'I support this', 'Ich unterstütze das')
      : tr(l, 'Yardım teklif ediyorum', 'Offer help', 'Hilfe anbieten');
}
export async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch('/api/v1/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    cache: 'no-store',
    credentials: 'include',
    ...(body === undefined
      ? {}
      : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as T;
}
export const changed = () => window.dispatchEvent(new Event('neighborhood-updated'));
