import React from 'react';
import { ScrollView } from 'react-native';
import type { Route } from './routes';
import {
  MyEventsPage,
  EventEditorPage,
  EventManagePage,
  EventCheckInPage,
  TicketsPage,
  TicketPage,
} from './event-pages';
import { MyGroupsPage, GroupEditor, GroupManagePage } from './group-pages';
import {
  MyOrganizationsPage,
  OrganizationApplyPage,
  OrganizationManagePage,
  FollowingOrganizationsPage,
} from './organization-pages';
import { MyShowcasePage, ShowcaseStorePage, ShowcaseInboxPage } from './showcase-manager';
import { GroupInboxPage, SystemInboxPage, SystemMessagePage } from './message-pages';
import { MyReportsPage, MyAppealsPage, GovernancePage } from './safety-pages';
import { SupportTicketsPage, SupportTicketPage } from './support-pages';
import { NativePostCard, NativePostComposer } from './post-pages';
import { PremiumPage, RetiredWalletPage } from './premium-pages';
import { LanguagePage, AccountDeletionPage } from './settings-pages';
import { AuctionsPage, AuctionPage } from './auction-pages';
import { OperatorPage, ParticipationPage, AdsPage } from './operator-pages';
import { SurveyPage, NeighborhoodPage, WeeklyQuestionPage } from './community-pages';
import { LegalPage, CityPage, PublicPassportPage } from './public-pages';
import { StoryViewer } from './stories';
import { ProfileSettings } from './account';
import { Query } from './screen-kit';
import { fetchManage } from './reference-api/organizations';
import { CampaignManager, CampaignCodeRedeemer } from './campaign-manager';
import { api } from './runtime';
import { useApp } from './app-context';
import { Button, Card, Txt, styles, useAction } from './ui';

