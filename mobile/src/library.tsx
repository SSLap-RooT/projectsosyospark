import React, { useState } from 'react';
import { Image, Linking, Share, View } from 'react-native';
import {
  organizationsResponseSchema,
  promoCampaignsResponseSchema,
  promoParticipationsResponseSchema,
  savedItemsResponseSchema,
  calendarResponseSchema,
  passportResponseSchema,
  passportShareStateSchema,
  memberBadgesResponseSchema,
  publicNewsListSchema,
  publicNewsArticleSchema,
  type SavedItem,
} from '@sosyospark/contracts';
import type { Route } from '../App';
import { api, API_ORIGIN } from './runtime';
import { DataResource } from './data';
import { NativeVideo } from './media';
import { Button, Card, Txt, styles, useAction } from './ui';

type Navigate = (route: Route) => void;
const uri = (url: string | null) => (url ? new URL(url, API_ORIGIN).toString() : undefined);
const date = (value: string) =>
  new Date(value).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' });
function Photo({ url }: { url: string | null }) {
  return url ? <Image source={{ uri: uri(url) }} style={styles.image} /> : null;
}

export function OrganizationsPage({
  onOpen,
  businesses = false,
}: {
  onOpen: Navigate;
  businesses?: boolean;
}) {
  const [cursor, setCursor] = useState<string | null>(null);
  return (
    <DataResource
      path={`/api/v1/organizations?limit=20${businesses ? '&type=business' : ''}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`}
      parse={organizationsResponseSchema.parse}
    >
      {(data) => (
        <>
          <Txt large>{businesses ? 'İşletmeler' : 'Kuruluşlar'}</Txt>
          {data.organizations.map((o) => (
            <Card key={o.publicId}>
              <Photo url={o.coverUrl} />
              <Txt large>{o.displayName}</Txt>
              <Txt muted>
                {o.province.name} / {o.district.name}
              </Txt>
              <Txt>{o.description}</Txt>
              <Button
                secondary
                title="İncele"
                onPress={() => onOpen({ name: 'organization', slug: o.slug })}
              />
            </Card>
          ))}
          {!data.organizations.length ? <Txt muted>Gösterilecek kuruluş bulunamadı.</Txt> : null}
          {data.nextCursor ? (
            <Button
              secondary
              title="Daha fazla göster"
              onPress={() => setCursor(data.nextCursor)}
            />
          ) : null}
        </>
      )}
    </DataResource>
  );
}

export function CampaignsPage({ onOpen }: { onOpen: Navigate }) {
  const [cursor, setCursor] = useState<string | null>(null),
    [period, setPeriod] = useState('active');
  return (
    <DataResource
      path={`/api/v1/campaigns?limit=20&period=${period}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`}
      parse={promoCampaignsResponseSchema.parse}
    >
      {(data) => (
        <>
          <Txt large>Kampanyalar</Txt>
          <View style={styles.row}>
            {[
              ['active', 'Aktif kampanyalar'],
              ['past', 'Geçmiş kampanyalar'],
            ].map(([key, label]) => (
              <Button
                key={key}
                title={label!}
                secondary={period !== key}
                onPress={() => {
                  setPeriod(key!);
                  setCursor(null);
                }}
              />
            ))}
          </View>
          <Button
            secondary
            title="Kampanya kodlarım"
            onPress={() => onOpen({ name: 'campaignCodes' })}
          />
          {data.campaigns.map((c) => (
            <Card key={c.publicId}>
              <Photo url={c.imageUrl} />
              <Txt large>{c.title}</Txt>
              <Txt muted>{c.organizationName}</Txt>
              <Txt>{c.benefitText}</Txt>
              <Button
                secondary
                title="Kampanyayı incele"
                onPress={() => onOpen({ name: 'campaign', id: c.publicId })}
              />
            </Card>
          ))}
          {!data.campaigns.length ? <Txt muted>Kampanya bulunamadı.</Txt> : null}
          {data.nextCursor ? (
            <Button
              secondary
              title="Daha fazla göster"
              onPress={() => setCursor(data.nextCursor)}
            />
          ) : null}
        </>
      )}
    </DataResource>
  );
}

