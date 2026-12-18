import { EventGpsCard } from './event-gps-card';
import { ApiError } from './api-client';
import { gpsInputs } from '@sosyospark/contracts';
import { PlanPreferences } from './plan-preferences';
import { attendanceStep, calendarFile } from '@sosyospark/contracts';
import { registerPush } from './notifications';
import React, { useEffect, useState } from 'react';
import { Linking, ScrollView, Share, View } from 'react-native';
import {
  createEventRequestSchema,
  updateEventRequestSchema,
  eventResponseSchema,
  eventTicketQrSchema,
  eventCheckInSessionSchema,
  dmConversationResponseSchema,
  dmConversationsResponseSchema,
  eventLocalDay,
  isMemberEventStartAllowed,
  type Event as SparkEvent,
} from '@sosyospark/contracts';
import * as events from './reference-api/events';
import { api } from './runtime';
import { useApp } from './app-context';
import { Query, Pages, Tabs } from './screen-kit';
import {
  NativeForm,
  text,
  integer,
  optionalText,
  type FormValues,
  type FormSpec,
} from './native-form';
import { Button, Card, Field, Txt, styles, useAction } from './ui';
import { NativeEventCard } from './explore';
import { RemoteImage } from './remote-media';
import { chooseMedia, uploadMedia } from './media';
import { QrCode, QrScanner } from './qr';
import { useMessages, useFeatureCopy, dateLocale } from './locale';
import { NativePostCard, NativePostComposer, Bookmark } from './post-pages';
import { EventReviews } from './review-pages';
import { ReportForm } from './safety-pages';
import { HostingSetup } from './hosting-pages';
import { SelectField } from './forms';
import { dateTime, statusLabel } from './format';
import { API_ORIGIN } from './runtime';
import { EventVenueField } from './venue-field';

