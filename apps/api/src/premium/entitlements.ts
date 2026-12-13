import type { PremiumEntitlementSummary, UpdatePremiumSettings } from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';

type Sql = DatabaseClient['sql'];
export type BenefitSettings = {
  [K in keyof UpdatePremiumSettings]-?: NonNullable<UpdatePremiumSettings[K]>;
};

// The automatic badge has a single source of truth, also used by the badge editor.
export function premiumBadgeId(sql: Sql) {
  return sql`(select id from badge_definitions where requirement_type = 'active_premium'
    order by (slug = 'active_premium') desc, created_at, id limit 1)`;
}

export async function loadBenefits(sql: Sql): Promise<BenefitSettings> {
  const [row] = await sql<BenefitSettings[]>`
    select standard_group_creation_limit as "standardGroupCreationLimit",
      premium_group_creation_limit as "premiumGroupCreationLimit",
      standard_post_media_limit as "standardPostMediaLimit",
      premium_post_media_limit as "premiumPostMediaLimit",
      standard_interest_post_daily_limit as "standardInterestPostDailyLimit",
      premium_interest_post_daily_limit as "premiumInterestPostDailyLimit",
      standard_daily_story_limit as "standardDailyStoryLimit",
      premium_daily_story_limit as "premiumDailyStoryLimit",
      showcase_enabled as "showcaseEnabled", premium_ad_free as "premiumAdFree",
      exists(select 1 from badge_definitions where id = ${premiumBadgeId(sql)} and active) as "premiumBadgeEnabled"
    from premium_entitlement_settings where id = true`;
  if (!row) throw new Error('PREMIUM_SETTINGS_MISSING');
  return row;
}

export function resolveBenefits(
  settings: BenefitSettings,
  expiresAt: Date | string | null,
): PremiumEntitlementSummary {
  const isPremium = expiresAt !== null;
  return {
    ...settings,
    isPremium,
    premiumExpiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
    groupCreationLimit: isPremium
      ? settings.premiumGroupCreationLimit
      : settings.standardGroupCreationLimit,
    postMediaLimit: isPremium ? settings.premiumPostMediaLimit : settings.standardPostMediaLimit,
    dailyStoryLimit: isPremium ? settings.premiumDailyStoryLimit : settings.standardDailyStoryLimit,
    premiumShowcaseEnabled: settings.showcaseEnabled,
    showcaseEnabled: isPremium && settings.showcaseEnabled,
    adFree: isPremium && settings.premiumAdFree,
  };
}

// Extensions replace the active row and start at the old expiry. Access stays continuous.
export async function loadEntitlements(sql: Sql, userId: string) {
  const [settings, [subscription]] = await Promise.all([
    loadBenefits(sql),
    sql<{ expires_at: Date | string }[]>`
      select expires_at from user_premium_subscriptions
      where user_id = ${userId} and status = 'active' and expires_at > now()
      order by expires_at desc limit 1`,
  ]);
  return resolveBenefits(settings, subscription?.expires_at ?? null);
}

// Use the same policy inside the delivery query so stale clients cannot count an impression.
export function acceptsAds(sql: Sql, userId: string) {
  return sql`not exists (
    select 1 from user_premium_subscriptions s
    join premium_entitlement_settings p on p.id = true and p.premium_ad_free
    where s.user_id = ${userId} and s.status = 'active'
      and s.expires_at > now()
  )`;
}
