import { describe, expect, it } from 'vitest';
import {
  auctionBidRequestSchema,
  auctionRequiredFacilitiesSchema,
  createAuctionRequestSchema,
  updateAuctionRequestSchema,
} from './auctions.js';

const opensAt = '2026-08-16T08:00:00.000Z';
const closesAt = '2026-08-20T18:00:00.000Z';

describe('auction organization contracts', () => {
  it('requires explicit participant benefits and facility commitments for sealed bids', () => {
    const input = {
      organizationProfilePublicId: '11111111-1111-4111-8111-111111111111',
      amountKurus: '10000',
    };
    expect(auctionBidRequestSchema.safeParse(input).success).toBe(false);
    const terms = {
      participantBenefit: ' Complimentary beverage ',
      facilityCommitments: [' Reserved seating '],
    };
    expect(auctionBidRequestSchema.parse({ ...input, ...terms })).toMatchObject({
      participantBenefit: 'Complimentary beverage',
      facilityCommitments: ['Reserved seating'],
    });
    expect(
      auctionBidRequestSchema.safeParse({ ...input, ...terms, participantBenefit: ' ' }).success,
    ).toBe(false);
    expect(
      auctionBidRequestSchema.safeParse({ ...input, ...terms, facilityCommitments: [] }).success,
    ).toBe(false);
    expect(
      auctionBidRequestSchema.safeParse({ ...input, ...terms, facilityCommitments: [' '] }).success,
    ).toBe(false);
  });

  it('accepts structured required facilities without making every field mandatory', () => {
    expect(auctionRequiredFacilitiesSchema.parse({})).toEqual({});
    expect(
      auctionRequiredFacilitiesSchema.parse({
        hasInternet: true,
        serviceType: 'WAITER_SERVICE',
        hasAirConditioning: true,
      }),
    ).toEqual({
      hasInternet: true,
      serviceType: 'WAITER_SERVICE',
      hasAirConditioning: true,
    });
  });

  it('rejects false facility flags and unknown keys', () => {
    expect(auctionRequiredFacilitiesSchema.safeParse({ hasInternet: false }).success).toBe(false);
    expect(auctionRequiredFacilitiesSchema.safeParse({ liveMusic: true }).success).toBe(false);
  });

  it('persists organization brief, facilities and code-holder benefits on create', () => {
    const parsed = createAuctionRequestSchema.parse({
      eventPublicId: '11111111-1111-4111-8111-111111111111',
      scope: 'province',
      minimumCapacity: 120,
      requiredParticipationCredits: 3,
      opensAt,
      closesAt,
      organizationDescription:
        'Amasya merkezli kahve buluşması. İşletmeden oturma düzeni, ikram ve klima beklenir.',
      requiredFacilities: { hasInternet: true, hasAirConditioning: true },
      codeHolderBenefits: [
        {
          title: 'Sıcak içecek',
          description: 'Etkinlik kodunu gösteren katılımcıya bir sıcak içecek.',
        },
      ],
    });
    expect(parsed.organizationDescription).toContain('kahve');
    expect(parsed.requiredFacilities.hasInternet).toBe(true);
    expect(parsed.codeHolderBenefits).toHaveLength(1);
    expect(parsed.requiredAmenitySlugs).toEqual([]);
  });

  it('allows draft updates of the three organization concepts independently', () => {
    const parsed = updateAuctionRequestSchema.parse({
      organizationDescription: 'Güncellenmiş organizasyon özeti ve işletmeden beklenenler.',
      requiredFacilities: { serviceType: 'WAITER_SERVICE' },
      codeHolderBenefits: [{ title: 'İkram tabağı', description: 'Kod gösterenlere küçük ikram.' }],
    });
    expect(parsed.requiredFacilities?.serviceType).toBe('WAITER_SERVICE');
    expect(parsed.codeHolderBenefits?.[0]?.title).toBe('İkram tabağı');
  });
});