export function EventsPage() {
  const { navigate } = useApp(),
    t = useFeatureCopy('events'),
    [category, setCategory] = useState('');
  return (
    <Pages
      identity={`events/${category}`}
      load={async (cursor) => {
        const data = await events.fetchEvents({
          limit: 20,
          ...(cursor ? { cursor } : {}),
          ...(category ? { category } : {}),
        });
        return { items: data.events, nextCursor: data.nextCursor };
      }}
      header={
        <>
          <Txt large>{t.title}</Txt>
          <Txt muted>{t.lead}</Txt>
          <View style={styles.row}>
            <Button secondary title={t.mine} onPress={() => navigate({ name: 'myEvents' })} />
            <Button secondary title={t.tickets} onPress={() => navigate({ name: 'tickets' })} />
            <Button secondary title={t.myCalendar} onPress={() => navigate({ name: 'calendar' })} />
            <Button title={t.create} onPress={() => navigate({ name: 'eventCreate' })} />
          </View>
          <Query embedded identity="event-categories" load={events.fetchEventCategories}>
            {(categories) => (
              <SelectField
                label={t.category}
                value={category}
                onChange={setCategory}
                options={[
                  { id: '', name: 'Tümü' },
                  ...categories.map((c) => ({
                    id: c.slug,
                    name:
                      (t.categoryLabels as Record<string, string>)[c.slug] ??
                      c.nameKey.split('.').pop() ??
                      c.slug,
                  })),
                ]}
              />
            )}
          </Query>
        </>
      }
      itemKey={(event) => event.publicId}
      empty={t.empty}
      render={(event, refresh) => (
        <NativeEventCard event={event} navigate={navigate} refresh={refresh} />
      )}
    />
  );
}
export function NativeEventPage({ slug }: { slug: string }) {
  const { navigate, user } = useApp(),
    { busy, run } = useAction(),
    t = useFeatureCopy('events');
  const [notice, notify] = useState('');
  const [tab, setTab] = useState('about'),
    [report, setReport] = useState(false);
  return (
    <Query identity={`event/${slug}`} load={() => events.fetchEvent(slug)}>
      {(event, refresh) => (
        <>
          <NativeEventCard event={event} navigate={navigate} refresh={refresh} />
          <Card>
            <View style={styles.row}>
              <Bookmark entityType="event" id={event.publicId} />
              <Button
                secondary
                title="Paylaş"
                onPress={() =>
                  void Share.share({ message: `${API_ORIGIN}/etkinlikler/${event.slug}` })
                }
              />
              <Button secondary title="Bildir" onPress={() => setReport(!report)} />
            </View>
            {event.status === 'completed' ? (
              <>
                <Txt large>Etkinlik sonrası</Txt>
                <PlanPreferences series={slug} />
                {event.viewerAttendance?.verifiedAt ? (
                  <Button
                    secondary
                    title="Etkinliği ve varsa mekânı değerlendir"
                    onPress={() => setTab('reviews')}
                  />
                ) : null}
                {event.viewerCanManageParticipants ? (
                  <Button
                    title="Yeni tarihe kopyala"
                    onPress={() => navigate({ name: 'eventCreate', repeat: slug })}
                  />
                ) : (
                  <Button
                    title="Sonraki planı keşfet"
                    onPress={() => navigate({ name: 'explore' })}
                  />
                )}
              </>
            ) : null}
            {attendanceStep(event) ? (
              <>
                <Txt>{attendanceStep(event)}</Txt>
                {event.status === 'published' && Date.parse(event.endsAt) > Date.now() ? (
                  <>
                    <Button
                      secondary
                      title="Telefon bildirimlerini aç"
                      onPress={() =>
                        void run(async () => {
                          notify(
                            (await registerPush(true))
                              ? 'Telefon bildirimlerin açık. Hatırlatma tercihlerini ayarlardan yönetebilirsin.'
                              : 'Uygulama içi bildirimlerin açık kalır.',
                          );
                        })
                      }
                    />
                    {notice ? <Txt>{notice}</Txt> : null}
                    <Button
                      secondary
                      title="Takvime ekle"
                      onPress={() =>
                        void run(async () => {
                          const [{ File, Paths }, sharing] = await Promise.all([
                            import('expo-file-system'),
                            import('expo-sharing'),
                          ]);
                          if (!(await sharing.isAvailableAsync())) {
                            notify('Bu cihazda takvim dosyası paylaşılamıyor.');
                            return;
                          }
                          const file = new File(Paths.cache, `plan-${Date.now()}.ics`);
                          try {
                            await file.create();
                            await file.write(calendarFile(event));
                            await sharing.shareAsync(file.uri, {
                              mimeType: 'text/calendar',
                              UTI: 'com.apple.ical.ics',
                            });
                          } finally {
                            if (file.exists) await file.delete();
                          }
                        })
                      }
                    />
                    <Txt muted>Saat değişirse veya etkinlik iptal edilirse takvimini güncelle.</Txt>
                  </>
                ) : null}
              </>
            ) : null}
            {event.viewerCanCancelParticipation && event.viewerParticipation ? (
              <Button
                secondary
                title={
                  event.viewerParticipation.status === 'waitlisted'
                    ? 'Yedek sıradan ayrıl'
                    : 'Gelemeyeceğim'
                }
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    await events.cancelEventParticipant(slug, event.viewerParticipation!.publicId);
                    refresh();
                  })
                }
              />
            ) : null}
            {event.gpsAttendance ? (
              <EventGpsCard
                event={event}
                refresh={refresh}
                scan={() => navigate({ name: 'eventCheckIn', slug })}
              />
            ) : null}
            {event.viewerParticipation ? (
              <>
                <Txt>{statusLabel(event.viewerParticipation.status)}</Txt>
                <Txt>
                  {event.viewerParticipation.waitlistPosition
                    ? `Yedek sıra: ${event.viewerParticipation.waitlistPosition}`
                    : ''}
                </Txt>
                <Button secondary title={t.tickets} onPress={() => navigate({ name: 'tickets' })} />
                {event.attendanceWindowOpen ? (
                  <Button
                    secondary
                    title="Katılımını doğrula"
                    onPress={() => navigate({ name: 'eventCheckIn', slug })}
                  />
                ) : null}
              </>
            ) : null}
            {event.viewerCanEdit || event.viewerCanManageParticipants || event.viewerCanCheckIn ? (
              <Button
                secondary
                title={t.manage}
                onPress={() => navigate({ name: 'eventManage', slug })}
              />
            ) : null}
            {event.cancellationReason ? <Txt>{event.cancellationReason}</Txt> : null}
            {report ? <ReportForm targetType="event" targetPublicId={event.publicId} /> : null}
          </Card>
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { id: 'about', label: 'Hakkında' },
              { id: 'posts', label: t.postsTitle },
              { id: 'participants', label: t.participants },
              { id: 'reviews', label: 'Değerlendirmeler' },
              ...(event.organizer.type === 'user'
                ? [{ id: 'chat', label: 'Düzenleyiciye mesaj' }]
                : []),
            ]}
          />
          {tab === 'about' ? (
            <Card>
              <Txt>{event.description}</Txt>
              <Txt muted>
                {dateTime(event.startsAt)} – {dateTime(event.endsAt)}
              </Txt>
              <Txt>{event.venueName}</Txt>
              <Txt>{event.addressText}</Txt>
              <Txt>{event.agendaText}</Txt>
              <Txt>{event.participantNotes}</Txt>
              <Txt>{event.contactName}</Txt>
              {event.mapsUrl ? (
                <Button
                  secondary
                  title="Haritada göster"
                  onPress={() => {
                    if (/^https?:\/\//i.test(event.mapsUrl!)) void Linking.openURL(event.mapsUrl!);
                  }}
                />
              ) : null}
              {event.contactPhone ? (
                <Button
                  secondary
                  title={event.contactPhone}
                  onPress={() => void Linking.openURL(`tel:${event.contactPhone}`)}
                />
              ) : null}
              {event.contactEmail ? (
                <Button
                  secondary
                  title={event.contactEmail}
                  onPress={() => void Linking.openURL(`mailto:${event.contactEmail}`)}
                />
              ) : null}
              {event.contactUrl ? (
                <Button
                  secondary
                  title="İletişim"
                  onPress={() => {
                    if (/^https?:\/\//i.test(event.contactUrl!))
                      void Linking.openURL(event.contactUrl!);
                  }}
                />
              ) : null}
              {event.officialHost ? (
                <>
                  <Txt large>{event.officialHost.displayName}</Txt>
                  <Txt>{event.officialHost.participantBenefit}</Txt>
                  <Button
                    secondary
                    title="Ev sahibi işletme"
                    disabled={!event.officialHost.businessSlug}
                    onPress={() => {
                      if (event.officialHost?.businessSlug)
                        navigate({ name: 'organization', slug: event.officialHost.businessSlug });
                    }}
                  />
                </>
              ) : null}
            </Card>
          ) : null}
          {tab === 'posts' ? (
            <>
              {user.accountKind === 'member' ? (
                <NativePostComposer embedded eventId={event.publicId} onSaved={refresh} />
              ) : null}
              <Pages
                embedded
                identity={`event-posts/${slug}`}
                load={async (cursor) => {
                  const data = await events.fetchEventPosts(slug, cursor);
                  return { items: data.posts, nextCursor: data.nextCursor };
                }}
                itemKey={(post) => post.publicId}
                empty={t.postsEmpty}
                render={(post, reload) => <NativePostCard post={post} refresh={reload} />}
              />
            </>
          ) : null}
          {tab === 'participants' ? (
            event.publicParticipantList || event.viewerCanManageParticipants ? (
              <Query
                embedded
                identity={`event-participants/${slug}`}
                load={() => events.fetchEventParticipants(slug)}
              >
                {(people) =>
                  people.map((person) => (
                    <Card key={person.publicId}>
                      <Txt>{person.displayName}</Txt>
                      <Txt muted>{statusLabel(person.status)}</Txt>
                      <Button
                        secondary
                        title="Profili gör"
                        onPress={() => navigate({ name: 'profile', username: person.username })}
                      />
                    </Card>
                  ))
                }
              </Query>
            ) : (
              <Card>
                <Txt muted>{t.participantsPrivate}</Txt>
              </Card>
            )
          ) : null}
          {tab === 'reviews' ? <EventReviews slug={slug} /> : null}
          {tab === 'chat' ? (
            <Query
              embedded
              identity={`event-conversations/${event.publicId}`}
              load={() =>
                api('/api/v1/conversations?limit=30', {}, dmConversationsResponseSchema.parse)
              }
            >
              {(data) => (
                <>
                  {data.conversations
                    .filter(
                      (conversation) =>
                        conversation.context?.type === 'event' &&
                        conversation.context.eventId === event.publicId,
                    )
                    .map((conversation) => (
                      <Button
                        key={conversation.publicId}
                        secondary
                        title={conversation.peer.displayName}
                        onPress={() =>
                          navigate({ name: 'conversation', id: conversation.publicId })
                        }
                      />
                    ))}
                  {event.viewerParticipation &&
                  ['confirmed', 'checked_in'].includes(event.viewerParticipation.status) &&
                  Date.parse(event.endsAt) > Date.now() ? (
                    <Button
                      title="Düzenleyiciye mesaj yaz"
                      disabled={busy}
                      onPress={() =>
                        void run(async () => {
                          const data = await api(
                            `/api/v1/events/${encodeURIComponent(slug)}/conversation`,
                            { method: 'POST' },
                            dmConversationResponseSchema.parse,
                          );
                          navigate({ name: 'conversation', id: data.conversation.publicId });
                        })
                      }
                    />
                  ) : null}
                </>
              )}
            </Query>
          ) : null}
        </>
      )}
    </Query>
  );
}

