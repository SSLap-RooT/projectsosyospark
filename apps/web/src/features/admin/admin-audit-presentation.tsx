import type { Locale } from '../locale';

const resources: Record<string, [string, string, string]> = {
  groups: ['Grup', 'Group', 'Gruppe'],
  group: ['Grup', 'Group', 'Gruppe'],
  events: ['Etkinlik', 'Event', 'Veranstaltung'],
  event: ['Etkinlik', 'Event', 'Veranstaltung'],
  sanctions: ['Yaptırım', 'Sanction', 'Sanktion'],
  sanction: ['Yaptırım', 'Sanction', 'Sanktion'],
  reports: ['Şikâyet', 'Report', 'Meldung'],
  report: ['Şikâyet', 'Report', 'Meldung'],
  badges: ['Rozet', 'Badge', 'Abzeichen'],
  badge: ['Rozet', 'Badge', 'Abzeichen'],
  community_assignment: ['Yönetici ataması', 'Manager assignment', 'Verwalterernennung'],
  'community-assignments': ['Yönetici ataması', 'Manager assignment', 'Verwalterernennung'],
  'community-applications': ['Yönetici başvurusu', 'Manager application', 'Verwalterbewerbung'],
  organizations: ['Kuruluş', 'Organization', 'Organisation'],
  news: ['Yerel haber', 'Local news', 'Lokale Nachricht'],
  'manual-ads': ['Reklam', 'Advertisement', 'Werbung'],
};
const operations: Record<string, [string, string, string]> = {
  approve: ['Onaylama', 'Approval', 'Genehmigung'],
  reject: ['Reddetme', 'Rejection', 'Ablehnung'],
  revoke: [
    'Yetki / karar kaldırma',
    'Permission / decision revocation',
    'Befugnis- / Entscheidungswiderruf',
  ],
  assign: ['Atama', 'Assignment', 'Zuweisung'],
  update: ['Güncelleme', 'Update', 'Aktualisierung'],
  edit: ['Düzenleme', 'Edit', 'Bearbeitung'],
  cancel: ['İptal', 'Cancellation', 'Abbruch'],
  archive: ['Arşivleme', 'Archival', 'Archivierung'],
  reactivate: ['Yeniden aktifleştirme', 'Reactivation', 'Reaktivierung'],
  create: ['Oluşturma', 'Creation', 'Erstellung'],
  GET: ['Görüntüleme', 'View', 'Anzeigen'],
  POST: ['İşlem isteği', 'Operation request', 'Vorgangsanfrage'],
  PATCH: ['Düzenleme isteği', 'Update request', 'Änderungsanfrage'],
  DELETE: ['Kaldırma isteği', 'Removal request', 'Entfernungsanfrage'],
};
const fields: Record<string, [string, string, string]> = {
  status: ['Durum', 'Status', 'Status'],
  active: ['Etkin', 'Active', 'Aktiv'],
  name: ['Ad', 'Name', 'Name'],
  title: ['Başlık', 'Title', 'Titel'],
  description: ['Açıklama', 'Description', 'Beschreibung'],
  role: ['Yetki', 'Role', 'Rolle'],
  scope: ['Görünürlük', 'Visibility', 'Sichtbarkeit'],
  starts_at: ['Başlangıç', 'Starts', 'Beginn'],
  ends_at: ['Bitiş', 'Ends', 'Ende'],
  expires_at: ['Geçerlilik sonu', 'Expires', 'Ablauf'],
  capacity: ['Kapasite', 'Capacity', 'Kapazität'],
  interest_review_required: [
    'İlgi alanı incelemesi gerekiyor',
    'Interest review required',
    'Interessenprüfung erforderlich',
  ],
  interestNames: ['İlgi alanları', 'Interests', 'Interessen'],
  imageVersion: ['Görsel sürümü', 'Image version', 'Bildversion'],
  hasIcon: ['Rozet görseli var', 'Badge image present', 'Abzeichenbild vorhanden'],
  sanction_type: ['Yaptırım türü', 'Sanction type', 'Sanktionsart'],
  reason_code: ['Gerekçe türü', 'Reason type', 'Begründungsart'],
  resolution_code: ['Karar türü', 'Decision type', 'Entscheidungsart'],
};
const localeIndex = (locale: Locale) => (locale === 'tr' ? 0 : locale === 'en' ? 1 : 2);

export function auditActionTitle(action: string, target: string, locale: Locale) {
  const index = localeIndex(locale);
  const parts = action.split(/[. /]+/).filter(Boolean);
  const operation = [...parts].reverse().find((part) => operations[part]);
  const resource = resources[target]?.[index] ?? target;
  return [resource, operation ? operations[operation]![index] : action].join(' · ');
}

export function AuditSnapshot({ value, locale }: { value: unknown; locale: Locale }) {
  const index = localeIndex(locale);
  if (!value || typeof value !== 'object' || Array.isArray(value)) return <p>—</p>;
  const format = (entry: unknown): string =>
    entry === null
      ? '—'
      : typeof entry === 'boolean'
        ? entry
          ? ['Evet', 'Yes', 'Ja'][index]!
          : ['Hayır', 'No', 'Nein'][index]!
        : Array.isArray(entry)
          ? entry.map(String).join(', ') || '—'
          : String(entry);
  return (
    <dl className="ss-dl">
      {Object.entries(value).map(([key, entry]) => (
        <div key={key}>
          <dt>{fields[key]?.[index] ?? key}</dt>
          <dd>{format(entry)}</dd>
        </div>
      ))}
    </dl>
  );
}
