import { CampaignPoster } from './campaign-poster';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  cityDiscoverResponseSchema,
  dmConversationResponseSchema,
  DEFAULT_EVENT_COVER,
  type CityDiscoverCategory,
  type DiscoveredPerson,
  type Event,
  type Group,
  type PromoCampaign,
  type PublicOrganizationProfile,
} from '@sosyospark/contracts';
import type { Route } from '../App';
import { api } from './runtime';
import { DataResource } from './data';
import { Avatar, RemoteImage } from './remote-media';
import { Button, Card, Txt, styles, useAction, useTheme } from './ui';

type Navigate = (route: Route) => void;
const categories = {
  all: 'Tümü',
  people: 'Kişiler',
  events: 'Etkinlikler',
  groups: 'Gruplar',
  businesses: 'İşletmeler',
  campaigns: 'Kampanyalar',
} as const;

export function NativeExplore({ navigate }: { navigate: Navigate }) {
  const c = useTheme();
  const [category, setCategory] = useState<CityDiscoverCategory>('all');
  const [cursor, setCursor] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [when, filter] = useState('');
  const choose = (value: CityDiscoverCategory, period = '') => {
    setCategory(value);
    filter(period);
    setCursor('');
    setHistory([]);
  };
  const preview = category === 'all';
  const section = (key: CityDiscoverCategory, title: string) => (
    <View style={s.section}>
      <Text
        style={{ fontFamily: 'PlusJakartaSans', fontSize: 17, fontWeight: '700', color: c.text }}
      >
        {title}
      </Text>
      {preview ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${title}: Tümünü Gör`}
          onPress={() => choose(key)}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={{ color: c.link, fontFamily: 'PlusJakartaSans', fontSize: 12 }}>
            Tümünü Gör
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
  return (
    <View style={{ flex: 1 }}>
      <DataResource
        key={category + when + cursor}
        path={`/api/v1/discover/city?category=${category}&limit=12${when ? '&when=' + when : ''}${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`}
        parse={cityDiscoverResponseSchema.parse}
      >
        {(data, refresh) => (
          <>
            <Txt large translateText>
              Keşfet
            </Txt>
            <Txt muted translateText>
              Şehrindeki insanları, etkinlikleri ve toplulukları keşfet.
            </Txt>
            <Txt muted>
              {data.provinceName} / {data.districtName}
            </Txt>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6, paddingVertical: 8 }}
              accessibilityRole="tablist"
            >
              {Object.entries(categories).map(([key, label]) => (
                <Pressable
                  key={key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: category === key }}
                  onPress={() => choose(key as CityDiscoverCategory)}
                  style={[
                    s.category,
                    { backgroundColor: category === key ? c.border : 'transparent' },
                  ]}
                >
                  <Text
                    style={{
                      fontFamily: 'PlusJakartaSans',
                      color: category === key ? c.link : c.muted,
                    }}
                  >
                    {label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            {preview || category === 'people' ? (
              <>
                {section('people', 'Yakındaki Kişiler')}
                {!data.people.length ? (
                  <Card>
                    <Txt muted translateText>
                      Yakınında henüz önerilebilecek kişi bulunmuyor.
                    </Txt>
                  </Card>
                ) : preview ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 12 }}
                  >
                    {data.people.slice(0, 6).map((person) => (
                      <View key={person.username} style={{ width: 220 }}>
                        <PersonCard person={person} navigate={navigate} refresh={refresh} />
                      </View>
                    ))}
                  </ScrollView>
                ) : (
                  data.people.map((person) => (
                    <PersonCard
                      key={person.username}
                      person={person}
                      navigate={navigate}
                      refresh={refresh}
                    />
                  ))
                )}
              </>
            ) : null}
            {preview || category === 'events' ? (
              <ScrollView horizontal>
                {Object.entries({
                  '': 'Hepsi',
                  today: 'Bugün',
                  weekend: 'Hafta sonu',
                  available: 'Yer var',
                  active: 'Şu anda devam edenler',
                }).map(([key, title]) => (
                  <Button
                    key={key}
                    secondary={preview || key !== when}
                    title={title}
                    onPress={() => choose('events', key)}
                  />
                ))}
              </ScrollView>
            ) : null}
            {preview || category === 'events' ? (
              <>
                {section('events', 'Sana Önerilen Etkinlikler')}
                {(preview ? data.events.slice(0, 3) : data.events).map((event) => (
                  <NativeEventCard
                    key={event.publicId}
                    event={event}
                    navigate={navigate}
                    refresh={refresh}
                  />
                ))}
                {!data.events.length ? (
                  <Card>
                    <Txt muted translateText>
                      Şu an önerilebilecek bir etkinlik yok.
                    </Txt>
                  </Card>
                ) : null}
              </>
            ) : null}
            {preview || category === 'groups' ? (
              <>
                {section('groups', 'İlgini Çekebilecek Gruplar')}
                {(preview ? data.groups.slice(0, 3) : data.groups).map((group) => (
                  <NativeGroupCard
                    key={group.publicId}
                    group={group}
                    navigate={navigate}
                    refresh={refresh}
                  />
                ))}
                {!data.groups.length ? (
                  <Card>
                    <Txt muted translateText>
                      İlgini çekebilecek grup henüz yok.
                    </Txt>
                  </Card>
                ) : null}
              </>
            ) : null}
            {preview || category === 'businesses' ? (
              <>
                {section('businesses', 'Şehrindeki İşletmeler')}
                {(preview ? data.businesses.slice(0, 3) : data.businesses).map((organization) => (
                  <NativeBusinessCard
                    key={organization.publicId}
                    organization={organization}
                    navigate={navigate}
                    hasCampaign={data.campaigns.some(
                      (item) => item.organizationSlug === organization.slug,
                    )}
                  />
                ))}
                {!data.businesses.length ? (
                  <Card>
                    <Txt muted translateText>
                      Şehrinde henüz keşfedilecek işletme yok.
                    </Txt>
                  </Card>
                ) : null}
              </>
            ) : null}
            {preview || category === 'campaigns' ? (
              <>
                {section('campaigns', 'Aktif Kampanyalar')}
                {(preview ? data.campaigns.slice(0, 3) : data.campaigns).map((campaign) => (
                  <NativeCampaignCard
                    key={campaign.publicId}
                    campaign={campaign}
                    navigate={navigate}
                  />
                ))}
                {!data.campaigns.length ? (
                  <Card>
                    <Txt muted translateText>
                      Aktif kampanya bulunmuyor.
                    </Txt>
                  </Card>
                ) : null}
              </>
            ) : null}
            {cursor ? (
              <Button
                title="Önceki sayfa"
                secondary
                onPress={() => {
                  setCursor(history[history.length - 1] ?? '');
                  setHistory(history.slice(0, -1));
                }}
              />
            ) : null}
            {data.nextCursor ? (
              <Button
                title="Sonraki sayfa"
                onPress={() => {
                  setHistory([...history, cursor]);
                  setCursor(data.nextCursor ?? '');
                }}
              />
            ) : null}
          </>
        )}
      </DataResource>
    </View>
  );
}

export function PersonCard({
  person,
  navigate,
  refresh,
}: {
  person: DiscoveredPerson;
  navigate: Navigate;
  refresh: () => void;
}) {
  const { busy, run } = useAction();
  const status = person.friendshipStatus ?? 'none';
  return (
    <DiscoverCard padded>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${person.displayName} profilini gör`}
        onPress={() => navigate({ name: 'profile', username: person.username })}
        style={[styles.row, { flexWrap: 'nowrap' }]}
      >
        <Avatar uri={person.avatar.avatarUrl} name={person.displayName} />
        <View style={{ flex: 1 }}>
          <DiscoverTitle>{person.displayName}</DiscoverTitle>
          <Txt muted>@{person.username}</Txt>
          {person.location ? (
            <Txt muted>
              {person.location.districtName} · {person.location.provinceName}
            </Txt>
          ) : null}
        </View>
      </Pressable>
      {person.socialContext?.mutualFriendsCount ? (
        <Txt muted>{person.socialContext.mutualFriendsCount} ortak arkadaş</Txt>
      ) : null}
      {person.compatibility ? (
        <>
          <Txt muted>
            {
              {
                very_compatible: 'Çok uyumlusunuz',
                compatible: 'Uyumlusunuz',
                some_common_points: 'Ortak noktalarınız var',
              }[person.compatibility.level]
            }
          </Txt>
          <Txt muted>{person.compatibility.commonInterests.join(' · ')}</Txt>
        </>
      ) : null}
      {status === 'none' ? (
        <Button
          title="Arkadaş ekle"
          disabled={busy}
          onPress={() =>
            void run(async () => {
              await api(`/api/v1/users/${encodeURIComponent(person.username)}/friend-request`, {
                method: 'POST',
              });
              refresh();
            })
          }
        />
      ) : status === 'friends' ? (
        <Button
          secondary
          title="Mesaj gönder"
          disabled={busy}
          onPress={() =>
            void run(async () => {
              const result = await api(
                '/api/v1/conversations',
                { method: 'POST', body: { username: person.username } },
                dmConversationResponseSchema.parse,
              );
              navigate({ name: 'conversation', id: result.conversation.publicId });
            })
          }
        />
      ) : ['incoming_request', 'outgoing_request'].includes(status) ? (
        <Txt muted translateText>
          İstek bekliyor
        </Txt>
      ) : null}
    </DiscoverCard>
  );
}

export function NativeEventCard({
  event,
  navigate,
  refresh,
}: {
  event: Event;
  navigate: Navigate;
  refresh?: () => void;
}) {
  const c = useTheme(),
    { busy, run } = useAction();
  const joinable = event.joinCta === 'join' || event.joinCta === 'join_waitlist';
  return (
    <DiscoverCard>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${event.title} etkinliğini gör`}
        onPress={() => navigate({ name: 'event', slug: event.slug })}
      >
        <RemoteImage
          uri={event.coverUrl || DEFAULT_EVENT_COVER}
          style={{ width: '100%', height: 92, borderRadius: 8 }}
          accessibilityLabel="Etkinlik görseli"
        />
        <View style={[s.date, { backgroundColor: c.card }]}>
          <Txt>
            {new Date(event.startsAt).toLocaleDateString('tr-TR', {
              timeZone: 'Europe/Istanbul',
              day: 'numeric',
              month: 'short',
            })}
          </Txt>
        </View>
      </Pressable>
      <View style={s.body}>
        <DiscoverTitle>{event.title}</DiscoverTitle>
        <Txt muted>
          {new Date(event.startsAt).toLocaleTimeString('tr-TR', {
            timeZone: 'Europe/Istanbul',
            hour: '2-digit',
            minute: '2-digit',
          })}{' '}
          · {event.venueName || event.districtName || event.provinceName}
        </Txt>
        <Txt muted>{event.organizer.displayName}</Txt>
        {event.friendsAttendingCount > 0 ? (
          <Txt muted>{event.friendsAttendingCount} arkadaşın katılıyor</Txt>
        ) : null}
        <View style={styles.row}>
          <Button
            secondary
            title="Detayı gör"
            onPress={() => navigate({ name: 'event', slug: event.slug })}
          />
          {event.joinCta === 'unavailable' && !event.viewerCanJoin ? null : (
            <Button
              title={
                event.joinCta === 'joined'
                  ? 'Katılıyorsun'
                  : event.joinCta === 'join_waitlist'
                    ? 'Yedek listeye katıl'
                    : 'Katıl'
              }
              disabled={busy || !joinable}
              onPress={() =>
                void run(async () => {
                  await api(`/api/v1/events/${encodeURIComponent(event.slug)}/join`, {
                    method: 'POST',
                  });
                  refresh?.();
                })
              }
            />
          )}
        </View>
      </View>
    </DiscoverCard>
  );
}

export function NativeGroupCard({
  group,
  navigate,
  refresh,
  showJoin = true,
}: {
  group: Group;
  navigate: Navigate;
  refresh?: () => void;
  showJoin?: boolean;
}) {
  const c = useTheme(),
    { busy, run } = useAction();
  const member = group.viewerMembership?.status === 'active',
    banned = group.viewerMembership?.status === 'banned';
  return (
    <DiscoverCard>
      <View style={{ height: 76, backgroundColor: c.bg, borderRadius: 8 }}>
        {group.coverUrl ? (
          <RemoteImage
            uri={group.coverUrl}
            style={{ width: '100%', height: 76, borderRadius: 8 }}
          />
        ) : null}
        <View style={{ position: 'absolute', left: 16, bottom: -20 }}>
          <Avatar uri={group.avatarUrl} name={group.name} size={56} />
        </View>
      </View>
      <View style={[s.body, { paddingTop: 24 }]}>
        <DiscoverTitle>{group.name}</DiscoverTitle>
        {group.description ? (
          <Text
            numberOfLines={2}
            style={{ fontFamily: 'PlusJakartaSans', fontSize: 12, lineHeight: 18, color: c.muted }}
          >
            {group.description}
          </Text>
        ) : null}
        <Txt muted>
          {group.memberCount} üye · {group.scope === 'province' ? 'İl grubu' : 'İlçe grubu'}
        </Txt>
        {group.friendsInGroupCount > 0 ? (
          <Txt muted>{group.friendsInGroupCount} arkadaşın bu grupta</Txt>
        ) : null}
        <View style={styles.row}>
          {showJoin && !member && !banned ? (
            <Button
              title="Katıl"
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  await api(`/api/v1/groups/${encodeURIComponent(group.slug)}/join`, {
                    method: 'POST',
                  });
                  refresh?.();
                })
              }
            />
          ) : null}
          <Button
            secondary
            title="Detayı gör"
            onPress={() => navigate({ name: 'group', slug: group.slug })}
          />
        </View>
      </View>
    </DiscoverCard>
  );
}

export function NativeBusinessCard({
  organization,
  navigate,
  hasCampaign = false,
}: {
  organization: PublicOrganizationProfile;
  navigate: Navigate;
  hasCampaign?: boolean;
}) {
  const c = useTheme();
  return (
    <DiscoverCard>
      <View style={{ height: 72, backgroundColor: c.bg, borderRadius: 8 }}>
        {organization.coverUrl ? (
          <RemoteImage
            uri={organization.coverUrl}
            style={{ width: '100%', height: 72, borderRadius: 8 }}
          />
        ) : null}
        <View style={{ position: 'absolute', left: 16, bottom: -20 }}>
          <Avatar uri={organization.logoUrl} name={organization.displayName} size={56} />
        </View>
      </View>
      <View style={[s.body, { paddingTop: 24 }]}>
        <DiscoverTitle>{organization.displayName}</DiscoverTitle>
        <Txt muted>
          {organization.district.name} · {organization.province.name}
        </Txt>

        {hasCampaign ? <Txt translateText>Aktif kampanya</Txt> : null}
        <Button
          secondary
          title="Profili gör"
          onPress={() => navigate({ name: 'organization', slug: organization.slug })}
        />
      </View>
    </DiscoverCard>
  );
}

export function NativeCampaignCard({
  campaign,
  navigate,
}: {
  campaign: PromoCampaign;
  navigate: Navigate;
}) {
  return (
    <DiscoverCard>
      {campaign.imageUrl ? (
        <CampaignPoster compact uri={campaign.imageUrl} title={campaign.title} />
      ) : null}
      <View style={s.body}>
        <DiscoverTitle>{campaign.title}</DiscoverTitle>
        <Txt muted>{campaign.organizationName}</Txt>
        <Txt>{campaign.benefitText}</Txt>
        <Button
          secondary
          title="Kampanyayı incele"
          onPress={() => navigate({ name: 'campaign', id: campaign.publicId })}
        />
      </View>
    </DiscoverCard>
  );
}
function DiscoverTitle({ children }: React.PropsWithChildren) {
  const c = useTheme();
  return (
    <Text
      numberOfLines={2}
      style={{
        fontFamily: 'PlusJakartaSans',
        fontSize: 14,
        fontWeight: '700',
        lineHeight: 19,
        color: c.text,
      }}
    >
      {children}
    </Text>
  );
}
function DiscoverCard({ children, padded = false }: React.PropsWithChildren<{ padded?: boolean }>) {
  const c = useTheme();
  return (
    <View
      style={{
        backgroundColor: c.card,
        borderColor: c.border,
        borderWidth: 1,
        borderRadius: 8,
        marginBottom: 14,
        overflow: 'hidden',
        ...(padded ? { padding: 14, gap: 10 } : {}),
      }}
    >
      {children}
    </View>
  );
}
const s = StyleSheet.create({
  body: { padding: 14, gap: 8 },
  category: { minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 24 },
  section: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    marginBottom: 12,
  },
  date: { position: 'absolute', top: 12, left: 12, padding: 8, borderRadius: 8 },
});
