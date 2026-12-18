import { premiumEntitlementSummarySchema } from '@sosyospark/contracts';
import { PlanPreferences } from './src/plan-preferences';
import { fetchPremiumStatus } from './src/reference-api/premium';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  View,
} from 'react-native';
import {
  SafeAreaProvider,
  SafeAreaView,
  initialWindowMetrics,
} from 'react-native-safe-area-context';
import { PlayUpdateGate } from './src/play-update-gate';
import { SafeFrame } from './src/safe-frame';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import {
  sessionResponseSchema,
  feedResponseSchema,
  eventsResponseSchema,
  eventResponseSchema,
  groupsResponseSchema,
  groupResponseSchema,
  friendsResponseSchema,
  friendRequestsResponseSchema,
  dmConversationsResponseSchema,
  dmConversationResponseSchema,
  dmMessagesResponseSchema,
  notificationsResponseSchema,
  getPublicUserProfileResponseSchema,
  getPostResponseSchema,
  postCommentsResponseSchema,
  postEligibilityResponseSchema,
  notificationPreferencesResponseSchema,
  groupChannelsResponseSchema,
  groupChatMessagesResponseSchema,
  cityDiscoverResponseSchema,
  mentionSearchResponseSchema,
  uploadPostMediaResponseSchema,
  POST_MEDIA_MAX_ITEMS,
  organizationProfileResponseSchema,
  promoCampaignResponseSchema,
  promoParticipationResponseSchema,
  type PublicOrganizationProfile,
  type PromoCampaign,
  type SessionUser,
  type Post,
  type Event as SparkEvent,
  type Group,
  type PublicUserProfile,
  type NotificationPreferences,
  type PostEligibilityResponse,
} from '@sosyospark/contracts';
import { api, clearSession, getSession, onSessionExpired, API_ORIGIN } from './src/runtime';
import { ApiError, errorMessage } from './src/api-client';
import { registerPush, unregisterPush } from './src/notifications';
import { publishLiveEvent } from './src/live-updates';

import { pushRoute } from './src/push-route';
import { AuthEntry } from './src/auth-entry';
import { DataResource } from './src/data';
import {
  OrganizationsPage,
  CampaignsPage,
  CampaignCodesPage,
  SavedPage,
  PassportPage,
  BadgesPage,
  NewsPage,
  NewsArticle,
} from './src/library';
import { NativeRealtime } from './src/realtime';
import { GroupsPage } from './src/group-pages';
import { NativeShareSheet } from './src/share-sheet';
import { PublicPassportPage } from './src/public-pages';
import { LiveMapPage, MapSettingsPage, MapPinPage } from './src/live-map';
import { NativeShell } from './src/shell';
import { IconClose } from './src/icons';
import { endNativeSession } from './src/session-actions';
import { StoryStrip } from './src/stories';
import { CampaignPoster } from './src/campaign-poster';
import { Avatar, MediaSessionProvider } from './src/remote-media';
import { NativeProfile } from './src/profile';
import { NativeExplore, NativeGroupCard, NativeBusinessCard } from './src/explore';
import { ShowcaseItemPage, ShowcaseConversationPage } from './src/showcase';
import { PharmaciesPage } from './src/pharmacies';
import { chooseMedia, uploadMedia, NativeVideo } from './src/media';
import { useFonts } from 'expo-font';
import { LocaleProvider, useLocale, useFeatureCopy } from './src/locale';
import { LocationOnboarding, InterestOnboarding } from './src/onboarding';
import { SelectField } from './src/forms';
import {
  ProfileSettings,
  SecuritySettings,
  AppearanceSettings,
  LocationSettings,
} from './src/account';
import {
  Button,
  Card,
  Field,
  ThemeProvider,
  Txt,
  styles,
  useAction,
  useTheme,
  useThemeControl,
} from './src/ui';

import type { Route } from './src/routes';
export type { Route } from './src/routes';
import { AppContext, useApp, type AppContextValue as Context } from './src/app-context';

