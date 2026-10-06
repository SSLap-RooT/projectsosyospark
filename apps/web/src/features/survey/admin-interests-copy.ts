import type { Interest } from '@sosyospark/contracts';
import type { Locale } from '../locale';
import { SurveyApiError } from './survey-api';

export const interestCopy = {
  tr: {
    title: 'İlgi Alanları',
    records: 'İlgi alanı listesi',
    lead: 'Kullanıcıların sosyal profilinde ve eşleştirmelerde kullanılan ilgi alanlarını yönetin.',
    add: 'Yeni İlgi Alanı Ekle',
    edit: 'Düzenle',
    editTitle: 'İlgi alanını düzenle',
    name: 'İlgi alanı adı',
    placeholder: 'Örn. Doğa Yürüyüşü',
    category: 'Kategori',
    position: 'Görüntüleme sırası',
    save: 'Kaydet',
    cancel: 'Vazgeç',
    close: 'Kapat',
    busy: 'İşleniyor…',
    remove: 'Sil',
    deleteTitle: 'İlgi alanı kalıcı olarak silinsin mi?',
    confirmDelete: 'Kalıcı olarak sil',
    deleteHelp:
      'Bu işlem geri alınamaz. Yalnızca hiçbir kayıtta kullanılmayan ilgi alanları silinebilir.',
    active: 'Aktif',
    inactive: 'Pasif',
    activate: 'Aktifleştir',
    deactivate: 'Pasife al',
    deactivateTitle: 'İlgi alanı pasife alınsın mı?',
    deactivateHelp:
      'Mevcut bağlantılar ve puanlar silinmez. Bu ilgi alanı yeni cevap eşleştirmelerinde seçilemez ve sosyal profil eşleştirmesine dahil edilmez. Mevcut puanlar önerileri etkilemeye devam edebilir.',
    editHelp: 'Ad ve görüntüleme sırası değiştirilebilir. Kategori ve mevcut bağlantılar korunur.',
    empty: 'Henüz ilgi alanı yok.',
    emptyHelp: 'Yeni İlgi Alanı Ekle düğmesiyle ilk kaydı oluşturun.',
    search: 'İlgi alanı ara',
    noResults: 'Aramanızla eşleşen ilgi alanı bulunamadı.',
    count: 'ilgi alanı',
    unused: 'Kullanılmıyor',
    used: 'Kullanımda',
    unknown: 'Kullanım silme sırasında kontrol edilir.',
    options: 'Cevap bağlantısı',
    scores: 'Kullanıcı puanı',
    links: 'Öneri bağlantısı',
    inUse:
      'Bu ilgi alanı cevaplara, kullanıcı puanlarına veya önerilere bağlı olduğu için silinemez. Mevcut bağlantıları korumak için pasife alabilirsiniz.',
    noCategory: 'Önce Kategoriler sekmesinden bir kategori ekleyin.',
    invalidName: 'Ad 2 ile 120 karakter arasında olmalıdır.',
    invalidPosition: 'Sıra 0 ile 10.000 arasında bir tam sayı olmalıdır.',
    invalidCategory: 'Lütfen bir kategori seçin.',
    saved: 'İlgi alanı kaydedildi.',
    deleted: 'İlgi alanı kalıcı olarak silindi.',
    statusSaved: 'İlgi alanının durumu güncellendi.',
    error: 'İşlem tamamlanamadı. Lütfen tekrar deneyin.',
    loadError: 'İlgi alanları yüklenemedi. Lütfen tekrar deneyin.',
    retry: 'Tekrar dene',
    forbidden: 'Bu işlemi yalnızca yetkili platform yöneticileri yapabilir.',
    missing: 'Kayıt artık bulunamıyor. Listeyi yenileyip tekrar deneyin.',
    duplicate:
      'Bu adla oluşturulmuş bir kayıt olabilir. Listeyi kontrol edin veya farklı bir ad kullanın.',
    duplicateQuestion:
      'Bu soru zaten mevcut. Soru listesini kontrol edin veya farklı bir soru yazın.',
    sensitive: 'Bu ilgi alanı mevcut içerik kuralları nedeniyle eklenemiyor.',
    moveUp: 'Yukarı taşı',
    moveDown: 'Aşağı taşı',
  },
  en: {
    title: 'Interests',
    records: 'Interest list',
    lead: 'Manage the interests used in social profiles and matching.',
    add: 'Add New Interest',
    edit: 'Edit',
    editTitle: 'Edit interest',
    name: 'Interest name',
    placeholder: 'e.g. Hiking',
    category: 'Category',
    position: 'Display order',
    save: 'Save',
    cancel: 'Cancel',
    close: 'Close',
    busy: 'Processing…',
    remove: 'Delete',
    deleteTitle: 'Permanently delete this interest?',
    confirmDelete: 'Permanently delete',
    deleteHelp:
      'This cannot be undone. Only interests that are not used by any records can be deleted.',
    active: 'Active',
    inactive: 'Inactive',
    activate: 'Activate',
    deactivate: 'Deactivate',
    deactivateTitle: 'Deactivate this interest?',
    deactivateHelp:
      'Existing links and scores are retained. This interest cannot be selected for new answer mappings and is excluded from social profile matching. Existing scores may still affect recommendations.',
    editHelp:
      'You can change the name and display order. The category and existing links are preserved.',
    empty: 'No interests yet.',
    emptyHelp: 'Use Add New Interest to create the first record.',
    search: 'Search interests',
    noResults: 'No interests match your search.',
    count: 'interests',
    unused: 'Not in use',
    used: 'In use',
    unknown: 'Usage is checked when deleting.',
    options: 'Answer links',
    scores: 'User scores',
    links: 'Recommendation links',
    inUse:
      'This interest is linked to answers, user scores or recommendations and cannot be deleted. You can deactivate it to retain those links.',
    noCategory: 'First add a category in the Categories tab.',
    invalidName: 'The name must contain 2 to 120 characters.',
    invalidPosition: 'Order must be a whole number between 0 and 10,000.',
    invalidCategory: 'Choose a category.',
    saved: 'Interest saved.',
    deleted: 'Interest permanently deleted.',
    statusSaved: 'Interest status updated.',
    error: 'The action could not be completed. Please try again.',
    loadError: 'Interests could not be loaded. Please try again.',
    retry: 'Try again',
    forbidden: 'Only authorized platform administrators can perform this action.',
    missing: 'This record is no longer available. Refresh the list and try again.',
    duplicate: 'A record with this name may already exist. Check the list or use another name.',
    duplicateQuestion:
      'This question already exists. Check the question list or enter a different question.',
    sensitive: 'This interest cannot be added under the existing content rules.',
    moveUp: 'Move up',
    moveDown: 'Move down',
  },
  de: {
    title: 'Interessen',
    records: 'Interessenliste',
    lead: 'Verwalten Sie Interessen für Sozialprofile und das Matching.',
    add: 'Neues Interesse hinzufügen',
    edit: 'Bearbeiten',
    editTitle: 'Interesse bearbeiten',
    name: 'Interessenname',
    placeholder: 'z. B. Wandern',
    category: 'Kategorie',
    position: 'Anzeigereihenfolge',
    save: 'Speichern',
    cancel: 'Abbrechen',
    close: 'Schließen',
    busy: 'Wird bearbeitet…',
    remove: 'Löschen',
    deleteTitle: 'Interesse dauerhaft löschen?',
    confirmDelete: 'Dauerhaft löschen',
    deleteHelp:
      'Dies kann nicht rückgängig gemacht werden. Nur ungenutzte Interessen können gelöscht werden.',
    active: 'Aktiv',
    inactive: 'Inaktiv',
    activate: 'Aktivieren',
    deactivate: 'Deaktivieren',
    deactivateTitle: 'Interesse deaktivieren?',
    deactivateHelp:
      'Verknüpfungen und Bewertungen bleiben erhalten. Das Interesse ist für neue Antwortzuordnungen nicht auswählbar und vom Sozialprofil-Matching ausgeschlossen. Bestehende Bewertungen können Empfehlungen weiterhin beeinflussen.',
    editHelp:
      'Name und Reihenfolge können geändert werden. Kategorie und Verknüpfungen bleiben erhalten.',
    empty: 'Noch keine Interessen.',
    emptyHelp: 'Fügen Sie über die Schaltfläche das erste Interesse hinzu.',
    search: 'Interessen suchen',
    noResults: 'Keine passenden Interessen gefunden.',
    count: 'Interessen',
    unused: 'Nicht verwendet',
    used: 'In Verwendung',
    unknown: 'Die Verwendung wird beim Löschen geprüft.',
    options: 'Antwortverknüpfungen',
    scores: 'Nutzerbewertungen',
    links: 'Empfehlungsverknüpfungen',
    inUse:
      'Dieses Interesse ist mit Antworten, Nutzerbewertungen oder Empfehlungen verknüpft und kann nicht gelöscht werden. Sie können es deaktivieren.',
    noCategory: 'Fügen Sie zuerst im Tab Kategorien eine Kategorie hinzu.',
    invalidName: 'Der Name muss 2 bis 120 Zeichen enthalten.',
    invalidPosition: 'Die Reihenfolge muss eine ganze Zahl zwischen 0 und 10.000 sein.',
    invalidCategory: 'Wählen Sie eine Kategorie.',
    saved: 'Interesse gespeichert.',
    deleted: 'Interesse dauerhaft gelöscht.',
    statusSaved: 'Status aktualisiert.',
    error: 'Die Aktion ist fehlgeschlagen. Bitte erneut versuchen.',
    loadError: 'Interessen konnten nicht geladen werden.',
    retry: 'Erneut versuchen',
    forbidden: 'Nur berechtigte Plattformadministratoren dürfen diese Aktion ausführen.',
    missing: 'Dieser Eintrag ist nicht mehr vorhanden. Laden Sie die Liste erneut.',
    duplicate:
      'Ein Eintrag mit diesem Namen könnte bereits bestehen. Prüfen Sie die Liste oder ändern Sie den Namen.',
    duplicateQuestion:
      'Diese Frage ist bereits vorhanden. Prüfen Sie die Fragenliste oder geben Sie eine andere Frage ein.',
    sensitive: 'Dieses Interesse ist nach den bestehenden Inhaltsregeln nicht zulässig.',
    moveUp: 'Nach oben',
    moveDown: 'Nach unten',
  },
} as const;

export function interestInUse(item: Interest): boolean {
  return Boolean(item.usage && Object.values(item.usage).some((count) => count > 0));
}

export function interestError(locale: Locale, error: unknown): string {
  const t = interestCopy[locale];
  if (!(error instanceof SurveyApiError)) return t.error;
  if (error.status === 403 || error.status === 401) return t.forbidden;
  if (error.code === 'SURVEY_INTEREST_IN_USE') return t.inUse;
  if (error.code === 'SURVEY_INTEREST_EXISTS') return t.duplicate;
  if (error.code === 'SURVEY_QUESTION_EXISTS') return t.duplicateQuestion;
  if (error.code === 'SURVEY_SENSITIVE_TAXONOMY') return t.sensitive;
  if (error.status === 404) return t.missing;
  return t.error;
}

// Only for new records; existing identifiers are never regenerated on edit.
// Deriving from the name keeps the backend's existing sensitive-slug filter effective.
export function surveyInternalSlug(name: string): string {
  const slug = name
    .toLocaleLowerCase('tr')
    .replaceAll('ı', 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80)
    .replace(/-$/, '');
  return slug.length >= 2 ? slug : `interest-${crypto.randomUUID()}`;
}