export function CampaignCodesPage({ onOpen }: { onOpen: Navigate }) {
  return (
    <DataResource path="/api/v1/campaigns/mine" parse={promoParticipationsResponseSchema.parse}>
      {({ participations }) => (
        <>
          <Txt large>Kampanya kodlarım</Txt>
          {participations.map((p) => (
            <Card key={p.publicId}>
              <Txt large>{p.campaignTitle}</Txt>
              <Txt muted>{p.organizationName}</Txt>
              <Txt>{p.benefitText}</Txt>
              <Txt large>{p.code}</Txt>
              <Txt muted>
                {p.status === 'redeemed'
                  ? 'Kullanıldı'
                  : p.status === 'expired'
                    ? 'Süresi doldu'
                    : p.status === 'cancelled'
                      ? 'İptal edildi'
                      : 'Kullanılabilir'}
              </Txt>
              <Txt muted>Son kullanım: {date(p.expiresAt)}</Txt>
              <Txt>{p.termsText}</Txt>
              <Button
                secondary
                title="Kampanyaya git"
                onPress={() => onOpen({ name: 'campaign', id: p.campaignPublicId })}
              />
            </Card>
          ))}
          {!participations.length ? <Txt muted>Henüz bir kampanyaya katılmadın.</Txt> : null}
        </>
      )}
    </DataResource>
  );
}

function destination(item: SavedItem): Route | null {
  if (item.post) return { name: 'post', id: item.post.publicId };
  if (item.event) return { name: 'event', slug: item.event.slug };
  if (item.group) return { name: 'group', slug: item.group.slug };
  if (item.organization) return { name: 'organization', slug: item.organization.slug };
  if (item.campaign) return { name: 'campaign', id: item.campaign.publicId };
  return null;
}
export function SavedPage({ onOpen }: { onOpen: Navigate }) {
  const [cursor, setCursor] = useState<string | null>(null),
    [type, setType] = useState('');
  const { busy, run } = useAction();
  return (
    <DataResource
      path={`/api/v1/saved?limit=20${type ? `&type=${type}` : ''}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`}
      parse={savedItemsResponseSchema.parse}
    >
      {(data, refresh) => (
        <>
          <Txt large>Kaydedilenler</Txt>
          <View style={styles.row}>
            {[
              ['', 'Tümü'],
              ['post', 'Gönderiler'],
              ['event', 'Etkinlikler'],
              ['group', 'Gruplar'],
              ['organization', 'Kuruluşlar'],
              ['campaign', 'Kampanyalar'],
            ].map(([key, label]) => (
              <Button
                key={key}
                title={label!}
                secondary={type !== key}
                onPress={() => {
                  setType(key!);
                  setCursor(null);
                }}
              />
            ))}
          </View>
          {data.items.map((item) => {
            const target = destination(item);
            return (
              <Card key={`${item.entityType}:${item.publicId}`}>
                <Txt large>
                  {item.post?.body ||
                    item.event?.title ||
                    item.group?.name ||
                    item.organization?.displayName ||
                    item.campaign?.title ||
                    'Kaydedilen içerik'}
                </Txt>
                <Txt muted>{date(item.savedAt)}</Txt>
                {target ? <Button secondary title="İncele" onPress={() => onOpen(target)} /> : null}
                <Button
                  secondary
                  disabled={busy}
                  title="Kaydedilenlerden kaldır"
                  onPress={() =>
                    void run(async () => {
                      await api(`/api/v1/saved/${item.entityType}/${item.publicId}`, {
                        method: 'DELETE',
                      });
                      refresh();
                    })
                  }
                />
              </Card>
            );
          })}
          {!data.items.length ? <Txt muted>Henüz kaydedilen içerik yok.</Txt> : null}
          {data.nextCursor ? (
            <Button
              secondary
              title="Daha fazla göster"
              onPress={() => setCursor(data.nextCursor)}
            />
          ) : null}
        </>
      )}
    </DataResource>
  );
}