import {
  NativePostCard as PostCard,
  NativeFeed as Feed,
  NativePostPage as PostDetail,
  NativePostComposer,
} from './src/post-pages';
import { NativeFriendsPage as Friends } from './src/community-pages';
import {
  NativeMessagesPage as Messages,
  NativeConversationPage as Conversation,
  NativeGroupChatPage as GroupChat,
} from './src/message-pages';
import { NativeNotificationsPage as NotificationList } from './src/notification-pages';
import { NativeOrganizationPage } from './src/organization-pages';
import { NativeGroupPage } from './src/group-pages';
import { NativeEventPage as EventDetail, EventsPage } from './src/event-pages';
import { NativeCalendarPage } from './src/calendar-page';
import { ExtraScreen, MemberMenu as Menu } from './src/extra-screens';
import { OperatorFrame } from './src/operator-pages';
import { routeFromWebUrl } from './src/web-navigation';
import { dateTime } from './src/format';
import { StorePurchaseRecovery } from './src/store-purchase';

const encoded = encodeURIComponent;
const date = dateTime;

function Resource<T>(props: {
  path: string;
  parse: (value: unknown) => T;
  children: (data: T, refresh: () => void) => React.ReactNode;
  interval?: number;
}) {
  const { revision } = useApp();
  return <DataResource {...props} revision={revision} />;
}