export function MyEventsPage() {
  const { navigate } = useApp();
  return (
    <Pages
      identity="my-events"
      load={async (cursor) => {
        const data = await events.fetchMyEvents({ cursor, limit: 20 });
        return { items: data.events, nextCursor: data.nextCursor };
      }}
      itemKey={(event) => event.publicId}
      empty="Henüz bir etkinliğin yok."
      header={
        <>
          <Txt large translateText>
            Etkinliklerim
          </Txt>
          <Button title="Etkinlik oluştur" onPress={() => navigate({ name: 'eventCreate' })} />
        </>
      }
      render={(event, refresh) => (
        <>
          <NativeEventCard event={event} navigate={navigate} refresh={refresh} />
          {event.viewerCanEdit || event.viewerCanManageParticipants || event.viewerCanCheckIn ? (
            <Button
              secondary
              title="Etkinliği yönet"
              onPress={() => navigate({ name: 'eventManage', slug: event.slug })}
            />
          ) : null}
        </>
      )}
    />
  );
}

export function EventEditorPage({
  venue,
  slug,
  repeat,
  question,
}: {
  venue?: import('./routes').MapInvitation;
  question?: string | undefined;
  slug?: string;
  repeat?: string | undefined;
}) {
  return (
    <Query
      identity={`event-editor/${slug ?? 'new'}`}
      load={async () => ({
        categories: await events.fetchEventCategories(),
        groups: await events.fetchEventOrganizerGroups(),
        template: repeat ? await events.fetchEvent(repeat) : null,
        event: slug ? await events.fetchEvent(slug) : null,
      })}
    >
      {(data) => (
        <EventForm
          venue={venue}
          question={question}
          template={data.template}
          event={data.event}
          categories={data.categories}
          groups={data.groups}
        />
      )}
    </Query>
  );
}
function EventForm({
  venue,
  question,
  template,
  event,
  categories,
  groups,
}: {
  venue?: import('./routes').MapInvitation;
  question?: string | undefined;
  template?: SparkEvent | null;
  event: SparkEvent | null;
  categories: Awaited<ReturnType<typeof events.fetchEventCategories>>;
  groups: Awaited<ReturnType<typeof events.fetchEventOrganizerGroups>>;
}) {
  const { navigate, user } = useApp(),
    m = useMessages(),
    t = useFeatureCopy('events'),
    simple = useFeatureCopy('eventForm');
  const isSimple = event
    ? event.viewerUsesSimpleSchedule
    : user.platformRole === 'standard_user' && groups.length === 0;
  const days = [0, 1, 2].map((offset) => eventLocalDay(new Date(Date.now() + offset * 86400000)));
  const scheduleAllowed = !event || event.viewerCanEditSchedule;
  const starts = new Date(Date.now() + 24 * 60 * 60_000),
    ends = new Date(starts.getTime() + 60 * 60_000);
  const initial: FormValues = event
    ? {
        ...event,
        categorySlug: event.category.slug,
        organizerType: event.organizer.type,
        groupSlug: event.organizer.groupSlug ?? '',
      }
    : {
        eventType: 'scheduled',
        scope: 'district',
        capacity: '4',
        organizerType: 'user',
        hostingMode: 'direct_venue',
        startsAt: starts.toISOString(),
        endsAt: ends.toISOString(),
        registrationDeadline: starts.toISOString(),
        attendanceMode: 'self_present',
        publicParticipantList: false,
        durationMinutes: '60',
      };
  if (event?.gpsAttendance)
    Object.assign(initial, {
      attendanceMode: event.gpsAttendance.mode,
      gpsCoordinates: `${event.gpsAttendance.latitude}, ${event.gpsAttendance.longitude}`,
      gpsRadius: String(event.gpsAttendance.radius),
    });
  else initial.gpsRadius = '50';
  if (!event && venue)
    Object.assign(initial, {
      eventType: 'instant',
      venueName: venue.name,
      addressText: venue.address,
      mapsUrl: venue.url,
      gpsCoordinates: venue.url.split('query=')[1] ?? '',
    });
  if (!event && question) {
    initial.title = question;
    initial.description = 'Haftanın sorusundan doğan buluşma · ' + question;
  }
  if (!event && template?.status === 'completed' && template.viewerCanManageParticipants) {
    initial.title = template.title;
    initial.description = template.description;
    initial.categorySlug = template.category.slug;
  }
  initial.memberDay = event ? eventLocalDay(new Date(event.startsAt)) : days[0];
  initial.memberTime = event
    ? new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Istanbul',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(event.startsAt))
    : '';
  initial.memberDuration = event
    ? String(
        Math.max(1, Math.round((Date.parse(event.endsAt) - Date.parse(event.startsAt)) / 60000)),
      )
    : '60';
  const fields: FormSpec[] = [
    { name: 'title', label: t.titleLabel, maxLength: 160 },
    { name: 'description', label: t.description, kind: 'textarea', maxLength: 2000 },
    { name: 'summary', label: 'Kısa açıklama', kind: 'textarea', maxLength: 280 },
    {
      name: 'categorySlug',
      label: t.category,
      kind: 'select',
      options: categories.map((c) => ({
        id: c.slug,
        name:
          (t.categoryLabels as Record<string, string>)[c.slug] ??
          c.nameKey.split('.').pop() ??
          c.slug,
      })),
    },
    ...(!event
      ? [
          {
            name: 'eventType',
            label: 'Etkinlik türü',
            kind: 'select' as const,
            options: [
              { id: 'scheduled', name: 'Planlı etkinlik' },
              { id: 'instant', name: 'Anlık buluşma' },
            ],
          },
          {
            name: 'organizerType',
            label: 'Düzenleyen',
            kind: 'select' as const,
            options: [
              { id: 'user', name: 'Ben' },
              ...(groups.length ? [{ id: 'group', name: 'Grup adına' }] : []),
            ],
          },
          {
            name: 'groupSlug',
            label: 'Grup',
            kind: 'select' as const,
            options: groups.map((g) => ({ id: g.slug, name: g.name })),
            visible: (v: FormValues) => v.organizerType === 'group',
          },
        ]
      : []),
    {
      name: 'scope',
      label: t.scope,
      kind: 'select',
      options: [
        { id: 'district', name: m.feed.scopeDistrict },
        { id: 'province', name: m.feed.scopeProvince },
      ],
    },
    {
      name: 'capacity',
      label: t.capacity,
      kind: 'integer',
      disabled: !!event && !event.viewerCanEditCapacity,
      hint: isSimple ? simple.capacity : undefined,
    },
    ...(isSimple
      ? [
          {
            name: 'memberDay',
            label: simple.day,
            kind: 'select' as const,
            options: days.map((day, index) => ({ id: day, name: simple.days[index]! })),
            visible: (v: FormValues) => v.eventType !== 'instant',
            disabled: !scheduleAllowed,
          },
          {
            name: 'memberTime',
            label: simple.time,
            maxLength: 5,
            hint: 'HH:mm · Türkiye saati',
            visible: (v: FormValues) => v.eventType !== 'instant',
            disabled: !scheduleAllowed,
          },
          {
            name: 'memberDuration',
            label: simple.duration,
            kind: 'integer' as const,
            hint: simple.scheduleHint,
            visible: (v: FormValues) => v.eventType !== 'instant',
            disabled: !scheduleAllowed,
          },
        ]
      : []),
    {
      name: 'startsAt',
      label: t.startsAt,
      kind: 'datetime',
      visible: (v) => !isSimple && v.eventType !== 'instant',
      disabled: !scheduleAllowed,
    },
    {
      name: 'endsAt',
      label: t.endsAt,
      kind: 'datetime',
      visible: (v) => !isSimple && v.eventType !== 'instant',
      disabled: !scheduleAllowed,
    },
    {
      name: 'registrationDeadline',
      label: t.deadline,
      kind: 'datetime',
      visible: (v) => !isSimple && v.eventType !== 'instant',
      disabled: !scheduleAllowed,
    },
    {
      name: 'durationMinutes',
      label: 'Buluşma süresi',
      kind: 'select',
      visible: (v) => v.eventType === 'instant',
      options: [30, 60, 120, 180, 240].map((n) => ({ id: String(n), name: `${n} dakika` })),
    },
    {
      name: 'hostingMode',
      label: 'Mekân seçimi',
      kind: 'select',
      options: [
        { id: 'no_venue', name: 'Mekânsız buluşma' },
        { id: 'direct_venue', name: 'Mekânı belirle' },
        { id: 'hosting_offers', name: 'Ev sahipliği teklifleri' },
        { id: 'sealed_hosting_bid', name: 'Kapalı ev sahipliği teklifleri' },
      ],
    },
    {
      name: 'venueName',
      label: t.venue,
      visible: (v) => v.hostingMode === 'direct_venue',
      render: ({ value, disabled, onChange, patch }) => (
        <EventVenueField
          value={String(value ?? '')}
          disabled={disabled}
          onChange={onChange}
          onSelect={(venue) =>
            patch({ venueName: venue.displayName, addressText: venue.addressText ?? '' })
          }
        />
      ),
    },
    { name: 'addressText', label: 'Adres', kind: 'textarea', maxLength: 500 },
    { name: 'mapsUrl', label: 'Harita bağlantısı', kind: 'url' },
    { name: 'agendaText', label: 'Etkinlik programı', kind: 'textarea', maxLength: 4000 },
    {
      name: 'participantNotes',
      label: 'İlk kez veya tek gelenler, buluşma işareti, gerekli eşyalar ve erişilebilirlik',
      kind: 'textarea',
      maxLength: 2000,
    },
    { name: 'contactName', label: 'İletişim kişisi' },
    { name: 'contactPhone', label: 'Telefon', kind: 'phone' },
    { name: 'contactEmail', label: 'E-posta', kind: 'email' },
    { name: 'contactUrl', label: 'İletişim bağlantısı', kind: 'url' },
    { name: 'publicParticipantList', label: 'Katılımcı listesi görünür olsun', kind: 'check' },
    {
      name: 'attendanceMode',
      label: 'Katılım doğrulama',
      kind: 'select',
      options: [
        { id: 'self_present', name: 'Katılımcı bildirimi' },
        { id: 'event_code', name: 'Etkinlik kodu' },
        { id: 'organizer', name: 'Düzenleyen onayı' },
        { id: 'ticket', name: 'Bilet ve QR' },
        { id: 'gps', name: 'GPS ile otomatik doğrulama' },
        { id: 'gps_qr', name: 'GPS ve etkinlik QR kodu' },
      ],
    },
    {
      name: 'gpsCoordinates',
      label: 'Etkinlik koordinatları',
      hint: 'Mekânı belirle seçeneğini kullan. Google Haritalar’da noktaya sağ tıkla veya basılı tut. Örnek 40.651099, 35.816299. Bu nokta etkinlik haritasında görünür.',
      visible: (v) => v.attendanceMode === 'gps' || v.attendanceMode === 'gps_qr',
    },
    {
      name: 'gpsRadius',
      label: 'Doğrulama mesafesi · 10 dakika',
      kind: 'select',
      options: [50, 100, 250].map((n) => ({ id: String(n), name: n + ' metre' })),
      visible: (v) => v.attendanceMode === 'gps' || v.attendanceMode === 'gps_qr',
    },
  ];
  return (
    <NativeForm
      embedded
      title={event ? 'Etkinliği düzenle' : 'Etkinlik oluştur'}
      fields={fields}
      initial={initial}
      onSubmit={async (values) => {
        const mode = text(values, 'attendanceMode');
        let gpsAttendance;
        try {
          gpsAttendance = gpsInputs(
            mode,
            text(values, 'gpsCoordinates'),
            text(values, 'gpsRadius'),
          );
        } catch {
          throw new ApiError('GPS_COORDINATES', 400);
        }
        if (gpsAttendance && values.hostingMode !== 'direct_venue')
          throw new ApiError('GPS_DIRECT_VENUE_REQUIRED', 400);
        const body = {
          title: text(values, 'title'),
          description: text(values, 'description'),
          categorySlug: text(values, 'categorySlug'),
          scope: text(values, 'scope'),
          ...(!event || event.viewerCanEditCapacity
            ? { capacity: integer(values, 'capacity') }
            : {}),
          hostingMode: text(values, 'hostingMode'),
          venueName:
            values.hostingMode === 'direct_venue' ? optionalText(values, 'venueName') : null,
          publicParticipantList: values.publicParticipantList === true,
          gpsAttendance,
          attendanceMode: gpsAttendance ? 'event_code' : mode,
          ...Object.fromEntries(
            [
              'summary',
              'addressText',
              'mapsUrl',
              'agendaText',
              'participantNotes',
              'contactName',
              'contactPhone',
              'contactEmail',
              'contactUrl',
            ].map((key) => [key, optionalText(values, key)]),
          ),
          ...(values.eventType !== 'instant' && scheduleAllowed && !isSimple
            ? {
                startsAt: text(values, 'startsAt'),
                endsAt: text(values, 'endsAt'),
                registrationDeadline: text(values, 'registrationDeadline'),
              }
            : {}),
        };
        if (isSimple && scheduleAllowed && values.eventType !== 'instant') {
          const time = text(values, 'memberTime');
          if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('INVALID_SCHEDULE');
          const start = new Date(`${text(values, 'memberDay')}T${time}:00+03:00`),
            duration = integer(values, 'memberDuration');
          if (!isMemberEventStartAllowed(start) || !Number.isSafeInteger(duration) || duration < 1)
            throw new Error('INVALID_SCHEDULE');
          Object.assign(body, {
            startsAt: start.toISOString(),
            endsAt: new Date(start.getTime() + duration * 60000).toISOString(),
            registrationDeadline: start.toISOString(),
          });
        }
        const result = event
          ? await events.updateEvent(event.slug, updateEventRequestSchema.parse(body))
          : await events.createEvent(
              createEventRequestSchema.parse({
                ...body,
                eventType: text(values, 'eventType'),
                organizerType: text(values, 'organizerType'),
                ...(values.organizerType === 'group'
                  ? { groupSlug: text(values, 'groupSlug') }
                  : {}),
                ...(values.eventType === 'instant'
                  ? { durationMinutes: integer(values, 'durationMinutes') }
                  : {}),
              }),
            );
        navigate({ name: 'eventManage', slug: result.slug });
      }}
    />
  );
}