export function CalendarPage({ onOpen }: { onOpen: Navigate }) {
  const [cursor, setCursor] = useState<string | null>(null),
    [filter, setFilter] = useState('upcoming');
  return (
    <DataResource
      path={`/api/v1/events/calendar?limit=20&filter=${filter}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`}
      parse={calendarResponseSchema.parse}
    >
      {(data) => (
        <>
          <Txt large>Takvimim</Txt>
          <View style={styles.row}>
            {[
              ['all', 'Tümü'],
              ['today', 'Bugün'],
              ['week', 'Bu hafta'],
              ['upcoming', 'Yaklaşan'],
              ['past', 'Geçmiş'],
            ].map(([key, label]) => (
              <Button
                key={key}
                title={label!}
                secondary={filter !== key}
                onPress={() => {
                  setFilter(key!);
                  setCursor(null);
                }}
              />
            ))}
          </View>
          {data.events.map((e) => (
            <Card key={e.publicId}>
              <Txt large>{e.title}</Txt>
              <Txt muted>{date(e.startsAt)}</Txt>
              <Button
                secondary
                title="Etkinliği incele"
                onPress={() => onOpen({ name: 'event', slug: e.slug })}
              />
            </Card>
          ))}
          {!data.events.length ? <Txt muted>Bu tarih aralığında etkinliğin yok.</Txt> : null}
          {data.nextCursor ? (
            <Button
              secondary
              title="Daha fazla göster"
              onPress={() => setCursor(data.nextCursor)}
            />
          ) : null}
        </>
      )}
    </DataResource>
  );
}

export function PassportPage({ username }: { username?: string }) {
  const { busy, run } = useAction();
  return (
    <DataResource
      path={
        username ? `/api/v1/passport/users/${encodeURIComponent(username)}` : '/api/v1/passport/me'
      }
      parse={passportResponseSchema.parse}
    >
      {(data, refresh) => (
        <>
          <Txt large>Sosyal pasaport</Txt>
          <Card>
            <Txt large>{data.profile.displayName}</Txt>
            <Txt muted>@{data.profile.username}</Txt>
            <Txt>{data.stats.earnedStampCount} damga</Txt>
          </Card>
          {data.badges.map((b) => (
            <Card key={b.slug}>
              <Txt large>{b.title}</Txt>
              <Txt muted>{date(b.earnedAt)}</Txt>
            </Card>
          ))}
          {data.stamps.map((stamp) => (
            <Card key={stamp.code}>
              <Txt large>{stamp.title}</Txt>
              <Txt>{stamp.description}</Txt>
              <Txt muted>{stamp.earnedAt ? date(stamp.earnedAt) : 'Henüz kazanılmadı'}</Txt>
            </Card>
          ))}
          {data.attendance.map((event, index) => (
            <Card key={`${event.title}:${event.verifiedAt}:${index}`}>
              <Txt large>{event.title}</Txt>
              <Txt muted>{date(event.startsAt)}</Txt>
              <Txt>{event.venueName}</Txt>
            </Card>
          ))}
          {data.isOwner ? (
            <Card>
              <Txt large>Gizlilik ve paylaşım</Txt>
              {[
                ['public', 'Herkese açık'],
                ['friends', 'Arkadaşlar'],
                ['private', 'Yalnızca ben'],
              ].map(([value, label]) => (
                <Button
                  key={value}
                  secondary={data.visibility !== value}
                  disabled={busy}
                  title={label!}
                  onPress={() =>
                    void run(async () => {
                      await api('/api/v1/passport/me/visibility', {
                        method: 'PATCH',
                        body: { visibility: value },
                      });
                      refresh();
                    })
                  }
                />
              ))}
              <Button
                secondary
                disabled={busy}
                title={
                  data.share?.enabled
                    ? 'Paylaşım bağlantısını kapat'
                    : 'Paylaşım bağlantısı oluştur'
                }
                onPress={() =>
                  void run(async () => {
                    await api(
                      '/api/v1/passport/me/share',
                      { method: 'PATCH', body: { enabled: !data.share?.enabled } },
                      passportShareStateSchema.parse,
                    );
                    refresh();
                  })
                }
              />
              {data.share?.enabled && data.share.shareId ? (
                <Button
                  title="Pasaportumu paylaş"
                  onPress={() =>
                    void Share.share({
                      message: `${API_ORIGIN}/passport/share/${data.share!.shareId}`,
                    })
                  }
                />
              ) : null}
            </Card>
          ) : null}
        </>
      )}
    </DataResource>
  );
}