function ProfileAction(props: React.ComponentProps<typeof Button>) {
  return (
    <View style={{ width: '48%', flexGrow: 1 }}>
      <Button {...props} />
    </View>
  );
}
function ProfileActions({ profile, refresh }: { profile: PublicUserProfile; refresh: () => void }) {
  const { navigate } = useApp();

  const { busy, run } = useAction();
  const act = (path: string, method = 'POST') =>
    void run(async () => {
      await api(path, { method });
      refresh();
    });
  if (profile.viewer.blocksViewer) return null;
  return (
    <View style={{ width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {profile.friendshipStatus === 'none' ? (
        <ProfileAction
          title="Arkadaşlık isteği gönder"
          disabled={busy}
          onPress={() => act(`/api/v1/users/${encoded(profile.username)}/friend-request`)}
        />
      ) : null}
      {profile.friendshipStatus === 'outgoing_request' ? (
        <ProfileAction
          secondary
          title="İsteği iptal et"
          disabled={busy || !profile.outgoingRequestPublicId}
          onPress={() =>
            act(`/api/v1/friend-requests/${profile.outgoingRequestPublicId}`, 'DELETE')
          }
        />
      ) : null}
      {profile.friendshipStatus === 'incoming_request' ? (
        <View style={styles.row}>
          <ProfileAction
            title="İsteği kabul et"
            disabled={busy || !profile.incomingRequestPublicId}
            onPress={() => act(`/api/v1/friend-requests/${profile.incomingRequestPublicId}/accept`)}
          />
          <ProfileAction
            secondary
            title="Reddet"
            disabled={busy || !profile.incomingRequestPublicId}
            onPress={() => act(`/api/v1/friend-requests/${profile.incomingRequestPublicId}/reject`)}
          />
        </View>
      ) : null}
      {profile.friendshipStatus === 'friends' ? (
        <>
          <ProfileAction
            secondary
            title="Mesaj gönder"
            disabled={busy}
            onPress={() =>
              void run(async () => {
                const result = await api(
                  '/api/v1/conversations',
                  { method: 'POST', body: { username: profile.username } },
                  dmConversationResponseSchema.parse,
                );
                navigate({ name: 'conversation', id: result.conversation.publicId });
              })
            }
          />
          <ProfileAction
            secondary
            title="Arkadaşlıktan çıkar"
            disabled={busy}
            onPress={() =>
              Alert.alert('Arkadaşlıktan çıkar', 'Bu kullanıcı arkadaş listenden çıkarılsın mı?', [
                { text: 'Vazgeç', style: 'cancel' },
                {
                  text: 'Çıkar',
                  style: 'destructive',
                  onPress: () => act(`/api/v1/friends/${encoded(profile.username)}`, 'DELETE'),
                },
              ])
            }
          />
        </>
      ) : null}
      {!profile.viewer.blockedByViewer ? (
        <ProfileAction
          secondary
          title={profile.viewer.mutedByViewer ? 'Sessizden çıkar' : 'Sessize al'}
          disabled={busy}
          onPress={() =>
            act(
              `/api/v1/users/${encoded(profile.username)}/mute`,
              profile.viewer.mutedByViewer ? 'DELETE' : 'POST',
            )
          }
        />
      ) : null}
      <ProfileAction
        secondary
        title={profile.viewer.blockedByViewer ? 'Engeli kaldır' : 'Kullanıcıyı engelle'}
        disabled={busy}
        onPress={() =>
          Alert.alert('Kullanıcı engeli', 'Bu işlemi onaylıyor musun?', [
            { text: 'Vazgeç', style: 'cancel' },
            {
              text: 'Onayla',
              onPress: () =>
                act(
                  `/api/v1/users/${encoded(profile.username)}/block`,
                  profile.viewer.blockedByViewer ? 'DELETE' : 'POST',
                ),
            },
          ])
        }
      />
    </View>
  );
}

function GroupCard({ group }: { group: Group }) {
  const { navigate } = useApp();
  return <NativeGroupCard group={group} navigate={navigate} showJoin={false} />;
}
const preferenceNames: Record<keyof NotificationPreferences, string> = {
  friendRequestReceived: 'Arkadaşlık istekleri',
  friendRequestAccepted: 'Kabul edilen istekler',
  postLiked: 'Beğeniler',
  postCommented: 'Yorumlar',
  postMentioned: 'Paylaşımlarda bahsedilme',
  commentMentioned: 'Yorumlarda bahsedilme',
  groupMembership: 'Grup üyeliği',
  eventUpdate: 'Etkinlikler',
  organizationApproval: 'Kuruluş başvuruları',
  organizationUpdates: 'Kuruluş duyuruları',
  adApproval: 'Reklam başvuruları',
  auctionResult: 'İhale sonuçları',
  eftUpdate: 'Ödeme bildirimleri',
  premiumUpdate: 'Premium güncellemeleri',
  moderationUpdate: 'Moderasyon bildirimleri',
};
function Settings() {
  const { user } = useApp();
  const { busy, run } = useAction();
  const labels = useFeatureCopy('settings').labels;
  return (
    <Resource
      path="/api/v1/notifications/preferences"
      parse={notificationPreferencesResponseSchema.parse}
    >
      {({ preferences }, refresh) => (
        <Card>
          <Txt large translateText>
            Bildirim tercihleri
          </Txt>
          {Object.entries(labels).map(([key, label]) => (
            <View style={styles.row} key={key}>
              <Switch
                accessibilityLabel={label}
                value={preferences[key as keyof NotificationPreferences]}
                disabled={busy}
                onValueChange={(value) =>
                  void run(async () => {
                    await api('/api/v1/notifications/preferences', {
                      method: 'PATCH',
                      body: { [key]: value },
                    });
                    refresh();
                  })
                }
              />
              <Txt>{label}</Txt>
            </View>
          ))}
          {user.accountKind === 'member' ? <PlanPreferences /> : null}
          <Button
            title="Telefon bildirimlerini etkinleştir"
            disabled={busy}
            onPress={() =>
              void run(async () => {
                const enabled = await registerPush(true);
                Alert.alert(
                  'Bildirimler',
                  enabled
                    ? 'Telefon bildirimleri etkin.'
                    : 'Bildirimler etkinleştirilemedi. Telefon ayarlarını kontrol edebilirsin.',
                );
              })
            }
          />
          <Button
            secondary
            title="Telefonun bildirim ayarlarını aç"
            onPress={() => {
              void Linking.openSettings();
            }}
          />
        </Card>
      )}
    </Resource>
  );
}

function CampaignCard({ campaign }: { campaign: PromoCampaign }) {
  const { navigate } = useApp();
  const c = useTheme();
  return (
    <Card>
      {campaign.imageUrl ? <CampaignPoster uri={campaign.imageUrl} title={campaign.title} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Avatar uri={campaign.organizationLogoUrl} name={campaign.organizationName} />
        <View style={{ flex: 1 }}>
          <Txt bold>{campaign.organizationName}</Txt>
          <Txt muted>
            {[campaign.district?.name, campaign.province.name].filter(Boolean).join(' · ')}
          </Txt>
        </View>
      </View>
      <Txt large bold>
        {campaign.title}
      </Txt>
      <View
        style={{
          padding: 14,
          borderRadius: 12,
          backgroundColor: c.bg,
          borderLeftWidth: 4,
          borderLeftColor: c.accent,
        }}
      >
        <Txt bold>{campaign.benefitText}</Txt>
      </View>
      <Txt muted>
        {date(campaign.startsAt)} – {date(campaign.endsAt)}
      </Txt>
      <Button
        secondary
        title="İşletmeye git"
        onPress={() => navigate({ name: 'organization', slug: campaign.organizationSlug })}
      />
    </Card>
  );
}

function PeopleSearch() {
  const { navigate } = useApp();
  const [term, setTerm] = useState(''),
    [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(term.trim()), 250);
    return () => clearTimeout(timer);
  }, [term]);
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.page}>
        <Field
          label="Kişi ara"
          value={term}
          onChangeText={setTerm}
          autoFocus
          autoCapitalize="none"
        />
      </View>
      {query.length >= 2 ? (
        <Resource
          path={`/api/v1/posts/mentions/search?q=${encoded(query)}&limit=8`}
          parse={mentionSearchResponseSchema.parse}
        >
          {({ users }) =>
            users.length ? (
              users.map((user) => (
                <Card key={user.userId}>
                  <Avatar uri={user.avatarUrl} name={user.displayName} />
                  <Txt>{user.displayName}</Txt>
                  <Txt muted>@{user.username}</Txt>
                  <Button
                    secondary
                    title="Profili gör"
                    onPress={() => navigate({ name: 'profile', username: user.username })}
                  />
                </Card>
              ))
            ) : (
              <Txt muted translateText>
                Kişi bulunamadı.
              </Txt>
            )
          }
        </Resource>
      ) : null}
    </View>
  );
}

