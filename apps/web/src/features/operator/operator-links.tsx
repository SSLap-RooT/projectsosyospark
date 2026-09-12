'use client';

import { createContext, useContext, type ReactNode } from 'react';
import {
  auctionPath,
  authPath,
  organizationAdCreatePath,
  organizationAdsPath,
  organizationCampaignsPath,
  organizationManagePath,
  organizationRedeemPath,
  organizationWalletPath,
  systemMessagePath,
} from '../auth/routes';
import type { Locale } from '../locale';
import {
  operatorAdDetailPath,
  operatorAdsCreatePath,
  operatorAuctionBidsPath,
  operatorAuctionDetailPath,
  operatorCampaignRedeemPath,
  operatorPanelRoot,
  operatorSectionPath,
  operatorSystemMessagePath,
  type OperatorKind,
} from './operator-routes';

export type OperatorLinkContextValue = {
  locale: Locale;
  kind: OperatorKind;
};

const OperatorLinkContext = createContext<OperatorLinkContextValue | null>(null);

export function OperatorLinkProvider({
  locale,
  kind,
  children,
}: {
  locale: Locale;
  kind: OperatorKind;
  children: ReactNode;
}) {
  return (
    <OperatorLinkContext.Provider value={{ locale, kind }}>{children}</OperatorLinkContext.Provider>
  );
}

export function useOperatorLinkContext(): OperatorLinkContextValue | null {
  return useContext(OperatorLinkContext);
}

function myBidsPath(locale: Locale): string {
  if (locale === 'en') return '/en/my-bids';
  if (locale === 'de') return '/de/meine-angebote';
  return '/tekliflerim';
}

export function usePanelLinks(locale: Locale) {
  const panel = useContext(OperatorLinkContext);

  return {
    home: panel ? operatorPanelRoot(panel.locale, panel.kind) : authPath(locale, 'myOrganizations'),
    profile: (organizationPublicId: string) =>
      panel
        ? operatorSectionPath(panel.locale, panel.kind, 'profile')
        : organizationManagePath(locale, organizationPublicId),
    ads: (profilePublicId: string) =>
      panel
        ? operatorSectionPath(panel.locale, panel.kind, 'ads')
        : organizationAdsPath(locale, profilePublicId),
    adsCreate: (profilePublicId: string) =>
      panel
        ? operatorAdsCreatePath(panel.locale, panel.kind)
        : organizationAdCreatePath(locale, profilePublicId),
    adDetail: (profilePublicId: string, campaignPublicId: string) =>
      panel
        ? operatorAdDetailPath(panel.locale, panel.kind, campaignPublicId)
        : `${organizationAdsPath(locale, profilePublicId)}/${campaignPublicId}`,
    campaigns: (organizationPublicId: string) =>
      panel
        ? operatorSectionPath(panel.locale, panel.kind, 'campaigns')
        : organizationCampaignsPath(locale, organizationPublicId),
    campaignRedeem: (organizationPublicId: string) =>
      panel
        ? operatorCampaignRedeemPath(panel.locale, panel.kind)
        : organizationRedeemPath(locale, organizationPublicId),
    auctions: panel
      ? operatorSectionPath(panel.locale, panel.kind, 'auctions')
      : authPath(locale, 'auctions'),
    auctionBids: panel ? operatorAuctionBidsPath(panel.locale, panel.kind) : myBidsPath(locale),
    auctionDetail: (auctionPublicId: string) =>
      panel
        ? operatorAuctionDetailPath(panel.locale, panel.kind, auctionPublicId)
        : auctionPath(locale, auctionPublicId),
    systemMessage: (messagePublicId: string) =>
      panel
        ? operatorSystemMessagePath(panel.locale, panel.kind, messagePublicId)
        : systemMessagePath(locale, messagePublicId),
    wallet: (organizationOrProfilePublicId: string) =>
      panel
        ? operatorSectionPath(panel.locale, panel.kind, 'wallet')
        : organizationWalletPath(locale, organizationOrProfilePublicId),
  };
}
