import React, { useState } from 'react';
import { Linking, Share, View } from 'react-native';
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
import { Pages, Tabs } from './screen-kit';
import {
  NativeEventCard,
  NativeGroupCard,
  NativeBusinessCard,
  NativeCampaignCard,
} from './explore';
import { NativePostCard } from './post-pages';
import { QrCode } from './qr';
import { useLocale, dateLocale } from './locale';
import { DataResource } from './data';
import { NativeVideo } from './media';
import { Avatar, RemoteImage } from './remote-media';
import { Button, Card, Txt, styles, useAction } from './ui';

type Navigate = (route: Route) => void;
const date = (value: string) =>
  new Date(value).toLocaleString(dateLocale(), { timeZone: 'Europe/Istanbul' });
function Photo({ url }: { url: string | null }) {
  return url ? <RemoteImage uri={url} style={styles.image} /> : null;
}

export function OrganizationsPage({
  onOpen,
  businesses = false,
}: {
  onOpen: Navigate;
  businesses?: boolean;
}) {
  return (
    <Pages
      identity={`organizations/${businesses}`}
      load={async (cursor) => {
        const data = await api(
          `/api/v1/organizations?limit=20${businesses ? '&type=business' : ''}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
          {},
          organizationsResponseSchema.parse,
        );
        return { items: data.organizations, nextCursor: data.nextCursor };
      }}
      itemKey={(item) => item.publicId}
      empty="Gösterilecek kuruluş bulunamadı."
      header={
        <Txt large translateText>
          {businesses ? 'İşletmeler' : 'Kuruluşlar'}
        </Txt>
      }
      render={(organization) => (
        <NativeBusinessCard organization={organization} navigate={onOpen} />
      )}
    />
  );
}
export function CampaignsPage({ onOpen }: { onOpen: Navigate }) {
  const [period, setPeriod] = useState('active');
  return (
    <Pages
      identity={`campaigns/${period}`}
      load={async (cursor) => {
        const data = await api(
          `/api/v1/campaigns?limit=20&period=${period}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
          {},
          promoCampaignsResponseSchema.parse,
        );
        return { items: data.campaigns, nextCursor: data.nextCursor };
      }}
      itemKey={(item) => item.publicId}
      empty="Kampanya bulunamadı."
      header={
        <>
          <Txt large translateText>
            Kampanyalar
          </Txt>
          <Tabs
            value={period}
            onChange={setPeriod}
            items={[
              { id: 'active', label: 'Aktif kampanyalar' },
              { id: 'past', label: 'Geçmiş kampanyalar' },
            ]}
          />
          <Button
            secondary
            title="Kampanya kodlarım"
            onPress={() => onOpen({ name: 'campaignCodes' })}
          />
        </>
      }
      render={(campaign) => <NativeCampaignCard campaign={campaign} navigate={onOpen} />}
    />
  );
}

