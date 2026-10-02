import { auctionBidStatusSchema, auctionStatusSchema } from '@sosyospark/contracts/auctions';
import {
  adStatusSchema,
  communityApplicationStatusSchema,
  eventHostAssignmentStatusSchema,
  eventParticipationStatusSchema,
  eventStatusSchema,
  groupMembershipStatusSchema,
  groupStatusSchema,
  locationChangeRequestStatusSchema,
  moderationAppealStatusSchema,
  moderationReportStatusSchema,
  moderationSanctionStatusSchema,
  organizationDocumentStatusSchema,
  organizationMembershipStatusSchema,
  organizationStatusSchema,
  postStatusSchema,
  promoCampaignStatusSchema,
  promoParticipationStatusSchema,
} from '@sosyospark/contracts';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getMessages, type Locale } from '../features/locale';
import { StatusBadge } from './status-badge';

/*
 * `StatusBadge` eşlemesi bulamadığı durumda ham enum'u (`payment_pending`)
 * ekrana basar. Yönetim panelinde bu, kullanıcıya kod göstermek demektir;
 * bu yüzden panellerde görünen her durum kodu üç dilde tanımlı olmalıdır.
 */

const LOCALES: Locale[] = ['tr', 'en', 'de'];

/** Yönetim ekranlarında rozet olarak gösterilen durum kodları. */
const DOMAIN_STATUSES = {
  adStatusSchema,
  auctionBidStatusSchema,
  auctionStatusSchema,
  communityApplicationStatusSchema,
  eventHostAssignmentStatusSchema,
  eventParticipationStatusSchema,
  eventStatusSchema,
  groupMembershipStatusSchema,
  groupStatusSchema,
  locationChangeRequestStatusSchema,
  moderationAppealStatusSchema,
  moderationReportStatusSchema,
  moderationSanctionStatusSchema,
  organizationDocumentStatusSchema,
  organizationMembershipStatusSchema,
  organizationStatusSchema,
  postStatusSchema,
  promoCampaignStatusSchema,
  promoParticipationStatusSchema,
} as const;

const ALL_VALUES = [
  ...new Set(
    Object.values(DOMAIN_STATUSES).flatMap((schema) => schema.options as readonly string[]),
  ),
].sort();

describe('status badge labels', () => {
  it('covers every domain status code in all three languages', () => {
    for (const locale of LOCALES) {
      const states = getMessages(locale).states as Record<string, string>;
      const untranslated = ALL_VALUES.filter((value) => !states[value]);
      expect(untranslated, `${locale} eksik durum etiketleri`).toEqual([]);
    }
  });

  it('never falls back to the raw enum value', () => {
    const messages = getMessages('tr');
    for (const value of ALL_VALUES) {
      const { unmount } = render(<StatusBadge status={value} messages={messages} />);
      expect(screen.getByText(messages.states[value]!), `${value}`).toBeInTheDocument();
      unmount();
    }
  });

  it('still shows something readable for an unknown code', () => {
    render(<StatusBadge status="not_a_status" messages={getMessages('tr')} />);
    expect(screen.getByText('not a status')).toBeInTheDocument();
  });
});