function CampaignDetail({ id }: { id: string }) {
  const { busy, run } = useAction();
  const [code, setCode] = useState<string | null>(null);
  return (
    <Resource path={`/api/v1/campaigns/${encoded(id)}`} parse={promoCampaignResponseSchema.parse}>
      {({ campaign }, refresh) => (
        <>
          <CampaignCard campaign={campaign} />
          <Card>
            {code ? (
              <>
                <Txt large translateText>
                  Kampanya kodun
                </Txt>
                <Txt>{code}</Txt>
              </>
            ) : campaign.status !== 'active' ? (
              <Txt muted translateText>
                {campaign.status === 'expired'
                  ? 'Kampanya sona erdi.'
                  : 'Kampanya şu anda katılıma kapalı.'}
              </Txt>
            ) : (
              <Button
                disabled={busy}
                title={campaign.viewerJoined ? 'Kodumu göster' : 'Kampanyaya katıl'}
                onPress={() =>
                  void run(async () => {
                    const result = await api(
                      `/api/v1/campaigns/${encoded(id)}/join`,
                      { method: 'POST' },
                      promoParticipationResponseSchema.parse,
                    );
                    setCode(result.participation.code);
                    refresh();
                  })
                }
              />
            )}
            {campaign.status === 'active' ? (
              <Txt muted translateText>
                Kampanyadan yararlanmak için kodunu işletmede göster.
              </Txt>
            ) : null}
          </Card>
          {campaign.description ? (
            <Card>
              <Txt bold translateText>
                Kampanya hakkında
              </Txt>
              <Txt>{campaign.description}</Txt>
            </Card>
          ) : null}
          <Card>
            <Txt bold translateText>
              Kullanım koşulları
            </Txt>
            <Txt>{campaign.termsText}</Txt>
          </Card>
        </>
      )}
    </Resource>
  );
}

