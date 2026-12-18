'use client';
import { PlanPreferences } from '../discover/plan-preferences';
import qrcode from 'qrcode-generator';
import { gpsInputs, calendarFile, attendanceStep } from '@sosyospark/contracts';

import { EventReviewsPanel } from '../reviews/reviews-panel';

import { UploadGuidance } from '../uploads/upload-guidance';

import { FilterSelect } from '../../components/filter-select';
import { SMALL_EVENT_MAX_CAPACITY } from '@sosyospark/contracts';
import {
  EventVenueFields,
  SimpleEventSchedule,
  memberSchedule,
  memberEventCopy,
} from './event-form-fields';

import type {
  DmConversation,
  Event,
  EventAttendanceMode,
  EventCategory,
  EventCheckInSession,
  EventDiscoverCalendarItem,
  EventJoinCta,
  EventHostingMode,
  EventOrganizerGroup,
  EventParticipant,
  EventTicket,
  Post,
} from '@sosyospark/contracts';
import Link from 'next/link';
import { useContinuation } from '../use-continuation';
import { eventLocalDay } from '@sosyospark/contracts';
import { useRef, useEffect, useState, type FormEvent } from 'react';
import { EventCard } from '../../components/entity-cards';
import { formatDate, formatDateTime } from '../../components/format';
import {
  IconCalendar,
  IconBuilding,
  IconCheckCircle,
  IconClose,
  IconMapPin,
  IconArrowLeft,
  IconChevronRight,
  IconPlus,
  IconQr,
  IconSettings,
  IconTicket,
  IconUsers,
} from '../../components/icons';
import { StatusBadge } from '../../components/status-badge';
import {
  CardSkeleton,
  EmptyBlock,
  ErrorBlock,
  ForbiddenBlock,
  InlineAlert,
  Note,
  PageContainer,
  PageHeader,
  Panel,
  PanelBody,
  PanelHead,
  RetryButton,
  RowSkeleton,
  StatusTag,
  TabNav,
  UserAvatar,
} from '../../components/ui';
import {
  authPath,
  eventCheckInPath,
  eventManagePath,
  eventPath,
  organizationPath,
  ticketPath,
} from '../auth/routes';
import { getMessages, type Locale } from '../locale';
import { fetchClientSession } from '../auth/client-session';
import { PostCard } from '../feed/post-card';
import { BookmarkButton } from '../saved/bookmark-button';
import { RecommendationRail } from '../recommendations/recommendation-rail';
import { EventHostingRoundSetup, hostingModeText } from '../event-hosting/event-hosting-pages';
import { ChatApiError } from '../chat/chat-safety';
import { fetchConversations, openEventConversation } from '../messages/dm-api';
import { EventThreadPanel } from '../messages/dm-thread';
import {
  cancelEventParticipant,
  checkInEvent,
  clearEventCover,
  confirmAttendance,
  createEvent,
  DEFAULT_EVENT_COVER,
  endInstantEvent,
  EventsApiError,
  fetchDiscoverCalendar,
  fetchCalendarAgenda,
  fetchEvent,
  fetchEventCategories,
  fetchEventOrganizerGroups,
  fetchEventPosts,
  fetchEventParticipants,
  fetchEvents,
  fetchMyEvents,
  fetchTicket,
  fetchTicketQr,
  fetchTickets,
  joinEvent,
  markPresent,
  openCheckInSession,
  startAttendanceCode,
  submitEvent,
  updateEvent,
  uploadEventCover,
  verifyAttendanceCode,
} from './events-api';

const copy = {
  tr: {
    title: 'Etkinlikler',
    lead: 'Konumuna uygun ücretsiz yerel etkinlikler.',
    create: 'Etkinlik oluştur',
    mine: 'Etkinliklerim',
    myCalendar: 'Takvimim',
    tickets: 'Biletlerim',
    empty: 'Konumuna uygun yayınlanmış etkinlik yok.',
    emptyMine: 'Henüz etkinliğin veya katılımın yok.',
    emptyTickets: 'Henüz biletin yok.',
    detail: 'Etkinliği gör',
    category: 'Kategori',
    allCategories: 'Tüm kategoriler',
    scope: 'Kapsam',
    scopeDistrict: 'İlçe',
    scopeProvince: 'İl',
    titleLabel: 'Başlık',
    description: 'Açıklama',
    capacity: 'Kontenjan',
    startsAt: 'Başlangıç',
    endsAt: 'Bitiş',
    deadline: 'Kayıt son tarihi',
    venue: 'Mekân',
    address: 'Adres',
    publicList: 'Katılımcı listesi herkese açık olsun',
    organizer: 'Organizatör',
    organizerUser: 'Kendi adıma',
    organizerGroup: 'Grup adına',
    organizerOwner: 'Sahip',
    organizerGroupAdmin: 'Grup yöneticisi',
    organizerRepresentative: 'Grup temsilcisi',
    organizerAdmin: 'Platform yönetimi',
    groupSlug: 'Grup adresi (slug)',
    save: 'Kaydet',
    saving: 'Kaydediliyor',
    created: 'Etkinlik taslak olarak oluşturuldu. Onaya gönderebilirsin.',
    createLead: 'Kullanıcı ve grup etkinlikleri yönetim onayından sonra yayınlanır.',
    scheduledEvent: 'Planlı Etkinlik',
    scheduledEventDescription: 'Tarihi ve saati belli, önceden planlanan bir etkinlik oluştur.',
    instantEvent: 'Anlık Buluşma',
    instantEventDescription:
      'Şu anda bir şeyler yapıyorsan çevrendekileri sana katılmaya davet et.',
    durationQuestion: 'Sence ne kadar sürecek?',
    instantActive: 'Şimdi aktif',
    instantEnded: 'Buluşma sona erdi',
    instantMinutesLeft: '{n} dk kaldı',
    endInstant: 'Buluşmayı Sonlandır',
    join: 'Katıl',
    submit: 'Onaya gönder',
    manage: 'Yönet',
    checkIn: 'Bilet doğrula',
    checkInLead: 'Katılımcının kişisel bilet kodunu okut veya yapıştır.',
    participants: 'Katılımcılar',
    postsTitle: 'Paylaşımlar',
    postsEmpty: 'Bu etkinlik için henüz paylaşım yok.',
    waitlist: 'Yedek liste',
    cancel: 'Katılımı iptal et',
    openSession: 'Bilet tarama oturumu aç',
    sessionOpen: 'Bilet tarama oturumu açıldı.',
    token: 'Bilet kodu',
    scan: 'Bileti doğrula',
    ticketCode: 'Bilet kodu',
    ticketLead: 'Bu kod etkinlik girişinde okutulur.',
    status: 'Durum',
    remaining: 'kontenjan kaldı',
    participantsPrivate: 'Katılımcı listesi bu etkinlikte gizli.',
    waitlistNote: 'Kontenjan doldu. Katılırsan yedek listeye eklenirsin.',
    pendingNote: 'Etkinlik yönetim onayı bekliyor.',
    changesNote: 'Yönetim düzeltme istedi. Bilgileri güncelleyip yeniden gönder.',
    rejectedNote: 'Etkinlik başvurusu reddedildi.',
    cancelledNote: 'Etkinlik iptal edildi.',
    ticketAction: 'Bileti gör',
    error: 'Etkinlik işlemi tamamlanamadı.',
    calendar: 'Takvim',
    listView: 'Liste',
    agenda: 'Günün etkinlikleri',
    free: 'Ücretsiz',
    paid: 'Ücretli',
    paidSoon: 'Ücretli etkinlikler henüz açılmadı.',
    joinedMine: 'Katıldıklarım',
    summary: 'Kısa açıklama',
    agendaLabel: 'Program / içerik',
    notes: 'Katılımcının bilmesi gerekenler',
    contactName: 'İletişim adı',
    contactPhone: 'Telefon',
    contactEmail: 'E-posta',
    contactWeb: 'Web / bağlantı',
    startDate: 'Başlangıç tarihi',
    startTime: 'Başlangıç saati',
    endDate: 'Bitiş tarihi',
    endTime: 'Bitiş saati',
    deadlineTime: 'Kayıt son saati',
    basics: 'Temel bilgiler',
    content: 'Etkinlik içeriği',
    when: 'Tarih ve saat',
    where: 'Konum',
    participation: 'Katılım',
    contact: 'İletişim',
    next: 'Devam',
    back: 'Geri',
    waitlistHint: 'Kontenjan dolunca yedek listeye alınır.',
    locationLocked: 'Etkinlik konumun, hesabındaki il / ilçeye göre kaydedilir.',
    joinWaitlist: 'Yedek sıraya gir',
    joined: 'Katılıyorsun ✓',
    presentCta: 'Buradayım 👋',
    presentSuccessTitle: 'Buradasın!',
    presentSuccessBody: 'Katılımın kaydedildi. Etkinliğin tadını çıkar.',
    presentState: 'Buradasın 👋',
    verifiedState: 'Katılımın doğrulandı ✓',
    goingCount: '{n} kişi katılıyor',
    hereCount: '{n} kişi burada',
    verifiedCount: '{n} doğrulanmış',
    attendanceMode: 'Katılım doğrulama',
    attendanceModeSelf: 'Buradayım yeterli',
    attendanceModeCode: 'Ortak QR / Kod',
    attendanceModeOrganizer: 'Organizatör doğrulaması',
    attendanceModeTicket: 'Bilet QR kontrolü',
    startCode: 'Katılım kodunu başlat',
    codeReady: 'Katılım kodu',
    enterCode: 'Katılım kodu',
    verifyCode: 'Kodu doğrula',
    confirmAttendance: 'Katılımı doğrula',
    verifyParticipants: 'Katılımcıları Doğrula',
    attendingLabel: 'Katılıyor',
    hereLabel: 'Buradayım',
    verifiedLabel: 'Doğrulandı',
    waitlisted: 'Yedek sıradasın',
    capacityFull: 'Kapasite Dolu',
    registrationClosed: 'Kayıt Süresi Doldu',
    eventCancelled: 'Etkinlik İptal Edildi',
    eventCompleted: 'Etkinlik Tamamlandı',
    freeLabel: 'Ücretsiz',
    paidLabel: 'Ücretli',
    province: 'İl',
    district: 'İlçe',
    selectDay: 'Bir gün seç',
    agendaEmpty: 'Bu günde yayınlanmış etkinlik yok.',
    aboutEvent: 'Etkinlik hakkında',
    whatHappens: 'Neler yapılacak?',
    eventContent: 'Etkinlik içeriği',
    program: 'Program',
    participationInfo: 'Katılım bilgileri',
    locationSection: 'Konum',
    officialVenueTitle: 'Resmî Etkinlik Mekânı',
    officialVenueLead: 'Bu etkinlik SosyoSpark’ta bu mekânla resmî olarak eşleştirildi.',
    participantBenefit: 'Katılımcı avantajı',
    facilities: 'Mekân imkânları',
    facilityInternet: 'Ücretsiz internet',
    facilityAirConditioning: 'Klima',
    facilityKidsArea: 'Çocuk alanı',
    facilityMusic: 'Müzik',
    facilityWaiter: 'Masa servisi',
    facilitySelfService: 'Self servis',
    cancelParticipation: 'Katılımımı iptal et',
    moreEvents: '+{n} etkinlik',
    manageForbidden: 'Bu etkinliği yönetme yetkin yok.',
    attendanceHelpSelf: 'Etkinlik saatinde “Buradayım” ile katılımını kaydedebilirsin.',
    attendanceHelpCode: 'Organizatörün paylaştığı katılım koduyla doğrulama yapılır.',
    attendanceHelpOrganizer: 'Katılım, organizatör tarafından doğrulanır.',
    attendanceHelpTicket: 'Girişte bilet QR kodun okutulur.',
    spotsLeft: 'kalan kontenjan',
    today: 'Bugün',
    step: 'Adım',
    coverImage: 'Kapak görseli',
    coverImageHint: 'Etkinliğin için yatay kapak görseli seç (JPG, PNG veya WebP, maks. 5MB).',
    uploadCover: 'Görsel yükle',
    changeCover: 'Görseli değiştir',
    removeCover: 'Kapağı kaldır',
    coverUpdated: 'Kapak görseli güncellendi.',
    coverRemoved: 'Kapak görseli kaldırıldı.',
    categoryLabels: {
      community: 'Topluluk',
      sports: 'Spor',
      culture: 'Kültür',
      education: 'Eğitim',
      'children-and-family': 'Çocuk ve aile',
      volunteering: 'Gönüllülük',
    } as Record<string, string>,
  },
  en: {
    title: 'Events',
    lead: 'Free local events available in your location.',
    create: 'Create event',
    mine: 'My events',
    myCalendar: 'My calendar',
    tickets: 'My tickets',
    empty: 'No published events for your location.',
    emptyMine: 'You have no events or participations yet.',
    emptyTickets: 'You have no tickets yet.',
    detail: 'View event',
    category: 'Category',
    allCategories: 'All categories',
    scope: 'Scope',
    scopeDistrict: 'District',
    scopeProvince: 'Province',
    titleLabel: 'Title',
    description: 'Description',
    capacity: 'Capacity',
    startsAt: 'Starts',
    endsAt: 'Ends',
    deadline: 'Registration deadline',
    venue: 'Venue',
    address: 'Address',
    publicList: 'Make the participant list public',
    organizer: 'Organizer',
    organizerUser: 'As myself',
    organizerGroup: 'On behalf of a group',
    organizerOwner: 'Owner',
    organizerGroupAdmin: 'Group admin',
    organizerRepresentative: 'Group representative',
    organizerAdmin: 'Platform admin',
    groupSlug: 'Group slug',
    save: 'Save',
    saving: 'Saving',
    created: 'The event was created as a draft. You can submit it for approval.',
    createLead: 'User and group events are published after admin approval.',
    scheduledEvent: 'Scheduled event',
    scheduledEventDescription: 'Create an event with a planned date and time.',
    instantEvent: 'Instant meetup',
    instantEventDescription: 'Invite people nearby to join what you are doing right now.',
    durationQuestion: 'How long do you think it will take?',
    instantActive: 'Active now',
    instantEnded: 'Meetup ended',
    instantMinutesLeft: '{n} min left',
    endInstant: 'End meetup',
    join: 'Join',
    submit: 'Submit for approval',
    manage: 'Manage',
    checkIn: 'Verify ticket',
    checkInLead: 'Scan the personal ticket code or paste it here.',
    participants: 'Participants',
    postsTitle: 'Posts',
    postsEmpty: 'No posts for this event yet.',
    waitlist: 'Waitlist',
    cancel: 'Cancel participation',
    openSession: 'Open ticket scan session',
    sessionOpen: 'Ticket scan session is open.',
    token: 'Ticket code',
    scan: 'Verify ticket',
    ticketCode: 'Ticket code',
    ticketLead: 'This code is scanned at the event entrance.',
    status: 'Status',
    remaining: 'spots left',
    participantsPrivate: 'The participant list is private for this event.',
    waitlistNote: 'This event is full. Joining adds you to the waitlist.',
    pendingNote: 'This event is waiting for admin approval.',
    changesNote: 'The admin team requested changes. Update the details and submit again.',
    rejectedNote: 'This event application was rejected.',
    cancelledNote: 'This event was cancelled.',
    ticketAction: 'View ticket',
    error: 'Event action could not be completed.',
    calendar: 'Calendar',
    listView: 'List',
    agenda: "That day's events",
    free: 'Free',
    paid: 'Paid',
    paidSoon: 'Paid events are not available yet.',
    joinedMine: 'Joined',
    summary: 'Short summary',
    agendaLabel: 'Programme',
    notes: 'What attendees should know',
    contactName: 'Contact name',
    contactPhone: 'Phone',
    contactEmail: 'Email',
    contactWeb: 'Website / link',
    startDate: 'Start date',
    startTime: 'Start time',
    endDate: 'End date',
    endTime: 'End time',
    deadlineTime: 'Registration deadline time',
    basics: 'Basics',
    content: 'Event content',
    when: 'Date and time',
    where: 'Location',
    participation: 'Attendance',
    contact: 'Contact',
    next: 'Continue',
    back: 'Back',
    waitlistHint: 'If the event is full, new joins go to the waitlist.',
    locationLocked: 'The event is saved in the province and district on your account.',
    joinWaitlist: 'Join waitlist',
    joined: 'You’re going ✓',
    presentCta: 'I’m here 👋',
    presentSuccessTitle: 'You’re here!',
    presentSuccessBody: 'Your attendance is saved. Enjoy the event.',
    presentState: 'You’re here 👋',
    verifiedState: 'Attendance verified ✓',
    goingCount: '{n} going',
    hereCount: '{n} here',
    verifiedCount: '{n} verified',
    attendanceMode: 'Attendance verification',
    attendanceModeSelf: 'I’m here is enough',
    attendanceModeCode: 'Shared QR / code',
    attendanceModeOrganizer: 'Organizer confirmation',
    attendanceModeTicket: 'Ticket QR check',
    startCode: 'Start attendance code',
    codeReady: 'Attendance code',
    enterCode: 'Attendance code',
    verifyCode: 'Verify code',
    confirmAttendance: 'Confirm attendance',
    verifyParticipants: 'Verify participants',
    attendingLabel: 'Going',
    hereLabel: 'Here',
    verifiedLabel: 'Verified',
    waitlisted: 'You’re waitlisted',
    capacityFull: 'Capacity full',
    registrationClosed: 'Registration closed',
    eventCancelled: 'Event cancelled',
    eventCompleted: 'Event completed',
    freeLabel: 'Free',
    paidLabel: 'Paid',
    province: 'Province',
    district: 'District',
    selectDay: 'Pick a day',
    agendaEmpty: 'No published events on this day.',
    aboutEvent: 'About the event',
    whatHappens: 'What will happen?',
    eventContent: 'Event content',
    program: 'Programme',
    participationInfo: 'Attendance details',
    locationSection: 'Location',
    officialVenueTitle: 'Official Event Venue',
    officialVenueLead: 'This is the venue officially assigned to this event on SosyoSpark.',
    participantBenefit: 'Participant benefit',
    facilities: 'Venue facilities',
    facilityInternet: 'Free internet',
    facilityAirConditioning: 'Air conditioning',
    facilityKidsArea: 'Kids area',
    facilityMusic: 'Music',
    facilityWaiter: 'Table service',
    facilitySelfService: 'Self service',
    cancelParticipation: 'Cancel my participation',
    moreEvents: '+{n} events',
    manageForbidden: 'You are not allowed to manage this event.',
    attendanceHelpSelf: 'You can mark yourself present around the event time.',
    attendanceHelpCode: 'Attendance is verified with the organizer’s shared code.',
    attendanceHelpOrganizer: 'The organizer confirms attendance.',
    attendanceHelpTicket: 'Your ticket QR is scanned at the entrance.',
    spotsLeft: 'spots left',
    today: 'Today',
    step: 'Step',
    coverImage: 'Cover image',
    coverImageHint: 'Choose a landscape cover image for your event (JPG, PNG or WebP, max 5MB).',
    uploadCover: 'Upload image',
    changeCover: 'Change image',
    removeCover: 'Remove cover',
    coverUpdated: 'Cover image updated.',
    coverRemoved: 'Cover image removed.',
    categoryLabels: {
      community: 'Community',
      sports: 'Sports',
      culture: 'Culture',
      education: 'Education',
      'children-and-family': 'Children and family',
      volunteering: 'Volunteering',
    } as Record<string, string>,
  },
  de: {
    title: 'Veranstaltungen',
    lead: 'Kostenlose lokale Veranstaltungen an deinem Standort.',
    create: 'Veranstaltung erstellen',
    mine: 'Meine Veranstaltungen',
    myCalendar: 'Mein Kalender',
    tickets: 'Meine Tickets',
    empty: 'Keine veröffentlichten Veranstaltungen für deinen Standort.',
    emptyMine: 'Du hast noch keine Veranstaltungen oder Teilnahmen.',
    emptyTickets: 'Du hast noch keine Tickets.',
    detail: 'Veranstaltung ansehen',
    category: 'Kategorie',
    allCategories: 'Alle Kategorien',
    scope: 'Umfang',
    scopeDistrict: 'Bezirk',
    scopeProvince: 'Provinz',
    titleLabel: 'Titel',
    description: 'Beschreibung',
    capacity: 'Kapazität',
    startsAt: 'Beginn',
    endsAt: 'Ende',
    deadline: 'Anmeldeschluss',
    venue: 'Ort',
    address: 'Adresse',
    publicList: 'Teilnehmerliste öffentlich machen',
    organizer: 'Organisator',
    organizerUser: 'Als ich selbst',
    organizerGroup: 'Im Namen einer Gruppe',
    organizerOwner: 'Inhaber',
    organizerGroupAdmin: 'Gruppenadministrator',
    organizerRepresentative: 'Gruppenvertretung',
    organizerAdmin: 'Plattform-Verwaltung',
    groupSlug: 'Gruppen-Slug',
    save: 'Speichern',
    saving: 'Wird gespeichert',
    created: 'Die Veranstaltung wurde als Entwurf erstellt und kann eingereicht werden.',
    createLead: 'Nutzer- und Gruppenveranstaltungen werden nach Freigabe veröffentlicht.',
    scheduledEvent: 'Geplante Veranstaltung',
    scheduledEventDescription: 'Erstelle eine Veranstaltung mit festem Datum und fester Uhrzeit.',
    instantEvent: 'Spontanes Treffen',
    instantEventDescription: 'Lade Menschen in deiner Nähe ein, jetzt mitzumachen.',
    durationQuestion: 'Wie lange wird es deiner Meinung nach dauern?',
    instantActive: 'Jetzt aktiv',
    instantEnded: 'Treffen beendet',
    instantMinutesLeft: 'Noch {n} Min.',
    endInstant: 'Treffen beenden',
    join: 'Teilnehmen',
    submit: 'Zur Freigabe senden',
    manage: 'Verwalten',
    checkIn: 'Ticket prüfen',
    checkInLead: 'Scanne den persönlichen Ticketcode oder füge ihn hier ein.',
    participants: 'Teilnehmer',
    postsTitle: 'Beiträge',
    postsEmpty: 'Zu dieser Veranstaltung gibt es noch keine Beiträge.',
    waitlist: 'Warteliste',
    cancel: 'Teilnahme stornieren',
    openSession: 'Ticket-Scan öffnen',
    sessionOpen: 'Ticket-Scan ist offen.',
    token: 'Ticketcode',
    scan: 'Ticket prüfen',
    ticketCode: 'Ticketcode',
    ticketLead: 'Dieser Code wird am Eingang gescannt.',
    status: 'Status',
    remaining: 'Plätze frei',
    participantsPrivate: 'Die Teilnehmerliste ist für diese Veranstaltung privat.',
    waitlistNote: 'Die Veranstaltung ist voll. Bei Teilnahme kommst du auf die Warteliste.',
    pendingNote: 'Diese Veranstaltung wartet auf die Freigabe.',
    changesNote:
      'Die Verwaltung hat Änderungen angefordert. Bitte aktualisieren und erneut senden.',
    rejectedNote: 'Dieser Veranstaltungsantrag wurde abgelehnt.',
    cancelledNote: 'Diese Veranstaltung wurde abgesagt.',
    ticketAction: 'Ticket ansehen',
    error: 'Veranstaltungsaktion konnte nicht abgeschlossen werden.',
    calendar: 'Kalender',
    listView: 'Liste',
    agenda: 'Events an diesem Tag',
    free: 'Kostenlos',
    paid: 'Kostenpflichtig',
    paidSoon: 'Kostenpflichtige Events sind noch nicht verfügbar.',
    joinedMine: 'Teilgenommen',
    summary: 'Kurzbeschreibung',
    agendaLabel: 'Programm',
    notes: 'Was Teilnehmende wissen sollten',
    contactName: 'Kontaktname',
    contactPhone: 'Telefon',
    contactEmail: 'E-Mail',
    contactWeb: 'Website / Link',
    startDate: 'Startdatum',
    startTime: 'Startzeit',
    endDate: 'Enddatum',
    endTime: 'Endzeit',
    deadlineTime: 'Anmeldeschluss Uhrzeit',
    basics: 'Grundlagen',
    content: 'Inhalt',
    when: 'Datum und Uhrzeit',
    where: 'Ort',
    participation: 'Teilnahme',
    contact: 'Kontakt',
    next: 'Weiter',
    back: 'Zurück',
    waitlistHint: 'Ist die Veranstaltung voll, kommst du auf die Warteliste.',
    locationLocked:
      'Die Veranstaltung wird in der Provinz und dem Bezirk deines Kontos gespeichert.',
    joinWaitlist: 'Zur Warteliste',
    joined: 'Du nimmst teil ✓',
    presentCta: 'Ich bin da 👋',
    presentSuccessTitle: 'Du bist da!',
    presentSuccessBody: 'Deine Teilnahme ist gespeichert. Viel Spaß.',
    presentState: 'Du bist da 👋',
    verifiedState: 'Teilnahme bestätigt ✓',
    goingCount: '{n} nehmen teil',
    hereCount: '{n} sind da',
    verifiedCount: '{n} bestätigt',
    attendanceMode: 'Teilnahmebestätigung',
    attendanceModeSelf: '„Ich bin da“ reicht',
    attendanceModeCode: 'Gemeinsamer QR / Code',
    attendanceModeOrganizer: 'Bestätigung durch Organisator',
    attendanceModeTicket: 'Ticket-QR-Prüfung',
    startCode: 'Teilnahmencode starten',
    codeReady: 'Teilnahmencode',
    enterCode: 'Teilnahmencode',
    verifyCode: 'Code bestätigen',
    confirmAttendance: 'Teilnahme bestätigen',
    verifyParticipants: 'Teilnehmer bestätigen',
    attendingLabel: 'Nimmt teil',
    hereLabel: 'Ist da',
    verifiedLabel: 'Bestätigt',
    waitlisted: 'Du bist auf der Warteliste',
    capacityFull: 'Ausgebucht',
    registrationClosed: 'Anmeldung geschlossen',
    eventCancelled: 'Veranstaltung abgesagt',
    eventCompleted: 'Veranstaltung beendet',
    freeLabel: 'Kostenlos',
    paidLabel: 'Kostenpflichtig',
    province: 'Provinz',
    district: 'Bezirk',
    selectDay: 'Tag wählen',
    agendaEmpty: 'An diesem Tag keine veröffentlichten Veranstaltungen.',
    aboutEvent: 'Über die Veranstaltung',
    whatHappens: 'Was passiert?',
    eventContent: 'Inhalt',
    program: 'Programm',
    participationInfo: 'Teilnahmeinfos',
    locationSection: 'Ort',
    officialVenueTitle: 'Offizieller Veranstaltungsort',
    officialVenueLead: 'Dieser Ort ist der Veranstaltung auf SosyoSpark offiziell zugeordnet.',
    participantBenefit: 'Vorteil für Teilnehmende',
    facilities: 'Ausstattung',
    facilityInternet: 'Kostenloses Internet',
    facilityAirConditioning: 'Klimaanlage',
    facilityKidsArea: 'Kinderbereich',
    facilityMusic: 'Musik',
    facilityWaiter: 'Tischservice',
    facilitySelfService: 'Selbstbedienung',
    cancelParticipation: 'Teilnahme stornieren',
    moreEvents: '+{n} Termine',
    manageForbidden: 'Du darfst diese Veranstaltung nicht verwalten.',
    attendanceHelpSelf: 'Du kannst dich zur Veranstaltungszeit als anwesend markieren.',
    attendanceHelpCode: 'Die Teilnahme wird mit dem geteilten Code bestätigt.',
    attendanceHelpOrganizer: 'Der Organisator bestätigt die Teilnahme.',
    attendanceHelpTicket: 'Dein Ticket-QR wird am Eingang gescannt.',
    spotsLeft: 'freie Plätze',
    today: 'Heute',
    step: 'Schritt',
    coverImage: 'Titelbild',
    coverImageHint: 'Wähle ein Querformat-Titelbild für dein Event (JPG, PNG oder WebP, max. 5MB).',
    uploadCover: 'Bild hochladen',
    changeCover: 'Bild ändern',
    removeCover: 'Titelbild entfernen',
    coverUpdated: 'Titelbild aktualisiert.',
    coverRemoved: 'Titelbild entfernt.',
    categoryLabels: {
      community: 'Community',
      sports: 'Sport',
      culture: 'Kultur',
      education: 'Bildung',
      'children-and-family': 'Kinder und Familie',
      volunteering: 'Ehrenamt',
    } as Record<string, string>,
  },
} as const;