export function ExtraScreen({
  route,
  notifications,
  notificationSettings,
}: {
  route: Route;
  notifications: React.ReactNode;
  notificationSettings: React.ReactNode;
}) {
  const { user, updateUser, navigate } = useApp();
  switch (route.name) {
    case 'myEvents':
      return <MyEventsPage />;
    case 'eventCreate':
      return (
        <EventEditorPage venue={route.venue} question={route.question} repeat={route.repeat} />
      );
    case 'eventManage':
      return <EventManagePage slug={route.slug} />;
    case 'eventCheckIn':
      return <EventCheckInPage slug={route.slug} />;
    case 'tickets':
      return <TicketsPage />;
    case 'ticket':
      return <TicketPage id={route.id} />;
    case 'myGroups':
      return <MyGroupsPage />;
    case 'groupCreate':
      return (
        <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
          <GroupEditor />
        </ScrollView>
      );
    case 'groupManage':
      return (
        <GroupManagePage
          slug={route.slug}
          renderPost={(post, refresh) => <NativePostCard post={post} refresh={refresh} />}
        />
      );
    case 'myOrganizations':
      return <MyOrganizationsPage />;
    case 'organizationApply':
      return <OrganizationApplyPage />;
    case 'organizationManage':
      return <OrganizationSection id={route.id} section={route.section} extra={route.extra} />;
    case 'following':
      return <FollowingOrganizationsPage />;
    case 'myShowcase':
      return <MyShowcasePage />;
    case 'showcaseStore':
      return <ShowcaseStorePage username={route.username} />;
    case 'showcaseInbox':
      return <ShowcaseInboxPage />;
    case 'groupInbox':
      return <GroupInboxPage />;
    case 'systemInbox':
      return <SystemInboxPage />;
    case 'systemMessage':
      return <SystemMessagePage id={route.id} />;
    case 'myReports':
      return <MyReportsPage />;
    case 'myAppeals':
      return <MyAppealsPage />;
    case 'governance':
      return <GovernancePage />;
    case 'supportTickets':
      return <SupportTicketsPage />;
    case 'supportTicket':
      return <SupportTicketPage id={route.id} />;
    case 'premium':
      return <PremiumPage />;
    case 'premiumHistory':
      return <PremiumPage history />;
    case 'wallet':
    case 'walletTransactions':
      return <RetiredWalletPage />;
    case 'language':
      return <LanguagePage />;
    case 'privacySettings':
      return <ProfileSettings user={user} onSaved={updateUser} />;
    case 'accountDelete':
      return <AccountDeletionPage />;
    case 'auctions':
      return <AuctionsPage />;
    case 'myBids':
      return <AuctionsPage mine />;
    case 'auction':
      return <AuctionPage id={route.id} />;
    case 'survey':
      return <SurveyPage />;
    case 'neighborhood':
      return <NeighborhoodPage />;
    case 'districtQuestion':
      return <WeeklyQuestionPage id={route.id} />;
    case 'legal':
      return <LegalPage page={route.page} />;
    case 'city':
      return <CityPage province={route.province} district={route.district} />;
    case 'passportShare':
      return <PublicPassportPage id={route.id} />;
    case 'story':
      return <StoryViewer id={route.id} onClose={() => navigate({ name: 'feed' })} />;
    case 'operator':
      return (
        <OperatorPage
          section={route.section}
          extra={route.extra}
          notifications={notifications}
          notificationSettings={notificationSettings}
        />
      );
    case 'purchaseResult':
      return <PurchaseOutcome key={route.id} id={route.id} />;
    default:
      return (
        <Card>
          <Txt translateText>Sayfa bulunamadı.</Txt>
          <Button title="Ana sayfa" onPress={() => navigate({ name: 'feed' })} />
        </Card>
      );
  }
}
function OrganizationSection({
  id,
  section = 'general',
  extra = [],
}: {
  id: string;
  section?: string;
  extra?: string[];
}) {
  const canonical =
    (
      {
        yonet: 'general',
        manage: 'general',
        verwalten: 'general',
        belgeler: 'documents',
        documents: 'documents',
        dokumente: 'documents',
        subeler: 'profiles',
        branches: 'profiles',
        filialen: 'profiles',
        personel: 'staff',
        personal: 'staff',
        cuzdan: 'wallet',
        ihale: 'auctions',
        ihaleler: 'auctions',
        reklamlar: 'ads',
        anzeigen: 'ads',
        kampanyalar: 'campaigns',
        kampagnen: 'campaigns',
      } as Readonly<Record<string, string>>
    )[section] ?? section;
  if (!['wallet', 'auctions', 'ads', 'campaigns'].includes(canonical))
    return (
      <OrganizationManagePage
        id={id}
        initialSection={canonical}
        renderPost={(post, refresh) => <NativePostCard post={post} refresh={refresh} />}
        composer={(org, refresh) => (
          <NativePostComposer embedded organizationId={org.publicId} onSaved={refresh} />
        )}
      />
    );
  if (canonical === 'auctions') return <AuctionsPage />;
  return (
    <Query identity={`organization-section/${id}/${canonical}`} load={() => fetchManage(id)}>
      {(org) => {
        const profile = org.profiles.find(
          (p) => p.viewerRole === 'owner' || p.viewerRole === 'admin',
        );
        if (!profile)
          return (
            <Card>
              <Txt translateText>Bu bölüm için yönetim yetkisi gerekiyor.</Txt>
            </Card>
          );
        if (canonical === 'wallet') return <ParticipationPage profileId={profile.publicId} />;
        if (canonical === 'ads') return <AdsPage profileId={profile.publicId} id={extra[0]} />;
        if (extra.length) return <CampaignCodeRedeemer />;
        return (
          <CampaignManager
            organizationId={id}
            profileId={profile.publicId}
            provinceId={profile.province.id}
            districtId={profile.district.id}
          />
        );
      }}
    </Query>
  );
}