function Screen({ route }: { route: Route }) {
  const { user: viewer, updateUser, navigate, revision } = useApp();
  switch (route.name) {
    case 'map':
      return <LiveMapPage />;
    case 'mapSettings':
      return <MapSettingsPage />;
    case 'mapPin':
      return <MapPinPage profile={route.profile} />;
    case 'organizations':
      return <OrganizationsPage onOpen={navigate} />;
    case 'businesses':
      return <OrganizationsPage onOpen={navigate} businesses />;
    case 'campaigns':
      return <CampaignsPage onOpen={navigate} />;
    case 'campaignCodes':
      return <CampaignCodesPage onOpen={navigate} />;
    case 'saved':
      return <SavedPage onOpen={navigate} />;
    case 'calendar':
      return <NativeCalendarPage />;
    case 'passport':
      return <PassportPage username={route.username} />;
    case 'badges':
      return <BadgesPage />;
    case 'news':
      return <NewsPage onOpen={navigate} />;
    case 'newsArticle':
      return <NewsArticle slug={route.slug} />;
    case 'pharmacies':
      return <PharmaciesPage user={viewer} />;
    case 'editProfile':
      return <ProfileSettings user={viewer} onSaved={updateUser} />;
    case 'security':
      return <SecuritySettings />;
    case 'appearance':
      return <AppearanceSettings user={viewer} onSaved={updateUser} />;
    case 'locationSettings':
      return <LocationSettings user={viewer} />;
    case 'explore':
      return <NativeExplore navigate={navigate} />;
    case 'search':
      return <PeopleSearch />;
    case 'organization':
      return (
        <NativeOrganizationPage
          slug={route.slug}
          renderPost={(post, refresh) => <PostCard post={post} refresh={refresh} />}
        />
      );
    case 'campaign':
      return <CampaignDetail id={route.id} />;
    case 'feed':
      return <Feed />;
    case 'events':
      return <EventsPage />;
    case 'event':
      return <EventDetail slug={route.slug} />;
    case 'friends':
      return (
        <Friends
          key={route.requestId ?? route.requesterName ?? String(route.incoming)}
          incoming={route.incoming}
          requestId={route.requestId}
          requesterName={route.requesterName}
        />
      );
    case 'messages':
      return <Messages />;
    case 'conversation':
      return <Conversation id={route.id} draft={route.draft} />;
    case 'notifications':
      return <NotificationList />;
    case 'post':
      return <PostDetail id={route.id} />;
    case 'compose':
      return <NativePostComposer />;
    case 'ownProfile':
    case 'profile':
      return (
        <NativeProfile
          username={'username' in route ? route.username : viewer.profile.username}
          viewer={viewer}
          revision={revision}
          onSaved={updateUser}
          navigate={navigate}
          renderActions={(profile, refresh) => (
            <ProfileActions profile={profile} refresh={refresh} />
          )}
          renderPost={(post, refresh) => <PostCard post={post} refresh={refresh} />}
        />
      );
    case 'interests':
      return (
        <InterestOnboarding
          onComplete={(user) => {
            updateUser(user);
            navigate({ name: 'profile', username: user.profile.username });
          }}
        />
      );
    case 'showcaseItem':
      return <ShowcaseItemPage id={route.id} navigate={navigate} />;
    case 'showcaseConversation':
      return <ShowcaseConversationPage id={route.id} />;
    case 'groups':
      return <GroupsPage />;
    case 'group':
      return (
        <NativeGroupPage
          slug={route.slug}
          renderPost={(post, refresh) => (
            <PostCard post={post} refresh={refresh} allowRepost={false} />
          )}
        />
      );
    case 'groupChat':
      return <GroupChat group={route.group} channel={route.channel} />;
    case 'settings':
      return <Settings />;
    case 'support':
      return (
        <ExtraScreen
          route={{ name: 'supportTickets' }}
          notifications={<NotificationList />}
          notificationSettings={<Settings />}
        />
      );
    case 'menu':
      return <Menu />;
    default:
      return (
        <ExtraScreen
          route={route}
          notifications={<NotificationList />}
          notificationSettings={<Settings />}
        />
      );
  }
}

