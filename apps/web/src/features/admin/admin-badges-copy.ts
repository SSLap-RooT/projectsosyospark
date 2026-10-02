import type { BadgeDefinition, BadgeRequirementType } from '@sosyospark/contracts';
import type { Locale } from '../locale';

// Presentation only: option values and stored badge identifiers stay canonical.
export const badgeRequirementCopy: Record<
  Locale,
  Record<BadgeRequirementType, { label: string; goal: string; help: string }>
> = {
  tr: {
    event_attendance_count: {
      label: 'Etkinliğe katılım sayısı',
      goal: '{n} Etkinliğe Katıl',
      help: '“Buradayım” bildirimi veya doğrulanmış katılım sayılır. Yalnızca etkinliğe kayıt olmak yeterli değildir.',
    },
    verified_attendance_count: {
      label: 'Doğrulanmış katılım sayısı',
      goal: '{n} Etkinlikte Katılımını Doğrulat',
      help: 'Yalnızca katılımı doğrulanmış etkinlikler sayılır. “Buradayım” bildirimi tek başına yeterli değildir.',
    },
    group_created_count: {
      label: 'Oluşturulan grup sayısı',
      goal: '{n} Grup Oluştur',
      help: 'Kullanıcının kurduğu; taslak, onay bekleyen, aktif veya değişiklik istenen gruplar sayılır.',
    },
    group_membership_count: {
      label: 'Üye olunan grup sayısı',
      goal: '{n} Gruba Üye Ol',
      help: 'Kullanıcının aktif grup üyelikleri sayılır. Bekleyen veya sona eren üyelikler sayılmaz.',
    },
    post_count: {
      label: 'Paylaşım sayısı',
      goal: '{n} Gönderi Paylaş',
      help: 'Kişisel akışta yayınlanan gönderiler sayılır. Grup ve kuruluş gönderileri dahil değildir.',
    },
    campaign_participation_count: {
      label: 'Kampanyaya katılım sayısı',
      goal: '{n} Kampanyaya Katıl',
      help: 'Kullanıcının aldığı veya kullandığı kampanya hakları sayılır.',
    },
    campaign_redeem_count: {
      label: 'Kullanılan kampanya sayısı',
      goal: '{n} Kampanya Hakkını Kullan',
      help: 'Yalnızca kullanılmış kampanya hakları sayılır. Kampanyaya katılmak tek başına yeterli değildir.',
    },
    friendship_count: {
      label: 'Arkadaşlık sayısı',
      goal: '{n} Arkadaş Edin',
      help: 'Kabul edilmiş arkadaşlıklar sayılır. Yanıt bekleyen arkadaşlık istekleri sayılmaz.',
    },
  },
  en: {
    event_attendance_count: {
      label: 'Event attendance count',
      goal: 'Attend {n} events',
      help: 'Presence reports and verified attendance count. Registration alone does not count.',
    },
    verified_attendance_count: {
      label: 'Verified attendance count',
      goal: 'Verify attendance at {n} events',
      help: 'Only verified attendance counts, not presence reports alone.',
    },
    group_created_count: {
      label: 'Groups created',
      goal: 'Create {n} groups',
      help: 'Groups founded by the user count while draft, pending approval, active or awaiting changes.',
    },
    group_membership_count: {
      label: 'Group memberships',
      goal: 'Join {n} groups',
      help: 'Only active group memberships count, not pending or ended memberships.',
    },
    post_count: {
      label: 'Post count',
      goal: 'Publish {n} posts',
      help: 'Published personal feed posts count. Group and organization posts are excluded.',
    },
    campaign_participation_count: {
      label: 'Campaign participation count',
      goal: 'Join {n} campaigns',
      help: 'Issued and redeemed campaign entitlements count.',
    },
    campaign_redeem_count: {
      label: 'Campaign redemption count',
      goal: 'Redeem {n} campaign entitlements',
      help: 'Only redeemed entitlements count, not participation alone.',
    },
    friendship_count: {
      label: 'Friendship count',
      goal: 'Make {n} friends',
      help: 'Accepted friendships count. Pending requests do not count.',
    },
  },
  de: {
    event_attendance_count: {
      label: 'Veranstaltungsteilnahmen',
      goal: 'An {n} Veranstaltungen teilnehmen',
      help: 'Anwesenheitsmeldungen und bestätigte Teilnahmen zählen. Eine Anmeldung allein reicht nicht.',
    },
    verified_attendance_count: {
      label: 'Bestätigte Teilnahmen',
      goal: 'Teilnahme an {n} Veranstaltungen bestätigen lassen',
      help: 'Nur bestätigte Teilnahmen zählen, nicht allein die Anwesenheitsmeldung.',
    },
    group_created_count: {
      label: 'Erstellte Gruppen',
      goal: '{n} Gruppen gründen',
      help: 'Eigene Gruppen als Entwurf, zur Freigabe, aktiv oder mit Änderungsbedarf zählen.',
    },
    group_membership_count: {
      label: 'Gruppenmitgliedschaften',
      goal: '{n} Gruppen beitreten',
      help: 'Nur aktive Mitgliedschaften zählen, keine ausstehenden oder beendeten.',
    },
    post_count: {
      label: 'Beiträge',
      goal: '{n} Beiträge veröffentlichen',
      help: 'Veröffentlichte persönliche Beiträge zählen, keine Gruppen- oder Organisationsbeiträge.',
    },
    campaign_participation_count: {
      label: 'Kampagnenteilnahmen',
      goal: 'An {n} Kampagnen teilnehmen',
      help: 'Ausgestellte und eingelöste Kampagnenansprüche zählen.',
    },
    campaign_redeem_count: {
      label: 'Eingelöste Kampagnen',
      goal: '{n} Kampagnenansprüche einlösen',
      help: 'Nur eingelöste Ansprüche zählen, nicht allein die Teilnahme.',
    },
    friendship_count: {
      label: 'Freundschaften',
      goal: '{n} Freunde finden',
      help: 'Angenommene Freundschaften zählen, keine ausstehenden Anfragen.',
    },
  },
};

