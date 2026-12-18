'use client';

import { UploadGuidance } from '../uploads/upload-guidance';

import {
  CAMPAIGN_BENEFIT_MAX_LENGTH,
  CAMPAIGN_DESCRIPTION_MAX_LENGTH,
  CAMPAIGN_TERMS_MAX_LENGTH,
  CAMPAIGN_TITLE_MAX_LENGTH,
  type PromoCampaign,
  type PromoCampaignCategory,
  type PromoParticipation,
} from '@sosyospark/contracts';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { formatDate, formatDateTime } from '../../components/format';
import {
  IconBuilding,
  IconCheck,
  IconClock,
  IconEdit,
  IconImage,
  IconMapPin,
  IconTicket,
} from '../../components/icons';
import { StatusBadge } from '../../components/status-badge';
import {
  EmptyBlock,
  ErrorBlock,
  InlineAlert,
  Panel,
  PanelBody,
  PanelHead,
  RetryButton,
  RowSkeleton,
  StatusTag,
  TabNav,
  TabStrip,
} from '../../components/ui';
import { fetchClientSession } from '../auth/client-session';
import { fetchManage } from '../organizations/organizations-api';
import { authPath, campaignPath, organizationPath } from '../auth/routes';
import { getMessages, type Locale } from '../locale';
import { usePanelLinks } from '../operator/operator-links';
import { BookmarkButton } from '../saved/bookmark-button';
import {
  approveCampaign,
  createCampaign,
  fetchCampaign,
  fetchCampaigns,
  fetchManagedCampaigns,
  fetchMyParticipations,
  fetchPendingCampaigns,
  joinCampaign,
  lookupCampaignCode,
  redeemCampaignCode,
  rejectCampaign,
  requestCampaignChanges,
  pauseCampaign,
  resumeCampaign,
  archiveCampaign,
  submitCampaign,
  updateCampaign,
  uploadCampaignImage,
} from './campaigns-api';