export function MemberMenu() {
  const { user, navigate, logout } = useApp(),
    { busy, run } = useAction();
  const sections: { title: string; links: { title: string; route: Route }[] }[] = [
    {
      title: 'Menü',
      links: [
        { title: 'Gruplar', route: { name: 'groups' } },
        { title: 'İşletmeler', route: { name: 'organizations' } },
        { title: 'Kampanyalar', route: { name: 'campaigns' } },
        { title: 'Nöbetçi eczaneler', route: { name: 'pharmacies' } },
        { title: 'Haberler', route: { name: 'news' } },
        { title: 'Vitrinim', route: { name: 'myShowcase' } },
      ],
    },
    {
      title: 'Profilim',
      links: [
        { title: 'Profilim', route: { name: 'ownProfile' } },
        { title: 'Profili düzenle', route: { name: 'editProfile' } },
        { title: 'Arkadaşlar', route: { name: 'friends' } },
        { title: 'Gruplarım', route: { name: 'myGroups' } },
        { title: 'Etkinliklerim', route: { name: 'myEvents' } },
        { title: 'Biletlerim', route: { name: 'tickets' } },
        { title: 'Takvimim', route: { name: 'calendar' } },
        { title: 'Kaydedilenler', route: { name: 'saved' } },
        { title: 'Takip ettiklerim', route: { name: 'following' } },
        { title: 'Sosyal pasaport', route: { name: 'passport' } },
        { title: 'Rozetler', route: { name: 'badges' } },
        { title: 'Premium', route: { name: 'premium' } },
        { title: 'Kampanya kodlarım', route: { name: 'campaignCodes' } },
        { title: 'Kuruluşlarım', route: { name: 'myOrganizations' } },
        { title: 'Yönetici başvuruları', route: { name: 'governance' } },
      ],
    },
    {
      title: 'Ayarlar',
      links: [
        { title: 'Güvenlik', route: { name: 'security' } },
        { title: 'Bildirimler', route: { name: 'settings' } },
        { title: 'Görünüm', route: { name: 'appearance' } },
        { title: 'Canlı Harita ve konum paylaşımı', route: { name: 'mapSettings' } },
        { title: 'Konum', route: { name: 'locationSettings' } },
        { title: 'Mahallem', route: { name: 'neighborhood' } },
        { title: 'Dil', route: { name: 'language' } },
        { title: 'İlgi alanları', route: { name: 'interests' } },
        { title: 'Anket', route: { name: 'survey' } },
        { title: 'Şikâyetlerim', route: { name: 'myReports' } },
        { title: 'İtirazlarım', route: { name: 'myAppeals' } },
        { title: 'Yardım ve destek', route: { name: 'supportTickets' } },
        { title: 'Hesabımı kapat', route: { name: 'accountDelete' } },
      ],
    },
  ];
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Txt large>{user.profile.displayName}</Txt>
      <Txt muted>@{user.profile.username}</Txt>
      {sections.map((section) => (
        <Card key={section.title}>
          <Txt large translateText>
            {section.title}
          </Txt>
          {section.links.map((link) => (
            <Button
              key={link.route.name}
              secondary
              title={link.title}
              onPress={() => navigate(link.route)}
            />
          ))}
        </Card>
      ))}
      <Card>
        {[
          'gizlilik',
          'cerez-politikasi',
          'hakkimizda',
          'teslimat-ve-iade',
          'mesafeli-satis-sozlesmesi',
        ].map((page, i) => (
          <Button
            secondary
            key={page}
            title={
              [
                'Gizlilik',
                'Çerez Politikası',
                'Hakkımızda',
                'Teslimat ve İade Şartları',
                'Mesafeli Satış Sözleşmesi',
              ][i]!
            }
            onPress={() => navigate({ name: 'legal', page })}
          />
        ))}
      </Card>
      <Button secondary disabled={busy} title="Çıkış yap" onPress={() => void run(logout)} />
    </ScrollView>
  );
}

function PurchaseOutcome({ id }: { id: string }) {
  const { navigate } = useApp();
  const [count, retry] = React.useState(0);
  const [status, set] = React.useState('');
  React.useEffect(() => {
    let live = true,
      tries = 0,
      timer: ReturnType<typeof setTimeout> | undefined;
    async function check() {
      try {
        const result = await api<{ status: string }>(`/api/v1/purchases/${encodeURIComponent(id)}`);
        if (!live) return;
        set(result.status);
        if (['pending', 'created'].includes(result.status) && ++tries < 5)
          timer = setTimeout(() => void check(), 5000);
      } catch {
        if (live) set('error');
      }
    }
    void check();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [count, id]);
  return (
    <Card>
      <Txt large>Satın Alma Sonucu</Txt>
      <Txt>
        {!status
          ? 'Kontrol ediliyor…'
          : status === 'error'
            ? 'Bağlantı kurulamadı. Ödemen reddedilmiş olmayabilir.'
            : status === 'succeeded'
              ? 'Satın alma tamamlandı.'
              : ['failed', 'expired', 'cancelled'].includes(status)
                ? 'Ödeme tamamlanamadı.'
                : 'Ödeme doğrulaması bekleniyor. Tekrar ödeme yapmayın.'}
      </Txt>
      <Button title="Durumu yenile" onPress={() => retry((n) => n + 1)} />
      <Button
        secondary
        title="Premium geçmişi"
        onPress={() => navigate({ name: 'premiumHistory' })}
      />
      <Button secondary title="Destek iste" onPress={() => navigate({ name: 'support' })} />
    </Card>
  );
}
