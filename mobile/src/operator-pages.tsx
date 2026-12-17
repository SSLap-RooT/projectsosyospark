import React, { useState } from 'react';
import { Image, Pressable, View, ScrollView } from 'react-native';
import {
  adCampaignsResponseSchema,
  promoCampaignsResponseSchema,
  sessionResponseSchema,
  businessHandleSchema,
  businessHandleIssue,
  participationAccountResponseSchema,
  advertiserReportSchema,
} from '@sosyospark/contracts';
import { useApp } from './app-context';
import { useFeatureCopy, useLocale } from './locale';
import { api } from './runtime';
import { Button, Card, Txt, useAction, useTheme, useThemeControl, styles } from './ui';
import { IconArrowLeft, IconBell, IconList, IconMoon, IconSun } from './icons';
import { Query, Tabs } from './screen-kit';
import { OrganizationManagePage } from './organization-pages';
import { CampaignManager, CampaignCodeRedeemer } from './campaign-manager';
import { NativePostComposer, NativePostCard } from './post-pages';
import { SystemInboxPage, SystemMessagePage } from './message-pages';
import { MyEventsPage } from './event-pages';
import { AuctionsPage, AuctionPage } from './auction-pages';
import { HostingOpportunities } from './hosting-pages';
import { BusinessHandleField } from './business-handle';
import { FormField } from './forms';
import { KeyboardScrollView } from './keyboard-focus';
import { SecuritySettings, AppearanceSettings } from './account';
import { LanguagePage } from './settings-pages';
import {
  fetchManage,
  updateOrganizationProfile,
  OrganizationsApiError,
} from './reference-api/organizations';
import { fetchAd, fetchMyAds } from './reference-api/ads';
import { dateTime, money, statusLabel } from './format';
import { StorePurchase } from './store-purchase';