export function BadgesPage() {
  const [earnedOnly, setEarned] = useState(false);
  return (
    <DataResource path="/api/v1/badges" parse={memberBadgesResponseSchema.parse}>
      {({ badges }) => (
        <>
          <Txt large>Rozetler</Txt>
          <View style={styles.row}>
            <Button secondary={earnedOnly} title="Tüm rozetler" onPress={() => setEarned(false)} />
            <Button secondary={!earnedOnly} title="Kazandıklarım" onPress={() => setEarned(true)} />
          </View>
          {badges
            .filter((b) => !earnedOnly || b.earnedAt)
            .map((b) => (
              <Card key={b.slug}>
                {b.iconUrl ? (
                  <Image source={{ uri: uri(b.iconUrl) }} style={{ width: 48, height: 48 }} />
                ) : null}
                <Txt large>{b.name.tr}</Txt>
                <Txt>{b.description.tr}</Txt>
                <Txt muted>{b.earnedAt ? date(b.earnedAt) : 'Henüz kazanılmadı'}</Txt>
              </Card>
            ))}
          {earnedOnly && !badges.some((b) => b.earnedAt) ? (
            <Txt muted>Henüz kazandığın rozet yok.</Txt>
          ) : null}
        </>
      )}
    </DataResource>
  );
}

export function NewsPage({ onOpen }: { onOpen: Navigate }) {
  const [next, setNext] = useState<{ before: string; beforeSlug: string } | null>(null);
  return (
    <DataResource
      path={`/api/v1/public/news?limit=20${next ? `&before=${encodeURIComponent(next.before)}&beforeSlug=${encodeURIComponent(next.beforeSlug)}` : ''}`}
      parse={publicNewsListSchema.parse}
    >
      {(data) => (
        <>
          <Txt large>Haberler</Txt>
          {data.entries.map((article) => (
            <Card key={article.slug}>
              <Photo url={article.imageUrl} />
              <Txt large>{article.title}</Txt>
              <Txt>{article.summary}</Txt>
              <Txt muted>
                {article.provinceName} · {date(article.publishedAt)}
              </Txt>
              <Button
                secondary
                title="Haberi oku"
                onPress={() => onOpen({ name: 'newsArticle', slug: article.slug })}
              />
            </Card>
          ))}
          {!data.entries.length ? <Txt muted>Gösterilecek haber bulunamadı.</Txt> : null}
          {data.next ? (
            <Button secondary title="Daha fazla haber" onPress={() => setNext(data.next)} />
          ) : null}
        </>
      )}
    </DataResource>
  );
}

export function NewsArticle({ slug }: { slug: string }) {
  return (
    <DataResource
      path={`/api/v1/public/news/${encodeURIComponent(slug)}`}
      parse={publicNewsArticleSchema.parse}
    >
      {(article) => (
        <>
          <Photo url={article.imageUrl} />
          <Txt large>{article.title}</Txt>
          <Txt muted>
            {article.sourceName} · {date(article.publishedAt)}
          </Txt>
          <Txt>{article.summary}</Txt>
          <Txt>{article.body}</Txt>
          {article.media
            .filter((m) => m.type === 'image')
            .map((m) => (
              <Photo key={m.url} url={m.url} />
            ))}
          {article.media
            .filter((m) => m.type === 'video')
            .map((m) => (
              <NativeVideo key={m.url} uri={uri(m.url)!} />
            ))}
          {article.sourceUrl && /^https?:\/\//i.test(article.sourceUrl) ? (
            <Button
              secondary
              title="Kaynağa git"
              onPress={() => void Linking.openURL(article.sourceUrl!)}
            />
          ) : null}
        </>
      )}
    </DataResource>
  );
}