export function EventManagePage({ slug }: { slug: string }) {
  const { navigate } = useApp();
  const { busy, run } = useAction();
  const [tab, setTab] = useState('general');
  return (
    <Query identity={`event-manage/${slug}`} load={() => events.fetchEvent(slug)}>
      {(event, refresh) => (
        <>
          <NativeEventCard event={event} navigate={navigate} refresh={refresh} />
          {!(event.viewerCanEdit || event.viewerCanManageParticipants || event.viewerCanCheckIn) ? (
            <Card>
              <Txt translateText>Bu etkinliği yönetme yetkin bulunmuyor.</Txt>
            </Card>
          ) : (
            <>
              <Tabs
                value={tab}
                onChange={setTab}
                items={[
                  { id: 'general', label: 'Genel' },
                  { id: 'edit', label: 'Düzenle' },
                  { id: 'participants', label: 'Katılımcılar' },
                  { id: 'waitlist', label: 'Yedek liste' },
                ]}
              />
              {tab === 'edit' && event.viewerCanEdit ? (
                <Query
                  embedded
                  identity={`event-edit-data/${slug}`}
                  load={async () => ({
                    categories: await events.fetchEventCategories(),
                    groups: await events.fetchEventOrganizerGroups(),
                  })}
                >
                  {(data) => (
                    <EventForm event={event} categories={data.categories} groups={data.groups} />
                  )}
                </Query>
              ) : null}
              {tab === 'general' ? (
                <Card>
                  <Txt>Durum: {event.status}</Txt>
                  {event.rejectionReason ? <Txt>{event.rejectionReason}</Txt> : null}
                  <Button
                    secondary
                    title="Kapak fotoğrafını değiştir"
                    disabled={busy || !event.viewerCanUploadCover}
                    onPress={() =>
                      void run(async () => {
                        const asset = await chooseMedia(false);
                        if (asset) {
                          await uploadMedia(
                            `/api/v1/events/${encodeURIComponent(slug)}/cover`,
                            asset,
                            eventResponseSchema.parse,
                          );
                          refresh();
                        }
                      })
                    }
                  />
                  {event.coverUrl && event.viewerCanUploadCover ? (
                    <Button
                      secondary
                      title="Kapak fotoğrafını kaldır"
                      disabled={busy}
                      onPress={() =>
                        void run(async () => {
                          await events.clearEventCover(slug);
                          refresh();
                        })
                      }
                    />
                  ) : null}
                  {event.viewerCanSubmit ? (
                    <Button
                      title="Onaya gönder"
                      disabled={busy}
                      onPress={() =>
                        void run(async () => {
                          await events.submitEvent(slug);
                          refresh();
                        })
                      }
                    />
                  ) : null}
                  <Button
                    disabled={!event.viewerCanCheckIn}
                    secondary
                    title="QR ve giriş kontrolü"
                    onPress={() => navigate({ name: 'eventCheckIn', slug })}
                  />
                  <Button
                    secondary
                    title="Etkinliğin sayfası"
                    onPress={() => navigate({ name: 'event', slug })}
                  />
                  {event.viewerCanEdit &&
                  event.eventType === 'instant' &&
                  event.status === 'published' ? (
                    <Button
                      secondary
                      title="Buluşmayı bitir"
                      disabled={busy}
                      onPress={() =>
                        void run(async () => {
                          await events.endInstantEvent(slug);
                          refresh();
                        })
                      }
                    />
                  ) : null}
                </Card>
              ) : null}
              {tab === 'general' ? <HostingSetup event={event} /> : null}
              {event.viewerCanManageParticipants &&
              (tab === 'participants' || tab === 'waitlist') ? (
                <Query
                  embedded
                  identity={`${slug}/${tab}`}
                  load={() => events.fetchEventParticipants(slug, tab === 'waitlist')}
                >
                  {(participants, reload) =>
                    participants.length ? (
                      participants.map((p) => (
                        <Card key={p.publicId}>
                          <Txt>{p.displayName}</Txt>
                          <Txt muted>
                            {p.status} · {p.attendanceLevel}
                          </Txt>
                          <Button
                            secondary
                            title="Profili gör"
                            onPress={() => navigate({ name: 'profile', username: p.username })}
                          />
                          <Button
                            title="Katılımı doğrula"
                            disabled={
                              busy ||
                              event.gpsAttendance?.mode === 'gps_qr' ||
                              !event.viewerCanCheckIn ||
                              p.attendanceLevel === 'verified'
                            }
                            onPress={() =>
                              void run(async () => {
                                await events.confirmAttendance(slug, p.publicId);
                                reload();
                              })
                            }
                          />
                          <Button
                            secondary
                            title="Katılımı iptal et"
                            disabled={busy}
                            onPress={() =>
                              void run(async () => {
                                await events.cancelEventParticipant(slug, p.publicId);
                                reload();
                              })
                            }
                          />
                        </Card>
                      ))
                    ) : (
                      <Card>
                        <Txt muted translateText>
                          Bu listede henüz katılımcı yok.
                        </Txt>
                      </Card>
                    )
                  }
                </Query>
              ) : null}
            </>
          )}
        </>
      )}
    </Query>
  );
}

