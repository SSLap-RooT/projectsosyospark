import { describe, expect, it } from 'vitest';
import {
  createShowcaseItemRequestSchema,
  updateShowcaseItemRequestSchema,
  showcaseItemStatusSchema,
  showcaseItemTypeSchema,
  showcaseDeliveryMethodSchema,
  createShowcaseConversationRequestSchema,
  sendShowcaseMessageRequestSchema,
} from './showcase.js';

describe('showcase contracts', () => {
  it('validates create showcase item request', () => {
    const valid = {
      title: 'El Yapımı Çanta',
      description: 'Doğal pamuk ipliğinden el örgüsü çanta. Çok az kullanılmıştır.',
      itemType: 'handmade',
      priceKurus: '45000',
      deliveryMethod: 'in_person',
      provinceId: 'a0000000-0000-4000-8000-000000000001',
      districtId: 'b0000000-0000-4000-8000-000000000001',
    };

    expect(createShowcaseItemRequestSchema.safeParse(valid).success).toBe(true);

    // Title too short
    expect(
      createShowcaseItemRequestSchema.safeParse({
        ...valid,
        title: 'AB',
      }).success,
    ).toBe(false);

    // Description too short
    expect(
      createShowcaseItemRequestSchema.safeParse({
        ...valid,
        description: 'Kısa',
      }).success,
    ).toBe(false);

    // Zero or negative price
    expect(
      createShowcaseItemRequestSchema.safeParse({
        ...valid,
        priceKurus: '0',
      }).success,
    ).toBe(false);

    // Invalid item type
    expect(
      createShowcaseItemRequestSchema.safeParse({
        ...valid,
        itemType: 'invalid_type',
      }).success,
    ).toBe(false);
  });

  it('validates update showcase item request', () => {
    expect(
      updateShowcaseItemRequestSchema.safeParse({
        title: 'Yeni Başlık',
        priceKurus: '50000',
      }).success,
    ).toBe(true);

    expect(
      updateShowcaseItemRequestSchema.safeParse({
        itemType: 'second_hand',
        deliveryMethod: 'shipping',
      }).success,
    ).toBe(true);
  });

  it('validates conversation and message schemas', () => {
    expect(
      createShowcaseConversationRequestSchema.safeParse({
        itemPublicId: 'c0000000-0000-4000-8000-000000000001',
        initialMessage: 'Merhaba, ürün hala satılık mı?',
      }).success,
    ).toBe(true);

    expect(
      sendShowcaseMessageRequestSchema.safeParse({
        body: 'Evet, satılık.',
      }).success,
    ).toBe(true);

    // Empty message
    expect(
      sendShowcaseMessageRequestSchema.safeParse({
        body: '   ',
      }).success,
    ).toBe(false);
  });

  it('verifies all expected status and enum values', () => {
    expect(showcaseItemStatusSchema.options).toEqual([
      'draft',
      'active',
      'reserved',
      'sold',
      'archived',
      'removed',
    ]);
    expect(showcaseItemTypeSchema.options).toEqual(['second_hand', 'handmade', 'new_unused']);
    expect(showcaseDeliveryMethodSchema.options).toEqual(['in_person', 'shipping', 'negotiable']);
  });
});