export function CampaignCodesPage({ onOpen }: { onOpen: Navigate }) {
  return (
    <DataResource path="/api/v1/campaigns/mine" parse={promoParticipationsResponseSchema.parse}>
      {({ participations }) => (
        <>
          <Txt large translateText>
            Kampanya kodlarım
          </Txt>
          {participations.map((p) => (
            <Card key={p.publicId}>
              <Txt large>{p.campaignTitle}</Txt>
              <Txt muted>{p.organizationName}</Txt>
              <Txt>{p.benefitText}</Txt>
              <Txt large>{p.code}</Txt>
              <QrCode value={p.code} />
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
          {!participations.length ? (
            <Txt muted translateText>
              Henüz bir kampanyaya katılmadın.
            </Txt>
          ) : null}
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
  const [type, setType] = useState('');
  const { busy, run } = useAction();
  return (
    <Pages
      identity={`saved/${type}`}
      load={async (cursor) => {
        const data = await api(
          `/api/v1/saved?limit=20${type ? `&type=${type}` : ''}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
          {},
          savedItemsResponseSchema.parse,
        );
        return { items: data.items, nextCursor: data.nextCursor };
      }}
      itemKey={(item) => `${item.entityType}/${item.publicId}`}
      empty="Henüz kaydedilen içerik yok."
      header={
        <>
          <Txt large translateText>
            Kaydedilenler
          </Txt>
          <Tabs
            value={type}
            onChange={setType}
            items={[
              { id: '', label: 'Tümü' },
              { id: 'post', label: 'Gönderiler' },
              { id: 'event', label: 'Etkinlikler' },
              { id: 'group', label: 'Gruplar' },
              { id: 'organization', label: 'İşletmeler' },
              { id: 'campaign', label: 'Kampanyalar' },
              { id: 'showcase_item', label: 'Vitrin' },
            ]}
          />
        </>
      }
      render={(item, refresh) => (
        <>
          {item.post ? (
            <NativePostCard post={item.post} refresh={refresh} />
          ) : item.event ? (
            <NativeEventCard event={item.event} navigate={onOpen} refresh={refresh} />
          ) : item.group ? (
            <NativeGroupCard group={item.group} navigate={onOpen} refresh={refresh} />
          ) : item.organization ? (
            <NativeBusinessCard organization={item.organization} navigate={onOpen} />
          ) : item.campaign ? (
            <NativeCampaignCard campaign={item.campaign} navigate={onOpen} />
          ) : item.showcaseItem ? (
            <Card>
              <Photo url={item.showcaseItem.coverImageUrl} />
              <Txt large>{item.showcaseItem.title}</Txt>
              <Button
                title="Ürünü incele"
                onPress={() => onOpen({ name: 'showcaseItem', id: item.showcaseItem!.publicId })}
              />
            </Card>
          ) : (
            <Card>
              <Txt translateText>İçerik artık kullanılamıyor.</Txt>
            </Card>
          )}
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
        </>
      )}
    />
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
          <Txt large translateText>
            Sosyal pasaport
          </Txt>
          <Card>
            <Avatar uri={data.profile.avatarUrl} name={data.profile.displayName} size={80} />
            <Txt large>{data.profile.displayName}</Txt>
            <Txt muted>@{data.profile.username}</Txt>
            <Txt>{data.stats.earnedStampCount} damga</Txt>
          </Card>
          {data.badges.map((b) => (
            <Card key={b.slug}>
              {b.iconUrl ? <RemoteImage uri={b.iconUrl} style={{ width: 64, height: 64 }} /> : null}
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
              <Txt large translateText>
                Gizlilik ve paylaşım
              </Txt>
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
  const { locale } = useLocale();
  const [earnedOnly, setEarned] = useState(false);
  return (
    <DataResource path="/api/v1/badges" parse={memberBadgesResponseSchema.parse}>
      {({ badges }) => (
        <>
          <Txt large translateText>
            Rozetler
          </Txt>
          <View style={styles.row}>
            <Button secondary={earnedOnly} title="Tüm rozetler" onPress={() => setEarned(false)} />
            <Button secondary={!earnedOnly} title="Kazandıklarım" onPress={() => setEarned(true)} />
          </View>
          {badges
            .filter((b) => !earnedOnly || b.earnedAt)
            .map((b) => (
              <Card key={b.slug}>
                {b.iconUrl ? (
                  <RemoteImage uri={b.iconUrl} style={{ width: 48, height: 48 }} />
                ) : null}
                <Txt large>{b.name[locale]}</Txt>
                <Txt>{b.description[locale]}</Txt>
                <Txt muted>{b.earnedAt ? date(b.earnedAt) : 'Henüz kazanılmadı'}</Txt>
              </Card>
            ))}
          {earnedOnly && !badges.some((b) => b.earnedAt) ? (
            <Txt muted translateText>
              Henüz kazandığın rozet yok.
            </Txt>
          ) : null}
        </>
      )}
    </DataResource>
  );
}

export function NewsPage({ onOpen }: { onOpen: Navigate }) {
  return (
    <Pages
      identity="news"
      load={async (cursor) => {
        const query = cursor
          ? (JSON.parse(cursor) as { before: string; beforeSlug: string })
          : null;
        const data = await api(
          `/api/v1/public/news?limit=20${query ? `&before=${encodeURIComponent(query.before)}&beforeSlug=${encodeURIComponent(query.beforeSlug)}` : ''}`,
          {},
          publicNewsListSchema.parse,
        );
        return { items: data.entries, nextCursor: data.next ? JSON.stringify(data.next) : null };
      }}
      itemKey={(item) => item.slug}
      empty="Gösterilecek haber bulunamadı."
      header={
        <Txt large translateText>
          Haberler
        </Txt>
      }
      render={(article) => (
        <Card>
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
      )}
    />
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
              <NativeVideo key={m.url} uri={m.url} />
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