const businessSections = [
  'home',
  'profile',
  'posts',
  'announcements',
  'menu',
  'facilities',
  'gallery',
  'campaigns',
  'ads',
  'auctions',
  'hosting',
  'wallet',
  'staff',
  'messages',
  'notifications',
  'settings',
] as const;
const institutionSections = [
  'home',
  'profile',
  'events',
  'messages',
  'notifications',
  'settings',
] as const;
export function OperatorFrame({
  children,
  onBack,
  canGoBack,
}: React.PropsWithChildren<{ onBack: () => void; canGoBack: boolean }>) {
  const { user, navigate, logout } = useApp(),
    c = useTheme(),
    theme = useThemeControl(),
    labels = useFeatureCopy('operator');
  const [menu, setMenu] = useState(false);
  return (
    <View style={{ flex: 1 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          height: 56,
          backgroundColor: c.card,
          borderBottomWidth: 1,
          borderColor: c.border,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={canGoBack ? 'Geri' : 'Menü'}
          onPress={() => (canGoBack ? onBack() : setMenu(!menu))}
          style={{ width: 44, height: 44, justifyContent: 'center', alignItems: 'center' }}
        >
          {canGoBack ? (
            <IconArrowLeft color={c.text} size={22} />
          ) : (
            <IconList color={c.text} size={22} />
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="SosyoSpark"
          onPress={() => navigate({ name: 'operator', section: 'home' })}
          style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}
        >
          <View style={styles.row}>
            <Image
              source={require('../assets/sosyospark-logo.webp')}
              style={{ width: 28, height: 28 }}
            />
            <Txt>{user.accountKind === 'business' ? 'İşletme Paneli' : 'Kurum Paneli'}</Txt>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Temayı değiştir"
          onPress={() => {
            const next = theme.dark ? 'light' : 'dark';
            theme.setMode(next);
            void api('/api/v1/profile/me', {
              method: 'PATCH',
              body: { themePreference: next },
            }).catch(() => {});
          }}
          style={{ width: 44, height: 44, justifyContent: 'center', alignItems: 'center' }}
        >
          {theme.dark ? (
            <IconSun color={c.text} size={20} />
          ) : (
            <IconMoon color={c.text} size={20} />
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Bildirimler"
          onPress={() => navigate({ name: 'operator', section: 'notifications' })}
          style={{ width: 44, height: 44, justifyContent: 'center', alignItems: 'center' }}
        >
          <IconBell color={c.text} size={22} />
        </Pressable>
      </View>
      {menu ? (
        <ScrollView contentContainerStyle={styles.page}>
          <Txt large>{user.managedOrganization?.displayName}</Txt>
          {(user.accountKind === 'business' ? businessSections : institutionSections).map(
            (section) => (
              <Button
                secondary
                key={section}
                title={labels[section]}
                onPress={() => {
                  setMenu(false);
                  navigate({ name: 'operator', section });
                }}
              />
            ),
          )}
          <Button
            secondary
            title="Yardım ve destek"
            onPress={() => {
              setMenu(false);
              navigate({ name: 'supportTickets' });
            }}
          />
          <Button secondary title="Çıkış yap" onPress={() => void logout()} />
        </ScrollView>
      ) : (
        children
      )}
    </View>
  );
}
export function OperatorPage({
  section = 'home',
  extra = [],
  notifications,
  notificationSettings,
}: {
  section?: string;
  extra?: string[];
  notifications: React.ReactNode;
  notificationSettings: React.ReactNode;
}) {
  const { user } = useApp(),
    segments = useFeatureCopy('operatorSegments');
  const canonical =
    Object.keys(segments).find((key) => segments[key as keyof typeof segments] === section) ??
    section;
  const organization = user.managedOrganization;
  if (!organization)
    return (
      <Card>
        <Txt translateText>Bu hesaba bağlı kuruluş bulunamadı.</Txt>
      </Card>
    );
  const allowed: readonly string[] =
    user.accountKind === 'business' ? businessSections : institutionSections;
  if (!allowed.includes(canonical))
    return (
      <Card>
        <Txt translateText>Bu bölüm hesabına açık değil.</Txt>
      </Card>
    );
  if (
    !['home', 'profile', 'messages', 'notifications', 'settings'].includes(canonical) &&
    organization.status !== 'active'
  )
    return (
      <Card>
        <Txt translateText>Bu bölüm kuruluş onaylandıktan sonra açılır.</Txt>
      </Card>
    );
  if (canonical === 'messages')
    return extra[0] ? <SystemMessagePage id={extra[0]} /> : <SystemInboxPage />;
  if (canonical === 'notifications') return notifications;
  if (canonical === 'settings')
    return <OperatorSettings section={extra[0]} notifications={notificationSettings} />;
  if (canonical === 'home' && organization.status === 'active') return <OperatorHome />;
  if (
    canonical === 'home' ||
    ['profile', 'posts', 'announcements', 'menu', 'facilities', 'gallery', 'staff'].includes(
      canonical,
    )
  )
    return (
      <OrganizationManagePage
        id={organization.publicId}
        initialSection={canonical === 'profile' || canonical === 'home' ? 'general' : canonical}
        sectionOnly={organization.status === 'active'}
        renderPost={(post, refresh) => <NativePostCard post={post} refresh={refresh} />}
        composer={(org, refresh) => (
          <NativePostComposer embedded organizationId={org.publicId} onSaved={refresh} />
        )}
      />
    );
  if (canonical === 'events') return <MyEventsPage />;
  if (canonical === 'auctions')
    return extra[0] && !['tekliflerim', 'my-bids', 'meine-angebote'].includes(extra[0]) ? (
      <AuctionPage id={extra[0]} />
    ) : (
      <AuctionsPage mine={!!extra.length} />
    );
  if (canonical === 'hosting')
    return <HostingOpportunities profileId={organization.profilePublicId} />;
  if (canonical === 'wallet') return <ParticipationPage profileId={organization.profilePublicId} />;
  if (canonical === 'ads')
    return <AdsPage profileId={organization.profilePublicId} id={extra[0]} />;
  if (canonical === 'campaigns')
    return extra.length ? (
      <ScrollView contentContainerStyle={styles.page}>
        <CampaignCodeRedeemer />
      </ScrollView>
    ) : (
      <Query
        identity={`campaign-location/${organization.publicId}`}
        load={() => fetchManage(organization.publicId)}
      >
        {(org) => {
          const profile = org.profiles.find((p) => p.publicId === organization.profilePublicId);
          return profile ? (
            <CampaignManager
              organizationId={organization.publicId}
              profileId={organization.profilePublicId}
              provinceId={profile.province.id}
              districtId={profile.district.id}
            />
          ) : null;
        }}
      </Query>
    );
  return null;
}
function OperatorHome() {
  const { user, navigate } = useApp(),
    labels = useFeatureCopy('operator'),
    org = user.managedOrganization!;
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Txt large>{org.displayName}</Txt>
      <Txt muted>{statusLabel(org.status)}</Txt>
      {user.accountKind === 'business' ? (
        <>
          <Button
            title="Canlı Harita • İşletme konumu ve ikon"
            onPress={() => navigate({ name: 'mapPin', profile: org.profilePublicId })}
          />
          <OperatorStats />
        </>
      ) : null}
      {(user.accountKind === 'business' ? businessSections : institutionSections)
        .filter((section) => section !== 'home')
        .map((section) => (
          <Button
            key={section}
            secondary
            title={labels[section]}
            onPress={() => navigate({ name: 'operator', section })}
          />
        ))}
    </ScrollView>
  );
}
function OperatorSettings({
  section,
  notifications,
}: {
  section?: string;
  notifications: React.ReactNode;
}) {
  const { user, updateUser } = useApp(),
    paths = useFeatureCopy('operatorSettingsSegments'),
    { navigate } = useApp();
  const current =
    Object.keys(paths).find((key) => paths[key as keyof typeof paths] === section) ??
    section ??
    'general';
  const header = (
    <Tabs
      value={current}
      items={[
        { id: 'general', label: 'Genel' },
        { id: 'account', label: 'Hesap' },
        { id: 'notifications', label: 'Bildirimler' },
        { id: 'security', label: 'Güvenlik' },
        { id: 'language', label: 'Dil' },
      ]}
      onChange={(id) => navigate({ name: 'operator', section: 'settings', extra: [id] })}
    />
  );
  return (
    <View style={{ flex: 1 }}>
      {header}
      {current === 'language' ? (
        <LanguagePage />
      ) : current === 'security' ? (
        <SecuritySettings />
      ) : current === 'notifications' ? (
        notifications
      ) : current === 'account' ? (
        <OperatorAccountSettings />
      ) : (
        <AppearanceSettings user={user} onSaved={updateUser} />
      )}
    </View>
  );
}
function OperatorAccountSettings() {
  const { user, updateUser, navigate } = useApp();
  const t = useFeatureCopy('businessHandle');
  const org = user.managedOrganization;
  const business =
    user.accountKind === 'business' && org?.type === 'business' && org.viewerRole === 'owner';
  const [name, setName] = useState(org?.displayName ?? '');
  const [handle, setHandle] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const save = async () => {
    if (!org || busy) return;
    const issue = business && handle ? businessHandleIssue(handle) : null;
    if (issue) {
      setError(t[issue]);
      return;
    }
    const next = business && handle ? businessHandleSchema.parse(handle) : null;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await updateOrganizationProfile(org.publicId, org.profilePublicId, {
        displayName: name.trim(),
        ...(next ? { businessHandle: next } : {}),
      });
      const session = await api('/api/v1/auth/session', {}, sessionResponseSchema.parse);
      updateUser(session.user);
      setHandle('');
      setNotice(business ? t.saved : 'Hesap adı güncellendi.');
    } catch (cause) {
      if (cause instanceof OrganizationsApiError && cause.code === 'USERNAME_TAKEN')
        setError(t.unavailable);
      else setNotice(business ? t.failure : 'Hesap adı kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <KeyboardScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Card>
        <Txt large translateText>
          Hesap
        </Txt>
        {org?.type === 'business' &&
        org.status === 'active' &&
        ['owner', 'admin'].includes(org.viewerRole ?? '') ? (
          <Button
            secondary
            title="İşletme konumu ve harita ikonu"
            onPress={() => navigate({ name: 'mapPin', profile: org.profilePublicId })}
          />
        ) : null}
        <FormField
          label={business ? 'İşletme adı' : 'Kurum adı'}
          value={name}
          maxLength={160}
          editable={!busy}
          onChangeText={(v) => {
            setName(v);
            setNotice('');
          }}
        />
        {business ? (
          <BusinessHandleField
            value={handle}
            current={user.profile.username}
            error={error}
            disabled={busy}
            onChange={(v) => {
              setHandle(v);
              setNotice('');
              setError('');
            }}
          />
        ) : null}
        {notice ? <Txt>{notice}</Txt> : null}
        <Button
          title="Değişiklikleri kaydet"
          disabled={busy || !org || name.trim().length < 2}
          onPress={() => void save()}
        />
      </Card>
    </KeyboardScrollView>
  );
}

export function ParticipationPage({ profileId }: { profileId: string }) {
  const [quantity, setQuantity] = useState<1 | 3 | 5 | 10>(1);
  return (
    <Query
      identity={`participation/${profileId}`}
      load={() =>
        api(
          `/api/v1/organizations/${profileId}/participation-rights`,
          {},
          participationAccountResponseSchema.parse,
        )
      }
    >
      {(data, refresh) => (
        <>
          <Txt large translateText>
            Katılım Haklarım
          </Txt>
          <Card>
            <Txt translateText>
              İşletmenizin etkinliklere ev sahipliği yapmak için açılan ihalelere başvurmasını
              sağlar.
            </Txt>
            <Txt>Kullanılabilir: {data.account.availableCredits}</Txt>
            <Txt>Blokede: {data.account.reservedCredits}</Txt>
          </Card>
          <Card>
            <Txt large translateText>
              Katılım Hakkı Satın Al
            </Txt>
            <Tabs
              value={String(quantity)}
              items={[1, 3, 5, 10].map((q) => ({ id: String(q), label: `${q} Hak` }))}
              onChange={(v) => setQuantity(Number(v) as typeof quantity)}
            />
            <StorePurchase
              product={`participation_${quantity}`}
              organizationProfilePublicId={profileId}
              onCompleted={refresh}
            />
          </Card>
          <Txt large translateText>
            Hak Hareketleri
          </Txt>
          {data.movements.map((movement) => (
            <Card key={movement.publicId}>
              <Txt>
                {
                  {
                    PURCHASE: 'Satın Alındı',
                    RESERVE: 'İhaleye Ayrıldı',
                    RELEASE: 'Serbest Bırakıldı',
                    CONSUME: 'Kullanıldı',
                  }[movement.type]
                }{' '}
                · {movement.quantity} Hak
              </Txt>
              <Txt muted>{dateTime(movement.createdAt)}</Txt>
            </Card>
          ))}
        </>
      )}
    </Query>
  );
}
export function AdsPage({ profileId, id }: { profileId: string; id?: string }) {
  const { navigate } = useApp(),
    { locale } = useLocale(),
    { busy, run } = useAction();
  return (
    <Query
      identity={`ads/${profileId}/${id}`}
      load={() =>
        id && !['olustur', 'create', 'erstellen'].includes(id)
          ? fetchAd(id).then((item) => [item])
          : fetchMyAds().then((items) =>
              items.filter((item) => item.organizationProfilePublicId === profileId),
            )
      }
    >
      {(items) => (
        <>
          <Card>
            <Txt large translateText>
              Reklamlar
            </Txt>
            <Txt translateText>Reklam vermek için bizimle iletişime geçin.</Txt>
            <Button title="Reklam başvurusu" onPress={() => navigate({ name: 'supportTickets' })} />
          </Card>
          <Query
            embedded
            identity={`ad-report/${profileId}`}
            load={() =>
              api(`/api/v1/manual-ads/report/${profileId}`, {}, advertiserReportSchema.parse)
            }
          >
            {(report) => (
              <Card>
                <Txt large translateText>
                  Reklam performansı
                </Txt>
                <Txt>
                  Gösterim: {report.ads.reduce((total, ad) => total + ad.impressions, 0)} · Tıklama:{' '}
                  {report.ads.reduce((total, ad) => total + ad.clicks, 0)}
                </Txt>
                {report.ads.map((ad) => (
                  <View key={ad.publicId}>
                    <Txt>{ad.title}</Txt>
                    <Txt muted>
                      {statusLabel(ad.status)} · {ad.impressions} / {ad.clicks}
                    </Txt>
                  </View>
                ))}
                <Button
                  secondary
                  title="CSV indir"
                  disabled={busy}
                  onPress={() =>
                    void run(async () => {
                      const { shareAdReport } = await import('./ad-report-export');
                      await shareAdReport(report, locale);
                    })
                  }
                />
              </Card>
            )}
          </Query>
          {items.map((item) => (
            <Card key={item.publicId}>
              <Txt large>{item.title}</Txt>
              <Txt>{item.body}</Txt>
              <Txt muted>
                {statusLabel(item.status)} · {dateTime(item.startsAt)} – {dateTime(item.endsAt)}
              </Txt>
              <Txt>{money(item.priceKurus)}</Txt>
            </Card>
          ))}
        </>
      )}
    </Query>
  );
}

function OperatorStats() {
  const { user, navigate } = useApp(),
    t = useFeatureCopy('operatorHome'),
    org = user.managedOrganization!;
  return (
    <Query
      embedded
      identity={`operator-stats/${org.publicId}`}
      load={async () => {
        const [campaigns, ads, announcements, auctions, rights] = await Promise.all([
          api(
            `/api/v1/campaigns/manage?organizationPublicId=${org.publicId}&profile=${org.profilePublicId}`,
            {},
            promoCampaignsResponseSchema.parse,
          ).catch(() => null),
          api('/api/v1/ads/mine', {}, adCampaignsResponseSchema.parse)
            .then((result) => result.totals?.find((x) => x.profile === org.profilePublicId))
            .catch(() => null),
          import('./reference-api/organizations')
            .then((api) => api.fetchManagedAnnouncements(org.publicId))
            .catch(() => null),
          import('./reference-api/auctions')
            .then((api) => api.fetchAuctions({ limit: 20 }))
            .catch(() => null),
          api(
            `/api/v1/organizations/${org.profilePublicId}/participation-rights`,
            {},
            participationAccountResponseSchema.parse,
          ).catch(() => null),
        ]);
        return [
          {
            section: 'campaigns',
            title: t.campaigns,
            count: campaigns?.activeCount,
          },
          {
            section: 'ads',
            title: t.ads + ' · Planlanan ' + (ads?.scheduled ?? '—'),
            count: ads?.active,
          },
          {
            section: 'announcements',
            title: t.announcements,
            count: announcements?.filter((item) => item.status === 'published').length,
          },
          { section: 'auctions', title: t.auctions, count: auctions?.openCount },
          { section: 'wallet', title: t.wallet, count: rights?.account.availableCredits },
        ];
      }}
    >
      {(items, refresh) => (
        <View style={{ gap: 8 }}>
          {items.map((item) => (
            <Card key={item.section}>
              {item.count == null ? (
                <Button secondary title="Şu anda alınamadı · Yenile" onPress={refresh} />
              ) : (
                <Txt large>{item.count}</Txt>
              )}
              <Button
                secondary
                title={item.title}
                onPress={() => navigate({ name: 'operator', section: item.section })}
              />
            </Card>
          ))}
        </View>
      )}
    </Query>
  );
}