type EventCopy = (typeof copy)[Locale];

/**
 * Categories are seeded with translation keys. Unknown slugs must still read as
 * words rather than leaking `events.categories.*` into the UI.
 */
function categoryLabel(t: EventCopy, category: Pick<EventCategory, 'slug' | 'nameKey'>): string {
  const known = t.categoryLabels[category.slug];
  if (known) return known;
  const fallback = category.nameKey.split('.').pop() ?? category.slug;
  return fallback
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .replace(/^./, (char) => char.toUpperCase());
}

export function eventCategoryDisplay(locale: Locale, slug: string, nameKey?: string): string {
  return categoryLabel(copy[locale], { slug, nameKey: nameKey ?? slug });
}

const eventFormErrors = {
  tr: {
    invalid: 'Lütfen işaretli alanı kontrol et.',
    required: 'Bu alan zorunludur.',
    categoryMissing: 'Geçerli ve aktif bir etkinlik kategorisi seç.',
    organizerForbidden: 'Bu grup adına etkinlik oluşturma veya yönetme yetkin yok.',
    groupDistrict: 'İlçe kapsamı için ilçesi bulunan bir grup seç.',
    endBeforeStart: 'Bitiş tarihi başlangıçtan sonra olmalıdır.',
    deadlineAfterStart: 'Kayıt son tarihi başlangıçtan sonra olamaz.',
    venueRequired: 'Doğrudan mekân seçildiğinde mekân adı zorunludur.',
    fields: {
      title: 'Başlık',
      description: 'Açıklama',
      categorySlug: 'Kategori',
      groupSlug: 'Organizatör grubu',
      capacity: 'Kontenjan',
      startsAt: 'Başlangıç',
      endsAt: 'Bitiş',
      registrationDeadline: 'Kayıt son tarihi',
      venueName: 'Mekân',
      contactEmail: 'E-posta',
      contactUrl: 'Web / bağlantı',
    } as Record<string, string>,
  },
  en: {
    invalid: 'Please check the highlighted field.',
    required: 'This field is required.',
    categoryMissing: 'Select a valid, active event category.',
    organizerForbidden: 'You cannot create or manage events for this group.',
    groupDistrict: 'Select a group with a district for a district event.',
    endBeforeStart: 'The end must be after the start.',
    deadlineAfterStart: 'The registration deadline cannot be after the start.',
    venueRequired: 'A venue name is required for a direct venue event.',
    fields: {
      title: 'Title',
      description: 'Description',
      categorySlug: 'Category',
      groupSlug: 'Organizer group',
      capacity: 'Capacity',
      startsAt: 'Start',
      endsAt: 'End',
      registrationDeadline: 'Registration deadline',
      venueName: 'Venue',
      contactEmail: 'Email',
      contactUrl: 'Website / link',
    } as Record<string, string>,
  },
  de: {
    invalid: 'Bitte prüfe das markierte Feld.',
    required: 'Dieses Feld ist erforderlich.',
    categoryMissing: 'Wähle eine gültige, aktive Veranstaltungskategorie.',
    organizerForbidden: 'Du darfst für diese Gruppe keine Veranstaltungen verwalten.',
    groupDistrict: 'Wähle für eine Bezirksveranstaltung eine Gruppe mit Bezirk.',
    endBeforeStart: 'Das Ende muss nach dem Beginn liegen.',
    deadlineAfterStart: 'Die Anmeldefrist darf nicht nach dem Beginn liegen.',
    venueRequired: 'Bei einem direkten Veranstaltungsort ist ein Name erforderlich.',
    fields: {
      title: 'Titel',
      description: 'Beschreibung',
      categorySlug: 'Kategorie',
      groupSlug: 'Organisatorgruppe',
      capacity: 'Kapazität',
      startsAt: 'Beginn',
      endsAt: 'Ende',
      registrationDeadline: 'Anmeldefrist',
      venueName: 'Veranstaltungsort',
      contactEmail: 'E-Mail',
      contactUrl: 'Webseite / Link',
    } as Record<string, string>,
  },
} as const;

