import type { Locale } from '../locale';
import type { View } from './admin-pages';

export const adminPageGuidance: Record<Locale, Record<View, string>> = {
  tr: {
    dashboard:
      'Bekleyen işleri ve platformun güncel durumunu izleyin. İlgili listeyi açmak için bir gösterge seçin.',
    users:
      'Kullanıcıyı adına veya kullanıcı adına göre bulun; hesabını, rozetlerini ve yaptırımlarını inceleyin.',
    locationChanges:
      'Üyelerin mevcut ve talep ettiği konumları karşılaştırın, gerekçelerini inceleyip karar verin.',
    reports:
      'Şikâyet edilen içeriği ve bildirim gerekçesini inceleyin; kararınızı gerekçesiyle kaydedin.',
    sanctions: 'Yürürlükteki yaptırımları inceleyin ve gerektiğinde gerekçe belirterek kaldırın.',
    appeals:
      'Üyelerin yaptırımlara yaptığı itirazları değerlendirin ve kararınızı gerekçesiyle bildirin.',
    audit:
      'Kayıtları kişi, tarih veya işlem sonucuna göre filtreleyin. Ayrıntıları açarak işlem nedenlerini ve değişiklikleri inceleyin.',
    activity:
      'İl ve ilçe yöneticilerinin kararlarını, değişikliklerini ve işlem sonuçlarını ayrıntılı inceleyin.',
    suspicious:
      'İzin verilmeyen dosya yükleme girişimlerini kullanıcı ve istek ayrıntılarıyla inceleyin.',
    organizations: 'Kuruluş başvurularını değerlendirin; aktif kuruluşların durumunu yönetin.',
    businesses: 'İşletme başvurularını inceleyin; aktif işletmeleri bulun ve durumlarını yönetin.',
    institutions: 'Kurum başvurularını inceleyin; aktif kurumları bulun ve durumlarını yönetin.',
    communityGroup:
      'Platform grup temsilcisi başvurularını inceleyin; atanmış temsilcileri görün ve gerektiğinde yetkilerini kaldırın.',
    communityProvince:
      'İl yöneticiliği başvurularını değerlendirin; atanmış yöneticileri, işlem geçmişlerini ve yetkilerini yönetin.',
    communityDistrict:
      'İlçe yöneticiliği başvurularını değerlendirin; atanmış yöneticileri, işlem geçmişlerini ve yetkilerini yönetin.',
    groups:
      'Onay bekleyen grupları değerlendirin. Mevcut grupları yönetmek için Tüm kayıtlar sekmesini açın.',
    groupCategories:
      'Eski grup kategorilerini yönetin. Yeni gruplar Anket / İlgi Alanları bölümündeki platform ilgi kategorilerini ve alanlarını kullanır.',
    events:
      'Onay bekleyen etkinlikleri değerlendirin. Mevcut etkinlikleri yönetmek için Tüm kayıtlar sekmesini açın.',
    eventCategories:
      'Etkinlik oluştururken seçilebilen kategorileri, sıralamalarını ve görünürlüklerini düzenleyin.',
    premium:
      'Üyelik planlarının durumunu ve standart/Premium hesapların kullanım sınırlarını düzenleyin.',
    badges:
      'Rozet görselini, açıklamasını ve kazanma koşulunu belirleyin; mevcut rozetleri düzenleyin.',
    survey: 'İlgi alanlarını ve üyelerin yanıtladığı anket sorularını düzenleyin.',
    news: 'Yetki alanınızdaki haberleri inceleyin; kararlarınızı gerekçesiyle kaydedin. Kendi haberiniz için başka bir yöneticinin onayı gerekir.',
    systemMessages:
      'Hedef kitlenizi seçin, mesajınızı hazırlayın ve üyelere sistem mesajı gönderin.',
    chatRules: 'Sohbet kurallarını ve uygulanacak moderasyon ayarlarını düzenleyin.',
  },
  en: {
    dashboard: 'Monitor pending work and platform activity. Select a metric to open its list.',
    users: 'Find members by name or username; review their account, badges and sanctions.',
    locationChanges:
      'Compare current and requested locations, review the reasons and record your decision.',
    reports:
      'Review reported content and the report reason; record a decision with an explanation.',
    sanctions: 'Review active sanctions and revoke them with a reason when appropriate.',
    appeals: 'Review member appeals against sanctions and explain your decision.',
    audit: 'Review administrative actions in chronological order.',
    activity: 'Review regional managers’ decisions, changes and operation outcomes.',
    suspicious: 'Review blocked file uploads with member and request details.',
    organizations: 'Review organization applications and manage active organizations.',
    businesses: 'Review business applications and manage active businesses.',
    institutions: 'Review institution applications and manage active institutions.',
    communityGroup: 'Review applications and manage platform-appointed group representatives.',
    communityProvince:
      'Review applications, active province managers, permissions and activity history.',
    communityDistrict:
      'Review applications, active district managers, permissions and activity history.',
    groups: 'Review groups awaiting approval. Open All records to manage existing groups.',
    groupCategories:
      'Manage legacy categories. New groups use the platform catalog under Survey / Interests.',
    events: 'Review events awaiting approval. Open All records to manage existing events.',
    eventCategories:
      'Edit the categories available when creating events, their order and visibility.',
    premium:
      'Manage membership plan availability and usage limits for standard and Premium accounts.',
    badges: 'Set badge images, descriptions and earning requirements; edit existing badges.',
    survey: 'Manage interests and the survey questions members answer.',
    news: 'Review reports within your scope and record a reason for each decision. Another administrator must review your own reports.',
    systemMessages:
      'Choose your audience, compose your message and send a system message to members.',
    chatRules: 'Edit chat rules and moderation settings.',
  },
  de: {
    dashboard:
      'Offene Aufgaben und Plattformaktivität verfolgen. Eine Kennzahl öffnet die zugehörige Liste.',
    users: 'Mitglieder nach Name oder Benutzername suchen; Konto, Abzeichen und Sanktionen prüfen.',
    locationChanges:
      'Aktuellen und beantragten Standort vergleichen, Begründung prüfen und entscheiden.',
    reports: 'Gemeldeten Inhalt und Meldegrund prüfen; eine begründete Entscheidung dokumentieren.',
    sanctions: 'Aktive Sanktionen prüfen und bei Bedarf mit Begründung aufheben.',
    appeals: 'Einsprüche gegen Sanktionen prüfen und die Entscheidung begründen.',
    audit: 'Verwaltungsaktionen in zeitlicher Reihenfolge prüfen.',
    activity: 'Entscheidungen, Änderungen und Ergebnisse regionaler Verwalter prüfen.',
    suspicious: 'Blockierte Datei-Uploads mit Benutzer- und Anfragedaten prüfen.',
    organizations: 'Organisationsanträge prüfen und aktive Organisationen verwalten.',
    businesses: 'Unternehmensanträge prüfen und aktive Unternehmen verwalten.',
    institutions: 'Institutionsanträge prüfen und aktive Institutionen verwalten.',
    communityGroup: 'Bewerbungen und von der Plattform ernannte Gruppenvertreter verwalten.',
    communityProvince: 'Bewerbungen, aktive Provinzverwalter, Befugnisse und Aktivitäten prüfen.',
    communityDistrict: 'Bewerbungen, aktive Bezirksverwalter, Befugnisse und Aktivitäten prüfen.',
    groups: 'Gruppen zur Freigabe prüfen. Vorhandene Gruppen unter Alle Einträge verwalten.',
    groupCategories:
      'Alte Kategorien verwalten. Neue Gruppen verwenden den Katalog unter Umfrage / Interessen.',
    events:
      'Veranstaltungen zur Freigabe prüfen. Vorhandene Veranstaltungen unter Alle Einträge verwalten.',
    eventCategories: 'Veranstaltungskategorien, ihre Reihenfolge und Sichtbarkeit bearbeiten.',
    premium: 'Mitgliedschaftspläne und Nutzungslimits für Standard- und Premium-Konten verwalten.',
    badges:
      'Abzeichenbilder, Beschreibungen und Bedingungen festlegen; vorhandene Abzeichen bearbeiten.',
    survey: 'Interessen und Umfragefragen für Mitglieder bearbeiten.',
    news: 'Berichte im eigenen Zuständigkeitsbereich prüfen und Entscheidungen begründen. Eigene Berichte müssen andere Administratoren prüfen.',
    systemMessages:
      'Zielgruppe wählen, Nachricht verfassen und als Systemnachricht an Mitglieder senden.',
    chatRules: 'Chat-Regeln und Moderationseinstellungen bearbeiten.',
  },
};
