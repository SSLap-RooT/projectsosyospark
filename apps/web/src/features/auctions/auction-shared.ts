import type { AuctionRequiredFacilities } from '@sosyospark/contracts/auctions';
import type { Locale } from '../locale';
import type { BusinessFacilityBooleanKey } from '../organizations/business-facilities';
import { businessFacilitiesCopy } from '../organizations/business-facilities';

export const text = {
  tr: {
    title: 'İhaleler',
    lead: 'Kapalı teklifli etkinlik ihaleleri. Rakip teklifler ve teklif sayısı işletmelere gösterilmez.',
    mine: 'Tekliflerim',
    admin: 'İhale yönetimi',
    empty: 'Uygun açık ihale bulunamadı.',
    emptyFiltered: 'Bu durumda ihale yok. Filtreyi temizleyip tüm ihaleleri görebilirsiniz.',
    filterStatus: 'Durum',
    allStatuses: 'Tüm durumlar',
    unknownStatus: 'Bilinmeyen durum',
    clearFilter: 'Filtreyi temizle',
    loadMore: 'Daha fazla göster',
    loading: 'Yükleniyor',
    emptyMine: 'Henüz teklif vermedin.',
    auctionsListed: 'ihale listelendi',
    detail: 'İhale detayı',
    capacity: 'Minimum kapasite',
    amenities: 'Zorunlu imkânlar',
    bid: 'Teklif ver',
    update: 'Teklifi güncelle',
    withdraw: 'Teklifi geri çek',
    amount: 'Teklif tutarı (TL)',
    participantBenefit: 'Katılımcıya sunulan avantaj',
    facilityCommitments: 'Tesis taahhütleri (her satıra bir tane)',
    myBid: 'Teklifim',
    status: 'Durum',
    eligibility: 'Uygunluk',
    eligible: 'Bu ihaleye teklif verebilirsin.',
    notEligible: 'Bu ihaleye teklif veremezsin.',
    revisions: 'Revizyon',
    create: 'İhale oluştur',
    event: 'Etkinlik',
    scope: 'Kapsam',
    province: 'İl',
    district: 'İlçe',
    opensAt: 'Teklif başlangıç tarihi ve saati',
    closesAt: 'Teklif bitiş tarihi ve saati',
    amenitySlugs: 'Zorunlu imkânlar (virgülle ayır)',
    save: 'Kaydet',
    open: 'İhaleyi aç',
    close: 'İhaleyi kapat',
    confirm: 'Manuel EFT teyidi',
    markDefault: 'Ödeme temerrüdü işle',
    bids: 'Teklifler',
    bidCount: 'Teklif sayısı',
    select: 'Kazanan seç',
    reason: 'Gerekçe',
    reasonRequired: 'Kazanan seçmek için gerekçe gir.',
    sealed: 'Kapalı teklif',
    hidden: 'İhale açıkken tutarlar ve işletme bilgisi gizlidir.',
    hiddenBid: 'Gizli',
    participationCredits: 'Katılım Hakkı',
    payment: 'Ödeme',
    paymentDue: 'Ödeme son tarihi',
    winner: 'Kazanan',
    penalty: 'Aktif ihale cezası bulunuyor.',
    missing: 'Eksik imkânlar',
    maxCapacity: 'İşletme kapasiten',
    sealedNote: 'Teklifin kapalıdır; diğer işletmeler tutarını göremez.',
    error: 'İşlem tamamlanamadı.',
    businessOnly: 'İhaleler yalnız aktif işletme sahibi ve yöneticilerine açıktır.',
    aboutOrg: 'Organizasyon hakkında',
    orgDetails: 'Organizasyon detayları',
    requiredFacilities: 'Zorunlu imkanlar',
    codeBenefits: 'Etkinlik koduyla katılımcılara sunulacaklar',
    codeBenefitsNote:
      'Bu avantajlar, etkinlik sırasında geçerli SosyoSpark etkinlik kodunu gösteren katılımcılara sunulacaktır.',
    bidSection: 'Teklif',
    remainingClosed: 'Teklif süresi doldu',
    remainingPrefix: 'Teklif için kalan süre',
    eventDate: 'Etkinlik tarihi',
    startTime: 'Başlangıç saati',
    endTime: 'Bitiş saati',
    location: 'Konum',
    estimatedAttendees: 'Tahmini katılımcı',
    requiredCapacity: 'Gerekli kapasite',
    eventType: 'Etkinlik türü',
    peopleUnit: 'kişi',
    addBenefit: 'Avantaj / hizmet ekle',
    benefitTitle: 'Başlık',
    benefitDescription: 'Açıklama',
    removeBenefit: 'Kaldır',
    stepOrg: 'Organizasyon',
    stepRequirements: 'İşletme gereksinimleri',
    stepBenefits: 'Katılımcıya sunulacaklar',
    stepAuction: 'İhale ve teklif süreci',
    next: 'Devam',
    back: 'Geri',
    orgDescription: 'Organizasyon hakkında',
    orgDescriptionHelp:
      'Bu organizasyon nedir, amacı nedir, nasıl bir etkinlik yapılacak ve işletmeden genel olarak ne bekleniyor?',
    noRequiredFacilities: 'Bu ihale için ek zorunlu imkan belirtilmedi.',
    noBenefits: 'Bu ihale için kodlu katılımcı avantajı tanımlanmadı.',
    credits: 'Gerekli Katılım Hakkı',
    creditsHelp:
      'İhaleye katılan her işletmeden bu kadar Katılım Hakkı geçici olarak ayrılır. Kazananın hakkı kullanılır, diğer işletmelerin hakları geri açılır.',
    creditsLocked: 'İlk işletme katıldığı için gerekli Katılım Hakkı değiştirilemez.',
    fixErrors: 'Devam etmeden önce işaretli alanları düzeltin.',
    requiredField: 'Bu alan zorunlu.',
    selectEvent: 'Bir etkinlik seçin.',
    descriptionTooShort: 'Organizasyon açıklaması en az 40 karakter olmalı.',
    invalidNumber: 'Geçerli bir tam sayı girin.',
    capacityRange: 'Kapasite 1 ile 1.000.000 arasında olmalı.',
    creditsRange: 'Katılım hakkı en az 1 olmalı.',
    invalidDates: 'Açılış ve kapanış tarihlerini girin.',
    closesBeforeOpens: 'Kapanış tarihi açılıştan sonra olmalı.',
    paymentHoursRange: 'Ödeme penceresi 1 ile 168 saat arasında olmalı.',
    benefitIncomplete: 'Her avantajın başlığı ve açıklaması doldurulmalı.',
    benefitTitleTooLong: 'Avantaj başlığı en fazla 160 karakter olabilir.',
    benefitDescriptionTooLong: 'Avantaj açıklaması en fazla 1000 karakter olabilir.',
    tooManyBenefits: 'En fazla 20 avantaj eklenebilir.',
    paymentHours: 'Ödeme penceresi (saat)',
    suitable: 'Uygun',
    minCapacity: 'En az {n} kişi kapasite',
    scrollToBid: 'Teklif Ver',
    relatedEvent: 'İlişkili etkinlik',
    categoryLabels: {
      community: 'Topluluk',
      sports: 'Spor',
      culture: 'Kültür',
      education: 'Eğitim',
      'children-and-family': 'Çocuk ve aile',
      volunteering: 'Gönüllülük',
    } as Record<string, string>,
    reasons: {
      NO_BUSINESS_PROFILE: 'Aktif işletme profilin yok.',
      ORGANIZATION_NOT_BUSINESS:
        'Bu kuruluş işletme olarak kayıtlı değil. Teklif için bir işletme profili gerekir.',
      ORGANIZATION_NOT_ACTIVE:
        'İşletmenin ve işletme profilinin aktif olması gerekir. İşletme durumunu kontrol edin.',
      MEMBERSHIP_ROLE_NOT_ALLOWED:
        'İşletme adına teklif vermek için işletme sahibi veya yöneticisi olmalısınız.',
      LOCATION_MISMATCH: 'İşletmenin konumu ihalenin il veya ilçe kapsamına uymuyor.',
      EVENT_NOT_AVAILABLE:
        'Bağlı etkinlik henüz yayımlanmamış, iptal edilmiş veya tamamlanmış. Teklif kabul edilemiyor.',
      CAPACITY_TOO_LOW:
        'İşletme profilindeki kapasite ihale için gereken kontenjanı karşılamıyor. Kapasite bilgilerinizi kontrol edin.',
      MISSING_AMENITIES: 'Zorunlu imkânlar eksik.',
      AMENITIES_MISSING: 'Zorunlu imkânlar eksik.',
      FACILITIES_MISSING: 'Zorunlu işletme imkanları eksik.',
      ACTIVE_PENALTY: 'Aktif ihale cezası nedeniyle teklif veremezsin.',
      ACTIVE_AUCTION_PENALTY: 'Aktif ihale cezası nedeniyle teklif veremezsin.',
      AUCTION_NOT_IN_BID_WINDOW:
        'Şu anda teklif kabul edilmiyor. Aşağıdaki teklif başlangıç ve bitiş saatleri ile yönetici onay durumunu kontrol edin.',
      OUT_OF_SCOPE: 'İhale kapsamı dışındasın.',
      AUCTION_NOT_OPEN: 'İhale şu anda açık değil.',
    } as Record<string, string>,
    unknownReason: 'Teklif koşulları değişmiş olabilir. Bilgileri yenileyip tekrar kontrol edin.',
  },
  en: {
    title: 'Auctions',
    lead: 'Sealed-bid event auctions. Competitor bids and bid counts are never shown to businesses.',
    mine: 'My bids',
    admin: 'Auction administration',
    empty: 'No eligible open auctions.',
    emptyFiltered: 'No auctions with this status. Clear the filter to see every auction.',
    filterStatus: 'Status',
    allStatuses: 'All statuses',
    unknownStatus: 'Unknown status',
    clearFilter: 'Clear filter',
    loadMore: 'Load more',
    loading: 'Loading',
    emptyMine: 'You have not submitted a bid yet.',
    auctionsListed: 'auctions listed',
    detail: 'Auction detail',
    capacity: 'Minimum capacity',
    amenities: 'Required amenities',
    bid: 'Submit bid',
    update: 'Update bid',
    withdraw: 'Withdraw bid',
    amount: 'Bid amount (TRY)',
    participantBenefit: 'Participant benefit',
    facilityCommitments: 'Facility commitments (one per line)',
    myBid: 'My bid',
    status: 'Status',
    eligibility: 'Eligibility',
    eligible: 'You can bid on this auction.',
    notEligible: 'You cannot bid on this auction.',
    revisions: 'Revision',
    create: 'Create auction',
    event: 'Event',
    scope: 'Scope',
    province: 'Province',
    district: 'District',
    opensAt: 'Offer submission start date and time',
    closesAt: 'Offer submission end date and time',
    amenitySlugs: 'Required amenities (comma separated)',
    save: 'Save',
    open: 'Open auction',
    close: 'Close auction',
    confirm: 'Confirm manual bank transfer',
    markDefault: 'Mark payment default',
    bids: 'Bids',
    bidCount: 'Bid count',
    select: 'Select winner',
    reason: 'Reason',
    reasonRequired: 'Enter a reason before selecting a winner.',
    sealed: 'Sealed bid',
    hidden: 'Amounts and business identities stay hidden while the auction is open.',
    hiddenBid: 'Hidden',
    participationCredits: 'Participation credits',
    payment: 'Payment',
    paymentDue: 'Payment due',
    winner: 'Winner',
    penalty: 'There is an active auction penalty.',
    missing: 'Missing amenities',
    maxCapacity: 'Your venue capacity',
    sealedNote: 'Your bid is sealed; other businesses cannot see the amount.',
    error: 'Action could not be completed.',
    businessOnly: 'Auctions are available only to active business owners and admins.',
    aboutOrg: 'About the organization',
    orgDetails: 'Organization details',
    requiredFacilities: 'Required facilities',
    codeBenefits: 'Benefits for event-code holders',
    codeBenefitsNote:
      'These benefits will be offered to participants who present a valid SosyoSpark event code during the event.',
    bidSection: 'Bid',
    remainingClosed: 'Bidding has closed',
    remainingPrefix: 'Time left to bid',
    eventDate: 'Event date',
    startTime: 'Start time',
    endTime: 'End time',
    location: 'Location',
    estimatedAttendees: 'Estimated attendees',
    requiredCapacity: 'Required capacity',
    eventType: 'Event type',
    peopleUnit: 'people',
    addBenefit: 'Add benefit / service',
    benefitTitle: 'Title',
    benefitDescription: 'Description',
    removeBenefit: 'Remove',
    stepOrg: 'Organization',
    stepRequirements: 'Venue requirements',
    stepBenefits: 'Participant benefits',
    stepAuction: 'Auction and bidding',
    next: 'Continue',
    back: 'Back',
    orgDescription: 'About the organization',
    orgDescriptionHelp:
      'What is this organization, what is the purpose, what will happen, and what is expected from the venue?',
    noRequiredFacilities: 'No extra required facilities were set for this auction.',
    noBenefits: 'No code-holder benefits were defined for this auction.',
    credits: 'Required participation credits',
    creditsHelp:
      'This many participation credits are temporarily reserved from every business that bids. The winner’s credits are spent and the others are released.',
    creditsLocked: 'Required participation credits cannot change after the first business bids.',
    fixErrors: 'Fix the highlighted fields before continuing.',
    requiredField: 'This field is required.',
    selectEvent: 'Select an event.',
    descriptionTooShort: 'The organization description must be at least 40 characters.',
    invalidNumber: 'Enter a whole number.',
    capacityRange: 'Capacity must be between 1 and 1,000,000.',
    creditsRange: 'Participation credits must be at least 1.',
    invalidDates: 'Enter the opening and closing dates.',
    closesBeforeOpens: 'The closing date must be after the opening date.',
    paymentHoursRange: 'The payment window must be between 1 and 168 hours.',
    benefitIncomplete: 'Every benefit needs both a title and a description.',
    benefitTitleTooLong: 'A benefit title can be at most 160 characters.',
    benefitDescriptionTooLong: 'A benefit description can be at most 1000 characters.',
    tooManyBenefits: 'At most 20 benefits can be added.',
    paymentHours: 'Payment window (hours)',
    suitable: 'Met',
    minCapacity: 'At least {n} people capacity',
    scrollToBid: 'Submit bid',
    relatedEvent: 'Related event',
    categoryLabels: {
      community: 'Community',
      sports: 'Sports',
      culture: 'Culture',
      education: 'Education',
      'children-and-family': 'Children and family',
      volunteering: 'Volunteering',
    } as Record<string, string>,
    reasons: {
      NO_BUSINESS_PROFILE: 'You have no active business profile.',
      ORGANIZATION_NOT_BUSINESS:
        'This organization is not registered as a business. A business profile is required to bid.',
      ORGANIZATION_NOT_ACTIVE:
        'The business and its profile must be active. Check your business status.',
      MEMBERSHIP_ROLE_NOT_ALLOWED:
        'You must be the business owner or an administrator to submit a bid for it.',
      LOCATION_MISMATCH:
        'The business is outside the province or district covered by this auction.',
      EVENT_NOT_AVAILABLE:
        'The related event is unpublished, cancelled or completed. Bids cannot be accepted.',
      CAPACITY_TOO_LOW: 'Your venue capacity is below the requirement.',
      MISSING_AMENITIES: 'Required amenities are missing.',
      AMENITIES_MISSING: 'Required amenities are missing.',
      FACILITIES_MISSING: 'Required venue facilities are missing.',
      ACTIVE_PENALTY: 'An active penalty blocks bidding.',
      ACTIVE_AUCTION_PENALTY: 'An active penalty blocks bidding.',
      AUCTION_NOT_IN_BID_WINDOW:
        'Bids are not accepted right now. Check the submission start and end times and administrator approval status below.',
      OUT_OF_SCOPE: 'You are outside the auction scope.',
      AUCTION_NOT_OPEN: 'The auction is not open right now.',
    } as Record<string, string>,
    unknownReason: 'Submission conditions may have changed. Refresh the details and check again.',
  },
  de: {
    title: 'Ausschreibungen',
    lead: 'Verdeckte Angebote. Konkurrenzangebote und Anzahl werden Unternehmen nicht angezeigt.',
    mine: 'Meine Angebote',
    admin: 'Ausschreibungsverwaltung',
    empty: 'Keine passenden offenen Ausschreibungen.',
    emptyFiltered:
      'Keine Ausschreibungen mit diesem Status. Filter zurücksetzen, um alle zu sehen.',
    filterStatus: 'Status',
    allStatuses: 'Alle Status',
    unknownStatus: 'Unbekannter Status',
    clearFilter: 'Filter zurücksetzen',
    loadMore: 'Mehr laden',
    loading: 'Wird geladen',
    emptyMine: 'Du hast noch kein Angebot abgegeben.',
    auctionsListed: 'Auktionen gelistet',
    detail: 'Ausschreibungsdetails',
    capacity: 'Mindestkapazität',
    amenities: 'Erforderliche Merkmale',
    bid: 'Angebot abgeben',
    update: 'Angebot aktualisieren',
    withdraw: 'Angebot zurückziehen',
    amount: 'Angebotsbetrag (TRY)',
    participantBenefit: 'Vorteil für Teilnehmende',
    facilityCommitments: 'Zusagen zur Ausstattung (eine pro Zeile)',
    myBid: 'Mein Angebot',
    status: 'Status',
    eligibility: 'Eignung',
    eligible: 'Du kannst ein Angebot abgeben.',
    notEligible: 'Du kannst kein Angebot abgeben.',
    revisions: 'Revision',
    create: 'Ausschreibung erstellen',
    event: 'Veranstaltung',
    scope: 'Umfang',
    province: 'Provinz',
    district: 'Bezirk',
    opensAt: 'Beginn der Angebotsabgabe: Datum und Uhrzeit',
    closesAt: 'Ende der Angebotsabgabe: Datum und Uhrzeit',
    amenitySlugs: 'Erforderliche Merkmale (Komma getrennt)',
    save: 'Speichern',
    open: 'Ausschreibung öffnen',
    close: 'Ausschreibung schließen',
    confirm: 'Banküberweisung bestätigen',
    markDefault: 'Zahlungsausfall markieren',
    bids: 'Angebote',
    bidCount: 'Anzahl Angebote',
    select: 'Gewinner wählen',
    reason: 'Begründung',
    reasonRequired: 'Bitte eine Begründung eingeben.',
    sealed: 'Verdecktes Angebot',
    hidden: 'Beträge und Unternehmen bleiben während der Ausschreibung verborgen.',
    hiddenBid: 'Verborgen',
    participationCredits: 'Teilnahmeguthaben',
    payment: 'Zahlung',
    paymentDue: 'Zahlungsfrist',
    winner: 'Gewinner',
    penalty: 'Es besteht eine aktive Sanktion.',
    missing: 'Fehlende Merkmale',
    maxCapacity: 'Deine Kapazität',
    sealedNote: 'Dein Angebot ist verdeckt; andere Unternehmen sehen den Betrag nicht.',
    error: 'Aktion konnte nicht abgeschlossen werden.',
    businessOnly: 'Ausschreibungen sind nur für aktive Unternehmensinhaber und -admins sichtbar.',
    aboutOrg: 'Über die Organisation',
    orgDetails: 'Organisationsdetails',
    requiredFacilities: 'Erforderliche Ausstattung',
    codeBenefits: 'Leistungen für Eventcode-Inhaber',
    codeBenefitsNote:
      'Diese Vorteile werden Teilnehmenden angeboten, die während der Veranstaltung einen gültigen SosyoSpark-Eventcode vorzeigen.',
    bidSection: 'Angebot',
    remainingClosed: 'Angebotsfrist abgelaufen',
    remainingPrefix: 'Verbleibende Zeit',
    eventDate: 'Veranstaltungsdatum',
    startTime: 'Beginn',
    endTime: 'Ende',
    location: 'Ort',
    estimatedAttendees: 'Geschätzte Teilnehmende',
    requiredCapacity: 'Erforderliche Kapazität',
    eventType: 'Veranstaltungsart',
    peopleUnit: 'Personen',
    addBenefit: 'Vorteil / Leistung hinzufügen',
    benefitTitle: 'Titel',
    benefitDescription: 'Beschreibung',
    removeBenefit: 'Entfernen',
    stepOrg: 'Organisation',
    stepRequirements: 'Anforderungen an den Betrieb',
    stepBenefits: 'Leistungen für Teilnehmende',
    stepAuction: 'Ausschreibung und Angebot',
    next: 'Weiter',
    back: 'Zurück',
    orgDescription: 'Über die Organisation',
    orgDescriptionHelp:
      'Was ist diese Organisation, was ist das Ziel, wie läuft die Veranstaltung, und was wird vom Betrieb erwartet?',
    noRequiredFacilities:
      'Für diese Ausschreibung wurden keine zusätzlichen Pflichtmerkmale festgelegt.',
    noBenefits: 'Es wurden keine Vorteile für Code-Inhaber definiert.',
    credits: 'Erforderliche Teilnahmeguthaben',
    creditsHelp:
      'So viele Teilnahmeguthaben werden bei jedem bietenden Betrieb vorübergehend reserviert. Die Guthaben des Gewinners werden verbraucht, die der anderen wieder freigegeben.',
    creditsLocked:
      'Die erforderlichen Teilnahmeguthaben können nach dem ersten Angebot nicht geändert werden.',
    fixErrors: 'Bitte korrigieren Sie die markierten Felder, bevor Sie fortfahren.',
    requiredField: 'Dieses Feld ist erforderlich.',
    selectEvent: 'Wählen Sie eine Veranstaltung.',
    descriptionTooShort: 'Die Organisationsbeschreibung muss mindestens 40 Zeichen haben.',
    invalidNumber: 'Geben Sie eine ganze Zahl ein.',
    capacityRange: 'Die Kapazität muss zwischen 1 und 1.000.000 liegen.',
    creditsRange: 'Teilnahmeguthaben müssen mindestens 1 betragen.',
    invalidDates: 'Geben Sie Öffnungs- und Schlussdatum ein.',
    closesBeforeOpens: 'Das Schlussdatum muss nach dem Öffnungsdatum liegen.',
    paymentHoursRange: 'Das Zahlungsfenster muss zwischen 1 und 168 Stunden liegen.',
    benefitIncomplete: 'Jeder Vorteil braucht Titel und Beschreibung.',
    benefitTitleTooLong: 'Ein Vorteilstitel darf höchstens 160 Zeichen haben.',
    benefitDescriptionTooLong: 'Eine Vorteilsbeschreibung darf höchstens 1000 Zeichen haben.',
    tooManyBenefits: 'Es können höchstens 20 Vorteile hinzugefügt werden.',
    paymentHours: 'Zahlungsfenster (Stunden)',
    suitable: 'Erfüllt',
    minCapacity: 'Mindestens {n} Personen Kapazität',
    scrollToBid: 'Angebot abgeben',
    relatedEvent: 'Zugehörige Veranstaltung',
    categoryLabels: {
      community: 'Gemeinschaft',
      sports: 'Sport',
      culture: 'Kultur',
      education: 'Bildung',
      'children-and-family': 'Kinder und Familie',
      volunteering: 'Ehrenamt',
    } as Record<string, string>,
    reasons: {
      NO_BUSINESS_PROFILE: 'Du hast kein aktives Unternehmensprofil.',
      ORGANIZATION_NOT_BUSINESS:
        'Diese Organisation ist nicht als Unternehmen registriert. Für Angebote ist ein Unternehmensprofil erforderlich.',
      ORGANIZATION_NOT_ACTIVE:
        'Das Unternehmen und sein Profil müssen aktiv sein. Prüfen Sie den Unternehmensstatus.',
      MEMBERSHIP_ROLE_NOT_ALLOWED:
        'Für Angebote im Namen des Unternehmens sind Inhaber- oder Administratorrechte erforderlich.',
      LOCATION_MISMATCH:
        'Der Unternehmensstandort liegt außerhalb der vorgesehenen Provinz oder des Bezirks.',
      EVENT_NOT_AVAILABLE:
        'Die zugehörige Veranstaltung ist unveröffentlicht, abgesagt oder abgeschlossen. Angebote werden nicht angenommen.',
      CAPACITY_TOO_LOW: 'Deine Kapazität ist zu gering.',
      MISSING_AMENITIES: 'Erforderliche Merkmale fehlen.',
      AMENITIES_MISSING: 'Erforderliche Merkmale fehlen.',
      FACILITIES_MISSING: 'Erforderliche Ausstattung fehlt.',
      ACTIVE_PENALTY: 'Eine aktive Sanktion blockiert Angebote.',
      ACTIVE_AUCTION_PENALTY: 'Eine aktive Sanktion blockiert Angebote.',
      AUCTION_NOT_IN_BID_WINDOW:
        'Angebote werden derzeit nicht angenommen. Prüfen Sie unten den Angebotszeitraum und die Administratorfreigabe.',
      OUT_OF_SCOPE: 'Du bist außerhalb des Ausschreibungsumfangs.',
      AUCTION_NOT_OPEN: 'Die Ausschreibung ist derzeit nicht offen.',
    } as Record<string, string>,
    unknownReason:
      'Die Angebotsbedingungen können sich geändert haben. Aktualisieren und prüfen Sie die Angaben.',
  },
} as const;

