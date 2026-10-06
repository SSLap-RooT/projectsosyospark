'use client';

import type { SessionUser } from '@sosyospark/contracts';
import { AdDetailPage, AdsListPage, CreateAdPage } from '../ads/ads-pages';
import { AuctionDetailPage, AuctionsListPage, MyAuctionBidsPage } from '../auctions/auctions-pages';
import { CampaignRedemptionPage, OrganizationCampaignsPage } from '../campaigns/campaigns-pages';
import { MyEventsPage } from '../events/events-pages';
import { BusinessHostingOpportunitiesPage } from '../event-hosting/event-hosting-pages';
import { NotificationsPage } from '../feed/notifications-page';
import { OrganizationWalletPage } from '../finance/finance-pages';
import { SystemMessageDetailPage, SystemMessageListPage } from '../messages/system-messages-pages';
import { OrganizationManagePage } from '../organizations/organizations-pages';
import { getMessages, type Locale } from '../locale';
import { Note } from '../../components/ui';
import {
  BusinessAnnouncementsPage,
  BusinessFacilitiesPage,
  BusinessGalleryPage,
  BusinessMenuPage,
  BusinessPostsPage,
  BusinessProfilePage,
} from './business-pages';
import { OperatorHome } from './operator-home';
import { OperatorApplicationPage } from './operator-application';
import { OperatorSettingsPage } from './operator-settings';
import {
  isAdsCreateExtra,
  isAuctionBidsExtra,
  isCampaignRedeemExtra,
  isUuidExtra,
  operatorPanelRoot,
  requiresActiveOrganization,
  type OperatorKind,
  type OperatorSection,
} from './operator-routes';

const lockedCopy = {
  tr: 'Bu bölüm kuruluş onaylandıktan sonra açılır.',
  en: 'This section opens after the organization is approved.',
  de: 'Dieser Bereich öffnet sich nach der Freigabe der Organisation.',
};

export function OperatorSectionView({
  locale,
  kind,
  section,
  extra,
  user,
}: {
  locale: Locale;
  kind: OperatorKind;
  section: OperatorSection;
  extra: string[];
  user: SessionUser;
}) {
  const org = user.managedOrganization;
  const messages = getMessages(locale);
  const homeHref = operatorPanelRoot(locale, kind);

  if (section === 'home') {
    if (
      org &&
      ['draft', 'pending_approval', 'changes_requested', 'rejected'].includes(org.status)
    ) {
      return <OperatorApplicationPage locale={locale} publicId={org.publicId} />;
    }
    return <OperatorHome locale={locale} kind={kind} user={user} />;
  }

  if (!org) {
    return (
      <div className="ss-page">
        <Note>
          {locale === 'en'
            ? 'No organization is linked to this account.'
            : locale === 'de'
              ? 'Mit diesem Konto ist keine Organisation verknüpft.'
              : 'Bu hesaba bağlı kuruluş bulunamadı.'}
        </Note>
      </div>
    );
  }

  if (requiresActiveOrganization(section) && org.status !== 'active') {
    return (
      <div className="ss-page">
        <Note>{lockedCopy[locale]}</Note>
      </div>
    );
  }

  if (section === 'profile') {
    if (['draft', 'pending_approval', 'changes_requested', 'rejected'].includes(org.status)) {
      return <OperatorApplicationPage locale={locale} publicId={org.publicId} />;
    }
    return <BusinessProfilePage locale={locale} publicId={org.publicId} />;
  }

  if (section === 'staff') {
    return (
      <OrganizationManagePage
        locale={locale}
        publicId={org.publicId}
        backHref={homeHref}
        include={['staff']}
      />
    );
  }

  if (section === 'posts') {
    return <BusinessPostsPage locale={locale} publicId={org.publicId} />;
  }

  if (section === 'announcements') {
    return <BusinessAnnouncementsPage locale={locale} publicId={org.publicId} />;
  }

  if (section === 'menu') {
    return <BusinessMenuPage locale={locale} publicId={org.publicId} />;
  }

  if (section === 'facilities') {
    return <BusinessFacilitiesPage locale={locale} publicId={org.publicId} />;
  }

  if (section === 'gallery') {
    return <BusinessGalleryPage locale={locale} publicId={org.publicId} />;
  }

  if (section === 'campaigns') {
    if (isCampaignRedeemExtra(locale, extra)) {
      return <CampaignRedemptionPage locale={locale} publicId={org.publicId} />;
    }
    return <OrganizationCampaignsPage locale={locale} publicId={org.publicId} />;
  }

  if (section === 'ads') {
    if (isAdsCreateExtra(locale, extra)) {
      return <CreateAdPage organizationProfilePublicId={org.profilePublicId} locale={locale} />;
    }
    if (isUuidExtra(extra)) {
      return (
        <AdDetailPage
          publicId={extra[0]}
          locale={locale}
          organizationPublicId={org.profilePublicId}
        />
      );
    }
    return <AdsListPage organizationProfilePublicId={org.profilePublicId} locale={locale} />;
  }

  if (section === 'auctions') {
    if (isAuctionBidsExtra(locale, extra)) {
      return <MyAuctionBidsPage locale={locale} />;
    }
    if (isUuidExtra(extra)) {
      return <AuctionDetailPage locale={locale} publicId={extra[0]} />;
    }
    return <AuctionsListPage locale={locale} />;
  }

  if (section === 'hosting') {
    return (
      <BusinessHostingOpportunitiesPage
        locale={locale}
        businessProfilePublicId={org.profilePublicId}
      />
    );
  }

  if (section === 'wallet') {
    return <OrganizationWalletPage publicId={org.profilePublicId} locale={locale} />;
  }

  if (section === 'events') {
    return <MyEventsPage locale={locale} />;
  }
  if (section === 'messages') {
    if (isUuidExtra(extra)) {
      return <SystemMessageDetailPage locale={locale} publicId={extra[0]} />;
    }
    return <SystemMessageListPage locale={locale} />;
  }
  if (section === 'notifications') {
    return <NotificationsPage messages={messages} locale={locale} homeHref={homeHref} />;
  }
  if (section === 'settings') {
    return (
      <OperatorSettingsPage
        locale={locale}
        kind={kind}
        extra={extra}
        user={user}
        messages={messages}
      />
    );
  }

  return <OperatorHome locale={locale} kind={kind} user={user} />;
}