export function TicketsPage() {
  const { navigate } = useApp();
  return (
    <Pages
      identity="tickets"
      load={async (cursor) => {
        const value = await events.fetchTickets({ cursor, limit: 20 });
        return { items: value.tickets, nextCursor: value.nextCursor };
      }}
      itemKey={(t) => t.publicId}
      empty="Henüz bir biletin yok."
      header={
        <Txt large translateText>
          Biletlerim
        </Txt>
      }
      render={(ticket) => (
        <Card>
          <Txt large>{ticket.eventTitle}</Txt>
          <Txt muted>{dateTime(ticket.startsAt)}</Txt>
          <Txt>{ticket.venueName}</Txt>
          <Txt muted>
            {ticket.revokedAt ? 'İptal edildi' : ticket.usedAt ? 'Kullanıldı' : 'Kullanılabilir'}
          </Txt>
          <Button
            title="Bileti göster"
            onPress={() => navigate({ name: 'ticket', id: ticket.publicId })}
          />
        </Card>
      )}
    />
  );
}

export function TicketPage({ id }: { id: string }) {
  const { navigate } = useApp();
  return (
    <Query identity={`ticket/${id}`} load={() => events.fetchTicket(id)}>
      {(ticket) => (
        <Card>
          <Txt large>{ticket.eventTitle}</Txt>
          <Txt>{ticket.venueName}</Txt>
          <Txt muted>{dateTime(ticket.startsAt)}</Txt>
          {ticket.revokedAt || ticket.usedAt ? (
            <Txt>{ticket.revokedAt ? 'Bilet iptal edildi.' : 'Bilet kullanıldı.'}</Txt>
          ) : (
            <Query embedded identity={`ticket-qr/${id}`} load={() => events.fetchTicketQr(id)}>
              {(qr, refresh) => (
                <>
                  <RefreshingTicketQr qr={qr} refresh={refresh} />
                  <Button secondary title="QR kodu yenile" onPress={refresh} />
                </>
              )}
            </Query>
          )}
          <Button
            secondary
            title="Etkinliği gör"
            onPress={() => navigate({ name: 'event', slug: ticket.eventSlug })}
          />
        </Card>
      )}
    </Query>
  );
}