const copy = {
  tr: {
    title: 'Kampanyalar',
    activeTab: 'Aktif',
    pastTab: 'Geçmiş',
    emptyPast: 'Konumuna uygun geçmiş kampanya yok.',
    pastLead: 'Süresi dolan kampanyaları bu bölümden inceleyebilirsin.',
    ended: 'Sona erdi',
    endedNote: 'Bu kampanya sona erdi. Yeni katılım ve kod alımı kapalıdır.',
    more: 'Daha fazla göster',
    loading: 'Yükleniyor…',
    lead: 'İşletmelerin SosyoSpark üyelerine sunduğu gerçek avantajlar.',
    empty: 'Konumuna uygun aktif kampanya yok.',
    emptyLead: 'Yakınındaki işletmeler teklif yayınladığında burada görünür.',
    join: 'Kampanyaya Katıl',
    joined: 'Katıldın',
    details: 'İncele',
    codesAction: 'Kodlarım',
    endsToday: 'Bugün bitiyor',
    daysLeft: '{n} gün kaldı',
    untilDate: '{date} tarihine kadar',
    code: 'Kodun',
    terms: 'Şartlar',
    benefit: 'Avantaj',
    dates: 'Tarih',
    unused: 'Kullanılmadı',
    used: 'Kullanıldı',
    expired: 'Süresi doldu',
    filters: {
      all: 'Tümü',
      nearby: 'Yakındakiler',
      newest: 'Yeni',
      ending: 'Bitmek üzere',
      district: 'İlçem',
    },
    categories: {
      food: 'Yeme-içme',
      beverage: 'İçecek',
      retail: 'Perakende',
      services: 'Hizmet',
      events: 'Etkinlik',
      other: 'Diğer',
    },
    manage: 'Kampanyalar',
    create: 'Kampanya oluştur',
    redeem: 'Kod doğrula',
    redeemLead:
      'Müşterinin kampanya kodunu girin. Önce kontrol edin, sonra bilinçli olarak kullanın.',
    lookup: 'Kontrol et',
    markUsed: 'Kodu kullan',
    validCode: 'Geçerli kod',
    usable: 'Kullanılabilir',
    codeNotFound: 'Bu kod bulunamadı veya bu işletmeye ait değil.',
    codeUsed: 'Bu kod daha önce kullanılmış.',
    codeExpired: 'Bu kodun süresi dolmuş.',
    participants: 'Katılımcı',
    redeemed: 'Kullanılan',
    submit: 'Onaya gönder',
    pause: 'Pasife al',
    resume: 'Yeniden aktifleştir',
    archive: 'Arşivle',
    pending: 'Onay bekleyen kampanyalar',
    pendingLead: 'İşletmeler tarafından oluşturulan ve onay bekleyen kampanyaları inceleyin.',
    campaignsListed: 'kampanya listelendi',
    emptyPending: 'Onay bekleyen kampanya yok.',
    rejectReasonDefault: 'Yönetim tarafından uygun bulunmadı.',
    rejectReasonPlaceholder: 'İşletmenin düzeltmesi gereken noktaları açıklayın.',
    reasonRequired: 'Düzeltme veya ret için en az 3 karakterlik bir gerekçe yazın.',
    loadError: 'Kampanyalar yüklenemedi.',
    approve: 'Onayla',
    reject: 'Reddet',
    requestChanges: 'Düzeltme iste',
    reason: 'Gerekçe',
    error: 'İşlem tamamlanamadı.',
    image: 'Kampanya görseli',
    imageHint: 'JPEG, PNG veya WEBP. En fazla 5 MB. Yatay görsel önerilir.',
    imageDrop: 'Görseli buraya sürükleyin veya dosya seçin',
    imageChange: 'Görseli değiştir',
    imageRemove: 'Kaldır',
    titleLabel: 'Kampanya başlığı',
    benefitLabel: 'Kısa avantaj metni',
    descriptionLabel: 'Açıklama',
    termsLabel: 'Kullanım şartları',
    startsLabel: 'Başlangıç tarihi',
    endsLabel: 'Bitiş tarihi',
    provinceLabel: 'İl',
    districtLabel: 'İlçe',
    districtAll: 'Tüm il',
    categoryLabel: 'Kategori',
    sectionBasics: 'Kampanya bilgileri',
    sectionImage: 'Kampanya görseli',
    sectionSchedule: 'Tarih ve konum',
    sectionTerms: 'Şartlar',
    createLead: 'Üyelerin göreceği teklifi net, görsel ve anlaşılır hazırlayın.',
    codeNote:
      'Katılan her üyeye otomatik tek kullanımlık kod üretilir. Personel kodu işletmede doğrular.',
    howTitle: 'Nasıl kullanılır',
    how1: 'Kampanyaya katılın ve kodunuzu alın.',
    how2: 'İşletmede kodunuzu gösterin.',
    how3: 'Personel kodu doğrular ve avantaj uygulanır.',
    visitBusiness: 'İşletmeye git',
    getCode: 'Kodu al',
    viewDetail: 'Detayı gör',
    edit: 'Düzenle',
    cancelEdit: 'Vazgeç',
    saveDraft: 'Taslak kaydet',
    saveReview: 'Değişiklikleri onaya gönder',
    editReview:
      'Değişiklikler yeniden yönetici onayına gönderilir. İnceleme sırasında yeni katılım kapanır; mevcut katılımcıların kazandıkları avantaj, koşullar ve son kullanım tarihi korunur.',
    savedReview: 'Kampanya incelemeye gönderildi. Onaylanana kadar yeni katılım kapalıdır.',
    savedDraft: 'Kampanya taslağı kaydedildi.',
    partialSave:
      'Kampanya bilgileri kaydedildi; görsel yükleme veya gönderim tamamlanamadı. Bu formdan yeniden deneyebilirsiniz.',
    changed: 'Kampanya değişti. Güncel bilgileri yükleyip yeniden inceleyin.',
    live: 'Aktif',
    idle: 'Pasif',
    offer: 'Avantaj',
    location: 'Konum',
    period: 'Geçerlilik',
    yourCode: 'Kampanya kodun',
    showAtStore: 'İşletmede bu kodu gösterin.',
    imageTooLarge: 'Görsel 5 MB sınırını aşıyor.',
    imageInvalid: 'Yalnızca JPEG, PNG veya WEBP kabul edilir.',
    myCodes: 'Kodlarım',
    myCodesLead: 'İşletmede göstermek için kampanya kodların.',
    codesActive: 'Aktif',
    codesUsed: 'Kullanıldı',
    codesExpired: 'Süresi doldu',
    codesEmpty: 'Bu sekmede kod yok.',
    until: 'Son kullanım',
  },
  en: {
    title: 'Campaigns',
    activeTab: 'Active',
    pastTab: 'Past',
    emptyPast: 'No past campaigns in your area.',
    pastLead: 'Expired campaigns can be reviewed here.',
    ended: 'Ended',
    endedNote: 'This campaign has ended. New participation and codes are closed.',
    more: 'Show more',
    loading: 'Loading…',
    lead: 'Real member offers from local businesses.',
    empty: 'No active campaigns in your area.',
    emptyLead: 'Offers from nearby businesses will appear here.',
    join: 'Join campaign',
    joined: 'Joined',
    details: 'View',
    codesAction: 'My codes',
    endsToday: 'Ends today',
    daysLeft: '{n} days left',
    untilDate: 'Until {date}',
    code: 'Your code',
    terms: 'Terms',
    benefit: 'Benefit',
    dates: 'Dates',
    unused: 'Unused',
    used: 'Used',
    expired: 'Expired',
    filters: {
      all: 'All',
      nearby: 'Nearby',
      newest: 'New',
      ending: 'Ending soon',
      district: 'My district',
    },
    categories: {
      food: 'Food',
      beverage: 'Drinks',
      retail: 'Retail',
      services: 'Services',
      events: 'Events',
      other: 'Other',
    },
    manage: 'Campaigns',
    create: 'Create campaign',
    redeem: 'Redeem code',
    redeemLead: 'Enter the customer campaign code. Check it first, then redeem it deliberately.',
    lookup: 'Check',
    markUsed: 'Use code',
    validCode: 'Valid code',
    usable: 'Available',
    codeNotFound: 'This code was not found or does not belong to this business.',
    codeUsed: 'This code has already been used.',
    codeExpired: 'This code has expired.',
    participants: 'Participants',
    redeemed: 'Redeemed',
    submit: 'Submit for review',
    pause: 'Pause',
    resume: 'Reactivate',
    archive: 'Archive',
    pending: 'Campaigns awaiting review',
    pendingLead: 'Review campaigns created by businesses and awaiting approval.',
    campaignsListed: 'campaigns listed',
    emptyPending: 'No campaigns are awaiting approval.',
    rejectReasonDefault: 'Not approved by management.',
    rejectReasonPlaceholder: 'Explain what the business needs to correct.',
    reasonRequired: 'Enter a reason of at least 3 characters for rejection or changes.',
    loadError: 'Campaigns could not be loaded.',
    approve: 'Approve',
    reject: 'Reject',
    requestChanges: 'Request changes',
    reason: 'Reason',
    error: 'The action could not be completed.',
    image: 'Campaign image',
    imageHint: 'JPEG, PNG or WEBP. Max 5 MB. A landscape image works best.',
    imageDrop: 'Drop an image here or choose a file',
    imageChange: 'Change image',
    imageRemove: 'Remove',
    titleLabel: 'Campaign title',
    benefitLabel: 'Short benefit',
    descriptionLabel: 'Description',
    termsLabel: 'Terms of use',
    startsLabel: 'Start date',
    endsLabel: 'End date',
    provinceLabel: 'Province',
    districtLabel: 'District',
    districtAll: 'Entire province',
    categoryLabel: 'Category',
    sectionBasics: 'Campaign details',
    sectionImage: 'Campaign image',
    sectionSchedule: 'Dates and location',
    sectionTerms: 'Terms',
    createLead: 'Write a clear, visual offer members can understand at a glance.',
    codeNote: 'Each member who joins receives a unique one-time code. Staff redeem it in store.',
    howTitle: 'How to use',
    how1: 'Join the campaign and get your code.',
    how2: 'Show your code at the business.',
    how3: 'Staff verify the code and apply the offer.',
    visitBusiness: 'View business',
    getCode: 'Get code',
    viewDetail: 'View details',
    edit: 'Edit',
    cancelEdit: 'Cancel',
    saveDraft: 'Save draft',
    saveReview: 'Submit changes for review',
    editReview:
      'Changes require administrator approval. New participation closes during review; existing participants keep their original benefit, terms and expiry date.',
    savedReview: 'Campaign submitted for review. New participation is closed until approval.',
    savedDraft: 'Campaign draft saved.',
    partialSave:
      'Campaign details were saved, but uploading or submitting failed. Retry from this form.',
    changed: 'The campaign has changed. Load the latest details and review again.',
    live: 'Active',
    idle: 'Inactive',
    offer: 'Offer',
    location: 'Location',
    period: 'Valid',
    yourCode: 'Your campaign code',
    showAtStore: 'Show this code at the business.',
    imageTooLarge: 'The image exceeds the 5 MB limit.',
    imageInvalid: 'Only JPEG, PNG or WEBP files are accepted.',
    myCodes: 'My codes',
    myCodesLead: 'Show these codes at the business.',
    codesActive: 'Active',
    codesUsed: 'Used',
    codesExpired: 'Expired',
    codesEmpty: 'No codes in this tab.',
    until: 'Valid until',
  },
  de: {
    title: 'Kampagnen',
    activeTab: 'Aktiv',
    pastTab: 'Vergangen',
    emptyPast: 'Keine vergangenen Kampagnen in deiner Region.',
    pastLead: 'Abgelaufene Kampagnen können hier eingesehen werden.',
    ended: 'Beendet',
    endedNote: 'Diese Kampagne ist beendet. Neue Teilnahmen und Codes sind nicht mehr verfügbar.',
    more: 'Mehr anzeigen',
    loading: 'Wird geladen…',
    lead: 'Echte Vorteile lokaler Unternehmen für Mitglieder.',
    empty: 'Keine aktiven Kampagnen in deiner Umgebung.',
    emptyLead: 'Angebote von Betrieben in deiner Nähe erscheinen hier.',
    join: 'Teilnehmen',
    joined: 'Teilgenommen',
    details: 'Ansehen',
    codesAction: 'Meine Codes',
    endsToday: 'Endet heute',
    daysLeft: 'Noch {n} Tage',
    untilDate: 'Bis {date}',
    code: 'Dein Code',
    terms: 'Bedingungen',
    benefit: 'Vorteil',
    dates: 'Zeitraum',
    unused: 'Nicht verwendet',
    used: 'Verwendet',
    expired: 'Abgelaufen',
    filters: {
      all: 'Alle',
      nearby: 'In der Nähe',
      newest: 'Neu',
      ending: 'Endet bald',
      district: 'Mein Bezirk',
    },
    categories: {
      food: 'Essen',
      beverage: 'Getränke',
      retail: 'Einzelhandel',
      services: 'Dienste',
      events: 'Events',
      other: 'Sonstiges',
    },
    manage: 'Kampagnen',
    create: 'Kampagne erstellen',
    redeem: 'Code einlösen',
    redeemLead: 'Kunden-Code eingeben. Zuerst prüfen, dann bewusst einlösen.',
    lookup: 'Prüfen',
    markUsed: 'Code einlösen',
    validCode: 'Gültiger Code',
    usable: 'Verfügbar',
    codeNotFound: 'Dieser Code wurde nicht gefunden oder gehört nicht zu diesem Betrieb.',
    codeUsed: 'Dieser Code wurde bereits verwendet.',
    codeExpired: 'Dieser Code ist abgelaufen.',
    participants: 'Teilnehmer',
    redeemed: 'Eingelöst',
    submit: 'Zur Prüfung senden',
    pause: 'Pausieren',
    resume: 'Wieder aktivieren',
    archive: 'Archivieren',
    pending: 'Kampagnen in Prüfung',
    pendingLead: 'Prüfen Sie von Unternehmen erstellte Kampagnen, die auf Freigabe warten.',
    campaignsListed: 'Kampagnen gelistet',
    emptyPending: 'Keine Kampagnen warten auf Freigabe.',
    rejectReasonDefault: 'Von der Verwaltung nicht freigegeben.',
    rejectReasonPlaceholder: 'Erläutern Sie die erforderlichen Korrekturen.',
    reasonRequired:
      'Geben Sie einen Grund für die Ablehnung oder Korrektur mit mindestens 3 Zeichen ein.',
    loadError: 'Kampagnen konnten nicht geladen werden.',
    approve: 'Freigeben',
    reject: 'Ablehnen',
    requestChanges: 'Korrektur anfordern',
    reason: 'Begründung',
    error: 'Die Aktion konnte nicht abgeschlossen werden.',
    image: 'Kampagnenbild',
    imageHint: 'JPEG, PNG oder WEBP. Maximal 5 MB. Querformat eignet sich am besten.',
    imageDrop: 'Bild hierher ziehen oder Datei wählen',
    imageChange: 'Bild ändern',
    imageRemove: 'Entfernen',
    titleLabel: 'Kampagnentitel',
    benefitLabel: 'Kurzer Vorteil',
    descriptionLabel: 'Beschreibung',
    termsLabel: 'Nutzungsbedingungen',
    startsLabel: 'Startdatum',
    endsLabel: 'Enddatum',
    provinceLabel: 'Provinz',
    districtLabel: 'Bezirk',
    districtAll: 'Gesamte Provinz',
    categoryLabel: 'Kategorie',
    sectionBasics: 'Kampagnendetails',
    sectionImage: 'Kampagnenbild',
    sectionSchedule: 'Zeitraum und Ort',
    sectionTerms: 'Bedingungen',
    createLead: 'Formuliere ein klares, visuelles Angebot für Mitglieder.',
    codeNote:
      'Jedes teilnehmende Mitglied erhält einen einmaligen Code. Das Personal löst ihn vor Ort ein.',
    howTitle: 'So funktioniert’s',
    how1: 'An der Kampagne teilnehmen und den Code erhalten.',
    how2: 'Den Code im Betrieb vorzeigen.',
    how3: 'Das Personal prüft den Code und wendet den Vorteil an.',
    visitBusiness: 'Zum Betrieb',
    getCode: 'Code holen',
    viewDetail: 'Details ansehen',
    edit: 'Bearbeiten',
    cancelEdit: 'Abbrechen',
    saveDraft: 'Entwurf speichern',
    saveReview: 'Änderungen zur Prüfung einreichen',
    editReview:
      'Änderungen benötigen eine erneute Freigabe. Neue Teilnahmen sind während der Prüfung geschlossen; bestehende Teilnehmer behalten Vorteil, Bedingungen und Ablaufdatum.',
    savedReview:
      'Kampagne zur Prüfung eingereicht. Neue Teilnahmen sind bis zur Freigabe geschlossen.',
    savedDraft: 'Kampagnenentwurf gespeichert.',
    partialSave:
      'Kampagnendaten gespeichert, aber Upload oder Einreichung fehlgeschlagen. Bitte in diesem Formular erneut versuchen.',
    changed: 'Die Kampagne wurde geändert. Laden Sie die aktuellen Angaben und prüfen Sie erneut.',
    live: 'Aktiv',
    idle: 'Inaktiv',
    offer: 'Vorteil',
    location: 'Ort',
    period: 'Gültig',
    yourCode: 'Dein Kampagnencode',
    showAtStore: 'Zeige diesen Code im Betrieb vor.',
    imageTooLarge: 'Das Bild überschreitet die 5-MB-Grenze.',
    imageInvalid: 'Nur JPEG, PNG oder WEBP werden akzeptiert.',
    myCodes: 'Meine Codes',
    myCodesLead: 'Zeige diese Codes im Geschäft vor.',
    codesActive: 'Aktiv',
    codesUsed: 'Verwendet',
    codesExpired: 'Abgelaufen',
    codesEmpty: 'Keine Codes in diesem Tab.',
    until: 'Gültig bis',
  },
} as const;

function orgInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0)
    .slice(0, 2);
  if (parts.length === 0) return '?';
  return parts
    .map((part) => part.charAt(0))
    .join('')
    .toLocaleUpperCase('tr-TR');
}

function remainingLabel(endsAt: string, t: (typeof copy)[Locale]): string {
  const days = Math.ceil((new Date(endsAt).getTime() - Date.now()) / 86_400_000);
  if (days <= 0) return t.endsToday;
  return t.daysLeft.replace('{n}', String(days));
}

const CAMPAIGN_IMAGE_ACCEPT = 'image/jpeg,image/png,.jpg,.jpeg,.png';
const CAMPAIGN_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

type CampaignCopy = (typeof copy)[Locale];

function isCampaignImageFile(file: File | null | undefined): file is File {
  if (!file || file.size === 0) return false;
  return ['image/jpeg', 'image/png'].includes(file.type);
}

function toLocalInput(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function campaignPlace(campaign: PromoCampaign): string {
  return campaign.district?.name
    ? `${campaign.district.name}, ${campaign.province.name}`
    : campaign.province.name;
}

function isCampaignLive(status: PromoCampaign['status']): boolean {
  return status === 'active';
}

function CampaignImagePicker({
  locale,
  t,
  file,
  remoteUrl,
  onFile,
}: {
  locale: Locale;
  t: CampaignCopy;
  file: File | null;
  remoteUrl?: string | null;
  onFile: (file: File | null) => void;
}) {
  const [dragOver, setDragOver] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const preview = file ? URL.createObjectURL(file) : (remoteUrl ?? null);
  useEffect(() => {
    if (!file || !preview) return undefined;
    return () => URL.revokeObjectURL(preview);
  }, [file, preview]);

  function pick(next: File | undefined) {
    if (!next) return;
    if (!isCampaignImageFile(next)) {
      setLocalError(t.imageInvalid);
      return;
    }
    if (next.size > CAMPAIGN_IMAGE_MAX_BYTES) {
      setLocalError(t.imageTooLarge);
      return;
    }
    setLocalError(null);
    onFile(next);
  }

  return (
    <div className="campaign-upload">
      <UploadGuidance kind="campaign" locale={locale} />
      <div
        className={`campaign-upload__drop${dragOver ? ' is-over' : ''}${preview ? ' has-preview' : ''}`}
        onDragOver={(event: DragEvent) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event: DragEvent) => {
          event.preventDefault();
          setDragOver(false);
          pick(event.dataTransfer.files[0]);
        }}
      >
        {preview ? (
          <div className="campaign-upload__preview">
            <img src={preview} alt="" />
          </div>
        ) : (
          <div className="campaign-upload__empty">
            <IconImage size={28} />
            <p>{t.imageDrop}</p>
          </div>
        )}
        <div className="campaign-upload__actions">
          <label className="ss-button ss-button--secondary ss-button--sm">
            {preview ? t.imageChange : t.image}
            <input
              type="file"
              accept={CAMPAIGN_IMAGE_ACCEPT}
              hidden
              onChange={(event) => {
                pick(event.target.files?.[0]);
                event.currentTarget.value = '';
              }}
            />
          </label>
          {file ? (
            <button
              type="button"
              className="ss-button ss-button--ghost ss-button--sm"
              onClick={() => {
                setLocalError(null);
                onFile(null);
              }}
            >
              {t.imageRemove}
            </button>
          ) : null}
        </div>
      </div>
      {localError ? <InlineAlert>{localError}</InlineAlert> : null}
    </div>
  );
}

function CampaignListSkeleton() {
  return (
    <div className="campaign-list campaign-list--skeleton" aria-hidden="true">
      {Array.from({ length: 4 }, (_, index) => (
        <article key={index} className="campaign-card">
          <div className="campaign-card__visual campaign-card__media--other">
            <div className="campaign-card__media" />
          </div>
          <div className="campaign-card__body">
            <RowSkeleton count={3} />
          </div>
        </article>
      ))}
    </div>
  );
}