export const badgeFormCopy = {
  tr: {
    name: 'Rozet adı',
    description: 'Rozet açıklaması',
    details: 'Rozet bilgileri',
    requirement: 'Kazanma koşulu',
    threshold: 'Gereken sayı',
    condition: 'Rozet nasıl kazanılır?',
    conditionHelp: 'Seçilen koşulda bu sayıya ulaşan kullanıcı rozet kazanabilir.',
    nameHint: 'Kullanıcıların göreceği adı yazın.',
    namePlaceholder: 'Örn. Etkinlik Gezgini',
    descriptionPlaceholder: 'Örn. 10 etkinliğe katılarak topluluğa renk kattın.',
    add: 'Rozet oluştur',
    save: 'Değişiklikleri kaydet',
    saving: 'Kaydediliyor…',
    createHelp:
      'Önce rozetin adını ve kazanma koşulunu belirleyin. Oluşturduktan sonra görsel ekleyebilirsiniz.',
    active: 'Aktif',
    inactive: 'Pasif',
    activeLabel: 'Rozet aktif olsun',
    activeHelp:
      'Pasif rozetler otomatik olarak verilmez ve herkese açık profilde gösterilmez. Mevcut kazanım kayıtları korunur.',
    tabDefinitions: 'Tanımlar',
    tabImages: 'Görseller',
    definitionsSection: 'Rozet tanımları',
    imagesSection: 'Rozet görselleri',
    imagesHelp:
      'Her rozetin görselini kendi satırından yükleyin. Yüklenen görseller otomatik olarak WebP biçimine dönüştürülür.',
    openDetails: 'Ayrıntıları aç',
    close: 'Kapat',
    badgeCount: 'rozet',
    noIcon: 'Görsel yok',
    icon: 'Rozet görseli',
    selectImage: 'Görsel seç',
    noImageSelected: 'Henüz görsel seçilmedi.',
    iconHint:
      'JPG, PNG veya WebP yükleyin. En fazla 512 KB. Yüklenen görsel otomatik olarak WebP biçimine dönüştürülür ve en fazla 512 piksel kenara küçültülür.',
    upload: 'Görseli yükle',
    empty: 'Henüz rozet oluşturulmamış.',
    emptyHelp: 'Yukarıdaki formu doldurarak ilk rozeti oluşturabilirsiniz.',
    error: 'İşlem tamamlanamadı. Lütfen tekrar deneyin.',
    loadError: 'Rozetler yüklenemedi. Sayfayı yenileyerek tekrar deneyin.',
    forbidden: 'Rozetleri yönetmek için yönetici yetkisi gerekir.',
    saved: 'Rozet kaydedildi.',
    uploaded: 'Rozet görseli güncellendi.',
    requiredName: 'Lütfen bir rozet adı yazın.',
    requiredDescription: 'Lütfen rozet açıklamasını yazın.',
    invalidThreshold: 'Gereken sayı 1 ile 10.000 arasında bir tam sayı olmalıdır.',
    invalidRequirement: 'Lütfen geçerli bir kazanma koşulu seçin.',
    duplicate: 'Rozet oluşturulamadı. Lütfen tekrar deneyin.',
    notFound: 'Bu rozet artık bulunamıyor. Sayfayı yenileyin.',
    chooseImage: 'Lütfen bir görsel seçin.',
    invalidImage: 'Geçerli bir JPG, PNG veya WebP görseli seçin.',
    largeImage: 'Görsel boyutu en fazla 512 KB olabilir.',
  },
  en: {
    name: 'Badge name',
    description: 'Badge description',
    details: 'Badge details',
    requirement: 'Earning condition',
    threshold: 'Required count',
    condition: 'How is this badge earned?',
    conditionHelp:
      'Users can earn this badge when they reach this count for the selected condition.',
    nameHint: 'Enter the name users will see.',
    namePlaceholder: 'e.g. Event Explorer',
    descriptionPlaceholder: 'e.g. You brought the community together by attending 10 events.',
    add: 'Create badge',
    save: 'Save changes',
    saving: 'Saving…',
    createHelp:
      'Choose a name and earning condition. You can upload an image after creating the badge.',
    active: 'Active',
    inactive: 'Inactive',
    activeLabel: 'Keep badge active',
    activeHelp:
      'Inactive badges are not automatically awarded or shown on public profiles. Existing awards are retained.',
    tabDefinitions: 'Definitions',
    tabImages: 'Images',
    definitionsSection: 'Badge definitions',
    imagesSection: 'Badge images',
    imagesHelp:
      'Upload each badge image from its own row. Uploaded images are converted to WebP automatically.',
    openDetails: 'Open details',
    close: 'Close',
    badgeCount: 'badges',
    noIcon: 'No image',
    icon: 'Badge image',
    selectImage: 'Choose image',
    noImageSelected: 'No image selected.',
    iconHint:
      'Upload JPG, PNG or WebP. Maximum 512 KB. Uploaded images are converted to WebP and resized to at most 512 pixels per edge.',
    upload: 'Upload image',
    empty: 'No badges have been created yet.',
    emptyHelp: 'Use the form above to create the first badge.',
    error: 'The action could not be completed. Please try again.',
    loadError: 'Badges could not be loaded. Refresh the page to retry.',
    forbidden: 'Administrator permission is required to manage badges.',
    saved: 'Badge saved.',
    uploaded: 'Badge image updated.',
    requiredName: 'Enter a badge name.',
    requiredDescription: 'Enter a badge description.',
    invalidThreshold: 'The required count must be a whole number between 1 and 10,000.',
    invalidRequirement: 'Choose a valid earning condition.',
    duplicate: 'The badge could not be created. Please try again.',
    notFound: 'This badge is no longer available. Refresh the page.',
    chooseImage: 'Choose an image.',
    invalidImage: 'Choose a valid JPG, PNG or WebP image.',
    largeImage: 'The image must be no larger than 512 KB.',
  },
  de: {
    name: 'Abzeichenname',
    description: 'Abzeichenbeschreibung',
    details: 'Abzeichendetails',
    requirement: 'Bedingung zum Erwerb',
    threshold: 'Erforderliche Anzahl',
    condition: 'Wie wird dieses Abzeichen verdient?',
    conditionHelp:
      'Nutzer können das Abzeichen beim Erreichen dieser Anzahl für die gewählte Bedingung erhalten.',
    nameHint: 'Geben Sie den für Nutzer sichtbaren Namen ein.',
    namePlaceholder: 'z. B. Veranstaltungsentdecker',
    descriptionPlaceholder: 'z. B. Du hast an 10 Veranstaltungen teilgenommen.',
    add: 'Abzeichen erstellen',
    save: 'Änderungen speichern',
    saving: 'Wird gespeichert…',
    createHelp: 'Wählen Sie Name und Bedingung. Nach dem Erstellen können Sie ein Bild hochladen.',
    active: 'Aktiv',
    inactive: 'Inaktiv',
    activeLabel: 'Abzeichen aktiv halten',
    activeHelp:
      'Inaktive Abzeichen werden nicht automatisch vergeben oder öffentlich angezeigt. Bestehende Auszeichnungen bleiben erhalten.',
    tabDefinitions: 'Definitionen',
    tabImages: 'Bilder',
    definitionsSection: 'Abzeichendefinitionen',
    imagesSection: 'Abzeichenbilder',
    imagesHelp:
      'Laden Sie das Bild jedes Abzeichens in seiner eigenen Zeile hoch. Hochgeladene Bilder werden automatisch in WebP umgewandelt.',
    openDetails: 'Details öffnen',
    close: 'Schließen',
    badgeCount: 'Abzeichen',
    noIcon: 'Kein Bild',
    icon: 'Abzeichenbild',
    selectImage: 'Bild auswählen',
    noImageSelected: 'Noch kein Bild ausgewählt.',
    iconHint:
      'JPG, PNG oder WebP hochladen. Maximal 512 KB. Hochgeladene Bilder werden in WebP umgewandelt und auf höchstens 512 Pixel pro Kante verkleinert.',
    upload: 'Bild hochladen',
    empty: 'Noch keine Abzeichen erstellt.',
    emptyHelp: 'Erstellen Sie das erste Abzeichen mit dem Formular oben.',
    error: 'Die Aktion konnte nicht abgeschlossen werden. Bitte erneut versuchen.',
    loadError: 'Abzeichen konnten nicht geladen werden. Laden Sie die Seite erneut.',
    forbidden: 'Zum Verwalten von Abzeichen sind Administratorrechte erforderlich.',
    saved: 'Abzeichen gespeichert.',
    uploaded: 'Abzeichenbild aktualisiert.',
    requiredName: 'Geben Sie einen Abzeichennamen ein.',
    requiredDescription: 'Geben Sie eine Beschreibung ein.',
    invalidThreshold: 'Die Anzahl muss eine ganze Zahl zwischen 1 und 10.000 sein.',
    invalidRequirement: 'Wählen Sie eine gültige Bedingung.',
    duplicate: 'Abzeichen konnte nicht erstellt werden. Bitte erneut versuchen.',
    notFound: 'Dieses Abzeichen ist nicht mehr verfügbar. Laden Sie die Seite erneut.',
    chooseImage: 'Wählen Sie ein Bild.',
    invalidImage: 'Wählen Sie ein gültiges JPG-, PNG- oder WebP-Bild.',
    largeImage: 'Das Bild darf höchstens 512 KB groß sein.',
  },
} as const;

export function badgeGoal(locale: Locale, type: BadgeRequirementType, count: number): string {
  return badgeRequirementCopy[locale][type].goal.replace('{n}', String(count));
}

export function badgeDisplayText(
  badge: BadgeDefinition,
  locale: Locale,
  field: 'name' | 'description',
): string {
  const text = badge[field][locale];
  const technical = text === badge.slug || /^[a-z][a-z0-9]*(?:_[a-z0-9]+)+$/i.test(text.trim());
  if (text.trim() && !technical) return text;
  return field === 'name'
    ? badgeGoal(locale, badge.requirementType, badge.requirementThreshold)
    : badgeRequirementCopy[locale][badge.requirementType].help;
}