export function EventCheckInPage({ slug }: { slug: string }) {
  const [session, setSession] = useState<ReturnType<typeof eventCheckInSessionSchema.parse> | null>(
      null,
    ),
    [token, setToken] = useState(''),
    [code, setCode] = useState(''),
    [result, setResult] = useState('');
  const { busy, run } = useAction();
  return (
    <Query identity={`check-in/${slug}`} load={() => events.fetchEvent(slug)}>
      {(event, refresh) => (
        <>
          <Txt large>{event.title}</Txt>
          {event.viewerCanCheckIn ? (
            <Card>
              <Txt large translateText>
                Giriş kontrolü
              </Txt>
              {event.gpsAttendance?.mode === 'gps_qr' ? (
                <Txt>
                  Katılımcılar önce GPS süresini tamamlayıp aşağıdaki ortak QR kodunu okutmalı.
                </Txt>
              ) : !session || session.closedAt ? (
                <Button
                  title="Giriş oturumu aç"
                  disabled={busy}
                  onPress={() =>
                    void run(async () => setSession(await events.openCheckInSession(slug)))
                  }
                />
              ) : (
                <>
                  <Txt muted>Oturum: {new Date(session.closesAt).toLocaleString(dateLocale())}</Txt>
                  <QrScanner onScan={setToken} />
                  <Field
                    label="Bilet QR kodu"
                    value={token}
                    onChangeText={setToken}
                    autoCapitalize="none"
                  />
                  <Button
                    title="Girişi doğrula"
                    disabled={busy || !token}
                    onPress={() =>
                      void run(async () => {
                        await events.checkInEvent(slug, token, {
                          sessionPublicId: session.publicId,
                        });
                        setResult('Giriş doğrulandı.');
                        setToken('');
                      })
                    }
                  />
                  <Button
                    secondary
                    title="Giriş oturumunu kapat"
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        await api(
                          `/api/v1/events/${encodeURIComponent(slug)}/check-in-sessions/${session.publicId}/close`,
                          { method: 'POST' },
                        );
                        setSession(null);
                      })
                    }
                  />
                </>
              )}
              <Button
                secondary
                title="Etkinlik kodu oluştur"
                disabled={
                  busy || event.attendanceMode !== 'event_code' || !event.attendanceWindowOpen
                }
                onPress={() =>
                  void run(async () => {
                    const value = await events.startAttendanceCode(slug);
                    setCode(value.code);
                  })
                }
              />
              {code ? (
                <>
                  {event.gpsAttendance?.mode !== 'gps_qr' ? <Txt large>{code}</Txt> : null}
                  <QrCode value={`sosyospark-attend:${event.publicId}:${code}`} />
                </>
              ) : null}
            </Card>
          ) : (
            <Card>
              <Txt large translateText>
                Katılımını doğrula
              </Txt>
              {event.gpsAttendance ? <EventGpsCard event={event} refresh={refresh} /> : null}
              <Button
                title="Buradayım"
                disabled={busy || !event.viewerCanMarkPresent}
                onPress={() =>
                  void run(async () => {
                    await events.markPresent(slug);
                    setResult('Katılım bildirimin kaydedildi.');
                  })
                }
              />
              <QrScanner
                onScan={(value) => {
                  const prefix = `sosyospark-attend:${event.publicId}:`;
                  if (value.startsWith(prefix)) setCode(value);
                  else setResult('Bu QR kodu bu etkinliğe ait değil.');
                }}
              />
              {event.gpsAttendance?.mode === 'gps_qr' ? (
                <Txt>
                  {code
                    ? 'Etkinlik QR kodu okundu.'
                    : 'Konum kontrolü tamamlanınca etkinlik QR kodunu okut.'}
                </Txt>
              ) : (
                <Field
                  label="Etkinlik kodu"
                  value={code.split(':').pop() ?? ''}
                  onChangeText={setCode}
                  autoCapitalize="characters"
                />
              )}
              <Button
                secondary
                title="Kodu doğrula"
                disabled={
                  busy ||
                  !code.trim() ||
                  event.attendanceMode !== 'event_code' ||
                  !event.attendanceWindowOpen
                }
                onPress={() =>
                  void run(async () => {
                    await events.verifyAttendanceCode(slug, code.trim());
                    if (event.gpsAttendance) {
                      const { gpsGrant } = await import('./event-tracking');
                      const { stopEventTracking } = await import('./map-tracking');
                      if ((await gpsGrant())?.slug === event.slug)
                        await stopEventTracking('Etkinliğe katılımın doğrulandı.');
                    }
                    refresh();
                    setResult('Katılımın doğrulandı.');
                  })
                }
              />
            </Card>
          )}
          {result ? (
            <Card>
              <Txt>{result}</Txt>
            </Card>
          ) : null}
        </>
      )}
    </Query>
  );
}

function RefreshingTicketQr({
  qr,
  refresh,
}: {
  qr: { qrPayload: string; expiresAt: string };
  refresh: () => void;
}) {
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    setExpired(false);
    const timer = setTimeout(
      () => {
        setExpired(true);
        refresh();
      },
      Math.max(1000, Date.parse(qr.expiresAt) - Date.now() - 5000),
    );
    return () => clearTimeout(timer);
  }, [qr.expiresAt, refresh]);
  return expired ? (
    <Txt translateText>QR kodu yenileniyor. Yenilenmezse tekrar dene.</Txt>
  ) : (
    <>
      <QrCode value={qr.qrPayload} />
      <Txt muted>Geçerlilik: {dateTime(qr.expiresAt)}</Txt>
    </>
  );
}