function AppShell() {
  useLocale();
  const appearance = useThemeControl();
  const [user, setUser] = useState<SessionUser | null>(null),
    [booting, setBooting] = useState(true),
    [bootError, setBootError] = useState<unknown>(null);
  const [returnPath, remember] = useState('');
  const [routes, setRoutes] = useState<Route[]>([{ name: 'feed' }]),
    [revision, setRevision] = useState(0);
  const [draftAtRisk, markDraft] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false),
    [composeBusy, setComposeBusy] = useState(false);
  const theme = useTheme();
  const protectDraft = (leave: () => void) => {
    if (composeBusy) return;
    if (!draftAtRisk) {
      leave();
      return;
    }
    Alert.alert('Taslağı kapat', 'Metnin silinecek. Yazmaya devam etmek ister misin?', [
      { text: 'Yazmaya devam et', style: 'cancel' },
      { text: 'Sil ve çık', style: 'destructive', onPress: leave },
    ]);
  };
  const closeComposer = () => protectDraft(() => setComposeOpen(false));
  const memberId = user?.accountKind === 'member' ? user.id : undefined;
  const currentBenefits = user?.premium;
  useEffect(() => {
    if (!memberId || !currentBenefits) return;
    let active = true;
    let pending = false;
    const refreshBenefits = async () => {
      if (pending || AppState.currentState !== 'active') return;
      pending = true;
      try {
        const status = await fetchPremiumStatus();
        const premium = premiumEntitlementSummarySchema.parse(status);
        if (active && JSON.stringify(currentBenefits) !== JSON.stringify(premium))
          setUser((old) =>
            old?.id === memberId && old.premium === currentBenefits ? { ...old, premium } : old,
          );
      } catch {
        // Keep the last confirmed entitlements while offline.
      } finally {
        pending = false;
      }
    };
    const timer = setInterval(() => void refreshBenefits(), 60000);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshBenefits();
    });
    return () => {
      active = false;
      clearInterval(timer);
      listener.remove();
    };
  }, [memberId, currentBenefits]);
  const initialLink = useRef<string | null>(null);
  const navigate = useCallback((route: Route) => {
    if (route.name === 'compose') {
      setComposeOpen(true);
      return;
    }
    setComposeOpen(false);
    if (route.name === 'feed') setRoutes([{ name: 'feed' }]);
    else setRoutes((old) => [...old, route]);
  }, []);
  const boot = useCallback(async () => {
    setBooting(true);
    setBootError(null);
    try {
      if (await getSession()) {
        const result = await api<{ authenticated: boolean }>('/api/v1/auth/session');
        if (!result.authenticated) {
          await clearSession();
          setUser(null);
        } else setUser(sessionResponseSchema.parse(result).user);
      }
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) setBootError(error);
    } finally {
      setBooting(false);
    }
  }, []);
  useEffect(() => {
    onSessionExpired(() => {
      setUser(null);
      setComposeOpen(false);
      setRoutes([{ name: 'feed' }]);
    });
    void boot();
  }, [boot]);
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (routes.length <= 1) return false;
      setRoutes((old) => old.slice(0, -1));
      return true;
    });
    return () => back.remove();
  }, [routes.length]);
  useEffect(() => {
    if (!user) return;
    void registerPush(false).catch(() => {});
    const token = Notifications.addPushTokenListener(() => {
      void registerPush(false).catch(() => {});
    });
    const received = Notifications.addNotificationReceivedListener(() =>
      publishLiveEvent({ type: 'notification.created' }),
    );
    const handle = (response: Notifications.NotificationResponse) => {
      navigate(pushRoute(response.notification.request.content.data));
      void Notifications.clearLastNotificationResponseAsync();
    };
    const tapped = Notifications.addNotificationResponseReceivedListener(handle);
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) handle(response);
    });
    const active = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void registerPush(false).catch(() => {});
      }
    });
    return () => {
      token.remove();
      received.remove();
      tapped.remove();
      active.remove();
    };
  }, [user?.id, navigate]);
  useEffect(() => {
    if (booting) return;
    let live = true;
    const open = (url: string) => {
      const next = routeFromWebUrl(url);
      if (
        !user &&
        (next?.name === 'event' || next?.name === 'group') &&
        /^[a-z0-9][a-z0-9-]{0,159}$/.test(next.slug)
      ) {
        remember((next.name === 'event' ? '/etkinlikler/' : '/gruplar/') + next.slug);
        return;
      }
      if (next && (user || next.name === 'passportShare')) navigate(next);
    };
    const listener = Linking.addEventListener('url', (event) => open(event.url));
    void Linking.getInitialURL().then((url) => {
      if (!live || !url || initialLink.current === url) return;
      const next = routeFromWebUrl(url);
      if (
        next &&
        (user || next.name === 'passportShare' || next.name === 'event' || next.name === 'group')
      ) {
        initialLink.current = url;
        open(url);
      }
    });
    return () => {
      live = false;
      listener.remove();
    };
  }, [booting, user?.id, navigate]);
  const logout = async () => {
    await endNativeSession({
      unregisterDevice: unregisterPush,
      revokeSession: () => api('/api/v1/auth/logout', { method: 'POST' }),
      clearLocalSession: clearSession,
    });
    setUser(null);
    remember('');
    setComposeOpen(false);
    setRoutes([{ name: 'feed' }]);
  };
  const route = routes[routes.length - 1]!;
  return (
    <SafeFrame style={{ backgroundColor: theme.bg }}>
      <MediaSessionProvider key={user?.id ?? 'anonymous'}>
        <StatusBar style={appearance.dark ? 'light' : 'dark'} />
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          {booting ? (
            <View style={{ flex: 1, justifyContent: 'center' }}>
              <ActivityIndicator accessibilityLabel="Hesabın yükleniyor" color={theme.accent} />
            </View>
          ) : bootError ? (
            <View style={styles.page}>
              <Txt>{errorMessage(bootError)}</Txt>
              <Button
                title="Yeniden dene"
                onPress={() => {
                  void boot();
                }}
              />
            </View>
          ) : !user && route.name === 'passportShare' ? (
            <View style={{ flex: 1 }}>
              <Button secondary title="Kapat" onPress={() => setRoutes([{ name: 'feed' }])} />
              <PublicPassportPage id={route.id} />
            </View>
          ) : !user ? (
            <AuthEntry
              returnPath={returnPath}
              onLogin={(account, invite) => {
                setUser(account);
                remember('');
                if (invite && account.accountKind === 'member') {
                  const route = routeFromWebUrl(invite);
                  if (route?.name === 'event' || route?.name === 'group')
                    setRoutes([{ name: 'feed' }, route]);
                }
              }}
            />
          ) : user.accountKind === 'member' && !user.hasLocation ? (
            <LocationOnboarding onComplete={setUser} />
          ) : user.accountKind === 'member' &&
            user.interestSurveyRequired &&
            !user.interestSurveyCompleted ? (
            <InterestOnboarding onComplete={setUser} />
          ) : (
            <AppContext.Provider
              value={{ user, navigate, logout, revision, updateUser: setUser, setComposeBusy }}
            >
              <StorePurchaseRecovery />
              <NativeRealtime />
              {user.accountKind !== 'member' ? (
                <OperatorFrame
                  canGoBack={routes.length > 1}
                  onBack={() => setRoutes((old) => old.slice(0, -1))}
                >
                  <Screen
                    key={JSON.stringify(route)}
                    route={
                      route.name === 'feed' || route.name === 'menu'
                        ? { name: 'operator', section: 'home' }
                        : route
                    }
                  />
                </OperatorFrame>
              ) : (
                <NativeShell
                  user={user}
                  active={route.name}
                  canGoBack={routes.length > 1}
                  onBack={() => setRoutes((old) => old.slice(0, -1))}
                  onNavigate={(name) => {
                    if (name === 'profile')
                      setRoutes([{ name: 'profile', username: user.profile.username }]);
                    else if (name === 'compose') navigate({ name: 'compose' });
                    else setRoutes([{ name }]);
                  }}
                >
                  <Screen key={JSON.stringify(route)} route={route} />
                </NativeShell>
              )}
              <Modal
                visible={composeOpen}
                statusBarTranslucent
                navigationBarTranslucent
                transparent
                animationType="slide"
                onRequestClose={closeComposer}
              >
                <SafeAreaProvider initialMetrics={initialWindowMetrics}>
                  <SafeFrame style={{ backgroundColor: 'rgba(0,0,0,.5)' }}>
                    <KeyboardAvoidingView
                      style={{ flex: 1 }}
                      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    >
                      <View
                        style={{
                          flex: 1,
                          backgroundColor: 'transparent',
                          justifyContent: 'flex-end',
                        }}
                      >
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Paylaşım penceresini kapat"
                          disabled={composeBusy}
                          onPress={closeComposer}
                          style={{ flex: 1 }}
                        />
                        {composeOpen ? (
                          <NativeShareSheet
                            busy={composeBusy}
                            onClose={closeComposer}
                            markDraft={markDraft}
                            protectDraft={protectDraft}
                            onSaved={() => {
                              setComposeOpen(false);
                              setRevision((value) => value + 1);
                            }}
                          />
                        ) : null}
                      </View>
                    </KeyboardAvoidingView>
                  </SafeFrame>
                </SafeAreaProvider>
              </Modal>
            </AppContext.Provider>
          )}
        </KeyboardAvoidingView>
      </MediaSessionProvider>
    </SafeFrame>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans: require('./assets/PlusJakartaSans-Variable.ttf'),
  });
  if (!fontsLoaded && !fontError)
    return (
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <SafeAreaView style={{ flex: 1, justifyContent: 'center' }}>
          <ActivityIndicator accessibilityLabel="Yükleniyor" color="#50B5FF" />
        </SafeAreaView>
      </SafeAreaProvider>
    );
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <LocaleProvider>
        <ThemeProvider>
          <PlayUpdateGate>
            <AppShell />
          </PlayUpdateGate>
        </ThemeProvider>
      </LocaleProvider>
    </SafeAreaProvider>
  );
}
