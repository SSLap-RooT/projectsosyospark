import React, { useState } from 'react';
import { planInvitation, shareablePlan } from '@sosyospark/contracts';
import { View, Share } from 'react-native';
import {
  organizationsResponseSchema,
  promoCampaignsResponseSchema,
  promoParticipationsResponseSchema,
  savedItemsResponseSchema,
  calendarResponseSchema,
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
      {({ participations }, refresh) => (
        <>
          <Txt large translateText>
            Kampanya kodlarım
          </Txt>
          <Button secondary title="Kullanım durumunu yenile" onPress={() => refresh()} />
          {participations.map((p) => (
            <Card key={p.publicId}>
              <Txt large>{p.campaignTitle}</Txt>
              <Txt muted>{p.organizationName}</Txt>
              <Txt>{p.benefitText}</Txt>
              {p.status === 'issued' ? (
                <>
                  <Txt large>{p.code}</Txt>
                  <QrCode value={p.code} />
                </>
              ) : null}
              {p.redeemedAt ? <Txt muted>Kullanım · {date(p.redeemedAt)}</Txt> : null}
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
  const [plans, pick] = useState<string[]>([]);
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
          {plans.length ? (
            <Button
              title={`Hangisine gidelim? · ${plans.length}/3`}
              onPress={() => void Share.share({ message: planInvitation(API_ORIGIN, plans) })}
            />
          ) : null}
          <Tabs
            value={type}
            onChange={(x) => {
              pick([]);
              setType(x);
            }}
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
            <>
              <NativeEventCard event={item.event} navigate={onOpen} refresh={refresh} />
              {shareablePlan(item.event) ? (
                <Button
                  secondary
                  title={plans.includes(item.event.slug) ? 'Plandan çıkar' : 'Arkadaşla plana ekle'}
                  disabled={!plans.includes(item.event.slug) && plans.length >= 3}
                  onPress={() => {
                    const slug = item.event!.slug;
                    pick((prev) =>
                      prev.includes(slug)
                        ? prev.filter((s) => s !== slug)
                        : [...prev, slug].slice(0, 3),
                    );
                  }}
                />
              ) : null}
            </>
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

export { PassportPage } from './passport-page';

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
          <Txt large bold>
            {article.title}
          </Txt>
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
          {article.imageUrl && !article.media.some((m) => m.url === article.imageUrl) ? (
            <Photo url={article.imageUrl} />
          ) : null}
          {article.media
            .filter((m, index, all) => all.findIndex((other) => other.url === m.url) === index)
            .map((m) =>
              m.type === 'video' ? (
                <NativeVideo key={m.url} uri={m.url} />
              ) : (
                <Photo key={m.url} url={m.url} />
              ),
            )}
          <Txt large bold>
            {article.title}
          </Txt>
          {article.sourceUrl && article.summary && article.summary !== article.body ? (
            <Txt>{article.summary}</Txt>
          ) : null}
          {article.body ? <Txt>{article.body}</Txt> : null}
          <Txt muted>
            {article.sourceName} · {date(article.publishedAt)}
          </Txt>
        </>
      )}
    </DataResource>
  );
}
