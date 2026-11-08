import { describe, expect, it } from 'vitest';
import {
  createBadgeDefinitionRequestSchema,
  isFixedBadgeRequirement,
  isManualBadgeRequirement,
  requiresBadgeThreshold,
  badgeRequirementTypeSchema,
  updateBadgeDefinitionRequestSchema,
} from './badges.js';

const base = {
  slug: 'kosulsuz_rozet',
  category: 'community' as const,
  name: { tr: 'Koşulsuz', en: 'Unconditional', de: 'Bedingungslos' },
  description: { tr: 'Elle verilir.', en: 'Granted manually.', de: 'Manuell vergeben.' },
};

describe('koşulsuz rozet türü', () => {
  it('tür listesinde yer alır ve otomatik türlerle karışmaz', () => {
    expect(badgeRequirementTypeSchema.options).toContain('manual_assignment');
    // Otomatik yenilemenin elle atamayı engellememesi için ayrı kümelerdedir.
    expect(isFixedBadgeRequirement('manual_assignment')).toBe(false);
    expect(isManualBadgeRequirement('manual_assignment')).toBe(true);
    expect(isManualBadgeRequirement('event_attendance_count')).toBe(false);
  });

  it('eşik yalnızca sayıya bağlı türlerde gerekir', () => {
    expect(requiresBadgeThreshold('event_attendance_count')).toBe(true);
    expect(requiresBadgeThreshold('daily_active_user')).toBe(false);
    expect(requiresBadgeThreshold('manual_assignment')).toBe(false);
  });

  it('koşulsuz rozet eşik gönderilmeden oluşturulabilir', () => {
    const parsed = createBadgeDefinitionRequestSchema.parse({
      ...base,
      requirementType: 'manual_assignment',
    });
    expect(parsed.requirementThreshold).toBeUndefined();
  });

  it('sayıya bağlı rozette eşik hâlâ zorunludur ve alanı işaretler', () => {
    const parsed = createBadgeDefinitionRequestSchema.safeParse({
      ...base,
      requirementType: 'event_attendance_count',
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]).toMatchObject({
      path: ['requirementThreshold'],
      message: expect.stringContaining('zorunludur'),
    });
  });

  it('güncelleme isteğinde tür verilmezse eşik istenmez', () => {
    expect(updateBadgeDefinitionRequestSchema.safeParse({ active: false }).success).toBe(true);
    expect(
      updateBadgeDefinitionRequestSchema.parse({
        requirementType: 'manual_assignment',
      }).requirementThreshold,
    ).toBeUndefined();
  });
});