export type AuctionCopy = (typeof text)[Locale];

export function adminCreatePath(locale: Locale): string {
  if (locale === 'en') return '/en/admin/auctions/create';
  if (locale === 'de') return '/de/admin/ausschreibungen/erstellen';
  return '/yonetim/ihaleler/olustur';
}

export function reasonLabel(t: AuctionCopy, code: string): string {
  return t.reasons[code] ?? t.unknownReason;
}

export const FACILITY_BOOLS: BusinessFacilityBooleanKey[] = [
  'hasInternet',
  'smokingAllowed',
  'hasKidsArea',
  'hasAlcoholService',
  'hasAirConditioning',
  'hasMusic',
];

export function categoryLabel(t: AuctionCopy, slug: string, nameKey: string): string {
  return t.categoryLabels[slug] ?? nameKey.split('.').pop()?.replace(/[-_]/g, ' ') ?? slug;
}

export function formatRemaining(
  closesAt: string,
  locale: Locale,
  t: AuctionCopy,
  now = Date.now(),
): string {
  const ms = new Date(closesAt).getTime() - now;
  if (Number.isNaN(ms) || ms <= 0) return t.remainingClosed;
  const totalMinutes = Math.floor(ms / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  const parts: string[] = [];
  if (locale === 'en') {
    if (days > 0) parts.push(`${days}d`);
    if (hours > 0) parts.push(`${hours}h`);
    if (days === 0) parts.push(`${minutes}m`);
  } else if (locale === 'de') {
    if (days > 0) parts.push(`${days} T`);
    if (hours > 0) parts.push(`${hours} Std`);
    if (days === 0) parts.push(`${minutes} Min`);
  } else {
    if (days > 0) parts.push(`${days} gün`);
    if (hours > 0) parts.push(`${hours} sa`);
    if (days === 0) parts.push(`${minutes} dk`);
  }
  return `${t.remainingPrefix}: ${parts.join(' ')}`;
}

export function facilityLabel(locale: Locale, key: string, requiredValue: string | null): string {
  const copy = businessFacilitiesCopy[locale];
  if (key === 'capacity') return copy.capacity;
  if (key === 'serviceType') {
    if (requiredValue === 'WAITER_SERVICE' || requiredValue === 'SELF_SERVICE') {
      return copy.service[requiredValue];
    }
    return copy.serviceType;
  }
  if (key in copy.fields) return copy.fields[key as BusinessFacilityBooleanKey].label;
  return key;
}

export function requiredFacilityLines(
  locale: Locale,
  t: AuctionCopy,
  minimumCapacity: number,
  facilities: AuctionRequiredFacilities,
) {
  const copy = businessFacilitiesCopy[locale];
  const items: { key: string; label: string }[] = [
    { key: 'capacity', label: t.minCapacity.replace('{n}', String(minimumCapacity)) },
  ];
  for (const key of FACILITY_BOOLS) {
    if (facilities[key] === true) items.push({ key, label: copy.fields[key].on });
  }
  if (facilities.serviceType) {
    items.push({ key: 'serviceType', label: copy.service[facilities.serviceType] });
  }
  return items;
}

export function toDatetimeLocal(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function scrollToBid() {
  document.getElementById('auction-bid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