export function CampaignCard({
  campaign,
  locale,
  cta,
}: {
  campaign: PromoCampaign;
  locale: Locale;
  cta?: string;
}) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const href = campaignPath(locale, campaign.publicId);
  const joined = campaign.viewerJoined;
  const live = isCampaignLive(campaign.status);
  const past = campaign.status === 'expired';
  return (
    <article className={`campaign-card${joined ? ' is-joined' : ''}${live ? ' is-live' : ''}`}>
      <div className={`campaign-card__visual campaign-card__media--${campaign.category}`}>
        <Link className="campaign-card__media" href={href} aria-label={campaign.title}>
          {campaign.imageUrl ? (
            <img src={campaign.imageUrl} alt="" />
          ) : (
            <span className="campaign-card__fallback">{campaign.benefitText}</span>
          )}
        </Link>
      </div>
      <div className="campaign-card__body">
        <div className="campaign-card__labels">
          <span className="campaign-card__kicker">{t.categories[campaign.category]}</span>
          <span className={`campaign-card__live${live ? ' is-on' : ''}`}>
            {past ? t.ended : live ? t.live : t.idle}
          </span>
        </div>
        <Link
          className="campaign-card__brand"
          href={organizationPath(locale, campaign.organizationSlug)}
        >
          {campaign.organizationLogoUrl ? (
            <img src={campaign.organizationLogoUrl} alt="" />
          ) : (
            <span className="campaign-card__initials" aria-hidden="true">
              {orgInitials(campaign.organizationName)}
            </span>
          )}
          <span>{campaign.organizationName}</span>
        </Link>
        <Link href={href}>
          <h3 className="campaign-card__title">{campaign.title}</h3>
        </Link>
        <p className="campaign-card__highlight">{campaign.benefitText}</p>
        <p className="campaign-card__meta">
          <span>
            <IconClock size={14} /> {formatDate(campaign.startsAt, locale)} –{' '}
            {formatDate(campaign.endsAt, locale)}
          </span>
          <span>
            <IconMapPin size={14} /> {campaignPlace(campaign)}
          </span>
          <span>{past ? t.ended : remainingLabel(campaign.endsAt, t)}</span>
        </p>
        <div className="campaign-card__foot">
          <Link
            className={`ss-button ${joined ? 'ss-button--secondary' : 'ss-button--primary'}`}
            href={href}
          >
            {joined || past ? t.viewDetail : (cta ?? t.getCode)}
          </Link>
          {!past ? (
            <BookmarkButton
              entityType="campaign"
              publicId={campaign.publicId}
              messages={messages}
              compact
            />
          ) : null}
        </div>
      </div>
    </article>
  );
}

