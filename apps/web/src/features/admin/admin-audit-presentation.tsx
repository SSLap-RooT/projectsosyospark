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

const areas: Record<string, string> = {
  admin: 'Yönetim paneli',
  user: 'Kullanıcı',
  users: 'Kullanıcılar',
  account: 'Hesap',
  profile: 'Profil',
  sessions: 'Oturumlar',
  posts: 'Paylaşımlar',
  post: 'Paylaşım',
  comments: 'Yorumlar',
  comment: 'Yorum',
  finance: 'Finans',
  payment: 'Ödeme',
  payments: 'Ödemeler',
  premium: 'Üyelik',
  campaign: 'Kampanya',
  campaigns: 'Kampanyalar',
  auctions: 'İhaleler',
  auction: 'İhale',
  moderation: 'İçerik denetimi',
  support: 'Destek',
  tickets: 'Destek talepleri',
  survey: 'Anketler',
  survey_response: 'Anket yanıtı',
  ads: 'Reklamlar',
  dashboard: 'Genel bakış',
  organization: 'Kuruluş',
  notification: 'Bildirim',
  notifications: 'Bildirimler',
  broadcasts: 'Toplu duyurular',
  audit: 'Denetim kayıtları',
  messages: 'Mesajlar',
  reporters: 'Muhabirler',
  'event-hosting': 'Etkinlik sahipliği',
  'event-categories': 'Etkinlik kategorileri',
  'group-categories': 'Grup kategorileri',
  'organization-documents': 'Kuruluş belgeleri',
  'security-events': 'Güvenlik hareketleri',
  'editorial-news': 'Haber yönetimi',
  'auction-penalties': 'İhale yaptırımları',
  'account-closures': 'Hesap kapatma',
  'location-change-requests': 'Konum değişiklikleri',
  neighborhood: 'Mahalle',
  groups: 'Gruplar',
  'chat-rules': 'Sohbet kuralları',
  'android-version': 'Android sürümü',
};
const values: Record<string, string> = {
  pending: 'Bekliyor',
  rejected: 'Reddedildi',
  approved: 'Onaylandı',
  pending_review: 'İnceleme bekliyor',
  open: 'Açık',
  closed: 'Kapalı',
  resolved: 'Çözüldü',
  disabled: 'Devre dışı',
  enabled: 'Etkin',
  active: 'Etkin',
  inactive: 'Etkin değil',
  deleted: 'Silindi',
  draft: 'Taslak',
  published: 'Yayımlandı',
  cancelled: 'İptal edildi',
  suspended: 'Askıya alındı',
  archived: 'Arşivlendi',
  hidden: 'Gizli',
  public: 'Herkese açık',
  private: 'Özel',
  super_admin: 'Süper yönetici',
  province_admin: 'İl yöneticisi',
  district_admin: 'İlçe yöneticisi',
  standard_user: 'Üye',
  member: 'Üye',
  banned: 'Yasaklandı',
  restricted: 'Kısıtlandı',
  permanent: 'Süresiz',
  temporary: 'Geçici',
  spam: 'İstenmeyen içerik',
  harassment: 'Taciz',
  fraud: 'Dolandırıcılık',
  abuse: 'Kötüye kullanım',
  other: 'Diğer',
  warning: 'Uyarı',
  ban: 'Yasaklama',
  mute: 'Susturma',
  success: 'Başarılı',
  failed: 'Başarısız',
  denied: 'İzin verilmedi',
  fromStatus: 'Önceki durum',
  toStatus: 'Yeni durum',
  previousRole: 'Önceki yetki',
  count: 'Adet',
  decision: 'Karar',
  amountKurus: 'Tutar',
  state: 'Durum',
  changedFields: 'Değişen alanlar',
  created_at: 'Oluşturulma tarihi',
  updated_at: 'Güncellenme tarihi',
  approved_at: 'Onay tarihi',
  submitted_at: 'Başvuru tarihi',
  revoked_at: 'Yetkinin kaldırıldığı tarih',
  registration_deadline: 'Son başvuru tarihi',
  reason: 'Gerekçe',
  city: 'İl',
  province: 'İl',
  district: 'İlçe',
  mime_not_allowed: 'Bu dosya türüne izin verilmiyor',
  extension_not_allowed: 'Dosya uzantısına izin verilmiyor',
  extension_mime_mismatch: 'Dosya uzantısı bildirilen türle uyuşmuyor',
  empty_or_unparsed_body: 'Dosya boş veya okunamadı',
  signature_mime_mismatch: 'Dosya içeriği bildirilen türden farklı',
  pdf_not_allowed_on_surface: 'Bu alana PDF yüklenemez',
};
export function readableValue(v: string, strict = false): string {
  if (Object.hasOwn(values, v)) return values[v]!;
  if (Object.hasOwn(fields, v)) return fields[v]![0];
  if (/^\d{4}-\d{2}-\d{2}T/.test(v) && !Number.isNaN(Date.parse(v)))
    return new Date(v).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' });
  if (
    strict ||
    /^[a-zA-Z0-9.-]+_[a-zA-Z0-9_.-]+$|^[A-Z0-9_]{4,}$|^[0-9a-f-]{30,}$|^\/api\//.test(v)
  )
    return 'Diğer kayıt';
  return v;
}
export function resourceTitle(target: string, locale: Locale) {
  if (locale === 'tr' && Object.hasOwn(areas, target)) return areas[target]!;
  return (
    (Object.hasOwn(resources, target) ? resources[target]?.[localeIndex(locale)] : null) ??
    ['Yönetim kaydı', 'Administration', 'Verwaltung'][localeIndex(locale)]!
  );
}
export function auditActionTitle(action: string, target: string, locale: Locale) {
  if (
    locale === 'tr' &&
    (action === 'security.activity_cleared' ||
      action === 'POST /api/v1/admin/security-events/clear')
  )
    return action === 'security.activity_cleared'
      ? 'Güvenlik olayları toplu temizlendi'
      : 'Güvenlik kayıtlarını temizleme isteği';
  if (action === 'news.self_approved')
    return [
      'Süper yönetici kendi haberini onayladı',
      'Super admin approved their own story',
      'Superadmin hat den eigenen Bericht genehmigt',
    ][localeIndex(locale)]!;
  if (locale === 'tr' && action === 'POST /api/v1/admin/security-events/search')
    return 'Güvenlik kayıtları incelendi';
  const index = localeIndex(locale);
  const parts = action
    .split(/[. /]+/)
    .filter(Boolean)
    .reverse();
  const verbs: Record<string, string> = {
    approved: 'Onaylandı',
    rejected: 'Reddedildi',
    dismiss: 'Reddedildi',
    resolve: 'Çözüldü',
    suspend: 'Askıya alındı',
    ban: 'Yasaklandı',
    send: 'Gönderildi',
    published: 'Yayımlandı',
    finalized: 'Sonuçlandı',
    cancelled: 'İptal edildi',
    close: 'Kapatma',
    delete: 'Silme',
    created: 'Oluşturuldu',
    updated: 'Güncellendi',
    deleted: 'Silindi',
    revoked: 'Yetki kaldırıldı',
    assigned: 'Atandı',
    PUT: 'Güncelleme isteği',
  };
  const operation = parts.find(
    (k) => Object.hasOwn(operations, k) || (locale === 'tr' && Object.hasOwn(verbs, k)),
  );
  const label = operation ? (operations[operation]?.[index] ?? verbs[operation]) : null;
  return [
    resourceTitle(target, locale),
    label ?? ['Yönetici işlemi', 'Manager activity', 'Verwaltungsvorgang'][index],
  ].join(' · ');
}
export function AuditSnapshot({ value, locale }: { value: unknown; locale: Locale }) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return <p>—</p>;
  const index = localeIndex(locale);
  const format = (entry: unknown, key: string): string => {
    if (entry == null) return '—';
    if (typeof entry === 'boolean')
      return entry ? ['Evet', 'Yes', 'Ja'][index]! : ['Hayır', 'No', 'Nein'][index]!;
    if (Array.isArray(entry)) return entry.map((v) => format(v, key)).join(', ') || '—';
    if (typeof entry === 'object') return '—';
    if (locale !== 'tr') return String(entry);
    if (key === 'amountKurus' && Number.isFinite(Number(entry)))
      return (Number(entry) / 100).toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' });
    if (typeof entry === 'number') return entry.toLocaleString('tr-TR');
    if (['name', 'title', 'description', 'interestNames'].includes(key)) return String(entry);
    return readableValue(
      String(entry),
      [
        'role',
        'status',
        'scope',
        'state',
        'fromStatus',
        'toStatus',
        'previousRole',
        'changedFields',
        'decision',
        'reason_code',
        'resolution_code',
        'sanction_type',
      ].includes(key),
    );
  };
  const pairs = Object.entries(value).filter(
    ([key]) => Object.hasOwn(fields, key) || Object.hasOwn(values, key),
  );
  if (!pairs.length) return null;
  return (
    <dl className="ss-dl">
      {pairs.map(([key, entry]) => (
        <div key={key}>
          <dt>{fields[key]?.[index] ?? values[key]}</dt>
          <dd>{format(entry, key)}</dd>
        </div>
      ))}
    </dl>
  );
}
