import React, { useState } from 'react';
import { Linking, ScrollView } from 'react-native';
import {
  publicPassportResponseSchema,
  publicCityResponseSchema,
  publicDistrictResponseSchema,
  publicEventListResponseSchema,
  publicNewsListSchema,
  publicDistrictListResponseSchema,
} from '@sosyospark/contracts';
import { useApp } from './app-context';
import { api } from './runtime';
import { Query, Pages, Tabs } from './screen-kit';
import { Button, Card, Txt, styles } from './ui';
import { Avatar, RemoteImage } from './remote-media';
import { dateTime } from './format';
import { legalReference } from './legal-reference';

export function LegalPage({ page }: { page: string }) {
  const reference = legalReference[page as keyof typeof legalReference];
  if (!reference)
    return (
      <Card>
        <Txt translateText>Sayfa bulunamadı.</Txt>
      </Card>
    );
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Txt large>{reference.title}</Txt>
      <Txt muted>{reference.lead}</Txt>
      {['teslimat-ve-iade', 'mesafeli-satis-sozlesmesi'].includes(page) ? (
        <Card>
          <Txt translateText>
            Android uygulamasında Google Play üzerinden yapılan satın almalarda ödeme, iptal ve iade
            işlemleri Google Play üzerinden yürütülür. Satın alma ve hesap sorunları için
            uygulamanın Yardım ve destek bölümünden bize ulaşabilirsin.
          </Txt>
        </Card>
      ) : null}
      <Card>
        {reference.blocks.map((block, index) => (
          <Txt key={index} large={/^h[23]$/.test(block.type)}>
            {block.type === 'li' ? '• ' : ''}
            {block.text}
          </Txt>
        ))}
      </Card>
      <Button
        secondary
        title="Webde güncel metni gör"
        onPress={() => void Linking.openURL(`https://sosyospark.com/${page}`)}
      />
    </ScrollView>
  );
}
export function PublicPassportPage({ id }: { id: string }) {
  return (
    <Query
      identity={`public-passport/${id}`}
      load={() =>
        api(
          `/api/v1/passport/share/${encodeURIComponent(id)}`,
          {},
          publicPassportResponseSchema.parse,
        )
      }
    >
      {(data) => (
        <>
          <Txt large translateText>
            SosyoSpark Sosyal Pasaportu
          </Txt>
          <Txt muted translateText>
            Resmi belge değildir. Sahibinin izniyle paylaşılmıştır.
          </Txt>
          <Card>
            <Avatar uri={data.profile.avatarUrl} name={data.profile.displayName} size={80} />
            <Txt large>{data.profile.displayName}</Txt>
            <Txt muted>{dateTime(data.profile.memberSince)}</Txt>
          </Card>
          {data.badges.map((badge) => (
            <Card key={badge.slug}>
              {badge.iconUrl ? (
                <RemoteImage uri={badge.iconUrl} style={{ width: 64, height: 64 }} />
              ) : null}
              <Txt>{badge.title}</Txt>
              <Txt muted>{dateTime(badge.earnedAt)}</Txt>
            </Card>
          ))}
          {data.attendance.map((event, index) => (
            <Card key={`${event.startsAt}/${index}`}>
              <Txt>{event.title}</Txt>
              <Txt muted>{dateTime(event.startsAt)}</Txt>
              <Txt>
                {event.venueName} · {event.district} · {event.province}
              </Txt>
            </Card>
          ))}
        </>
      )}
    </Query>
  );
}
export function CityPage({ province, district }: { province: string; district?: string }) {
  const { navigate } = useApp(),
    [section, setSection] = useState<
      'events' | 'groups' | 'organizations' | 'campaigns' | 'news' | 'districts'
    >('events');
  return (
    <Query
      identity={`city/${province}/${district}`}
      load={async () => {
        if (district)
          return (
            await api(
              `/api/v1/public/districts/${encodeURIComponent(province)}/${encodeURIComponent(district)}`,
              {},
              publicDistrictResponseSchema.parse,
            )
          ).district;
        return (
          await api(
            `/api/v1/public/cities/${encodeURIComponent(province)}`,
            {},
            publicCityResponseSchema.parse,
          )
        ).city;
      }}
    >
      {(city) => (
        <>
          <Txt large>{city.name}</Txt>
          <Tabs
            value={section}
            onChange={setSection}
            items={[
              { id: 'events', label: 'Etkinlikler' },
              { id: 'groups', label: 'Topluluklar' },
              { id: 'organizations', label: 'İşletmeler' },
              { id: 'campaigns', label: 'Kampanyalar' },
              { id: 'news', label: 'Haberler' },
              ...(!district ? [{ id: 'districts' as const, label: 'İlçeler' }] : []),
            ]}
          />
          {section === 'districts' ? (
            <Query
              embedded
              identity={`city-districts/${province}`}
              load={() =>
                api('/api/v1/public/districts', {}, publicDistrictListResponseSchema.parse)
              }
            >
              {(data) =>
                data.districts
                  .filter((place) => place.provinceSlug === province)
                  .map((place) => (
                    <Button
                      secondary
                      key={place.slug}
                      title={place.name}
                      onPress={() => navigate({ name: 'city', province, district: place.slug })}
                    />
                  ))
              }
            </Query>
          ) : section === 'news' ? (
            <Pages
              embedded
              identity={`city-news/${province}/${district}`}
              load={async (cursor) => {
                const paging = cursor
                  ? (JSON.parse(cursor) as { before: string; beforeSlug: string })
                  : null;
                const params = new URLSearchParams({ province, limit: '20' });
                if (paging) {
                  params.set('before', paging.before);
                  params.set('beforeSlug', paging.beforeSlug);
                }
                const data = await api(
                  `/api/v1/public/news?${params}`,
                  {},
                  publicNewsListSchema.parse,
                );
                return {
                  items: data.entries,
                  nextCursor: data.next ? JSON.stringify(data.next) : null,
                };
              }}
              itemKey={(item) => item.slug}
              empty="Bu bölgede henüz haber yok."
              render={(item) => (
                <Card>
                  {item.imageUrl ? <RemoteImage uri={item.imageUrl} style={styles.image} /> : null}
                  <Txt large>{item.title}</Txt>
                  <Txt>{item.summary}</Txt>
                  <Button
                    secondary
                    title="Haberi oku"
                    onPress={() => navigate({ name: 'newsArticle', slug: item.slug })}
                  />
                </Card>
              )}
            />
          ) : (
            <Pages
              embedded
              identity={`city-list/${province}/${district}/${section}`}
              load={async (cursor) => {
                const params = new URLSearchParams({ province, limit: '20' });
                if (district) params.set('district', district);
                if (cursor) params.set('cursor', cursor);
                const data = await api(
                  `/api/v1/public/lists/${section}?${params}`,
                  {},
                  publicEventListResponseSchema.parse,
                );
                return { items: data.entries, nextCursor: data.nextCursor };
              }}
              itemKey={(entry) => entry.slug}
              empty="Bu şehirde henüz içerik yok."
              render={(entry) => (
                <Card>
                  {entry.imageUrl ? (
                    <RemoteImage uri={entry.imageUrl} style={styles.image} />
                  ) : null}
                  <Txt large>{entry.title}</Txt>
                  <Txt muted>{entry.meta}</Txt>
                  <Button
                    secondary
                    title="İncele"
                    onPress={() =>
                      navigate(
                        section === 'events'
                          ? { name: 'event', slug: entry.slug }
                          : section === 'groups'
                            ? { name: 'group', slug: entry.slug }
                            : section === 'organizations'
                              ? { name: 'organization', slug: entry.slug }
                              : { name: 'campaign', id: entry.slug },
                      )
                    }
                  />
                </Card>
              )}
            />
          )}
        </>
      )}
    </Query>
  );
}