export function CampaignsPage({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const [period, setPeriod] = useState<'active' | 'past'>('active');
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const requestRef = useRef(0);
  const [campaigns, setCampaigns] = useState<PromoCampaign[] | null>(null);
  const [filter, setFilter] = useState<'all' | 'nearby' | 'new' | 'ending_soon'>('all');
  const [category, setCategory] = useState<PromoCampaignCategory | ''>('');
  const [districtOnly, setDistrictOnly] = useState(false);
  const [districtId, setDistrictId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('period') === 'past') setPeriod('past');
    void fetchClientSession().then((session) => {
      if (session.authenticated) setDistrictId(session.user.location?.districtId ?? null);
    });
  }, []);

  const load = useCallback(
    async (cursor?: string) => {
      const request = ++requestRef.current;
      setError(null);
      setLoadingMore(Boolean(cursor));
      if (!cursor) {
        setCampaigns(null);
        setNextCursor(null);
      }
      try {
        const result = await fetchCampaigns({
          limit: 30,
          period,
          ...(cursor ? { cursor } : {}),
          ...(filter === 'all' ? {} : { filter }),
          ...(category ? { category } : {}),
          ...(districtOnly && districtId ? { districtId } : {}),
        });
        if (request !== requestRef.current) return;
        setCampaigns((current) =>
          cursor ? [...(current ?? []), ...result.campaigns] : result.campaigns,
        );
        setNextCursor(result.nextCursor);
      } catch {
        if (request !== requestRef.current) return;
        setError(t.error);
        if (!cursor) setCampaigns([]);
      } finally {
        if (request === requestRef.current) setLoadingMore(false);
      }
    },
    [category, districtId, districtOnly, filter, period, t.error],
  );

  useEffect(() => {
    void load();
    return () => {
      requestRef.current += 1;
    };
  }, [load]);

  return (
    <div className="ss-page campaigns-page">
      <header className="campaigns-head">
        <div className="campaigns-head__text">
          <h1 className="campaigns-head__title">{t.title}</h1>
          <p className="campaigns-head__lead">{t.lead}</p>
        </div>
        <Link className="campaigns-head__codes" href={authPath(locale, 'campaignCodes')}>
          <IconTicket size={17} />
          {t.codesAction}
        </Link>
      </header>
      <TabStrip
        label={t.title}
        items={(['active', 'past'] as const).map((value) => ({
          id: value,
          label: value === 'past' ? t.pastTab : t.activeTab,
          active: period === value,
          onSelect: () => {
            setPeriod(value);
            setFilter('all');
            const url = new URL(window.location.href);
            if (value === 'past') url.searchParams.set('period', value);
            else url.searchParams.delete('period');
            window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`);
          },
        }))}
      />
      <div className="campaigns-filters">
        <div className="ss-chips" role="toolbar" aria-label={t.filters.all}>
          {(
            [
              ['all', t.filters.all],
              ['nearby', t.filters.nearby],
              ['new', t.filters.newest],
              ['ending_soon', t.filters.ending],
            ] as const
          )
            .filter(([value]) => period === 'active' || value === 'all' || value === 'nearby')
            .map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={filter === value ? 'ss-chip is-active' : 'ss-chip'}
                onClick={() => setFilter(value)}
              >
                {label}
              </button>
            ))}
          <button
            type="button"
            className={districtOnly ? 'ss-chip is-active' : 'ss-chip'}
            onClick={() => setDistrictOnly((current) => !current)}
            disabled={!districtId}
          >
            {t.filters.district}
          </button>
        </div>
        <div className="ss-chips" role="toolbar" aria-label={t.categories.other}>
          {(['food', 'beverage', 'retail', 'services', 'events', 'other'] as const).map((value) => (
            <button
              key={value}
              type="button"
              className={category === value ? 'ss-chip is-active' : 'ss-chip'}
              onClick={() => setCategory((current) => (current === value ? '' : value))}
            >
              {t.categories[value]}
            </button>
          ))}
        </div>
      </div>
      {error ? (
        <InlineAlert>
          {error}
          <RetryButton label={getMessages(locale).shell.retry} onClick={() => void load()} />
        </InlineAlert>
      ) : null}
      {campaigns === null ? (
        <CampaignListSkeleton />
      ) : campaigns.length === 0 ? (
        error ? null : (
          <EmptyBlock
            title={period === 'past' ? t.emptyPast : t.empty}
            description={period === 'past' ? t.pastLead : t.emptyLead}
          />
        )
      ) : (
        <div className="campaign-list">
          {campaigns.map((campaign) => (
            <CampaignCard key={campaign.publicId} campaign={campaign} locale={locale} />
          ))}
        </div>
      )}
      {nextCursor ? (
        <button
          type="button"
          className="ss-button ss-button--secondary"
          disabled={loadingMore}
          onClick={() => void load(nextCursor)}
        >
          {loadingMore ? t.loading : t.more}
        </button>
      ) : null}
    </div>
  );
}

export function CampaignDetailPage({ locale, publicId }: { locale: Locale; publicId: string }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [campaign, setCampaign] = useState<PromoCampaign | null>(null);
  const [participation, setParticipation] = useState<PromoParticipation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void fetchCampaign(publicId)
      .then(setCampaign)
      .catch(() => setError(t.error));
    void fetchMyParticipations()
      .then((items) =>
        setParticipation(items.find((item) => item.campaignPublicId === publicId) ?? null),
      )
      .catch(() => undefined);
  }, [publicId, t.error]);

  async function join() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      setParticipation(await joinCampaign(publicId));
      const next = await fetchCampaign(publicId);
      setCampaign(next);
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  const [copied, setCopied] = useState(false);

  if (!campaign) {
    if (error)
      return (
        <ErrorBlock
          title={error}
          actions={
            <RetryButton
              label={messages.shell.retry}
              onClick={() => {
                setError(null);
                void fetchCampaign(publicId)
                  .then(setCampaign)
                  .catch(() => setError(t.error));
              }}
            />
          }
        />
      );
    return (
      <div className="ss-page">
        <CampaignListSkeleton />
      </div>
    );
  }

  const orgHref = organizationPath(locale, campaign.organizationSlug);

  function copyCode(code: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <div className="ss-page campaign-detail-page">
      <article className="campaign-detail">
        <Link
          className="ss-head__back"
          href={`${authPath(locale, 'campaigns')}${campaign.status === 'expired' ? '?period=past' : ''}`}
        >
          {t.title}
        </Link>

        <div className="campaign-detail__showcase">
          {campaign.imageUrl ? (
            <div className="campaign-detail__hero">
              <img src={campaign.imageUrl} alt={campaign.title} />
            </div>
          ) : null}

          <div className="campaign-detail__summary">
            <header className="campaign-detail__intro">
              <div className="campaign-detail__intro-row">
                <Link className="campaign-detail__org" href={orgHref}>
                  {campaign.organizationLogoUrl ? (
                    <img src={campaign.organizationLogoUrl} alt="" />
                  ) : (
                    <span className="campaign-card__initials" aria-hidden="true">
                      {orgInitials(campaign.organizationName)}
                    </span>
                  )}
                  <span>{campaign.organizationName}</span>
                </Link>
                <StatusBadge status={campaign.status} messages={messages} />
              </div>
              <span className="campaign-detail__kicker">{t.categories[campaign.category]}</span>
              <h1 className="campaign-detail__title">{campaign.title}</h1>
              <div className="campaign-detail__offer-badge">
                <IconTicket size={22} />
                {campaign.benefitText}
              </div>
              <div className="campaign-detail__facts">
                <span>
                  <IconClock size={16} /> {formatDate(campaign.startsAt, locale)} –{' '}
                  {formatDate(campaign.endsAt, locale)}
                </span>
                <span>
                  <IconMapPin size={16} /> {campaignPlace(campaign)}
                </span>
              </div>
            </header>
            <div className="campaign-detail__cta">
              {participation ? (
                <>
                  <Link className="ss-button ss-button--primary" href={orgHref}>
                    <IconBuilding size={16} />
                    {t.visitBusiness}
                  </Link>
                  <Link
                    className="ss-button ss-button--secondary"
                    href={authPath(locale, 'campaignCodes')}
                  >
                    {t.myCodes}
                  </Link>
                </>
              ) : campaign.status === 'expired' ? (
                <Link className="ss-button ss-button--secondary" href={orgHref}>
                  {t.visitBusiness}
                </Link>
              ) : (
                <>
                  <button
                    type="button"
                    className="ss-button ss-button--primary"
                    disabled={busy || campaign.status !== 'active'}
                    onClick={() => void join()}
                  >
                    {t.getCode}
                  </button>
                  <Link className="ss-button ss-button--secondary" href={orgHref}>
                    {t.visitBusiness}
                  </Link>
                </>
              )}
            </div>

            {error ? <InlineAlert>{error}</InlineAlert> : null}

            {campaign.status === 'expired' ? <p className="ss-form__note">{t.endedNote}</p> : null}

            {participation ? (
              <section className="campaign-code-panel" aria-label={t.yourCode}>
                <p className="campaign-code-panel__label">{t.yourCode}</p>
                <div className="campaign-code-panel__code-box">
                  <span className="campaign-code-panel__code">{participation.code}</span>
                  <button
                    type="button"
                    className="ss-button ss-button--secondary ss-button--sm"
                    onClick={() => copyCode(participation.code)}
                  >
                    {copied ? 'Kopyalandı ✓' : 'Kopyala'}
                  </button>
                </div>
                <p className="campaign-code-panel__hint">{t.showAtStore}</p>
                <div className="campaign-code-panel__meta">
                  <StatusTag
                    tone={
                      participation.status === 'redeemed'
                        ? 'success'
                        : participation.status === 'expired'
                          ? 'neutral'
                          : 'brand'
                    }
                  >
                    {participation.status === 'redeemed'
                      ? t.used
                      : participation.status === 'expired'
                        ? t.expired
                        : t.unused}
                  </StatusTag>
                  {participation.redeemedAt ? (
                    <span>
                      {participation.organizationName} ·{' '}
                      {new Date(participation.redeemedAt).toLocaleString(locale)}
                    </span>
                  ) : null}
                  <Link
                    className="ss-button ss-button--link"
                    href={authPath(locale, 'campaignCodes')}
                  >
                    {t.myCodes}
                  </Link>
                </div>
              </section>
            ) : null}
          </div>
        </div>
        {campaign.description ? (
          <section className="campaign-detail__section">
            <h2>{t.descriptionLabel}</h2>
            <p className="campaign-detail__prose">{campaign.description}</p>
          </section>
        ) : null}

        <section className="campaign-detail__section">
          <h2>{t.termsLabel}</h2>
          <p className="campaign-detail__prose">{campaign.termsText}</p>
        </section>

        <section className="campaign-detail__section">
          <h2>{t.howTitle}</h2>
          <ol className="campaign-detail__steps">
            <li>
              <span>1</span>
              <div>{t.how1}</div>
            </li>
            <li>
              <span>2</span>
              <div>{t.how2}</div>
            </li>
            <li>
              <span>3</span>
              <div>{t.how3}</div>
            </li>
          </ol>
        </section>
      </article>
    </div>
  );
}

export function OrganizationCampaignsPage({
  locale,
  publicId,
  embedded = false,
  profilePublicId,
}: {
  locale: Locale;
  publicId: string;
  embedded?: boolean;
  profilePublicId?: string;
}) {
  const [liveOnly, setLiveOnly] = useState(false);
  const Heading = embedded ? 'h2' : 'h1';
  const t = copy[locale];
  const messages = getMessages(locale);
  const links = usePanelLinks(locale);
  const formRef = useRef<HTMLFormElement>(null);
  const savedCampaign = useRef<PromoCampaign | null>(null);
  const [campaigns, setCampaigns] = useState<PromoCampaign[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [canManage, setCanManage] = useState(false);
  const [place, setPlace] = useState<{
    provinceId: string;
    provinceName: string;
    districtId: string;
    districtName: string;
  } | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [editing, setEditing] = useState<PromoCampaign | null>(null);

  const load = useCallback(async () => {
    try {
      const manage = await fetchManage(publicId);
      const profile = profilePublicId
        ? (manage.profiles.find((item) => item.publicId === profilePublicId) ?? null)
        : (manage.profiles.find((item) => item.viewerRole) ?? manage.profiles[0] ?? null);
      const role = profile?.viewerRole ?? null;
      setCanManage(role === 'owner' || role === 'admin');
      setProfileId(profile?.publicId ?? null);
      if (profile) {
        setPlace({
          provinceId: profile.province.id,
          provinceName: profile.province.name,
          districtId: profile.district.id,
          districtName: profile.district.name,
        });
      }
      const liveOnly = new URLSearchParams(window.location.search).get('active') === '1';
      setLiveOnly(liveOnly);
      const managed = await fetchManagedCampaigns(publicId, profilePublicId, liveOnly);
      setCampaigns(
        profilePublicId
          ? managed.filter((campaign) => campaign.organizationProfilePublicId === profilePublicId)
          : managed,
      );
    } catch {
      setError(t.error);
      setCampaigns([]);
    }
  }, [publicId, profilePublicId, t.error]);

  useEffect(() => {
    void load();
  }, [load]);

  function resetForm() {
    savedCampaign.current = null;
    setEditing(null);
    setImageFile(null);
    formRef.current?.reset();
  }

  function startEdit(campaign: PromoCampaign) {
    savedCampaign.current = campaign;
    setEditing(campaign);
    setImageFile(null);
    setError(null);
    setNotice(null);
  }

  useEffect(() => {
    if (editing) formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [editing]);

  function imageErrorMessage(code: string): string {
    if (code === 'CAMPAIGN_CHANGED') return t.changed;
    if (code === 'PAYLOAD_TOO_LARGE' || code === 'CAMPAIGN_IMAGE_TOO_LARGE') return t.imageTooLarge;
    if (
      code === 'CAMPAIGN_IMAGE_MIME_MISMATCH' ||
      code === 'CAMPAIGN_IMAGE_INVALID' ||
      code === 'MEDIA_UNSUPPORTED_TYPE' ||
      code === 'MEDIA_INVALID_SIGNATURE'
    ) {
      return t.imageInvalid;
    }
    return t.error;
  }

  async function onSave(event: FormEvent<HTMLFormElement>, submitAfter: boolean) {
    event.preventDefault();
    if (!profileId || !place || busy) return;
    const form = new FormData(event.currentTarget);
    const districtChoice = String(form.get('districtMode') ?? 'district');
    setBusy(true);
    setError(null);
    setNotice(null);
    let persisted = false;
    try {
      const payload = {
        title: String(form.get('title') ?? ''),
        description: String(form.get('description') ?? ''),
        benefitText: String(form.get('benefitText') ?? ''),
        termsText: String(form.get('termsText') ?? ''),
        category: String(form.get('category') ?? 'other') as PromoCampaignCategory,
        districtId: districtChoice === 'district' ? place.districtId : null,
        startsAt: new Date(String(form.get('startsAt'))).toISOString(),
        endsAt: new Date(String(form.get('endsAt'))).toISOString(),
      };
      let saved = savedCampaign.current
        ? await updateCampaign(savedCampaign.current.publicId, payload)
        : await createCampaign({
            ...payload,
            organizationProfilePublicId: profileId,
            provinceId: place.provinceId,
          });
      savedCampaign.current = saved;
      persisted = true;
      if (imageFile) {
        saved = await uploadCampaignImage(saved.publicId, imageFile);
        savedCampaign.current = saved;
      }
      if (submitAfter && ['draft', 'rejected', 'changes_requested'].includes(saved.status)) {
        saved = await submitCampaign(saved.publicId);
        savedCampaign.current = saved;
      }
      resetForm();
      await load();
      setNotice(saved.status === 'pending_approval' ? t.savedReview : t.savedDraft);
    } catch (caught) {
      setError(
        persisted
          ? t.partialSave
          : imageErrorMessage(caught instanceof Error ? caught.message : t.error),
      );
    } finally {
      setBusy(false);
    }
  }

  const canEdit = (campaign: PromoCampaign) =>
    [
      'draft',
      'rejected',
      'changes_requested',
      'active',
      'approved',
      'paused',
      'pending_approval',
    ].includes(campaign.status);

  return (
    <div
      className={`${embedded ? 'biz-embedded-editor' : 'ss-page'} campaign-manage`}
      aria-busy={busy}
    >
      <header className="ss-head">
        <div className="ss-head__text">
          {!embedded ? (
            <Link className="ss-head__back" href={links.home}>
              {messages.shell.myOrganizations}
            </Link>
          ) : null}
          <Heading className="ss-head__title">
            {liveOnly
              ? locale === 'tr'
                ? 'Aktif kampanyalar'
                : locale === 'de'
                  ? 'Aktive Kampagnen'
                  : 'Active campaigns'
              : t.manage}
          </Heading>
          {liveOnly ? (
            <a href={window.location.pathname}>
              {locale === 'tr'
                ? 'Tüm kampanyalar'
                : locale === 'de'
                  ? 'Alle Kampagnen'
                  : 'All campaigns'}
            </a>
          ) : null}
          <p className="ss-head__lead">{t.createLead}</p>
        </div>
        <Link
          className="ss-button ss-button--secondary ss-button--sm"
          href={links.campaignRedeem(publicId)}
        >
          {t.redeem}
        </Link>
      </header>
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}
      {canManage ? (
        <Panel>
          <PanelHead title={editing ? t.edit : t.create} />
          <PanelBody>
            <form
              key={editing?.publicId ?? 'create'}
              ref={formRef}
              className="ss-form ss-form--wide ss-form--wizard campaign-form"
              onSubmit={(event) =>
                void onSave(
                  event,
                  !editing || ['rejected', 'changes_requested'].includes(editing.status),
                )
              }
            >
              {editing?.rejectionReason ? (
                <InlineAlert>{editing.rejectionReason}</InlineAlert>
              ) : null}
              {editing && editing.status !== 'draft' ? (
                <InlineAlert tone="info">{t.editReview}</InlineAlert>
              ) : null}
              <fieldset className="ss-fieldset" disabled={busy}>
                <legend>{t.sectionBasics}</legend>
                <div className="ss-form__grid ss-form__grid--2">
                  <label className="ss-label">
                    {t.titleLabel}
                    <input
                      name="title"
                      required
                      minLength={3}
                      maxLength={CAMPAIGN_TITLE_MAX_LENGTH}
                      defaultValue={editing?.title}
                    />
                  </label>
                  <label className="ss-label">
                    {t.benefitLabel}
                    <input
                      name="benefitText"
                      required
                      minLength={3}
                      maxLength={CAMPAIGN_BENEFIT_MAX_LENGTH}
                      defaultValue={editing?.benefitText}
                    />
                  </label>
                </div>
                <label className="ss-label">
                  {t.descriptionLabel}
                  <textarea
                    name="description"
                    required
                    minLength={3}
                    maxLength={CAMPAIGN_DESCRIPTION_MAX_LENGTH}
                    rows={4}
                    defaultValue={editing?.description}
                  />
                </label>
                <label className="ss-label">
                  {t.categoryLabel}
                  <select name="category" defaultValue={editing?.category ?? 'other'}>
                    {Object.entries(t.categories).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </fieldset>
              <fieldset className="ss-fieldset" disabled={busy}>
                <legend>{t.sectionImage}</legend>
                <CampaignImagePicker
                  locale={locale}
                  t={t}
                  file={imageFile}
                  remoteUrl={editing?.imageUrl ?? null}
                  onFile={setImageFile}
                />
              </fieldset>
              <fieldset className="ss-fieldset" disabled={busy}>
                <legend>{t.sectionSchedule}</legend>
                <div className="ss-form__grid ss-form__grid--2">
                  <label className="ss-label">
                    {t.startsLabel}
                    <input
                      name="startsAt"
                      type="datetime-local"
                      required
                      defaultValue={editing ? toLocalInput(editing.startsAt) : ''}
                    />
                  </label>
                  <label className="ss-label">
                    {t.endsLabel}
                    <input
                      name="endsAt"
                      type="datetime-local"
                      required
                      defaultValue={editing ? toLocalInput(editing.endsAt) : ''}
                    />
                  </label>
                  <label className="ss-label">
                    {t.provinceLabel}
                    <input value={place?.provinceName ?? ''} readOnly />
                  </label>
                  <label className="ss-label">
                    {t.districtLabel}
                    <select
                      name="districtMode"
                      defaultValue={editing && !editing.district ? 'province' : 'district'}
                      disabled={!place}
                    >
                      <option value="district">{place?.districtName ?? t.districtLabel}</option>
                      <option value="province">{t.districtAll}</option>
                    </select>
                  </label>
                </div>
              </fieldset>
              <fieldset className="ss-fieldset" disabled={busy}>
                <legend>{t.sectionTerms}</legend>
                <label className="ss-label">
                  {t.termsLabel}
                  <textarea
                    name="termsText"
                    required
                    minLength={3}
                    maxLength={CAMPAIGN_TERMS_MAX_LENGTH}
                    rows={4}
                    defaultValue={editing?.termsText}
                  />
                </label>
                <p className="ss-form__note">{t.codeNote}</p>
              </fieldset>
              <div className="ss-form__actions">
                <button
                  type="submit"
                  className="ss-button ss-button--primary"
                  disabled={busy || !profileId || !place}
                >
                  {editing?.status === 'draft' ? t.saveDraft : editing ? t.saveReview : t.submit}
                </button>
                {editing ? (
                  <button
                    type="button"
                    className="ss-button ss-button--ghost"
                    disabled={busy}
                    onClick={resetForm}
                  >
                    {t.cancelEdit}
                  </button>
                ) : null}
              </div>
            </form>
          </PanelBody>
        </Panel>
      ) : null}
      {campaigns === null ? (
        <RowSkeleton count={3} />
      ) : (
        <Panel>
          <ul className="ss-rows">
            {campaigns.map((campaign) => (
              <li key={campaign.publicId}>
                <div className="ss-row campaign-manage__row">
                  {campaign.imageUrl ? (
                    <div className="campaign-manage__thumb">
                      <img src={campaign.imageUrl} alt="" />
                    </div>
                  ) : (
                    <div
                      className={`campaign-manage__thumb campaign-card__media--${campaign.category}`}
                    />
                  )}
                  <div className="ss-row__main">
                    <span className="ss-row__title">{campaign.title}</span>
                    {campaign.rejectionReason ? (
                      <InlineAlert>{campaign.rejectionReason}</InlineAlert>
                    ) : null}
                    <span className="ss-row__meta">
                      {campaign.benefitText}
                      {campaign.participantCount != null
                        ? ` · ${t.participants}: ${campaign.participantCount} · ${t.redeemed}: ${campaign.redeemedCount ?? 0} · ${locale === 'tr' ? 'Süresi dolan' : locale === 'de' ? 'Abgelaufen' : 'Expired'} ${campaign.expiredCount ?? '—'}`
                        : ''}
                    </span>
                  </div>
                  <div className="ss-row__aside">
                    <StatusBadge status={campaign.status} messages={messages} />
                    {canManage && canEdit(campaign) ? (
                      <button
                        type="button"
                        className="ss-button ss-button--secondary ss-button--sm"
                        disabled={busy}
                        onClick={() => startEdit(campaign)}
                      >
                        <IconEdit size={14} />
                        {t.edit}
                      </button>
                    ) : null}
                    {canManage &&
                    ['draft', 'rejected', 'changes_requested'].includes(campaign.status) ? (
                      <button
                        type="button"
                        className="ss-button ss-button--primary ss-button--sm"
                        disabled={busy}
                        onClick={() => {
                          setBusy(true);
                          void submitCampaign(campaign.publicId)
                            .then(() => load())
                            .catch(() => setError(t.error))
                            .finally(() => setBusy(false));
                        }}
                      >
                        {t.submit}
                      </button>
                    ) : null}
                    {canManage && campaign.status === 'active' ? (
                      <button
                        type="button"
                        className="ss-button ss-button--secondary ss-button--sm"
                        disabled={busy}
                        onClick={() => {
                          setBusy(true);
                          void pauseCampaign(campaign.publicId)
                            .then(() => load())
                            .catch(() => setError(t.error))
                            .finally(() => setBusy(false));
                        }}
                      >
                        {t.pause}
                      </button>
                    ) : null}
                    {canManage && campaign.status === 'paused' ? (
                      <button
                        type="button"
                        className="ss-button ss-button--secondary ss-button--sm"
                        disabled={busy}
                        onClick={() => {
                          setBusy(true);
                          void resumeCampaign(campaign.publicId)
                            .then(() => load())
                            .catch(() => setError(t.error))
                            .finally(() => setBusy(false));
                        }}
                      >
                        {t.resume}
                      </button>
                    ) : null}
                    {canManage &&
                    campaign.status !== 'cancelled' &&
                    campaign.status !== 'expired' ? (
                      <button
                        type="button"
                        className="ss-button ss-button--ghost ss-button--sm"
                        disabled={busy}
                        onClick={() => {
                          setBusy(true);
                          void archiveCampaign(campaign.publicId)
                            .then(() => load())
                            .catch(() => setError(t.error))
                            .finally(() => setBusy(false));
                        }}
                      >
                        {t.archive}
                      </button>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

export function CampaignRedemptionPage({ locale, publicId }: { locale: Locale; publicId: string }) {
  const t = copy[locale];
  const links = usePanelLinks(locale);
  const [code, setCode] = useState('');
  const [result, setResult] = useState<Awaited<ReturnType<typeof lookupCampaignCode>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function lookup(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setResult(await lookupCampaignCode(code));
    } catch (caught) {
      const codeName = caught instanceof Error ? caught.message : 'CAMPAIGN_REQUEST_FAILED';
      setError(
        codeName === 'CAMPAIGN_CODE_NOT_FOUND'
          ? t.codeNotFound
          : codeName === 'CAMPAIGN_CODE_USED'
            ? t.codeUsed
            : codeName === 'CAMPAIGN_CODE_EXPIRED'
              ? t.codeExpired
              : t.error,
      );
      setResult(null);
    } finally {
      setBusy(false);
    }
  }

  async function redeem() {
    if (!result || busy) return;
    setBusy(true);
    setError(null);
    try {
      try {
        await redeemCampaignCode(code);
      } catch (error) {
        const latest = await lookupCampaignCode(code);
        setResult(latest);
        if (latest.participation.status !== 'redeemed') throw error;
        return;
      }
      setResult(null);
      setResult(await lookupCampaignCode(code));
    } catch (caught) {
      const codeName = caught instanceof Error ? caught.message : 'CAMPAIGN_REQUEST_FAILED';
      setError(
        codeName === 'CAMPAIGN_CODE_USED'
          ? t.codeUsed
          : codeName === 'CAMPAIGN_CODE_EXPIRED'
            ? t.codeExpired
            : t.error,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <Link className="ss-head__back" href={links.campaigns(publicId)}>
            {t.manage}
          </Link>
          <h1 className="ss-head__title">{t.redeem}</h1>
          <p className="ss-head__lead">{t.redeemLead}</p>
        </div>
      </header>
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      <Panel>
        <PanelBody>
          <form className="ss-form" onSubmit={(event) => void lookup(event)}>
            <label className="ss-label">
              {t.code}
              <input
                value={code}
                disabled={busy}
                onChange={(event) => {
                  setResult(null);
                  setCode(event.target.value.toUpperCase());
                }}
                placeholder="SPK-8F4K2Q"
                required
              />
            </label>
            <button type="submit" className="ss-button ss-button--secondary" disabled={busy}>
              {t.lookup}
            </button>
          </form>
          {result ? (
            <div className="campaign-code">
              <p>
                <strong>
                  {result.participation.status === 'redeemed'
                    ? t.used
                    : result.participation.status === 'issued'
                      ? locale === 'tr'
                        ? 'Geçerli · Henüz kullanılmadı'
                        : t.validCode
                      : t.expired}
                </strong>
              </p>
              <p>
                {t.manage}: {result.participation.campaignTitle} ·{' '}
                {result.participation.organizationName}{' '}
                {result.participation.redeemedAt
                  ? new Date(result.participation.redeemedAt).toLocaleString(locale)
                  : null}
              </p>
              {result.participation.benefitText ? (
                <p>
                  {t.benefit}: {result.participation.benefitText}
                </p>
              ) : null}
              <p>
                {result.userDisplayName} · {result.participation.code}
              </p>
              <p>
                {t.terms}: {result.participation.termsText}
              </p>
              <p>
                {t.endsLabel}: {formatDate(result.participation.expiresAt, locale)}
              </p>
              <StatusTag
                tone={
                  result.participation.status === 'redeemed'
                    ? 'success'
                    : result.participation.status === 'issued'
                      ? 'neutral'
                      : 'warning'
                }
              >
                {result.participation.status === 'issued'
                  ? t.usable
                  : result.participation.status === 'redeemed'
                    ? t.used
                    : t.expired}
              </StatusTag>
              {result.participation.status === 'issued' ? (
                <button
                  type="button"
                  className="ss-button ss-button--primary"
                  disabled={busy}
                  onClick={() => void redeem()}
                >
                  <IconCheck size={16} />
                  {t.markUsed}
                </button>
              ) : null}
            </div>
          ) : null}
        </PanelBody>
      </Panel>
    </div>
  );
}

export function AdminCampaignsPage({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [campaigns, setCampaigns] = useState<PromoCampaign[] | null>(null);
  // Gerekçe satır bazında tutulur; tek bir ortak alan tüm satırları etkilerdi.
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setCampaigns(await fetchPendingCampaigns());
    } catch {
      // Hata boş listeyle karıştırılmamalı; "kayıt yok" mesajı yanıltıcı olur.
      setError(t.loadError);
    }
  }, [t.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function decide(
    campaign: PromoCampaign,
    decision: 'approve' | 'reject' | 'request-changes',
  ) {
    if (busyId) return;
    const reason = reasons[campaign.publicId]?.trim() ?? '';
    if (decision !== 'approve' && reason.length < 3) {
      setError(t.reasonRequired);
      return;
    }
    setBusyId(campaign.publicId);
    setError(null);
    try {
      if (decision === 'approve') await approveCampaign(campaign.publicId, campaign.revision);
      else if (decision === 'request-changes')
        await requestCampaignChanges(campaign.publicId, reason, campaign.revision);
      else await rejectCampaign(campaign.publicId, reason, campaign.revision);
      setCampaigns((current) =>
        (current ?? []).filter((item) => item.publicId !== campaign.publicId),
      );
      setReasons((current) => {
        const next = { ...current };
        delete next[campaign.publicId];
        return next;
      });
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message === 'CAMPAIGN_CHANGED' ? t.changed : t.error,
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.pending}</h1>
          <p className="ss-head__lead">{t.pendingLead}</p>
        </div>
      </header>
      <Panel>
        <PanelHead
          title={t.pending}
          description={campaigns && !error ? `${campaigns.length} ${t.campaignsListed}` : undefined}
        />
        {error ? (
          <PanelBody>
            <ErrorBlock
              title={error}
              actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
            />
          </PanelBody>
        ) : campaigns === null ? (
          <RowSkeleton count={3} />
        ) : campaigns.length === 0 ? (
          <PanelBody>
            <EmptyBlock inline title={t.emptyPending} />
          </PanelBody>
        ) : (
          <ul className="ss-rows">
            {campaigns.map((campaign) => (
              <li key={campaign.publicId}>
                <div className="ss-row">
                  <div className="ss-row__main">
                    <span className="ss-row__title">{campaign.title}</span>
                    {campaign.rejectionReason ? (
                      <InlineAlert>{campaign.rejectionReason}</InlineAlert>
                    ) : null}
                    <span className="ss-row__meta">{campaign.organizationName}</span>
                    <details className="campaign-review">
                      <summary className="ss-button ss-button--secondary ss-button--sm">
                        {t.viewDetail}
                      </summary>
                      {campaign.imageUrl ? (
                        <img
                          className="campaign-review__image"
                          src={`${campaign.imageUrl}?v=${campaign.revision}`}
                          alt={t.image}
                        />
                      ) : null}
                      <dl className="campaign-review__details">
                        <div>
                          <dt>{t.descriptionLabel}</dt>
                          <dd>{campaign.description}</dd>
                        </div>
                        <div>
                          <dt>{t.benefitLabel}</dt>
                          <dd>{campaign.benefitText}</dd>
                        </div>
                        <div>
                          <dt>{t.termsLabel}</dt>
                          <dd>{campaign.termsText}</dd>
                        </div>
                        <div>
                          <dt>{t.categoryLabel}</dt>
                          <dd>{t.categories[campaign.category]}</dd>
                        </div>
                        <div>
                          <dt>{t.startsLabel}</dt>
                          <dd>{formatDateTime(campaign.startsAt, locale)}</dd>
                        </div>
                        <div>
                          <dt>{t.endsLabel}</dt>
                          <dd>{formatDateTime(campaign.endsAt, locale)}</dd>
                        </div>
                        <div>
                          <dt>
                            {t.provinceLabel} / {t.districtLabel}
                          </dt>
                          <dd>
                            {campaign.province.name} / {campaign.district?.name ?? t.districtAll}
                          </dd>
                        </div>
                        <div>
                          <dt>{t.participants}</dt>
                          <dd>
                            {campaign.participantCount ?? 0} · {t.redeemed}:{' '}
                            {campaign.redeemedCount ?? 0}
                          </dd>
                        </div>
                      </dl>
                    </details>
                    <label className="ss-label ss-row__meta">
                      {t.reason}
                      <textarea
                        className="ss-control"
                        value={reasons[campaign.publicId] ?? ''}
                        rows={2}
                        minLength={3}
                        maxLength={1000}
                        placeholder={t.rejectReasonPlaceholder}
                        disabled={busyId !== null}
                        onChange={(event) =>
                          setReasons((current) => ({
                            ...current,
                            [campaign.publicId]: event.target.value,
                          }))
                        }
                      />
                    </label>
                  </div>
                  <div className="ss-row__aside">
                    <StatusBadge status={campaign.status} messages={messages} />
                    <button
                      type="button"
                      className="ss-button ss-button--primary ss-button--sm"
                      disabled={busyId !== null}
                      onClick={() => void decide(campaign, 'approve')}
                    >
                      {t.approve}
                    </button>
                    <button
                      type="button"
                      className="ss-button ss-button--secondary ss-button--sm"
                      disabled={busyId !== null}
                      onClick={() => void decide(campaign, 'request-changes')}
                    >
                      {t.requestChanges}
                    </button>
                    <button
                      type="button"
                      className="ss-button ss-button--secondary ss-button--sm"
                      disabled={busyId !== null}
                      onClick={() => void decide(campaign, 'reject')}
                    >
                      {t.reject}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

export function CampaignCodesPage({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const [items, setItems] = useState<PromoParticipation[] | null>(null);
  const [tab, setTab] = useState<'active' | 'used' | 'expired'>('active');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true,
      seq = 0;
    function refresh() {
      const id = ++seq;
      void fetchMyParticipations()
        .then((items) => {
          if (live && id === seq) {
            setItems(items);
            setError(null);
          }
        })
        .catch(() => {
          if (live && id === seq) {
            setError(t.error);
            setItems((old) => old ?? []);
          }
        });
    }
    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    return () => {
      live = false;
      window.removeEventListener('online', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [t.error]);

  const filtered = (items ?? []).filter((item) => {
    if (tab === 'used') return item.status === 'redeemed';
    if (tab === 'expired') return item.status === 'expired';
    return item.status === 'issued';
  });

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.myCodes}</h1>
          <p className="ss-head__lead">{t.myCodesLead}</p>
        </div>
      </header>
      <TabNav
        label={t.myCodes}
        items={[
          { href: authPath(locale, 'campaigns'), label: t.title, active: false },
          { href: authPath(locale, 'campaignCodes'), label: t.myCodes, active: true },
        ]}
      />
      <div className="ss-chips">
        {(
          [
            ['active', t.codesActive],
            ['used', t.codesUsed],
            ['expired', t.codesExpired],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={tab === value ? 'ss-chip is-active' : 'ss-chip'}
            onClick={() => setTab(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {items === null ? (
        <Panel>
          <RowSkeleton count={3} />
        </Panel>
      ) : filtered.length === 0 ? (
        <EmptyBlock title={t.codesEmpty} />
      ) : (
        <div className="ss-stack">
          {filtered.map((item) => (
            <article key={item.publicId} className="campaign-code-card">
              <p className="announcement-card__kicker">{item.organizationName}</p>
              <h2 className="announcement-card__title">{item.campaignTitle}</h2>
              <p className="campaign-code-card__code">{item.code}</p>
              <p className="announcement-card__body">{item.benefitText}</p>
              <p className="ss-head__lead" style={{ margin: 0 }}>
                {t.until}: {formatDate(item.expiresAt, locale)}
              </p>
              <StatusTag
                tone={
                  item.status === 'redeemed'
                    ? 'success'
                    : item.status === 'expired'
                      ? 'neutral'
                      : 'brand'
                }
              >
                {item.status === 'redeemed'
                  ? t.used
                  : item.status === 'expired'
                    ? t.expired
                    : t.unused}
              </StatusTag>
              {item.redeemedAt ? (
                <time>{new Date(item.redeemedAt).toLocaleString(locale)}</time>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