const eventLifecycleCopy = {
  tr: {
    readOnly:
      'Bu etkinliğin bilgileri ve kapağı artık düzenlenemez. Yetkili katılımcı işlemleri kendi süreleri içinde kullanılabilir.',
    sessionRequired:
      'Önce bilet tarama oturumu aç. Süresi dolduysa etkinliğin doğrulama saatlerini kontrol et.',
    windowClosed: 'Bilet tarama, başlangıçtan 6 saat önce açılır ve etkinlik bitişinde kapanır.',
    attendanceClosed: 'Katılım doğrulama süresi kapalı. Etkinlik saatlerini kontrol et.',
    used: 'Bu bilet daha önce kullanılmış. Aynı bilet tekrar doğrulanamaz.',
    invalid:
      'Bilet veya tarama oturumu geçersiz. Doğru etkinliğin güncel biletini kullandığını kontrol et; gerekirse yeni oturum aç.',
    forbidden: 'Bu etkinlik için işlem yetkin yok veya etkinlik artık erişilebilir değil.',
    signIn: 'Oturumun sona ermiş. Yeniden giriş yapıp tekrar dene.',
  },
  en: {
    readOnly:
      'Event information and cover can no longer be edited. Authorized participant actions remain available within their own time windows.',
    sessionRequired:
      'Open a ticket scan session first. If it has expired, check the event verification times.',
    windowClosed: 'Ticket scanning opens 6 hours before the start and closes at the event end.',
    attendanceClosed: 'The attendance verification window is closed. Check the event times.',
    used: 'This ticket has already been used and cannot be verified again.',
    invalid:
      'The ticket or scan session is invalid. Check that you have the current ticket for this event; open a new session if needed.',
    forbidden: 'You do not have permission for this event, or it is no longer available.',
    signIn: 'Your login session has expired. Sign in again and retry.',
  },
  de: {
    readOnly:
      'Veranstaltungsdaten und Titelbild können nicht mehr bearbeitet werden. Berechtigte Teilnehmeraktionen bleiben innerhalb ihrer eigenen Zeitfenster verfügbar.',
    sessionRequired:
      'Öffne zuerst eine Ticket-Scan-Sitzung. Prüfe bei Ablauf die Bestätigungszeiten der Veranstaltung.',
    windowClosed: 'Ticket-Scans sind ab 6 Stunden vor Beginn bis zum Veranstaltungsende möglich.',
    attendanceClosed:
      'Das Zeitfenster zur Teilnahmebestätigung ist geschlossen. Prüfe die Veranstaltungszeiten.',
    used: 'Dieses Ticket wurde bereits verwendet und kann nicht erneut bestätigt werden.',
    invalid:
      'Ticket oder Scan-Sitzung ungültig. Prüfe das aktuelle Ticket für diese Veranstaltung und öffne bei Bedarf eine neue Sitzung.',
    forbidden:
      'Du hast keine Berechtigung für diese Veranstaltung oder sie ist nicht mehr verfügbar.',
    signIn: 'Deine Anmeldung ist abgelaufen. Melde dich erneut an und versuche es noch einmal.',
  },
} as const;

function eventActionError(locale: Locale, caught: unknown, fallback: string): string {
  if (!(caught instanceof EventsApiError)) return fallback;
  const t = eventLifecycleCopy[locale];
  if (caught.code === 'EVENT_ENDED_READ_ONLY') return t.readOnly;
  if (caught.code === 'EVENT_CHECK_IN_WINDOW_CLOSED') return t.windowClosed;
  if (caught.code === 'EVENT_ATTENDANCE_WINDOW_CLOSED') return t.attendanceClosed;
  if (caught.code === 'EVENT_TICKET_USED') return t.used;
  if (caught.code === 'EVENT_TICKET_INVALID') return t.invalid;
  if (caught.status === 401) return t.signIn;
  if (caught.status === 403 || caught.status === 404) return t.forbidden;
  return fallback;
}

function AttendanceQr({ payload }: { payload: string }) {
  const qr = qrcode(0, 'M');
  qr.addData(payload);
  qr.make();
  const size = qr.getModuleCount();
  const cells: string[] = [];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) if (qr.isDark(y, x)) cells.push(`M${x} ${y}h1v1h-1z`);
  return (
    <svg
      role="img"
      aria-label="Etkinliğe katılım QR kodu"
      viewBox={`-4 -4 ${size + 8} ${size + 8}`}
      style={{
        width: 'min(100%,18rem)',
        display: 'block',
        margin: '1rem auto',
        background: 'white',
      }}
      shapeRendering="crispEdges"
    >
      <path fill="black" d={cells.join('')} />
    </svg>
  );
}
function AttendanceFields({
  t,
  event,
  hosting,
}: {
  t: EventCopy;
  event?: Event;
  hosting: EventHostingMode;
}) {
  const [mode, choose] = useState<string>(
    event?.gpsAttendance?.mode ?? event?.attendanceMode ?? 'self_present',
  );
  const gps = mode === 'gps' || mode === 'gps_qr';
  return (
    <fieldset className="ss-fieldset">
      <legend>{t.attendanceMode}</legend>
      <label className="ss-label">
        {t.attendanceMode}
        <select name="attendanceMode" value={mode} onChange={(e) => choose(e.target.value)}>
          <option value="self_present">{t.attendanceModeSelf}</option>
          <option value="event_code">{t.attendanceModeCode}</option>
          <option value="organizer">{t.attendanceModeOrganizer}</option>
          <option value="ticket">{t.attendanceModeTicket}</option>
          <option value="gps">GPS ile otomatik doğrulama</option>
          <option value="gps_qr">GPS ve etkinlik QR kodu</option>
        </select>
      </label>
      {gps ? (
        <>
          <p>
            {hosting !== 'direct_venue' ? 'Önce mekânı doğrudan belirleyin. ' : ''}Katılımcılar
            Android uygulamasında izin verip 10 dakika alanda kalır.{' '}
            {mode === 'gps_qr'
              ? 'Ardından etkinlik QR kodu da gerekir.'
              : 'Alternatif olarak etkinlik kodu veya düzenleyen onayı kullanılabilir.'}
          </p>
          <label className="ss-label">
            Etkinlik koordinatları
            <input
              name="gpsCoordinates"
              required
              maxLength={80}
              placeholder="40.651099, 35.816299"
              defaultValue={
                event?.gpsAttendance
                  ? `${event.gpsAttendance.latitude}, ${event.gpsAttendance.longitude}`
                  : ''
              }
            />
            <span className="ss-label__hint">
              Google Haritalar’da etkinlik noktasına sağ tıklayıp koordinatları kopyalayın. Bu nokta
              katılımcılara gösterilir.
            </span>
          </label>
          <label className="ss-label">
            Doğrulama mesafesi
            <select name="gpsRadius" defaultValue={String(event?.gpsAttendance?.radius ?? 50)}>
              {[50, 100, 250].map((n) => (
                <option key={n} value={n}>
                  {n} metre
                </option>
              ))}
            </select>
          </label>
        </>
      ) : null}
    </fieldset>
  );
}
function attendanceValues(form: FormData, hosting: EventHostingMode) {
  const mode = String(form.get('attendanceMode') ?? 'self_present');
  const gpsAttendance = gpsInputs(
    mode,
    String(form.get('gpsCoordinates') ?? ''),
    String(form.get('gpsRadius') ?? ''),
  );
  if (gpsAttendance && hosting !== 'direct_venue') throw new Error('GPS_DIRECT_VENUE_REQUIRED');
  return {
    gpsAttendance,
    attendanceMode: (gpsAttendance ? 'event_code' : mode) as EventAttendanceMode,
  };
}
function eventFormError(locale: Locale, caught: unknown, fallback: string): string {
  if (caught instanceof Error && caught.message.startsWith('Google Haritalar koordinatını'))
    return caught.message;
  if (caught instanceof Error && caught.message === 'GPS_DIRECT_VENUE_REQUIRED')
    return 'GPS için etkinlik mekânını doğrudan belirleyin.';
  if (caught instanceof EventsApiError && caught.code === 'EVENT_GPS_LOCKED')
    return 'Doğrulama süresi başladı. Konum veya yöntem değiştirilemez.';
  const codes =
    caught instanceof EventsApiError
      ? [caught.code, ...Object.values(caught.fieldErrors).flat()]
      : typeof caught === 'object' && caught !== null && 'issues' in caught
        ? (caught as { issues: { message: string }[] }).issues.map((issue) => issue.message)
        : [];
  if (codes.includes('EVENT_CAPACITY_MAX_FOUR')) return memberEventCopy[locale].capacity;
  if (codes.includes('EVENT_MEMBER_START_OUT_OF_RANGE')) return memberEventCopy[locale].dateRange;
  if (codes.includes('EVENT_HOSTING_EDIT_LOCKED')) return memberEventCopy[locale].locked;
  if (codes.includes('EVENT_CAPACITY_BELOW_PARTICIPANTS'))
    return memberEventCopy[locale].participantLimit;
  if (codes.includes('EVENT_DEFAULT_COVER_REQUIRED')) return memberEventCopy[locale].defaultCover;
  const actionError = eventActionError(locale, caught, fallback);
  if (actionError !== fallback) return actionError;
  const messages = eventFormErrors[locale];
  if (caught instanceof EventsApiError) {
    if (caught.code === 'EVENT_CATEGORY_NOT_FOUND') return messages.categoryMissing;
    if (caught.code === 'EVENT_ORGANIZER_FORBIDDEN') return messages.organizerForbidden;
    if (caught.code === 'EVENT_GROUP_DISTRICT_REQUIRED') return messages.groupDistrict;
    if (caught.code === 'EVENT_ENDS_BEFORE_START') return messages.endBeforeStart;
    if (caught.code === 'EVENT_REGISTRATION_AFTER_START') return messages.deadlineAfterStart;
    if (caught.code === 'EVENT_DIRECT_VENUE_REQUIRED') return messages.venueRequired;
    const [field, codes] = Object.entries(caught.fieldErrors)[0] ?? [];
    if (field) {
      const label = messages.fields[field] ?? field;
      const code = codes?.[0];
      const detail =
        code === 'REQUIRED'
          ? messages.required
          : code === 'EVENT_ENDS_BEFORE_START'
            ? messages.endBeforeStart
            : code === 'EVENT_REGISTRATION_AFTER_START'
              ? messages.deadlineAfterStart
              : code === 'EVENT_DIRECT_VENUE_REQUIRED'
                ? messages.venueRequired
                : messages.invalid;
      return `${label}: ${detail}`;
    }
    return fallback;
  }

  const issues =
    typeof caught === 'object' && caught !== null && 'issues' in caught
      ? (caught as { issues?: { path?: unknown[]; message?: string }[] }).issues
      : undefined;
  const first = issues?.[0];
  const field = first?.path?.map(String).join('.');
  if (!field) return fallback;
  const label = messages.fields[field] ?? field;
  const detail =
    first?.message === 'EVENT_ENDS_BEFORE_START'
      ? messages.endBeforeStart
      : first?.message === 'EVENT_REGISTRATION_AFTER_START'
        ? messages.deadlineAfterStart
        : first?.message === 'EVENT_DIRECT_VENUE_REQUIRED'
          ? messages.venueRequired
          : messages.invalid;
  return `${label}: ${detail}`;
}

function eventTabs(locale: Locale, t: EventCopy, active: 'all' | 'mine' | 'tickets' | 'calendar') {
  return [
    { href: authPath(locale, 'events'), label: t.title, active: active === 'all' },
    { href: authPath(locale, 'myEvents'), label: t.mine, active: active === 'mine' },
    { href: authPath(locale, 'tickets'), label: t.tickets, active: active === 'tickets' },
    { href: authPath(locale, 'calendar'), label: t.myCalendar, active: active === 'calendar' },
  ];
}

export function EventSectionNav({
  locale,
  active,
}: {
  locale: Locale;
  active: 'all' | 'mine' | 'tickets' | 'calendar';
}) {
  const t = copy[locale];
  return <TabNav items={eventTabs(locale, t, active)} label={t.title} />;
}

function EventGrid({ events, locale, t }: { events: Event[]; locale: Locale; t: EventCopy }) {
  const messages = getMessages(locale);
  return (
    <div className="ss-cards">
      {events.map((event) => (
        <EventCard
          key={event.publicId}
          event={event}
          locale={locale}
          messages={messages}
          labels={{
            category: categoryLabel(t, event.category),
            detail: t.detail,
            remaining: t.remaining,
            instantActive: t.instantActive,
            instantEnded: t.instantEnded,
            instantMinutesLeft: t.instantMinutesLeft,
          }}
          extra={
            <BookmarkButton
              entityType="event"
              publicId={event.publicId}
              messages={messages}
              compact
            />
          }
        />
      ))}
    </div>
  );
}

function joinCtaLabel(t: EventCopy, cta: EventJoinCta): string {
  if (cta === 'join') return t.join;
  if (cta === 'join_waitlist') return t.joinWaitlist;
  if (cta === 'joined') return t.joined;
  if (cta === 'waitlisted') return t.waitlisted;
  if (cta === 'capacity_full') return t.capacityFull;
  if (cta === 'registration_closed') return t.registrationClosed;
  if (cta === 'cancelled') return t.eventCancelled;
  if (cta === 'completed') return t.eventCompleted;
  return t.join;
}

function JoinCtaButton({
  t,
  event,
  busy,
  onJoin,
  onCancel,
}: {
  t: EventCopy;
  event: Event;
  busy: boolean;
  onJoin: () => void;
  onCancel: () => void;
}) {
  const clickable = event.joinCta === 'join' || event.joinCta === 'join_waitlist';
  if (event.joinCta === 'unavailable' && !event.viewerCanJoin) {
    return null;
  }
  return (
    <>
      <button
        type="button"
        className={`ss-button ss-button--sm ${clickable ? 'ss-button--primary' : 'ss-button--secondary'}`}
        disabled={!clickable || busy}
        onClick={clickable ? onJoin : undefined}
      >
        {clickable ? <IconCheckCircle size={16} /> : null}
        {joinCtaLabel(t, event.joinCta)}
      </button>
      {event.viewerCanCancelParticipation ? (
        <button
          type="button"
          className="ss-button ss-button--ghost ss-button--sm"
          disabled={busy}
          onClick={onCancel}
        >
          {t.cancelParticipation === 'Katılımımı iptal et'
            ? event.viewerParticipation?.status === 'waitlisted'
              ? 'Yedek sıradan ayrıl'
              : 'Gelemeyeceğim'
            : t.cancelParticipation}
        </button>
      ) : null}
    </>
  );
}

function attendanceLabel(t: EventCopy, event: Event) {
  const level = event.viewerAttendance?.level;
  if (level === 'verified') return t.verifiedState;
  if (level === 'self_present') return t.presentState;
  return null;
}

function officialFacilityLabels(t: EventCopy, event: Event): string[] {
  const facilities = event.officialHost?.facilities;
  if (!facilities) return [];
  const labels: string[] = [];
  if (facilities.hasInternet) labels.push(t.facilityInternet);
  if (facilities.hasAirConditioning) labels.push(t.facilityAirConditioning);
  if (facilities.hasKidsArea) labels.push(t.facilityKidsArea);
  if (facilities.hasMusic) labels.push(t.facilityMusic);
  if (facilities.serviceType === 'WAITER_SERVICE') labels.push(t.facilityWaiter);
  if (facilities.serviceType === 'SELF_SERVICE') labels.push(t.facilitySelfService);
  return labels;
}

function AttendanceActions({
  t,
  event,
  slug,
  busy,
  onRefresh,
  onError,
}: {
  t: EventCopy;
  event: Event;
  slug: string;
  busy: boolean;
  onRefresh: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const [code, setCode] = useState('');
  const [presentOk, setPresentOk] = useState(false);
  const [localBusy, setLocalBusy] = useState(false);
  const level = event.viewerAttendance?.level ?? 'none';
  const showPresent = event.viewerCanMarkPresent && level === 'none';
  const showCode =
    event.gpsAttendance?.mode !== 'gps_qr' &&
    event.attendanceMode === 'event_code' &&
    event.attendanceWindowOpen &&
    (event.joinCta === 'joined' || event.viewerParticipation?.status === 'checked_in') &&
    level !== 'verified';

  async function run(task: () => Promise<unknown>, successPresent = false) {
    if (busy || localBusy) return;
    setLocalBusy(true);
    try {
      await task();
      if (successPresent) setPresentOk(true);
      await onRefresh();
    } catch {
      onError(t.error);
    } finally {
      setLocalBusy(false);
    }
  }

  return (
    <>
      {showPresent ? (
        <button
          type="button"
          className="ss-button ss-button--primary ss-button--sm"
          disabled={busy || localBusy}
          onClick={() => void run(() => markPresent(slug), true)}
        >
          {t.presentCta}
        </button>
      ) : null}
      {level === 'self_present' ? (
        <StatusTag tone="brand" plain>
          {t.presentState}
        </StatusTag>
      ) : null}
      {level === 'verified' ? (
        <StatusTag tone="brand" plain>
          {t.verifiedState}
        </StatusTag>
      ) : null}
      {showCode ? (
        <form
          className="ss-form"
          style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}
          onSubmit={(formEvent) => {
            formEvent.preventDefault();
            void run(() => verifyAttendanceCode(slug, code.trim()));
          }}
        >
          <label className="ss-label" style={{ margin: 0, minWidth: 160, flex: '1 1 160px' }}>
            {t.enterCode}
            <input
              value={code}
              required
              minLength={4}
              autoComplete="off"
              inputMode="text"
              suppressHydrationWarning
              onChange={(item) => setCode(item.target.value)}
            />
          </label>
          <button
            type="submit"
            className="ss-button ss-button--secondary ss-button--sm"
            disabled={busy || localBusy}
          >
            {t.verifyCode}
          </button>
        </form>
      ) : null}
      {presentOk ? (
        <InlineAlert tone="success" icon={<IconCheckCircle size={18} />}>
          <strong>{t.presentSuccessTitle}</strong> {t.presentSuccessBody}
        </InlineAlert>
      ) : null}
    </>
  );
}

const eventChatCopy = {
  tr: {
    participantTitle: 'Etkinlik sahibiyle konuş',
    participantLead:
      'Buluşma noktası, gecikme veya etkinlikle ilgili detayları doğrudan organizatöre sorabilirsin.',
    open: 'Sohbeti Aç',
    ownerTitle: 'Katılımcı Sohbetleri',
    ownerLead: 'Bu etkinlik için katılımcıların başlattığı özel konuşmalar.',
    ownerEmpty: 'Henüz hiçbir katılımcı sohbet başlatmadı.',
    selectConversation: 'Mesaj geçmişini görmek için bir katılımcı seç.',
    noPreview: 'Henüz mesaj yok',
    ended:
      'Bu etkinlik sona erdi. Sohbet geçmişini görüntüleyebilirsin ancak yeni mesaj gönderemezsin.',
    left: 'Bu etkinliğe artık katılmadığın için yeni mesaj gönderemezsin.',
    participantLeft: 'Bu katılımcı artık etkinliğe katılmadığı için yeni mesaj gönderilemez.',
    blocked: 'Engelleme nedeniyle bu sohbet açılamıyor.',
    unavailable: 'Bu etkinlik sohbeti şu anda açılamıyor.',
    error: 'Etkinlik sohbetleri yüklenemedi.',
  },
  en: {
    participantTitle: 'Talk to the event organizer',
    participantLead:
      'Ask the organizer directly about the meeting point, delays, or event details.',
    open: 'Open Chat',
    ownerTitle: 'Participant Chats',
    ownerLead: 'Private conversations started by participants for this event.',
    ownerEmpty: 'No participant has started a chat yet.',
    selectConversation: 'Select a participant to view the message history.',
    noPreview: 'No messages yet',
    ended: 'This event has ended. You can view the chat history but cannot send new messages.',
    left: 'You can no longer send messages because you are no longer attending this event.',
    participantLeft: 'New messages cannot be sent because this participant is no longer attending.',
    blocked: 'This chat cannot be opened because of a block.',
    unavailable: 'This event chat is currently unavailable.',
    error: 'Event chats could not be loaded.',
  },
  de: {
    participantTitle: 'Mit dem Veranstalter sprechen',
    participantLead:
      'Frage den Veranstalter direkt nach Treffpunkt, Verspätungen oder Veranstaltungsdetails.',
    open: 'Chat öffnen',
    ownerTitle: 'Teilnehmer-Chats',
    ownerLead: 'Private Unterhaltungen, die Teilnehmer für diese Veranstaltung begonnen haben.',
    ownerEmpty: 'Noch hat kein Teilnehmer einen Chat begonnen.',
    selectConversation: 'Wähle einen Teilnehmer, um den Nachrichtenverlauf zu sehen.',
    noPreview: 'Noch keine Nachrichten',
    ended:
      'Diese Veranstaltung ist beendet. Du kannst den Verlauf lesen, aber keine neuen Nachrichten senden.',
    left: 'Du kannst keine neuen Nachrichten senden, weil du nicht mehr an dieser Veranstaltung teilnimmst.',
    participantLeft:
      'Es können keine neuen Nachrichten gesendet werden, weil dieser Teilnehmer nicht mehr teilnimmt.',
    blocked: 'Dieser Chat kann wegen einer Blockierung nicht geöffnet werden.',
    unavailable: 'Dieser Veranstaltungs-Chat ist derzeit nicht verfügbar.',
    error: 'Die Veranstaltungs-Chats konnten nicht geladen werden.',
  },
} as const;

export function EventChatSection({
  event,
  slug,
  locale,
}: {
  event: Event;
  slug: string;
  locale: Locale;
}) {
  const t = eventChatCopy[locale];
  const [conversations, setConversations] = useState<DmConversation[]>([]);
  const [selectedPublicId, setSelectedPublicId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const participantActive =
    event.viewerParticipation?.status === 'confirmed' ||
    event.viewerParticipation?.status === 'checked_in';
  const eventEnded = new Date(event.endsAt).getTime() <= Date.now();

  useEffect(() => {
    if (event.organizer.type !== 'user') {
      setLoading(false);
      setConversations([]);
      setSelectedPublicId(null);
      return undefined;
    }
    let active = true;
    setLoading(true);
    setChatError(null);
    void Promise.all([fetchConversations(), fetchClientSession()])
      .then(([items, session]) => {
        if (!active) return;
        // Editing permission expires and can also belong to regional admins.
        // Neither case changes who owns these private participant conversations.
        const owner =
          session.authenticated &&
          event.organizer.username !== null &&
          session.user.profile.username === event.organizer.username;
        setIsOwner(owner);
        const matching = items.filter(
          (item) => item.context?.type === 'event' && item.context.eventId === event.publicId,
        );
        setConversations(matching);
        setSelectedPublicId((current) => {
          if (current && matching.some((item) => item.publicId === current)) return current;
          return owner ? null : (matching[0]?.publicId ?? null);
        });
      })
      .catch(() => {
        if (active) setChatError(t.error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [event.organizer.type, event.organizer.username, event.publicId, t.error]);

  if (event.organizer.type !== 'user') return null;

  const selected = conversations.find((item) => item.publicId === selectedPublicId) ?? null;
  const participantConversation = conversations[0] ?? null;
  const participantCanOpen = !isOwner && participantActive && !eventEnded;
  if (!isOwner && !participantConversation && !participantCanOpen) return null;

  async function openChat() {
    if (opening) return;
    setOpening(true);
    setChatError(null);
    try {
      const conversation = await openEventConversation(slug);
      setConversations((current) => [
        conversation,
        ...current.filter((item) => item.publicId !== conversation.publicId),
      ]);
      setSelectedPublicId(conversation.publicId);
    } catch (caught) {
      if (caught instanceof ChatApiError && caught.code === 'DM_BLOCKED') {
        setChatError(t.blocked);
      } else {
        setChatError(t.unavailable);
      }
    } finally {
      setOpening(false);
    }
  }

  const readOnlyMessage = eventEnded
    ? t.ended
    : !isOwner && !participantActive
      ? t.left
      : isOwner && selected?.cannotSendReason === 'unavailable'
        ? t.participantLeft
        : null;

  return (
    <section className="event-chat" aria-labelledby="event-chat-title">
      <div className="event-chat__intro">
        <div>
          <span className="event-chat__eyebrow">{event.title}</span>
          <h2 id="event-chat-title">{isOwner ? t.ownerTitle : t.participantTitle}</h2>
          <p>{isOwner ? t.ownerLead : t.participantLead}</p>
        </div>
        {!isOwner && !participantConversation && participantCanOpen ? (
          <button
            type="button"
            className="ss-button ss-button--primary"
            disabled={opening}
            onClick={() => void openChat()}
          >
            {t.open}
          </button>
        ) : null}
      </div>

      {chatError ? <InlineAlert>{chatError}</InlineAlert> : null}
      {loading ? (
        <RowSkeleton count={3} />
      ) : isOwner ? (
        <div className="event-chat__owner-layout">
          <div className="event-chat__conversation-list">
            {conversations.length === 0 ? (
              <p className="ss-muted-text">{t.ownerEmpty}</p>
            ) : (
              conversations.map((conversation) => (
                <button
                  key={conversation.publicId}
                  type="button"
                  className={`event-chat__conversation${selectedPublicId === conversation.publicId ? ' is-active' : ''}`}
                  onClick={() => {
                    setSelectedPublicId(conversation.publicId);
                    setConversations((current) =>
                      current.map((item) =>
                        item.publicId === conversation.publicId
                          ? { ...item, unreadCount: 0 }
                          : item,
                      ),
                    );
                  }}
                >
                  <UserAvatar
                    name={conversation.peer.displayName}
                    src={conversation.peer.avatar.avatarUrl}
                    size="sm"
                  />
                  <span className="event-chat__conversation-copy">
                    <strong>{conversation.peer.displayName}</strong>
                    <small>{conversation.lastMessagePreview ?? t.noPreview}</small>
                  </span>
                  {conversation.unreadCount > 0 ? (
                    <span className="dm-row__unread">{conversation.unreadCount}</span>
                  ) : null}
                </button>
              ))
            )}
          </div>
          <div className="event-chat__thread-slot">
            {selected ? (
              <EventThreadPanel
                locale={locale}
                publicId={selected.publicId}
                eventTitle={event.title}
                readOnlyMessage={readOnlyMessage}
              />
            ) : (
              <EmptyBlock title={t.selectConversation} />
            )}
          </div>
        </div>
      ) : participantConversation ? (
        <EventThreadPanel
          locale={locale}
          publicId={participantConversation.publicId}
          eventTitle={event.title}
          readOnlyMessage={readOnlyMessage}
        />
      ) : null}
    </section>
  );
}

export function EventsListPage({
  locale,
  activeOnly = false,
}: {
  locale: Locale;
  activeOnly?: boolean;
}) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [events, setEvents] = useState<Event[] | null>(null);
  const [calendarDays, setCalendarDays] = useState<Map<string, EventDiscoverCalendarItem[]>>(
    new Map(),
  );
  const [categories, setCategories] = useState<EventCategory[]>([]);
  const [category, setCategory] = useState('');
  const [joined, setJoined] = useState(false);
  const [scopeFilter, setScopeFilter] = useState<'all' | 'district' | 'province'>('all');
  const [listDay, setListDay] = useState('');
  const [view, setView] = useState<'calendar' | 'list'>(activeOnly ? 'list' : 'calendar');
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [cursor, setCursor] = useState(() => {
    const [y, m] = eventLocalDay().split('-');
    return { year: Number(y), month: Number(m) - 1 };
  });
  const [selectedDay, setSelectedDay] = useState<string | null>(() => eventLocalDay());
  const [error, setError] = useState<string | null>(null);

  const version = useRef(0);
  const from = new Date(Date.UTC(cursor.year, cursor.month, 1, -3)).toISOString();
  const to = new Date(Date.UTC(cursor.year, cursor.month + 1, 1, -3)).toISOString();

  useEffect(() => {
    void fetchEventCategories()
      .then(setCategories)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, joined, view, from, to, listDay, selectedDay, activeOnly]);

  async function load(pageCursor?: string) {
    const currentVersion = ++version.current;
    setError(null);
    if (pageCursor) setLoadingMore(true);
    else {
      setNextCursor(null);
      setEvents(null);
    }
    try {
      if (view === 'calendar') {
        const calendar = await fetchDiscoverCalendar({
          from,
          to,
          limit: 200,
          ...(category ? { category } : {}),
        });
        if (version.current !== currentVersion) return;
        const nextDays = new Map<string, EventDiscoverCalendarItem[]>();
        for (const item of calendar.items) {
          const key = eventLocalDay(new Date(item.startsAt));
          const current = nextDays.get(key) ?? [];
          current.push(item);
          nextDays.set(key, current);
        }
        setCalendarDays(nextDays);
        const day = selectedDay ?? eventLocalDay();
        const [year, month, date] = day.split('-').map(Number);
        const dayStart = new Date(Date.UTC(year ?? cursor.year, (month ?? 1) - 1, date ?? 1, -3));
        const dayEnd = new Date(dayStart.getTime() + 86400000);
        const result = await fetchCalendarAgenda({
          ...(pageCursor ? { cursor: pageCursor } : {}),
          limit: 50,
          from: dayStart.toISOString(),
          to: dayEnd.toISOString(),
          ...(category ? { category } : {}),
          ...(joined ? { joined: true as const } : {}),
        });
        if (version.current !== currentVersion) return;
        setNextCursor(result.nextCursor);
        setEvents((old) => (pageCursor ? [...(old ?? []), ...result.events] : result.events));
      } else {
        setCalendarDays(new Map());
        const result = await fetchEvents({
          limit: 20,
          ...(activeOnly ? { timing: 'active' as const } : {}),
          ...(pageCursor ? { cursor: pageCursor } : {}),
          ...(category ? { category } : {}),
          ...(joined ? { joined: true as const } : {}),
          ...(listDay
            ? {
                from: new Date(`${listDay}T00:00:00+03:00`).toISOString(),
                to: new Date(
                  new Date(`${listDay}T00:00:00+03:00`).getTime() + 86_400_000,
                ).toISOString(),
              }
            : {}),
        });
        if (version.current !== currentVersion) return;
        setEvents((current) =>
          pageCursor ? [...(current ?? []), ...result.events] : result.events,
        );
        setNextCursor(result.nextCursor);
      }
    } catch {
      if (version.current !== currentVersion) return;
      setEvents([]);
      setCalendarDays(new Map());
      setError(t.error);
    } finally {
      if (version.current === currentVersion) setLoadingMore(false);
    }
  }

  const visibleEvents = (events ?? []).filter((item) =>
    scopeFilter === 'all' ? true : item.scope === scopeFilter,
  );
  const monthDays = monthCells(cursor.year, cursor.month);
  const monthLabel = new Date(cursor.year, cursor.month, 1).toLocaleDateString(
    locale === 'en' ? 'en-GB' : locale === 'de' ? 'de-DE' : 'tr-TR',
    { month: 'long', year: 'numeric' },
  );

  return (
    <PageContainer>
      <PageHeader
        title={activeOnly ? messages.activeEventsTitle : t.title}
        lead={t.lead}
        actions={
          <Link
            className="ss-button ss-button--primary ss-button--sm"
            href={authPath(locale, 'createEvent')}
          >
            <IconPlus size={16} />
            {t.create}
          </Link>
        }
      />

      <RecommendationRail locale={locale} surface="calendar" />

      <TabNav items={eventTabs(locale, t, 'all')} label={t.title} />

      <div className="ss-toolbar events-toolbar">
        <div className="events-toolbar__filters">
          <FilterSelect
            label={t.category}
            value={category}
            onChange={setCategory}
            options={[
              { value: '', label: t.allCategories },
              ...categories.map((item) => ({ value: item.slug, label: categoryLabel(t, item) })),
            ]}
          />
          <FilterSelect
            label={locale === 'tr' ? 'Katılım' : locale === 'en' ? 'Participation' : 'Teilnahme'}
            value={joined ? 'joined' : 'all'}
            onChange={(value) => setJoined(value === 'joined')}
            options={[
              { value: 'all', label: t.title },
              { value: 'joined', label: t.joinedMine },
            ]}
          />
          <FilterSelect
            label={locale === 'tr' ? 'Konum' : locale === 'en' ? 'Location' : 'Ort'}
            value={scopeFilter}
            onChange={(value) => setScopeFilter(value as typeof scopeFilter)}
            options={[
              { value: 'all', label: `${t.scopeDistrict} / ${t.scopeProvince}` },
              { value: 'district', label: t.scopeDistrict },
              { value: 'province', label: t.scopeProvince },
            ]}
          />
          <FilterSelect
            label={locale === 'tr' ? 'Ücret' : locale === 'en' ? 'Price' : 'Preis'}
            value="free"
            onChange={() => undefined}
            options={[
              { value: 'free', label: t.free },
              { value: 'paid', label: t.paid, disabled: true },
            ]}
          />
        </div>
        <div className="ss-chips events-toolbar__view" role="group" aria-label={t.calendar}>
          {!activeOnly ? (
            <button
              type="button"
              className={`ss-chip${view === 'calendar' ? ' is-active' : ''}`}
              aria-pressed={view === 'calendar'}
              onClick={() => setView('calendar')}
            >
              {t.calendar}
            </button>
          ) : null}
          <button
            type="button"
            className={`ss-chip${view === 'list' ? ' is-active' : ''}`}
            aria-pressed={view === 'list'}
            onClick={() => setView('list')}
          >
            {t.listView}
          </button>
          {view === 'list' ? (
            <label className="ss-chip">
              {t.startDate}
              <input
                type="date"
                value={listDay}
                onChange={(event) => setListDay(event.target.value)}
                suppressHydrationWarning
              />
            </label>
          ) : null}
        </div>
      </div>

      {error ? (
        <ErrorBlock
          title={messages.shell.errorTitle}
          description={error}
          actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
        />
      ) : view === 'list' && events === null ? (
        <CardSkeleton />
      ) : view === 'list' ? (
        visibleEvents.length === 0 ? (
          <EmptyBlock
            icon={<IconCalendar size={24} />}
            title={activeOnly ? messages.shell.activeEventsEmpty : t.empty}
            description={t.lead}
            actions={
              <Link
                className="ss-button ss-button--primary ss-button--sm"
                href={authPath(locale, 'createEvent')}
              >
                {t.create}
              </Link>
            }
          />
        ) : (
          <EventGrid events={visibleEvents} locale={locale} t={t} />
        )
      ) : (
        <div className="event-cal">
          <div className="event-cal__nav">
            <button
              type="button"
              className="ss-button ss-button--secondary ss-button--sm event-cal__nav-button"
              aria-label={`${t.back}: ${monthLabel}`}
              onClick={() => {
                const next = new Date(cursor.year, cursor.month + -1, 1);
                setCursor({ year: next.getFullYear(), month: next.getMonth() });
                setSelectedDay(isoDay(next));
              }}
            >
              <IconArrowLeft size={16} />
              {t.back}
            </button>
            <strong>{monthLabel}</strong>
            <button
              type="button"
              className="ss-button ss-button--secondary ss-button--sm event-cal__nav-button"
              aria-label={`${t.next}: ${monthLabel}`}
              onClick={() => {
                const next = new Date(cursor.year, cursor.month + 1, 1);
                setCursor({ year: next.getFullYear(), month: next.getMonth() });
                setSelectedDay(isoDay(next));
              }}
            >
              {t.next}
              <IconChevronRight size={16} />
            </button>
          </div>
          <div className="event-cal__grid" aria-hidden="false">
            {['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].map((label, index) => (
              <span key={label} className="event-cal__dow">
                {locale === 'en'
                  ? ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'][index]
                  : locale === 'de'
                    ? ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'][index]
                    : label}
              </span>
            ))}
            {monthDays.map((day) => {
              const key = isoDay(day);
              const inMonth = day.getMonth() === cursor.month;
              const items = calendarDays.get(key) ?? [];
              const extra = Math.max(items.length - 2, 0);
              const isToday = key === eventLocalDay();
              return (
                <button
                  key={key}
                  type="button"
                  className={`event-cal__day${inMonth ? '' : ' is-muted'}${selectedDay === key ? ' is-active' : ''}${items.length ? ' has-events' : ''}${isToday ? ' is-today' : ''}`}
                  onClick={() => setSelectedDay(key)}
                >
                  <span className="event-cal__num">{day.getDate()}</span>
                  {items.length ? (
                    <span className="event-cal__count" aria-hidden="true">
                      {items.length}
                    </span>
                  ) : null}
                  {items.length ? (
                    <span className="event-cal__pills">
                      {items.slice(0, 2).map((item) => (
                        <span key={item.publicId} className="event-cal__pill">
                          <strong>{item.title}</strong>
                          <em suppressHydrationWarning>{formatClock(item.startsAt, locale)}</em>
                        </span>
                      ))}
                      {extra > 0 ? (
                        <span className="event-cal__more">
                          {t.moreEvents.replace('{n}', String(extra))}
                        </span>
                      ) : null}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          <div className="event-cal__strip" aria-label={t.calendar}>
            {monthDays
              .filter((day) => day.getMonth() === cursor.month)
              .map((day) => {
                const key = isoDay(day);
                const items = calendarDays.get(key) ?? [];
                const isToday = key === eventLocalDay();
                return (
                  <button
                    key={key}
                    type="button"
                    className={`event-cal__strip-day${selectedDay === key ? ' is-active' : ''}${items.length ? ' has-events' : ''}${isToday ? ' is-today' : ''}`}
                    onClick={() => setSelectedDay(key)}
                  >
                    <span>{day.getDate()}</span>
                    {items.length ? <b className="event-cal__count">{items.length}</b> : null}
                  </button>
                );
              })}
          </div>
          <div className="event-cal__agenda">
            <h2 className="ss-section-title">
              {selectedDay ? formatDate(`${selectedDay}T00:00:00.000Z`, locale) : t.selectDay}
            </h2>
            {events === null ? (
              <CardSkeleton />
            ) : visibleEvents.length === 0 ? (
              <EmptyBlock
                icon={<IconCalendar size={24} />}
                title={t.agendaEmpty}
                description={t.lead}
              />
            ) : (
              <EventGrid events={visibleEvents} locale={locale} t={t} />
            )}
          </div>
        </div>
      )}
      {!error && nextCursor ? (
        <button
          type="button"
          className="ss-button ss-button--secondary"
          disabled={loadingMore}
          onClick={() => void load(nextCursor)}
        >
          {loadingMore ? messages.shell.loading : messages.feed.loadMore}
        </button>
      ) : null}
    </PageContainer>
  );
}

function formatClock(iso: string, locale: Locale): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale === 'de' ? 'de-DE' : 'tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function isoDay(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function combineLocal(date: string, time: string): string {
  return new Date(`${date}T${time}`).toISOString();
}

function hostingModeLabel(locale: Locale, mode: EventHostingMode): string {
  const text = hostingModeText(locale);
  if (mode === 'no_venue') return text.noVenue;
  if (mode === 'direct_venue') return text.direct;
  if (mode === 'hosting_offers') return text.offers;
  return text.sealed;
}

function monthCells(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  const weekday = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - weekday);
  return Array.from({ length: 42 }, (_, index) => {
    const next = new Date(start);
    next.setDate(start.getDate() + index);
    return next;
  });
}

export function MyEventsPage({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [events, setEvents] = useState<Event[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const paging = useContinuation(locale);
  async function load(cursor?: string) {
    const request = paging.start(cursor);
    try {
      const result = await fetchMyEvents({ limit: 30, ...(cursor ? { cursor } : {}) });
      if (!request.active()) return;
      setEvents((old) => (cursor ? [...(old ?? []), ...result.events] : result.events));
      request.done(result.nextCursor);
    } catch {
      if (!request.active()) return;
      request.fail();
      if (!cursor) {
        setEvents([]);
        setError(t.error);
      }
    }
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.mine}</h1>
          <p className="ss-head__lead">{t.createLead}</p>
        </div>
        <div className="ss-head__actions">
          <Link
            className="ss-button ss-button--primary ss-button--sm"
            href={authPath(locale, 'createEvent')}
          >
            <IconPlus size={16} />
            {t.create}
          </Link>
        </div>
      </header>
      <TabNav items={eventTabs(locale, t, 'mine')} label={t.title} />
      {error ? (
        <ErrorBlock title={messages.shell.errorTitle} description={error} />
      ) : events === null ? (
        <CardSkeleton />
      ) : events.length === 0 ? (
        <EmptyBlock icon={<IconCalendar size={24} />} title={t.emptyMine} description={t.lead} />
      ) : (
        <EventGrid events={events} locale={locale} t={t} />
      )}
      {paging.more(load)}{' '}
    </div>
  );
}

export function CreateEventPage({ locale }: { locale: Locale }) {
  const [question, suggest] = useState('');
  useEffect(() => {
    let live = true;
    const id = new URLSearchParams(location.search).get('question');
    if (id && /^[0-9a-f-]{36}$/i.test(id))
      void fetch('/api/v1/public/weekly-questions?post=' + id, { cache: 'no-store' })
        .then((r) => r.json())
        .then((data) => {
          if (!live || !Array.isArray(data)) return;
          const q = data.find((v) => v?.id === id && v.totalVotes >= 3);
          if (typeof q?.question === 'string') suggest(q.question.slice(0, 160));
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const [template, setTemplate] = useState<Event | null>(null);
  useEffect(() => {
    let active = true;
    const slug = new URLSearchParams(location.search).get('repeat');
    if (slug && /^[a-z0-9-]+$/.test(slug))
      void fetchEvent(slug)
        .then((e) => {
          if (active && e.viewerCanManageParticipants && e.status === 'completed') setTemplate(e);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const t = copy[locale];
  const [eventType, setEventType] = useState<'scheduled' | 'instant'>('scheduled');
  const [durationMinutes, setDurationMinutes] = useState<30 | 60 | 120 | 180 | 240>(60);
  const [categories, setCategories] = useState<EventCategory[]>([]);
  const [organizerGroups, setOrganizerGroups] = useState<EventOrganizerGroup[]>([]);
  const [organizerType, setOrganizerType] = useState<'user' | 'group'>('user');
  const [hostingMode, setHostingMode] = useState<EventHostingMode>('direct_venue');
  const [plannedCapacity, setPlannedCapacity] = useState(4);
  const [isAdmin, setIsAdmin] = useState(false);
  const [ready, setReady] = useState(false);
  const simpleMember = !isAdmin && organizerGroups.length === 0;
  const capacityLimit = simpleMember || eventType === 'instant' ? SMALL_EVENT_MAX_CAPACITY : 100000;
  const [groupSlug, setGroupSlug] = useState('');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [created, setCreated] = useState<Event | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const fromQuery = new URLSearchParams(window.location.search).get('group') ?? '';
    void Promise.all([fetchEventCategories(), fetchEventOrganizerGroups(), fetchClientSession()])
      .then(([categoryItems, groupItems, session]) => {
        setCategories(categoryItems);
        setOrganizerGroups(groupItems);
        setIsAdmin(session.authenticated && session.user.platformRole !== 'standard_user');
        setReady(true);
        if (fromQuery && groupItems.some((group) => group.slug === fromQuery)) {
          setOrganizerType('group');
          setGroupSlug(fromQuery);
        }
      })
      .catch(() => setError(t.error));
  }, [t.error]);

  useEffect(() => {
    setPlannedCapacity((value) => Math.min(value, capacityLimit));
  }, [capacityLimit]);
  useEffect(
    () => () => {
      if (coverPreview) URL.revokeObjectURL(coverPreview);
    },
    [coverPreview],
  );

  function onCoverChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setError('JPG, PNG veya WebP seçin.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Görsel boyutu 5MB altında olmalıdır.');
      return;
    }
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      const common = {
        title: String(form.get('title') ?? ''),
        description: String(form.get('description') ?? ''),
        categorySlug: String(form.get('categorySlug') ?? ''),
        organizerType,
        ...(organizerType === 'group' && groupSlug ? { groupSlug } : {}),
        scope: String(form.get('scope')) === 'province' ? 'province' : 'district',
        capacity: Number(form.get('capacity') ?? 1),
        hostingMode,
        venueName: hostingMode === 'direct_venue' ? String(form.get('venueName') ?? '') : null,
        addressText: String(form.get('addressText') || '') || null,
        ...attendanceValues(form, hostingMode),
        publicParticipantList: form.get('publicParticipantList') === 'on',
        summary: String(form.get('summary') || '') || null,
        agendaText: String(form.get('agendaText') || '') || null,
        participantNotes: String(form.get('participantNotes') || '') || null,
        contactName: String(form.get('contactName') || '') || null,
        contactPhone: String(form.get('contactPhone') || '') || null,
        contactEmail: String(form.get('contactEmail') || '') || null,
        contactUrl: String(form.get('contactUrl') || '') || null,
      } as const;
      let newEvent = await createEvent(
        eventType === 'instant'
          ? { ...common, eventType: 'instant', durationMinutes }
          : simpleMember
            ? { ...common, eventType: 'scheduled', ...memberSchedule(form) }
            : {
                ...common,
                eventType: 'scheduled',
                startsAt: combineLocal(
                  String(form.get('startDate') ?? ''),
                  String(form.get('startTime') ?? ''),
                ),
                endsAt: combineLocal(
                  String(form.get('endDate') ?? ''),
                  String(form.get('endTime') ?? ''),
                ),
                registrationDeadline: combineLocal(
                  String(form.get('deadlineDate') ?? ''),
                  String(form.get('deadlineTime') ?? ''),
                ),
              },
      );
      if (coverFile && !simpleMember) {
        try {
          newEvent = await uploadEventCover(newEvent.slug, coverFile);
        } catch {
          setError(memberEventCopy[locale].coverFailed);
        }
      }
      setCreated(newEvent);
    } catch (caught) {
      setError(eventFormError(locale, caught, t.error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <Link className="ss-head__back" href={authPath(locale, 'events')}>
            {t.title}
          </Link>
          <h1 className="ss-head__title">{t.create}</h1>
          <p className="ss-head__lead">{t.createLead}</p>
        </div>
      </header>

      {created ? (
        <Panel padded>
          <InlineAlert tone="success">{t.created}</InlineAlert>
          <div className="ss-btn-row">
            {created.viewerCanSubmit ? (
              <button
                type="button"
                className="ss-button ss-button--primary ss-button--sm"
                disabled={busy}
                onClick={() => {
                  if (busy) return;
                  setBusy(true);
                  void submitEvent(created.slug)
                    .then(setCreated)
                    .catch(() => setError(t.error))
                    .finally(() => setBusy(false));
                }}
              >
                {t.submit}
              </button>
            ) : null}
            <Link
              className="ss-button ss-button--secondary ss-button--sm"
              href={eventPath(locale, created.slug)}
            >
              {created.title}
            </Link>
          </div>
        </Panel>
      ) : null}

      {error ? <InlineAlert>{error}</InlineAlert> : null}

      {created ? null : (
        <Panel>
          <PanelBody>
            <form className="ss-form ss-form--wizard" onSubmit={(event) => void onSubmit(event)}>
              <fieldset className="event-type-picker">
                <legend className="ss-label">{t.create}</legend>
                <div className="event-type-picker__grid">
                  <label className="event-type-option">
                    <input
                      type="radio"
                      name="eventType"
                      value="scheduled"
                      checked={eventType === 'scheduled'}
                      onChange={() => setEventType('scheduled')}
                    />
                    <span>
                      <strong>{t.scheduledEvent}</strong>
                      <small>{t.scheduledEventDescription}</small>
                    </span>
                  </label>
                  <label className="event-type-option">
                    <input
                      type="radio"
                      name="eventType"
                      value="instant"
                      checked={eventType === 'instant'}
                      onChange={() => setEventType('instant')}
                    />
                    <span>
                      <strong>{t.instantEvent}</strong>
                      <small>{t.instantEventDescription}</small>
                    </span>
                  </label>
                </div>
              </fieldset>
              <fieldset className="ss-fieldset">
                <legend>{t.basics}</legend>
                {!simpleMember ? (
                  <div>
                    <label className="ss-label">
                      {t.coverImage}
                      <span className="ss-label__hint">
                        {memberEventCopy[locale].optionalCover}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                        aria-describedby="event-cover-guidance"
                        onChange={onCoverChange}
                        className="ss-input ss-input--file"
                      />
                    </label>
                    <UploadGuidance id="event-cover-guidance" kind="event" locale={locale} />
                  </div>
                ) : (
                  <Note>{memberEventCopy[locale].defaultCover}</Note>
                )}
                {coverPreview && !simpleMember ? (
                  <div className="event-cover-preview">
                    <img src={coverPreview} alt="" />
                    <button
                      type="button"
                      className="ss-button ss-button--ghost ss-button--sm"
                      onClick={() => {
                        setCoverFile(null);
                        setCoverPreview(null);
                      }}
                    >
                      {t.removeCover}
                    </button>
                  </div>
                ) : null}
                <label className="ss-label">
                  {t.titleLabel}
                  <input
                    name="title"
                    defaultValue={template?.title ?? question}
                    required
                    minLength={3}
                    maxLength={160}
                    suppressHydrationWarning
                  />
                </label>
                <label className="ss-label">
                  {t.summary}
                  <input name="summary" maxLength={280} suppressHydrationWarning />
                </label>
                <label className="ss-label">
                  {t.description}
                  <textarea
                    name="description"
                    defaultValue={
                      template?.description ??
                      (question ? 'Haftanın sorusundan doğan buluşma · ' + question : '')
                    }
                    rows={4}
                    required
                    minLength={10}
                    maxLength={2000}
                    suppressHydrationWarning
                  />
                </label>
                <div className="ss-form__grid">
                  <label className="ss-label">
                    {t.category}
                    <select
                      key={template?.publicId}
                      defaultValue={template?.category.slug}
                      name="categorySlug"
                      required
                      suppressHydrationWarning
                    >
                      {categories.map((item) => (
                        <option key={item.slug} value={item.slug}>
                          {categoryLabel(t, item)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <fieldset className="event-organizer-picker">
                    <legend className="ss-label">{t.organizer}</legend>
                    <label className="event-organizer-option">
                      <input
                        type="radio"
                        name="organizerType"
                        value="user"
                        checked={organizerType === 'user'}
                        onChange={() => {
                          setOrganizerType('user');
                          setGroupSlug('');
                          if (!['no_venue', 'direct_venue'].includes(hostingMode)) {
                            setHostingMode('direct_venue');
                          }
                        }}
                      />
                      <UserAvatar name={t.organizerUser} size="sm" />
                      <strong>{t.organizerUser}</strong>
                    </label>
                    {organizerGroups.map((group) => {
                      const role =
                        group.authorization === 'owner'
                          ? t.organizerOwner
                          : group.authorization === 'admin'
                            ? t.organizerGroupAdmin
                            : t.organizerRepresentative;
                      return (
                        <label key={group.slug} className="event-organizer-option">
                          <input
                            type="radio"
                            name="organizerType"
                            value="group"
                            checked={organizerType === 'group' && groupSlug === group.slug}
                            onChange={() => {
                              setOrganizerType('group');
                              setGroupSlug(group.slug);
                            }}
                          />
                          <UserAvatar name={group.name} src={group.avatarUrl} size="sm" />
                          <span>
                            <strong>{group.name}</strong>
                            <small>{role}</small>
                          </span>
                        </label>
                      );
                    })}
                  </fieldset>
                  <label className="ss-label">
                    {t.scope}
                    <select name="scope" defaultValue="district" suppressHydrationWarning>
                      <option value="district">{t.scopeDistrict}</option>
                      <option value="province">{t.scopeProvince}</option>
                    </select>
                  </label>
                </div>
              </fieldset>
              <fieldset className="ss-fieldset">
                <legend>{t.content}</legend>
                <label className="ss-label">
                  {t.whatHappens}
                  <textarea name="agendaText" rows={4} maxLength={4000} suppressHydrationWarning />
                </label>
                <label className="ss-label">
                  {t.notes}
                  <textarea
                    name="participantNotes"
                    placeholder="İlk kez veya tek gelenler için uygun mu? Bizi nasıl tanırsın? Yanında neler getirmelisin? Erişilebilirlik bilgisi"
                    rows={3}
                    maxLength={2000}
                    suppressHydrationWarning
                  />
                </label>
              </fieldset>
              <fieldset className="ss-fieldset">
                <legend>{t.when}</legend>
                {eventType === 'scheduled' && simpleMember ? (
                  <SimpleEventSchedule locale={locale} />
                ) : eventType === 'scheduled' ? (
                  <div className="ss-form__grid">
                    <label className="ss-label">
                      {t.startDate}
                      <input name="startDate" type="date" required suppressHydrationWarning />
                    </label>
                    <label className="ss-label">
                      {t.startTime}
                      <input name="startTime" type="time" required suppressHydrationWarning />
                    </label>
                    <label className="ss-label">
                      {t.endDate}
                      <input name="endDate" type="date" required suppressHydrationWarning />
                    </label>
                    <label className="ss-label">
                      {t.endTime}
                      <input name="endTime" type="time" required suppressHydrationWarning />
                    </label>
                    <label className="ss-label">
                      {t.deadline}
                      <input name="deadlineDate" type="date" required suppressHydrationWarning />
                    </label>
                    <label className="ss-label">
                      {t.deadlineTime}
                      <input name="deadlineTime" type="time" required suppressHydrationWarning />
                    </label>
                  </div>
                ) : (
                  <label className="ss-label">
                    {t.durationQuestion}
                    <span className="ss-label__hint">{memberEventCopy[locale].instantHint}</span>
                    <select
                      name="durationMinutes"
                      value={durationMinutes}
                      onChange={(event) =>
                        setDurationMinutes(Number(event.target.value) as 30 | 60 | 120 | 180 | 240)
                      }
                      suppressHydrationWarning
                    >
                      <option value={30}>30 dk</option>
                      <option value={60}>1 saat</option>
                      <option value={120}>2 saat</option>
                      <option value={180}>3 saat</option>
                      <option value={240}>4 saat</option>
                    </select>
                  </label>
                )}
              </fieldset>
              <fieldset className="ss-fieldset">
                <legend>{t.where}</legend>
                <Note>{t.locationLocked}</Note>
                <label className="ss-label">
                  {hostingModeText(locale).label}
                  <select
                    name="hostingMode"
                    value={hostingMode}
                    onChange={(event) => setHostingMode(event.target.value as EventHostingMode)}
                    suppressHydrationWarning
                  >
                    <option value="no_venue">{hostingModeText(locale).noVenue}</option>
                    <option value="direct_venue">{hostingModeText(locale).direct}</option>
                    {organizerType !== 'user' ? (
                      <>
                        <option value="hosting_offers">{hostingModeText(locale).offers}</option>
                        <option value="sealed_hosting_bid">{hostingModeText(locale).sealed}</option>
                      </>
                    ) : null}
                  </select>
                  <span className="ss-label__hint">{hostingModeText(locale).choiceHint}</span>
                </label>
                {organizerType !== 'user' && plannedCapacity >= 10 && plannedCapacity <= 24 ? (
                  <Note>{hostingModeText(locale).offersSuggestion}</Note>
                ) : null}
                {organizerType !== 'user' && plannedCapacity >= 25 ? (
                  <Note>{hostingModeText(locale).sealedSuggestion}</Note>
                ) : null}
                {hostingMode === 'direct_venue' ? (
                  <EventVenueFields locale={locale} search={simpleMember} />
                ) : null}
              </fieldset>
              <fieldset className="ss-fieldset">
                <legend>{t.participation}</legend>
                <label className="ss-label">
                  {t.capacity}
                  <input
                    name="capacity"
                    type="number"
                    min={1}
                    max={capacityLimit}
                    value={plannedCapacity}
                    required
                    suppressHydrationWarning
                    onChange={(event) => setPlannedCapacity(Number(event.target.value) || 0)}
                  />
                </label>
                {capacityLimit === 4 ? (
                  <p className="ss-label__hint">{memberEventCopy[locale].capacity}</p>
                ) : null}
                <p className="ss-label__hint">
                  {t.free}. {t.paidSoon}
                </p>
                <p className="ss-label__hint">{t.waitlistHint}</p>
                <label className="ss-check">
                  <input name="publicParticipantList" type="checkbox" suppressHydrationWarning />
                  {t.publicList}
                </label>
              </fieldset>
              <AttendanceFields t={t} hosting={hostingMode} />
              <fieldset className="ss-fieldset">
                <legend>{t.contact}</legend>
                <div className="ss-form__grid">
                  <label className="ss-label">
                    {t.contactName}
                    <input name="contactName" maxLength={120} suppressHydrationWarning />
                  </label>
                  <label className="ss-label">
                    {t.contactPhone}
                    <input name="contactPhone" maxLength={40} suppressHydrationWarning />
                  </label>
                  <label className="ss-label">
                    {t.contactEmail}
                    <input
                      name="contactEmail"
                      type="email"
                      maxLength={320}
                      suppressHydrationWarning
                    />
                  </label>
                  <label className="ss-label">
                    {t.contactWeb}
                    <input name="contactUrl" type="url" maxLength={500} suppressHydrationWarning />
                  </label>
                </div>
              </fieldset>
              <div className="ss-form__actions">
                <button
                  type="submit"
                  className="ss-button ss-button--primary"
                  disabled={busy || !ready}
                >
                  {busy ? t.saving : t.save}
                </button>
              </div>
            </form>
          </PanelBody>
        </Panel>
      )}
    </div>
  );
}

function participantVerificationLabel(
  label: string,
  event: Event,
  participants: EventParticipant[] | null,
) {
  if (!participants || participants.length !== event.confirmedCount) return label;
  const pending = participants.filter(
    (item) => item.attendanceLevel !== 'verified' && !item.waitlistPosition,
  ).length;
  return `${label} (${pending})`;
}

function focusParticipantVerification() {
  const panel = document.getElementById('participant-verification');
  panel?.focus({ preventScroll: true });
  panel?.scrollIntoView({ block: 'start' });
}

export function EventDetailPage({ locale, slug }: { locale: Locale; slug: string }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [event, setEvent] = useState<Event | null>(null);
  const [participants, setParticipants] = useState<EventParticipant[] | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const next = await fetchEvent(slug);
      setEvent(next);
      if (next.publicParticipantList || next.viewerCanManageParticipants) {
        setParticipants(await fetchEventParticipants(slug).catch(() => []));
      } else {
        setParticipants(null);
      }
      const eventFeed = await fetchEventPosts(slug).catch(() => ({ posts: [], nextCursor: null }));
      setPosts(eventFeed.posts);
    } catch {
      setNotFound(true);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  async function action(callback: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await callback();
      await load();
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  if (notFound) {
    return (
      <div className="ss-page">
        <EmptyBlock
          title={messages.shell.notFoundTitle}
          description={messages.shell.notFoundBody}
          actions={
            <Link
              className="ss-button ss-button--secondary ss-button--sm"
              href={authPath(locale, 'events')}
            >
              {t.title}
            </Link>
          }
        />
      </div>
    );
  }

  if (!event) {
    return (
      <div className="ss-page">
        <Panel>
          <RowSkeleton count={3} />
        </Panel>
      </div>
    );
  }

  const filled = Math.min(
    100,
    Math.round((event.confirmedCount / Math.max(event.capacity, 1)) * 100),
  );
  const attendanceHelp = event.gpsAttendance
    ? `Android uygulamasında ${event.gpsAttendance.radius} metre içinde 10 dakika GPS kontrolü. ${event.gpsAttendance.mode === 'gps_qr' ? 'Ardından QR kodu okutulmalı.' : 'Etkinlik kodu veya düzenleyen onayı da kullanılabilir.'}`
    : event.attendanceMode === 'event_code'
      ? t.attendanceHelpCode
      : event.attendanceMode === 'organizer'
        ? t.attendanceHelpOrganizer
        : event.attendanceMode === 'ticket'
          ? t.attendanceHelpTicket
          : t.attendanceHelpSelf;
  const instantEnded =
    event.eventType === 'instant' && new Date(event.endsAt).getTime() <= Date.now();
  const instantActive =
    event.eventType === 'instant' && event.status === 'published' && !instantEnded;
  const instantMinutesLeft = Math.max(
    1,
    Math.ceil((new Date(event.endsAt).getTime() - Date.now()) / 60_000),
  );

  return (
    <div className="ss-page event-page">
      <section className="event-hero">
        <div className="event-hero__cover-image">
          <img src={event.coverUrl || DEFAULT_EVENT_COVER} alt={event.title} loading="eager" />
        </div>
        <div className="event-hero__body">
          <div className="event-hero__tags">
            <StatusTag tone="brand" plain>
              {categoryLabel(t, event.category)}
            </StatusTag>
            <StatusBadge status={event.status} messages={messages} />
            <StatusTag plain>{event.isFree ? t.freeLabel : t.paidLabel}</StatusTag>
            {instantActive ? (
              <StatusTag tone="brand" plain>
                {t.instantActive}
              </StatusTag>
            ) : instantEnded ? (
              <StatusTag plain>{t.instantEnded}</StatusTag>
            ) : null}
            {attendanceLabel(t, event) ? (
              <StatusTag tone="brand" plain>
                {attendanceLabel(t, event)}
              </StatusTag>
            ) : event.joinCta === 'joined' ? (
              <StatusTag plain>{t.joined}</StatusTag>
            ) : event.viewerParticipation ? (
              <StatusBadge status={event.viewerParticipation.status} messages={messages} />
            ) : null}
          </div>
          <h1 className="event-hero__title">{event.title}</h1>
          <div className="event-hero__meta">
            <span>
              <strong>{event.organizer.displayName}</strong>
            </span>
            <span suppressHydrationWarning>
              {instantActive
                ? `${t.instantActive} · ${t.instantMinutesLeft.replace('{n}', String(instantMinutesLeft))}`
                : instantEnded
                  ? t.instantEnded
                  : formatDateTime(event.startsAt, locale)}
            </span>
            <span>
              <IconMapPin size={14} /> {event.venueName}
            </span>
            <span>
              <IconUsers size={14} /> {t.goingCount.replace('{n}', String(event.confirmedCount))}
            </span>
          </div>
          <div className="event-hero__actions">
            <JoinCtaButton
              t={t}
              event={event}
              busy={busy}
              onJoin={() => void action(() => joinEvent(slug))}
              onCancel={() =>
                event.viewerParticipation
                  ? void action(() =>
                      cancelEventParticipant(slug, event.viewerParticipation!.publicId),
                    )
                  : undefined
              }
            />
            <AttendanceActions
              t={t}
              event={event}
              slug={slug}
              busy={busy}
              onRefresh={load}
              onError={setError}
            />
            {event.viewerParticipation && event.organizer.type !== 'user' ? (
              <Link
                className="ss-button ss-button--secondary ss-button--sm"
                href={authPath(locale, 'tickets')}
              >
                <IconTicket size={16} />
                {t.tickets}
              </Link>
            ) : null}
            {event.viewerCanSubmit ? (
              <button
                type="button"
                className="ss-button ss-button--primary ss-button--sm"
                disabled={busy}
                onClick={() => void action(() => submitEvent(slug))}
              >
                {t.submit}
              </button>
            ) : null}
            {instantActive && event.viewerCanManageParticipants ? (
              <button
                type="button"
                className="ss-button ss-button--secondary ss-button--sm"
                disabled={busy}
                onClick={() => void action(() => endInstantEvent(slug))}
              >
                <IconClose size={16} />
                {t.endInstant}
              </button>
            ) : null}
            {event.viewerCanEdit ? (
              <Link
                className="ss-button ss-button--secondary ss-button--sm"
                href={eventManagePath(locale, slug)}
              >
                <IconSettings size={16} />
                {t.manage}
              </Link>
            ) : null}
            {event.viewerCanManageParticipants ? (
              <Link
                className={`ss-button ${event.attendanceWindowOpen ? 'ss-button--primary' : 'ss-button--secondary ss-button--sm'}`}
                href={`${eventManagePath(locale, slug)}${event.attendanceWindowOpen ? '#participant-verification' : ''}`}
              >
                <IconUsers size={16} />
                {event.attendanceWindowOpen
                  ? participantVerificationLabel(t.verifyParticipants, event, participants)
                  : t.participants}
              </Link>
            ) : null}
            {event.viewerCanCheckIn && event.gpsAttendance?.mode !== 'gps_qr' ? (
              <Link
                className="ss-button ss-button--secondary ss-button--sm"
                href={eventCheckInPath(locale, slug)}
              >
                <IconQr size={16} />
                {t.checkIn}
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      {event.status === 'pending_approval' ? <Note>{t.pendingNote}</Note> : null}
      {event.status === 'changes_requested' ? <Note>{t.changesNote}</Note> : null}
      {event.status === 'rejected' ? <Note>{t.rejectedNote}</Note> : null}
      {event.status === 'cancelled' ? (
        <Note>
          {t.cancelledNote}
          {event.cancellationReason ? ` — ${event.cancellationReason}` : ''}
        </Note>
      ) : null}
      {event.remainingCapacity === 0 && event.viewerCanJoin ? <Note>{t.waitlistNote}</Note> : null}
      {error ? <InlineAlert>{error}</InlineAlert> : null}

      <div className="event-layout">
        <div className="event-layout__main">
          <EventChatSection event={event} slug={slug} locale={locale} />

          {event.officialHost ? (
            <section className="official-venue" aria-labelledby="official-venue-title">
              <div className="official-venue__identity">
                <div className="official-venue__logo">
                  {event.officialHost.logoUrl ? (
                    <img src={event.officialHost.logoUrl} alt={event.officialHost.displayName} />
                  ) : (
                    <IconBuilding size={28} />
                  )}
                </div>
                <div className="official-venue__heading">
                  <span className="official-venue__eyebrow">{t.officialVenueTitle}</span>
                  <h2 id="official-venue-title">
                    {event.officialHost.businessSlug ? (
                      <Link href={organizationPath(locale, event.officialHost.businessSlug)}>
                        {event.officialHost.displayName}
                      </Link>
                    ) : (
                      event.officialHost.displayName
                    )}
                  </h2>
                  <p>{t.officialVenueLead}</p>
                </div>
              </div>

              <div className="official-venue__facts">
                <span>
                  <IconMapPin size={17} />
                  <strong>{event.officialHost.venueName}</strong>
                  {[event.officialHost.districtName, event.officialHost.provinceName]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <span suppressHydrationWarning>
                  <IconCalendar size={17} />
                  {formatDateTime(event.startsAt, locale)}
                </span>
                {event.officialHost.addressText ? (
                  <span>
                    <IconMapPin size={17} />
                    {event.officialHost.addressText}
                  </span>
                ) : null}
              </div>

              {event.officialHost.participantBenefit ? (
                <div className="official-venue__benefit">
                  <span>{t.participantBenefit}</span>
                  <strong>{event.officialHost.participantBenefit}</strong>
                </div>
              ) : null}

              {officialFacilityLabels(t, event).length > 0 ? (
                <div className="official-venue__facilities">
                  <span>{t.facilities}</span>
                  <ul>
                    {officialFacilityLabels(t, event).map((facility) => (
                      <li key={facility}>{facility}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          ) : null}

          {attendanceStep(event) ? (
            <section className="ss-card">
              <strong>{attendanceStep(event)}</strong>
              {event.status === 'published' && Date.parse(event.endsAt) > Date.now() ? (
                <p>
                  <a
                    download="SosyoSpark.ics"
                    href={
                      'data:text/calendar;charset=utf-8,' + encodeURIComponent(calendarFile(event))
                    }
                  >
                    Takvime ekle
                  </a>{' '}
                  · Saat değişirse veya etkinlik iptal edilirse takvimini güncelle.
                </p>
              ) : null}
            </section>
          ) : null}
          {event.status === 'completed' ? (
            <section className="ss-card">
              <h2>Etkinlik sonrası</h2>
              <PlanPreferences series={event.slug} />
              {event.viewerAttendance?.verifiedAt ? (
                <p>
                  <a href="#reviews">Etkinliği ve varsa mekânı ayrı değerlendir</a> ·{' '}
                  <a href={authPath(locale, 'badges')}>Sosyal pasaportum</a>
                </p>
              ) : null}
              {event.viewerCanManageParticipants ? (
                <a
                  href={
                    authPath(locale, 'createEvent') + '?repeat=' + encodeURIComponent(event.slug)
                  }
                >
                  Yeni tarihe kopyala
                </a>
              ) : (
                <a href={authPath(locale, 'explore')}>Sonraki planı keşfet</a>
              )}
            </section>
          ) : null}
          {event.summary || event.description ? (
            <Panel>
              <PanelHead title={t.aboutEvent} />
              <PanelBody>
                {event.summary ? <p className="event-section__lead">{event.summary}</p> : null}
                <p className="event-section__prose">{event.description}</p>
              </PanelBody>
            </Panel>
          ) : null}

          {event.agendaText ? (
            <Panel>
              <PanelHead title={t.whatHappens} />
              <PanelBody>
                <p className="event-section__prose">{event.agendaText}</p>
              </PanelBody>
            </Panel>
          ) : null}

          {event.participantNotes ? (
            <Panel>
              <PanelHead title={t.eventContent} />
              <PanelBody>
                <p className="event-section__prose">{event.participantNotes}</p>
              </PanelBody>
            </Panel>
          ) : null}

          <span id="reviews" />
          <EventReviewsPanel locale={locale} slug={slug} />

          <Panel>
            <PanelHead title={t.postsTitle} />
            <PanelBody>
              {posts.length === 0 ? (
                <p className="ss-muted-text">{t.postsEmpty}</p>
              ) : (
                <div className="feed__list">
                  {posts.map((post) => (
                    <PostCard key={post.publicId} post={post} messages={messages} locale={locale} />
                  ))}
                </div>
              )}
            </PanelBody>
          </Panel>
        </div>

        <aside className="event-layout__aside">
          {/* Participation Info */}
          <Panel>
            <PanelHead title={t.participationInfo} />
            <PanelBody>
              <dl className="event-facts">
                <div>
                  <dt>{t.capacity}</dt>
                  <dd>
                    {event.confirmedCount} / {event.capacity} · {event.remainingCapacity}{' '}
                    {t.spotsLeft}
                  </dd>
                </div>
                {event.eventType === 'instant' ? (
                  <div>
                    <dt>{t.when}</dt>
                    <dd suppressHydrationWarning>
                      {instantActive
                        ? `${t.instantActive} · ${t.instantMinutesLeft.replace('{n}', String(instantMinutesLeft))}`
                        : instantEnded
                          ? t.instantEnded
                          : t.instantEvent}
                    </dd>
                  </div>
                ) : (
                  <div>
                    <dt>{t.deadline}</dt>
                    <dd suppressHydrationWarning>
                      {formatDateTime(event.registrationDeadline, locale)}
                    </dd>
                  </div>
                )}
                <div>
                  <dt>{t.free}</dt>
                  <dd>{event.isFree ? t.freeLabel : t.paidLabel}</dd>
                </div>
                <div>
                  <dt>{t.attendanceMode}</dt>
                  <dd>{attendanceHelp}</dd>
                </div>
              </dl>
              <div className="capacity" style={{ marginTop: '0.75rem' }}>
                <div className="ss-progress">
                  <span className="ss-progress__bar" style={{ width: `${filled}%` }} />
                </div>
              </div>
            </PanelBody>
          </Panel>

          {/* Location & Venue */}
          <Panel>
            <PanelHead title={t.locationSection} />
            <PanelBody>
              <dl className="event-facts">
                <div>
                  <dt>{t.venue}</dt>
                  <dd>
                    <strong>
                      {event.venueName ?? hostingModeLabel(locale, event.hostingMode)}
                    </strong>
                  </dd>
                </div>
                {event.addressText ? (
                  <div>
                    <dt>{t.address}</dt>
                    <dd>{event.addressText}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>{t.province}</dt>
                  <dd>
                    {event.districtName ? `${event.districtName} · ` : ''}
                    {event.provinceName}
                  </dd>
                </div>
              </dl>
            </PanelBody>
          </Panel>

          {/* Participants */}
          <Panel>
            <PanelHead title={t.participants} />
            <PanelBody>
              {participants === null ? (
                <p className="ss-muted-text">{t.participantsPrivate}</p>
              ) : participants.length === 0 ? (
                <p className="ss-muted-text">0</p>
              ) : (
                <ul className="event-people">
                  {participants.slice(0, 12).map((item) => (
                    <li key={item.publicId}>
                      <UserAvatar name={item.displayName} size="sm" />
                      <span>{item.displayName}</span>
                      {item.attendanceLevel === 'verified' ? (
                        <span className="ss-badge ss-badge--success" style={{ fontSize: '0.7rem' }}>
                          ✓
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </PanelBody>
          </Panel>

          {/* Contact */}
          {event.contactName || event.contactPhone || event.contactEmail || event.contactUrl ? (
            <Panel>
              <PanelHead title={t.contact} />
              <PanelBody>
                <dl className="event-facts">
                  {event.contactName ? (
                    <div>
                      <dt>{t.contactName}</dt>
                      <dd>{event.contactName}</dd>
                    </div>
                  ) : null}
                  {event.contactPhone ? (
                    <div>
                      <dt>{t.contactPhone}</dt>
                      <dd>
                        <a href={`tel:${event.contactPhone}`}>{event.contactPhone}</a>
                      </dd>
                    </div>
                  ) : null}
                  {event.contactEmail ? (
                    <div>
                      <dt>{t.contactEmail}</dt>
                      <dd>
                        <a href={`mailto:${event.contactEmail}`}>{event.contactEmail}</a>
                      </dd>
                    </div>
                  ) : null}
                  {event.contactUrl ? (
                    <div>
                      <dt>{t.contactWeb}</dt>
                      <dd>
                        <a href={event.contactUrl} rel="noreferrer noopener" target="_blank">
                          {event.contactUrl}
                        </a>
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </PanelBody>
            </Panel>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

export function EventManagePage({ locale, slug }: { locale: Locale; slug: string }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [event, setEvent] = useState<Event | null>(null);
  const [categories, setCategories] = useState<EventCategory[]>([]);
  const [participants, setParticipants] = useState<EventParticipant[]>([]);
  const [waitlist, setWaitlist] = useState<EventParticipant[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [attendanceCode, setAttendanceCode] = useState<{
    qrPayload: string;
    code: string;
    eventSlug: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [editSchedule, setEditSchedule] = useState(false);
  const [editHostingMode, setEditHostingMode] = useState<EventHostingMode>('direct_venue');

  async function load() {
    try {
      const [next, categoryItems] = await Promise.all([fetchEvent(slug), fetchEventCategories()]);
      setCategories(categoryItems);
      if (!next.viewerCanManageParticipants) {
        setForbidden(true);
        setEvent(next);
        return;
      }
      const [confirmed, waiting] = await Promise.all([
        fetchEventParticipants(slug).catch(() => []),
        fetchEventParticipants(slug, true).catch(() => []),
      ]);
      setForbidden(false);
      setEvent(next);
      setEditHostingMode(next.hostingMode);
      setEditSchedule(false);
      setParticipants(confirmed);
      setWaitlist(waiting);
    } catch {
      setError(t.error);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => {
    if (!event?.viewerCanManageParticipants || forbidden) return;
    const focusFromHash = () => {
      if (window.location.hash === '#participant-verification') focusParticipantVerification();
    };
    focusFromHash();
    window.addEventListener('hashchange', focusFromHash);
    return () => window.removeEventListener('hashchange', focusFromHash);
  }, [event?.publicId, event?.viewerCanManageParticipants, forbidden]);

  async function handleCoverUpload(file: File) {
    if (!event?.viewerCanUploadCover || uploadingCover) return;
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setError('JPG, PNG veya WebP seçin.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Görsel boyutu 5MB altında olmalıdır.');
      return;
    }
    setUploadingCover(true);
    setError(null);
    setSaved(false);
    try {
      const updated = await uploadEventCover(slug, file);
      setEvent(updated);
      setSaved(true);
    } catch {
      setError(t.error);
    } finally {
      setUploadingCover(false);
    }
  }

  async function handleCoverRemove() {
    if (!event?.viewerCanEdit || uploadingCover) return;
    setUploadingCover(true);
    setError(null);
    setSaved(false);
    try {
      const updated = await clearEventCover(slug);
      setEvent(updated);
      setSaved(true);
    } catch {
      setError(t.error);
    } finally {
      setUploadingCover(false);
    }
  }

  async function save(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!event?.viewerCanEdit || busy) return;
    const form = new FormData(formEvent.currentTarget);
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const hostingMode = editHostingMode;
      const schedule =
        editSchedule && event.viewerCanEditSchedule
          ? event.viewerUsesSimpleSchedule
            ? memberSchedule(form)
            : Object.fromEntries(
                ['startsAt', 'endsAt', 'registrationDeadline'].map((key) => [
                  key,
                  new Date(`${String(form.get(key))}+03:00`).toISOString(),
                ]),
              )
          : {};
      const changedSchedule = Object.fromEntries(
        Object.entries(schedule).filter(
          ([key, value]) =>
            new Date(value).getTime() !==
            new Date(event[key as 'startsAt' | 'endsAt' | 'registrationDeadline']).getTime(),
        ),
      );
      await updateEvent(slug, {
        title: String(form.get('title') ?? ''),
        description: String(form.get('description') ?? ''),
        summary: String(form.get('summary') || '') || null,
        agendaText: String(form.get('agendaText') || '') || null,
        participantNotes: String(form.get('participantNotes') || '') || null,
        contactName: String(form.get('contactName') || '') || null,
        contactPhone: String(form.get('contactPhone') || '') || null,
        contactEmail: String(form.get('contactEmail') || '') || null,
        contactUrl: String(form.get('contactUrl') || '') || null,
        publicParticipantList: form.get('publicParticipantList') === 'on',
        ...changedSchedule,
        ...(event.viewerCanEditCapacity && Number(form.get('capacity')) !== event.capacity
          ? { capacity: Number(form.get('capacity')) }
          : {}),
        categorySlug: String(form.get('categorySlug') ?? ''),
        ...(hostingMode !== event.hostingMode ? { hostingMode } : {}),
        venueName: hostingMode === 'direct_venue' ? String(form.get('venueName') ?? '') : null,
        addressText:
          hostingMode === 'direct_venue' ? String(form.get('addressText') || '') || null : null,
        ...attendanceValues(form, hostingMode),
      });
      await load();
      setSaved(true);
    } catch (caught) {
      setError(eventFormError(locale, caught, t.error));
    } finally {
      setBusy(false);
    }
  }

  async function resubmit() {
    if (!event?.viewerCanSubmit || busy) return;
    setBusy(true);
    setError(null);
    try {
      setEvent(await submitEvent(slug));
    } catch (caught) {
      setError(eventFormError(locale, caught, t.error));
    } finally {
      setBusy(false);
    }
  }

  async function startCode() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const opened = await startAttendanceCode(slug);
      setAttendanceCode(opened);
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  if (forbidden) {
    return (
      <div className="ss-page">
        <ForbiddenBlock
          title={t.manageForbidden}
          description={t.manageForbidden}
          actions={
            <Link
              className="ss-button ss-button--secondary ss-button--sm"
              href={eventPath(locale, slug)}
            >
              {t.detail}
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <Link className="ss-head__back" href={eventPath(locale, slug)}>
            {event?.title ?? t.title}
          </Link>
          <h1 className="ss-head__title">{event?.viewerCanEdit ? t.manage : t.participants}</h1>
        </div>
        {event ? (
          <div className="ss-head__actions">
            <StatusBadge status={event.status} messages={messages} />
            {event.viewerCanManageParticipants && event.attendanceWindowOpen ? (
              <button
                type="button"
                className="ss-button ss-button--primary"
                onClick={focusParticipantVerification}
              >
                <IconUsers size={16} />
                {participantVerificationLabel(t.verifyParticipants, event, participants)}
              </button>
            ) : null}
            {event.viewerCanCheckIn && event.gpsAttendance?.mode !== 'gps_qr' ? (
              <Link
                className="ss-button ss-button--secondary ss-button--sm"
                href={eventCheckInPath(locale, slug)}
              >
                <IconQr size={16} />
                {t.checkIn}
              </Link>
            ) : null}
          </div>
        ) : null}
      </header>

      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {saved ? (
        <InlineAlert tone="success">
          {locale === 'tr'
            ? 'Etkinlik değişiklikleri kaydedildi.'
            : locale === 'de'
              ? 'Die Änderungen am Event wurden gespeichert.'
              : 'Event changes saved.'}
        </InlineAlert>
      ) : null}
      {event?.rejectionReason && ['rejected', 'changes_requested'].includes(event.status) ? (
        <InlineAlert>
          <strong>
            {locale === 'tr'
              ? 'Yönetim gerekçesi: '
              : locale === 'de'
                ? 'Begründung: '
                : 'Review reason: '}
          </strong>
          {event.rejectionReason}
        </InlineAlert>
      ) : null}

      {event ? (
        <>
          <Panel>
            <PanelHead
              title={t.participation}
              description={[
                t.goingCount.replace('{n}', String(event.confirmedCount)),
                event.presentCount != null
                  ? t.hereCount.replace('{n}', String(event.presentCount))
                  : null,
                event.verifiedCount != null
                  ? t.verifiedCount.replace('{n}', String(event.verifiedCount))
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            />
          </Panel>

          {event.viewerCanEdit ? (
            <>
              <EventHostingRoundSetup locale={locale} event={event} />

              <Panel>
                <PanelHead
                  title={t.coverImage}
                  description={memberEventCopy[locale].optionalCover}
                />
                <PanelBody>
                  {event.viewerCanUploadCover ? (
                    <UploadGuidance kind="event" locale={locale} />
                  ) : null}
                  <div className="event-manage-cover">
                    <div className="event-manage-cover__preview">
                      <img src={event.coverUrl || DEFAULT_EVENT_COVER} alt={event.title} />
                    </div>
                    {event.viewerCanUploadCover ? (
                      <div className="ss-btn-row" style={{ marginTop: '0.75rem' }}>
                        <label className="ss-button ss-button--secondary ss-button--sm">
                          {uploadingCover
                            ? t.saving
                            : event.coverUrl && event.coverUrl !== DEFAULT_EVENT_COVER
                              ? t.changeCover
                              : t.uploadCover}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                            style={{ display: 'none' }}
                            disabled={uploadingCover}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) void handleCoverUpload(file);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        {event.coverUrl && event.coverUrl !== DEFAULT_EVENT_COVER ? (
                          <button
                            type="button"
                            className="ss-button ss-button--ghost ss-button--sm"
                            disabled={uploadingCover}
                            onClick={() => void handleCoverRemove()}
                          >
                            {t.removeCover}
                          </button>
                        ) : null}
                      </div>
                    ) : (
                      <Note>{memberEventCopy[locale].defaultCover}</Note>
                    )}
                  </div>
                </PanelBody>
              </Panel>

              <Panel>
                <PanelHead title={t.titleLabel} />
                <PanelBody>
                  <form className="ss-form" onSubmit={(item) => void save(item)}>
                    <label className="ss-label">
                      {t.titleLabel}
                      <input name="title" defaultValue={event.title} suppressHydrationWarning />
                    </label>
                    <label className="ss-label">
                      {t.summary}
                      <input name="summary" maxLength={280} defaultValue={event.summary ?? ''} />
                    </label>
                    <label className="ss-label">
                      {t.description}
                      <textarea
                        name="description"
                        rows={4}
                        defaultValue={event.description}
                        suppressHydrationWarning
                      />
                    </label>
                    <label className="ss-label">
                      {t.whatHappens}
                      <textarea
                        name="agendaText"
                        rows={5}
                        maxLength={4000}
                        defaultValue={event.agendaText ?? ''}
                      />
                    </label>
                    <label className="ss-label">
                      {t.notes}
                      <textarea
                        name="participantNotes"
                        rows={3}
                        maxLength={2000}
                        defaultValue={event.participantNotes ?? ''}
                      />
                    </label>
                    <fieldset className="ss-fieldset">
                      <legend>{t.when}</legend>
                      <p>
                        {formatDateTime(event.startsAt, locale)} –{' '}
                        {formatDateTime(event.endsAt, locale)}
                      </p>
                      {event.viewerCanEditSchedule ? (
                        <label className="ss-check">
                          <input
                            type="checkbox"
                            checked={editSchedule}
                            onChange={(e) => setEditSchedule(e.target.checked)}
                          />
                          {locale === 'tr'
                            ? 'Tarih ve saati değiştir'
                            : locale === 'de'
                              ? 'Datum und Uhrzeit ändern'
                              : 'Change the schedule'}
                        </label>
                      ) : null}
                      {event.hasHostingCommitment && !event.viewerCanEditCapacity ? (
                        <Note>{memberEventCopy[locale].locked}</Note>
                      ) : null}
                      {editSchedule && event.viewerCanEditSchedule ? (
                        event.viewerUsesSimpleSchedule ? (
                          <SimpleEventSchedule
                            locale={locale}
                            startsAt={event.startsAt}
                            endsAt={event.endsAt}
                          />
                        ) : (
                          <div className="ss-form__grid">
                            {(['startsAt', 'endsAt', 'registrationDeadline'] as const).map(
                              (key) => (
                                <label className="ss-label" key={key}>
                                  {key === 'startsAt'
                                    ? t.startsAt
                                    : key === 'endsAt'
                                      ? t.endsAt
                                      : t.deadline}
                                  <input
                                    name={key}
                                    type="datetime-local"
                                    required
                                    defaultValue={new Date(
                                      new Date(event[key]).getTime() + 3 * 3600000,
                                    )
                                      .toISOString()
                                      .slice(0, 16)}
                                  />
                                </label>
                              ),
                            )}
                            <p className="ss-label__hint">
                              {locale === 'tr'
                                ? 'Saatler Türkiye saatidir.'
                                : locale === 'de'
                                  ? 'Zeiten gelten für die Türkei.'
                                  : 'Times are in Turkey time.'}
                            </p>
                          </div>
                        )
                      ) : null}
                    </fieldset>
                    <label className="ss-label">
                      {t.capacity}
                      <input
                        name="capacity"
                        type="number"
                        min={Math.max(1, event.confirmedCount)}
                        max={event.viewerCapacityLimit ?? 100000}
                        defaultValue={event.capacity}
                        disabled={!event.viewerCanEditCapacity}
                        required
                      />
                    </label>
                    {event.viewerCapacityLimit === 4 ? (
                      <p className="ss-label__hint">{memberEventCopy[locale].capacity}</p>
                    ) : null}
                    <label className="ss-check">
                      <input
                        type="checkbox"
                        name="publicParticipantList"
                        defaultChecked={event.publicParticipantList}
                      />
                      {t.publicList}
                    </label>
                    <div className="ss-form__grid">
                      <label className="ss-label">
                        {t.category}
                        <select
                          name="categorySlug"
                          defaultValue={
                            categories.some((category) => category.slug === event.category.slug)
                              ? event.category.slug
                              : ''
                          }
                          required
                          suppressHydrationWarning
                        >
                          <option value="" disabled>
                            {t.category}
                          </option>
                          {categories.map((category) => (
                            <option key={category.slug} value={category.slug}>
                              {categoryLabel(t, category)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="ss-label">
                        {hostingModeText(locale).label}
                        <select
                          name="hostingMode"
                          value={editHostingMode}
                          onChange={(e) => setEditHostingMode(e.target.value as EventHostingMode)}
                          disabled={event.status === 'published'}
                          suppressHydrationWarning
                        >
                          <option value="no_venue">{hostingModeText(locale).noVenue}</option>
                          <option value="direct_venue">{hostingModeText(locale).direct}</option>
                          {event.organizer.type !== 'user' ? (
                            <>
                              <option value="hosting_offers">
                                {hostingModeText(locale).offers}
                              </option>
                              <option value="sealed_hosting_bid">
                                {hostingModeText(locale).sealed}
                              </option>
                            </>
                          ) : null}
                        </select>
                        <span className="ss-label__hint">{hostingModeText(locale).choiceHint}</span>
                      </label>
                      {editHostingMode === 'direct_venue' ? (
                        <EventVenueFields
                          key={`${event.publicId}:${event.venueName}:${event.addressText}`}
                          locale={locale}
                          initialVenue={event.venueName ?? ''}
                          initialAddress={event.addressText ?? ''}
                          search={event.viewerUsesSimpleSchedule}
                        />
                      ) : null}
                    </div>
                    {event.organizer.type !== 'user' &&
                    event.confirmedCount >= 10 &&
                    event.confirmedCount <= 24 ? (
                      <Note>{hostingModeText(locale).offersSuggestion}</Note>
                    ) : null}
                    {event.organizer.type !== 'user' && event.confirmedCount >= 25 ? (
                      <Note>{hostingModeText(locale).sealedSuggestion}</Note>
                    ) : null}
                    <AttendanceFields t={t} event={event} hosting={editHostingMode} />
                    <fieldset className="ss-fieldset">
                      <legend>{t.contact}</legend>
                      <div className="ss-form__grid">
                        <label className="ss-label">
                          {t.contactName}
                          <input
                            name="contactName"
                            maxLength={120}
                            defaultValue={event.contactName ?? ''}
                          />
                        </label>
                        <label className="ss-label">
                          {t.contactPhone}
                          <input
                            name="contactPhone"
                            maxLength={40}
                            defaultValue={event.contactPhone ?? ''}
                          />
                        </label>
                        <label className="ss-label">
                          {t.contactEmail}
                          <input
                            name="contactEmail"
                            type="email"
                            maxLength={320}
                            defaultValue={event.contactEmail ?? ''}
                          />
                        </label>
                        <label className="ss-label">
                          {t.contactWeb}
                          <input
                            name="contactUrl"
                            type="url"
                            maxLength={500}
                            defaultValue={event.contactUrl ?? ''}
                          />
                        </label>
                      </div>
                    </fieldset>
                    <div className="ss-form__actions">
                      <button
                        type="submit"
                        className="ss-button ss-button--primary"
                        disabled={busy}
                      >
                        {busy ? t.saving : t.save}
                      </button>
                      {event.viewerCanSubmit ? (
                        <button
                          type="button"
                          className="ss-button ss-button--secondary"
                          disabled={busy}
                          onClick={() => void resubmit()}
                        >
                          {locale === 'tr'
                            ? 'Kaydedilen düzeltmeleri onaya gönder'
                            : locale === 'de'
                              ? 'Gespeicherte Änderungen zur Prüfung senden'
                              : 'Submit saved changes for review'}
                        </button>
                      ) : null}
                    </div>
                  </form>
                </PanelBody>
              </Panel>
            </>
          ) : (
            <Note>{eventLifecycleCopy[locale].readOnly}</Note>
          )}

          {event.attendanceMode === 'event_code' && event.attendanceWindowOpen ? (
            <Panel>
              <PanelHead title={t.codeReady} />
              <PanelBody>
                <div className="ss-btn-row">
                  <button
                    type="button"
                    className="ss-button ss-button--primary ss-button--sm"
                    disabled={busy}
                    onClick={() => void startCode()}
                  >
                    <IconQr size={16} />
                    {t.startCode}
                  </button>
                </div>
                {attendanceCode?.eventSlug === slug ? (
                  <>
                    <AttendanceQr payload={attendanceCode.qrPayload} />
                    {event.gpsAttendance?.mode === 'gps_qr' ? (
                      <p>Katılımcılar 10 dakikalık GPS kontrolünden sonra QR kodunu okutmalı.</p>
                    ) : (
                      <p className="ss-head__lead" style={{ marginTop: 12 }}>
                        {t.codeReady} · <code className="ss-codeblock">{attendanceCode.code}</code>
                      </p>
                    )}
                  </>
                ) : null}
              </PanelBody>
            </Panel>
          ) : null}

          <Panel
            id="participant-verification"
            tabIndex={-1}
            aria-label={t.verifyParticipants}
            style={{
              scrollMarginTop: 'calc(var(--ss-shell-topbar-height) + var(--ss-safe-top) + 1rem)',
            }}
          >
            <PanelHead title={t.participants} description={`${participants.length}`} />
            <ul className="ss-rows">
              {[...participants, ...waitlist].map((item) => (
                <li key={item.publicId}>
                  <div className="user-row">
                    <UserAvatar name={item.displayName} size="md" />
                    <div className="user-row__text">
                      <span className="user-row__name">{item.displayName}</span>
                      <span className="user-row__handle">@{item.username}</span>
                      {item.waitlistPosition ? (
                        <span className="user-row__meta">
                          {t.waitlist} #{item.waitlistPosition}
                        </span>
                      ) : null}
                      <span className="user-row__meta">
                        {item.attendanceLevel === 'verified'
                          ? t.verifiedLabel
                          : item.attendanceLevel === 'self_present'
                            ? t.hereLabel
                            : t.attendingLabel}
                      </span>
                    </div>
                    <div className="user-row__actions">
                      {event.attendanceWindowOpen &&
                      item.attendanceLevel !== 'verified' &&
                      !item.waitlistPosition ? (
                        <button
                          type="button"
                          className="ss-button ss-button--ghost ss-button--sm"
                          disabled={busy || event.gpsAttendance?.mode === 'gps_qr'}
                          onClick={() =>
                            void confirmAttendance(slug, item.publicId).then(() => load())
                          }
                        >
                          {t.confirmAttendance}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="ss-ibtn"
                        aria-label={t.cancel}
                        title={t.cancel}
                        onClick={() => void cancelEventParticipant(slug, item.publicId).then(load)}
                      >
                        <IconClose size={18} />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        </>
      ) : null}
    </div>
  );
}

export function TicketsPage({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const [failed, setFailed] = useState(false);
  const [tickets, setTickets] = useState<EventTicket[] | null>(null);

  const paging = useContinuation(locale);
  async function load(cursor?: string) {
    const request = paging.start(cursor);
    try {
      const result = await fetchTickets({ limit: 30, ...(cursor ? { cursor } : {}) });
      if (!request.active()) return;
      setTickets((old) => (cursor ? [...(old ?? []), ...result.tickets] : result.tickets));
      request.done(result.nextCursor);
    } catch {
      if (!request.active()) return;
      request.fail();
      if (!cursor) {
        setTickets([]);
        setFailed(true);
      }
    }
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.tickets}</h1>
          <p className="ss-head__lead">{t.ticketLead}</p>
        </div>
      </header>
      <TabNav items={eventTabs(locale, t, 'tickets')} label={t.title} />
      {failed ? (
        <p role="alert">{t.error}</p>
      ) : tickets === null ? (
        <CardSkeleton count={2} />
      ) : tickets.length === 0 ? (
        <EmptyBlock
          icon={<IconTicket size={24} />}
          title={t.emptyTickets}
          description={t.lead}
          actions={
            <Link
              className="ss-button ss-button--secondary ss-button--sm"
              href={authPath(locale, 'events')}
            >
              {t.title}
            </Link>
          }
        />
      ) : (
        <div className="ss-cards">
          {tickets.map((ticket) => (
            <article className="ticket" key={ticket.publicId}>
              <div className="ticket__head">
                <IconTicket size={18} />
                <strong>{ticket.eventTitle}</strong>
              </div>
              <div className="ticket__perforation" aria-hidden="true" />
              <div className="ticket__body">
                <span className="ec__fact" suppressHydrationWarning>
                  <IconCalendar size={14} />
                  {formatDateTime(ticket.startsAt, locale)}
                </span>
                <span className="ec__fact">
                  <IconMapPin size={14} />
                  {ticket.venueName}
                </span>
                <div className="ss-btn-row">
                  <Link
                    className="ss-button ss-button--secondary ss-button--sm"
                    href={ticketPath(locale, ticket.publicId)}
                  >
                    <IconQr size={16} />
                    {t.ticketAction}
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      {paging.more(load)}{' '}
    </div>
  );
}

export function TicketDetailPage({ publicId, locale }: { publicId: string; locale: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [ticket, setTicket] = useState<EventTicket | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    void fetchTicket(publicId)
      .then(setTicket)
      .catch(() => setMissing(true));
    void fetchTicketQr(publicId)
      .then((result) => setCode(result.qrPayload))
      .catch(() => setCode(null));
  }, [publicId]);

  if (missing) {
    return (
      <div className="ss-page">
        <EmptyBlock
          title={messages.shell.notFoundTitle}
          description={messages.shell.notFoundBody}
          actions={
            <Link
              className="ss-button ss-button--secondary ss-button--sm"
              href={authPath(locale, 'tickets')}
            >
              {t.tickets}
            </Link>
          }
        />
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="ss-page">
        <Panel>
          <RowSkeleton count={2} />
        </Panel>
      </div>
    );
  }

  const status = ticket.revokedAt ? 'revoked' : ticket.usedAt ? 'checked_in' : 'active';

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <Link className="ss-head__back" href={authPath(locale, 'tickets')}>
            {t.tickets}
          </Link>
          <h1 className="ss-head__title">{ticket.eventTitle}</h1>
        </div>
        <div className="ss-head__actions">
          <StatusBadge status={status} messages={messages} />
        </div>
      </header>

      <article className="ticket ticket--detail">
        <div className="ticket__head">
          <IconTicket size={18} />
          <strong>{ticket.eventTitle}</strong>
        </div>
        <Link href={eventPath(locale, ticket.eventSlug)}>Etkinlik ve katılım seçenekleri</Link>
        <div className="ticket__perforation" aria-hidden="true" />
        <div className="ticket__body">
          <span className="ec__fact" suppressHydrationWarning>
            <IconCalendar size={14} />
            {formatDateTime(ticket.startsAt, locale)}
          </span>
          <span className="ec__fact">
            <IconMapPin size={14} />
            {ticket.venueName}
          </span>
          {code ? (
            <div className="ticket__qr">
              <span className="ticket__qr-label">{t.ticketCode}</span>
              <code className="ss-codeblock">{code}</code>
              <p className="ss-head__lead" style={{ margin: 0 }}>
                {t.ticketLead}
              </p>
            </div>
          ) : null}
        </div>
      </article>
    </div>
  );
}

export function EventCheckInPage({ slug, locale }: { slug: string; locale: Locale }) {
  return <EventCheckInScanner key={slug} slug={slug} locale={locale} />;
}

export function isScanSessionActive(session: EventCheckInSession | null, slug: string): boolean {
  const now = Date.now();
  return Boolean(
    session &&
    session.publicId &&
    session.eventSlug === slug &&
    !session.closedAt &&
    Date.parse(session.openedAt) < Date.parse(session.closesAt) &&
    Date.parse(session.openedAt) <= now &&
    Date.parse(session.closesAt) >= now,
  );
}

function EventCheckInScanner({ slug, locale }: { slug: string; locale: Locale }) {
  const t = copy[locale];
  const [token, setToken] = useState('');
  const [session, setSession] = useState<EventCheckInSession | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const sessionActive = isScanSessionActive(session, slug);

  useEffect(() => {
    if (!session) return;
    // Existing tickets remain valid at the exact closing instant, but not after it.
    const timer = window.setTimeout(
      () => {
        setSession(null);
        setResult(null);
        setError(eventLifecycleCopy[locale].sessionRequired);
      },
      Math.max(0, Math.min(Date.parse(session.closesAt) - Date.now() + 1, 2_147_483_647)),
    );
    return () => window.clearTimeout(timer);
  }, [session, locale]);

  async function open() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    setSession(null);
    try {
      const opened = await openCheckInSession(slug);
      if (!isScanSessionActive(opened, slug)) {
        setError(eventLifecycleCopy[locale].sessionRequired);
      } else {
        setSession(opened);
      }
    } catch (caught) {
      setError(eventActionError(locale, caught, t.error));
    } finally {
      setBusy(false);
    }
  }

  async function submit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (busy) return;
    if (!session || !isScanSessionActive(session, slug)) {
      setSession(null);
      setResult(null);
      setError(eventLifecycleCopy[locale].sessionRequired);
      return;
    }
    if (!token.trim()) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const outcome = await checkInEvent(slug, token.trim(), {
        sessionPublicId: session.publicId,
        officialHostAssignmentPublicId: session.officialHostAssignmentPublicId,
      });
      setResult(outcome.participation.displayName);
      setToken('');
    } catch (caught) {
      setError(eventActionError(locale, caught, t.error));
      if (
        caught instanceof EventsApiError &&
        ([401, 403, 404].includes(caught.status) ||
          caught.code === 'EVENT_TICKET_INVALID' ||
          caught.code === 'EVENT_CHECK_IN_WINDOW_CLOSED')
      ) {
        setSession(null);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <Link className="ss-head__back" href={eventPath(locale, slug)}>
            {t.title}
          </Link>
          <h1 className="ss-head__title">{t.checkIn}</h1>
          <p className="ss-head__lead">{t.checkInLead}</p>
        </div>
        <div className="ss-head__actions">
          <button
            type="button"
            className="ss-button ss-button--secondary ss-button--sm"
            disabled={busy || sessionActive}
            onClick={() => void open()}
          >
            <IconQr size={16} />
            {t.openSession}
          </button>
        </div>
      </header>

      {sessionActive ? (
        <InlineAlert tone="success">{t.sessionOpen}</InlineAlert>
      ) : (
        <Note>{eventLifecycleCopy[locale].sessionRequired}</Note>
      )}
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {result ? (
        <InlineAlert tone="success" icon={<IconCheckCircle size={18} />}>
          {result}
        </InlineAlert>
      ) : null}

      <Panel>
        <PanelBody>
          <form className="ss-form" onSubmit={(event) => void submit(event)}>
            <label className="ss-label">
              {t.token}
              <textarea
                value={token}
                disabled={busy || !sessionActive}
                rows={3}
                required
                suppressHydrationWarning
                onChange={(event) => setToken(event.target.value)}
              />
            </label>
            <div className="ss-form__actions">
              <button
                type="submit"
                className="ss-button ss-button--primary"
                disabled={busy || !sessionActive || !token.trim()}
              >
                <IconCheckCircle size={16} />
                {t.scan}
              </button>
            </div>
          </form>
        </PanelBody>
      </Panel>

      <Note icon={<IconUsers size={18} />}>{t.checkInLead}</Note>
    </div>
  );
}
