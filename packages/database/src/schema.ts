import {
  boolean,
  char,
  bigint,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const userStatusEnum = pgEnum('user_status', ['active', 'suspended', 'disabled']);

export const authProviderEnum = pgEnum('auth_provider', ['email_password', 'google', 'apple']);

export const securityEventOutcomeEnum = pgEnum('security_event_outcome', [
  'success',
  'failure',
  'denied',
]);

export const consentTypeEnum = pgEnum('consent_type', ['terms', 'privacy']);

export const locationChangeReasonEnum = pgEnum('location_change_reason', [
  'initial_selection',
  'user_change',
  'admin_override',
]);

export const locationChangeRequestStatusEnum = pgEnum('location_change_request_status', [
  'pending',
  'approved',
  'rejected',
  'cancelled',
]);

export const postScopeEnum = pgEnum('post_scope', ['province', 'district']);

export const postVisibilityEnum = pgEnum('post_visibility', [
  'public',
  'same_city',
  'friends',
  'members',
]);
export const postKindEnum = pgEnum('post_kind', ['standard', 'repost', 'poll']);
export const friendRequestStatusEnum = pgEnum('friend_request_status', [
  'pending',
  'accepted',
  'rejected',
  'cancelled',
]);
export const friendListVisibilityEnum = pgEnum('friend_list_visibility', [
  'public',
  'friends',
  'private',
]);

export const themePreferenceEnum = pgEnum('theme_preference', ['light', 'dark', 'system']);

export const accountKindEnum = pgEnum('account_kind', ['member', 'business', 'institution']);

export const promoCampaignStatusEnum = pgEnum('promo_campaign_status', [
  'draft',
  'pending_approval',
  'changes_requested',
  'approved',
  'rejected',
  'active',
  'paused',
  'expired',
  'cancelled',
]);

export const promoCampaignCategoryEnum = pgEnum('promo_campaign_category', [
  'food',
  'beverage',
  'retail',
  'services',
  'events',
  'other',
]);

export const promoParticipationStatusEnum = pgEnum('promo_participation_status', [
  'issued',
  'redeemed',
  'expired',
  'cancelled',
]);

export const savedEntityTypeEnum = pgEnum('saved_entity_type', [
  'post',
  'event',
  'group',
  'organization',
  'campaign',
  'showcase_item',
  'story',
]);

export const showcaseItemTypeEnum = pgEnum('showcase_item_type', [
  'second_hand',
  'handmade',
  'new_unused',
]);

export const showcaseItemStatusEnum = pgEnum('showcase_item_status', [
  'draft',
  'active',
  'reserved',
  'sold',
  'archived',
  'removed',
]);

export const showcaseDeliveryMethodEnum = pgEnum('showcase_delivery_method', [
  'in_person',
  'shipping',
  'negotiable',
]);

export const surveyQuestionKindEnum = pgEnum('survey_question_kind', [
  'single_select',
  'multi_select',
]);

export const recommendationEntityTypeEnum = pgEnum('recommendation_entity_type', [
  'event',
  'group',
  'person',
  'business',
  'campaign',
]);

export const badgeCategoryEnum = pgEnum('badge_category', [
  'event',
  'community',
  'social',
  'campaign',
]);

export const badgeRequirementTypeEnum = pgEnum('badge_requirement_type', [
  'event_attendance_count',
  'verified_attendance_count',
  'group_created_count',
  'group_membership_count',
  'post_count',
  'campaign_participation_count',
  'campaign_redeem_count',
  'friendship_count',
  'previously_banned',
  'reliable_participant',
  'weekly_individual_host',
  'event_category_explorer',
  'daily_active_user',
  'platform_super_admin',
  'weekly_group_host',
  'low_trust',
  'province_responsible',
  'district_responsible',
  'active_premium',
  'city_explorer',
  'group_spokesperson',
  // Koşulu olmayan, yalnızca yöneticinin elle verdiği rozetler. Uygunluk
  // hesabına girmez; `refreshBadges` bu türü ne verir ne geri alır.
  'manual_assignment',
]);

export const organizationAnnouncementStatusEnum = pgEnum('organization_announcement_status', [
  'draft',
  'published',
  'archived',
]);

export const postStatusEnum = pgEnum('post_status', ['published', 'deleted', 'hidden']);

export const postMediaTypeEnum = pgEnum('post_media_type', ['image', 'video']);

export const postCommentStatusEnum = pgEnum('post_comment_status', [
  'published',
  'deleted',
  'hidden',
]);

export const notificationTypeEnum = pgEnum('notification_type', [
  'system_message',
  'friend_request_received',
  'friend_request_accepted',
  'post_liked',
  'post_commented',
  'post_mentioned',
  'comment_mentioned',
  'group_membership',
  'event_update',
  'event_reminder',
  'organization_approval',
  'organization_announcement',
  'organization_campaign',
  'ad_approval',
  'auction_result',
  'eft_update',
  'premium_update',
  'moderation_update',
  'showcase_message',
  'showcase_moderation',
]);

export const notificationEntityTypeEnum = pgEnum('notification_entity_type', [
  'system_message',
  'user',
  'post',
  'comment',
  'group',
  'event',
  'organization_profile',
  'organization_announcement',
  'promo_campaign',
  'ad_campaign',
  'auction',
  'bank_transfer',
  'premium',
  'moderation',
  'story',
  'showcase_item',
]);

export const contentMentionEntityTypeEnum = pgEnum('content_mention_entity_type', [
  'post',
  'comment',
]);

export const storyVisibilityEnum = pgEnum('story_visibility', ['public', 'friends']);

export const storyMediaTypeEnum = pgEnum('story_media_type', ['image', 'video']);

export const platformRoleEnum = pgEnum('platform_role', [
  'super_admin',
  'province_admin',
  'district_admin',
]);

export const communityRoleEnum = pgEnum('community_role', [
  'group_representative',
  'district_representative',
  'province_representative',
]);

export const communityApplicationStatusEnum = pgEnum('community_application_status', [
  'pending',
  'approved',
  'rejected',
  'withdrawn',
]);

export const groupScopeEnum = pgEnum('group_scope', ['province', 'district']);

export const groupStatusEnum = pgEnum('group_status', [
  'draft',
  'pending_approval',
  'active',
  'rejected',
  'changes_requested',
  'suspended',
  'archived',
]);

export const groupMembershipRoleEnum = pgEnum('group_membership_role', [
  'owner',
  'admin',
  'moderator',
  'member',
]);

export const groupMembershipStatusEnum = pgEnum('group_membership_status', [
  'active',
  'removed',
  'left',
  'banned',
]);

export const groupChannelStatusEnum = pgEnum('group_channel_status', ['active', 'archived']);

export const eventOrganizerTypeEnum = pgEnum('event_organizer_type', [
  'user',
  'group',
  'platform_admin',
]);

export const eventScopeEnum = pgEnum('event_scope', ['province', 'district']);

export const eventTypeEnum = pgEnum('event_type', ['scheduled', 'instant']);

export const eventStatusEnum = pgEnum('event_status', [
  'draft',
  'pending_approval',
  'published',
  'rejected',
  'changes_requested',
  'cancelled',
  'completed',
  'suspended',
]);

export const eventHostingModeEnum = pgEnum('event_hosting_mode', [
  'no_venue',
  'direct_venue',
  'hosting_offers',
  'sealed_hosting_bid',
]);

export const eventHostAssignmentStatusEnum = pgEnum('event_host_assignment_status', [
  'active',
  'cancelled',
  'replaced',
]);

export const eventHostPaymentStateEnum = pgEnum('event_host_payment_state', [
  'not_required',
  'payment_pending',
  'authorized',
  'paid',
  'refund_pending',
  'refunded',
  'failed',
]);

export const eventParticipationStatusEnum = pgEnum('event_participation_status', [
  'confirmed',
  'waitlisted',
  'cancelled_by_participant',
  'cancelled_by_organizer',
  'cancelled_by_admin',
  'checked_in',
]);

export const eventAttendanceLevelEnum = pgEnum('event_attendance_level', [
  'self_present',
  'verified',
]);

export const eventVerificationSourceEnum = pgEnum('event_verification_source', [
  'none',
  'event_qr',
  'event_code',
  'organizer',
  'ticket_scan',
  'gps',
]);

export const eventAttendanceModeEnum = pgEnum('event_attendance_mode', [
  'self_present',
  'event_code',
  'organizer',
  'ticket',
]);

export const eventCheckInSessionKindEnum = pgEnum('event_check_in_session_kind', [
  'ticket_scan',
  'shared_code',
]);

export const businessServiceTypeEnum = pgEnum('business_service_type', [
  'SELF_SERVICE',
  'WAITER_SERVICE',
]);

export const organizationTypeEnum = pgEnum('organization_type', [
  'business',
  'municipality',
  'university',
  'institution',
]);

export const organizationStatusEnum = pgEnum('organization_status', [
  'draft',
  'pending_approval',
  'active',
  'rejected',
  'changes_requested',
  'suspended',
  'closed',
]);

export const organizationDocumentTypeEnum = pgEnum('organization_document_type', [
  'tax_certificate',
  'official_authorization',
  'registration_document',
  'other',
]);

export const organizationDocumentStatusEnum = pgEnum('organization_document_status', [
  'pending',
  'accepted',
  'rejected',
  'superseded',
]);

export const organizationMembershipRoleEnum = pgEnum('organization_membership_role', [
  'owner',
  'admin',
  'staff',
]);

export const organizationMembershipStatusEnum = pgEnum('organization_membership_status', [
  'pending',
  'active',
  'rejected',
  'revoked',
]);

export const auctionStatusEnum = pgEnum('auction_status', [
  'draft',
  'open',
  'closed',
  'winner_selected',
  'payment_pending',
  'awarded',
  'payment_defaulted',
  'cancelled',
  'failed',
]);

export const auctionScopeEnum = pgEnum('auction_scope', ['province', 'district']);

export const auctionBidStatusEnum = pgEnum('auction_bid_status', [
  'submitted',
  'withdrawn',
  'disqualified',
  'selected',
  'not_selected',
  'payment_defaulted',
]);

export const auctionPaymentObligationStatusEnum = pgEnum('auction_payment_obligation_status', [
  'pending',
  'confirmed',
  'defaulted',
  'cancelled',
]);

export const auctionPaymentConfirmationMethodEnum = pgEnum('auction_payment_confirmation_method', [
  'manual_eft',
  'wallet',
  'online_provider',
]);

export const auctionPenaltyTypeEnum = pgEnum('auction_penalty_type', [
  'payment_default',
  'false_declaration',
  'administrative',
]);

export const auctionPenaltyStatusEnum = pgEnum('auction_penalty_status', [
  'active',
  'resolved',
  'cancelled',
]);

export const ledgerOwnerTypeEnum = pgEnum('ledger_owner_type', [
  'platform',
  'user',
  'organization_profile',
]);
export const ledgerAccountTypeEnum = pgEnum('ledger_account_type', [
  'platform_cash_eft',
  'platform_cash_paytr',
  'platform_cash_shopier',
  'payment_provider_clearing',
  'user_wallet_liability',
  'business_wallet_liability',
  'business_payable_liability',
  'platform_revenue',
]);
export const ledgerAccountStatusEnum = pgEnum('ledger_account_status', [
  'active',
  'frozen',
  'closed',
]);
export const ledgerTransactionStatusEnum = pgEnum('ledger_transaction_status', [
  'posted',
  'reversed',
]);
export const ledgerEntryDirectionEnum = pgEnum('ledger_entry_direction', ['debit', 'credit']);
export const bankTransferRequestStatusEnum = pgEnum('bank_transfer_request_status', [
  'pending',
  'approved',
  'rejected',
  'cancelled',
]);
export const paymentProviderEnum = pgEnum('payment_provider', ['paytr', 'shopier', 'iyzico']);
export const paymentIntentPurposeEnum = pgEnum('payment_intent_purpose', [
  'wallet_topup',
  'auction_obligation',
]);
export const paymentIntentStatusEnum = pgEnum('payment_intent_status', [
  'created',
  'pending',
  'succeeded',
  'failed',
  'cancelled',
  'expired',
]);
export const paymentWebhookProcessingStatusEnum = pgEnum('payment_webhook_processing_status', [
  'received',
  'processed',
  'duplicate',
  'failed',
]);

export const postMediaUploadStatusEnum = pgEnum('post_media_upload_status', [
  'pending',
  'attached',
  'abandoned',
]);

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    email: varchar('email', { length: 320 }).notNull(),
    normalizedEmail: varchar('normalized_email', { length: 320 }).notNull(),
    phone: varchar('phone', { length: 16 }),
    status: userStatusEnum('status').notNull().default('active'),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    accountKind: accountKindEnum('account_kind').notNull().default('member'),
  },
  (table) => [
    uniqueIndex('users_normalized_email_uidx').on(table.normalizedEmail),
    index('users_status_idx').on(table.status),
    index('users_account_kind_idx').on(table.accountKind),
  ],
);

export const authAccounts = pgTable(
  'auth_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: authProviderEnum('provider').notNull(),
    providerAccountId: varchar('provider_account_id', { length: 320 }).notNull(),
    passwordHash: text('password_hash'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('auth_accounts_provider_account_uidx').on(table.provider, table.providerAccountId),
    index('auth_accounts_user_id_idx').on(table.userId),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 128 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    absoluteExpiresAt: timestamp('absolute_expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokeReason: varchar('revoke_reason', { length: 64 }),
    userAgentSummary: varchar('user_agent_summary', { length: 256 }),
    ipHash: varchar('ip_hash', { length: 128 }),
  },
  (table) => [
    uniqueIndex('sessions_token_hash_uidx').on(table.tokenHash),
    index('sessions_user_id_idx').on(table.userId),
    index('sessions_expires_at_idx').on(table.expiresAt),
  ],
);

export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('password_reset_tokens_token_hash_uidx').on(table.tokenHash),
    index('password_reset_tokens_user_active_idx')
      .on(table.userId, table.expiresAt)
      .where(sql`${table.usedAt} IS NULL AND ${table.revokedAt} IS NULL`),
    index('password_reset_tokens_expires_at_idx').on(table.expiresAt),
    check('password_reset_tokens_expiry_chk', sql`${table.expiresAt} > ${table.createdAt}`),
  ],
);

export const emailVerificationTokens = pgTable(
  'email_verification_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('email_verification_tokens_token_hash_uidx').on(table.tokenHash),
    index('email_verification_tokens_user_active_idx')
      .on(table.userId, table.expiresAt)
      .where(sql`${table.usedAt} IS NULL AND ${table.revokedAt} IS NULL`),
    index('email_verification_tokens_expires_at_idx').on(table.expiresAt),
    check('email_verification_tokens_expiry_chk', sql`${table.expiresAt} > ${table.createdAt}`),
  ],
);

export const passwordChangeCodes = pgTable(
  'password_change_codes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    codeDigest: text('code_digest').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    failedAttempts: integer('failed_attempts').notNull().default(0),
  },
  (table) => [
    index('password_change_codes_user_active_idx')
      .on(table.userId, table.expiresAt)
      .where(sql`${table.usedAt} IS NULL AND ${table.revokedAt} IS NULL`),
    index('password_change_codes_expires_at_idx').on(table.expiresAt),
    check('password_change_codes_expiry_chk', sql`${table.expiresAt} > ${table.createdAt}`),
    check(
      'password_change_codes_failed_attempts_chk',
      sql`${table.failedAttempts} >= 0 AND ${table.failedAttempts} <= 5`,
    ),
  ],
);

export const userProfiles = pgTable(
  'user_profiles',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    username: varchar('username', { length: 32 }).notNull(),
    normalizedUsername: varchar('normalized_username', { length: 32 }).notNull(),
    firstName: varchar('first_name', { length: 80 }).notNull(),
    lastName: varchar('last_name', { length: 80 }).notNull(),
    birthDate: date('birth_date').notNull(),
    hideLastName: boolean('hide_last_name').notNull().default(false),
    bio: varchar('bio', { length: 500 }),
    avatarKey: varchar('avatar_key', { length: 512 }),
    coverKey: varchar('cover_key', { length: 512 }),
    friendListVisibility: friendListVisibilityEnum('friend_list_visibility')
      .notNull()
      .default('friends'),
    passportVisibility: friendListVisibilityEnum('passport_visibility')
      .notNull()
      .default('private'),
    passportShareEnabled: boolean('passport_share_enabled').notNull().default(false),
    passportShareId: uuid('passport_share_id'),
    passportShareCreatedAt: timestamp('passport_share_created_at', { withTimezone: true }),
    themePreference: themePreferenceEnum('theme_preference').notNull().default('system'),
    interestSurveyCompletedAt: timestamp('interest_survey_completed_at', { withTimezone: true }),
    interestSurveyRequired: boolean('interest_survey_required').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('user_profiles_normalized_username_uidx').on(table.normalizedUsername),
    uniqueIndex('user_profiles_passport_share_id_uidx').on(table.passportShareId),
    check(
      'user_profiles_passport_share_state_chk',
      sql`
      (${table.passportShareEnabled} AND ${table.passportShareId} IS NOT NULL AND ${table.passportShareCreatedAt} IS NOT NULL)
      OR (NOT ${table.passportShareEnabled} AND ${table.passportShareId} IS NULL AND ${table.passportShareCreatedAt} IS NULL)
    `,
    ),
  ],
);

export const friendRequests = pgTable(
  'friend_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    requesterUserId: uuid('requester_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    recipientUserId: uuid('recipient_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: friendRequestStatusEnum('status').notNull().default('pending'),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('friend_requests_public_id_uidx').on(table.publicId),
    uniqueIndex('friend_requests_pair_pending_uidx')
      .on(table.requesterUserId, table.recipientUserId)
      .where(sql`${table.status} = 'pending'`),
    uniqueIndex('friend_requests_unordered_pending_uidx')
      .on(
        sql`least(${table.requesterUserId}, ${table.recipientUserId})`,
        sql`greatest(${table.requesterUserId}, ${table.recipientUserId})`,
      )
      .where(sql`${table.status} = 'pending'`),
    index('friend_requests_recipient_status_created_idx').on(
      table.recipientUserId,
      table.status,
      table.createdAt,
    ),
    index('friend_requests_requester_status_created_idx').on(
      table.requesterUserId,
      table.status,
      table.createdAt,
    ),
    check('friend_requests_no_self_chk', sql`${table.requesterUserId} <> ${table.recipientUserId}`),
    check(
      'friend_requests_responded_status_chk',
      sql`(${table.status} = 'pending' AND ${table.respondedAt} IS NULL) OR (${table.status} <> 'pending' AND ${table.respondedAt} IS NOT NULL)`,
    ),
  ],
);

export const friendships = pgTable(
  'friendships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userLowId: uuid('user_low_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    userHighId: uuid('user_high_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('friendships_pair_uidx').on(table.userLowId, table.userHighId),
    index('friendships_user_low_idx').on(table.userLowId),
    index('friendships_user_high_idx').on(table.userHighId),
    check('friendships_order_chk', sql`${table.userLowId} < ${table.userHighId}`),
  ],
);

export const userBlocks = pgTable(
  'user_blocks',
  {
    blockerUserId: uuid('blocker_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blockedUserId: uuid('blocked_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('user_blocks_pair_uidx').on(table.blockerUserId, table.blockedUserId),
    index('user_blocks_blocked_idx').on(table.blockedUserId),
    check('user_blocks_no_self_chk', sql`${table.blockerUserId} <> ${table.blockedUserId}`),
  ],
);

export const userMutes = pgTable(
  'user_mutes',
  {
    muterUserId: uuid('muter_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    mutedUserId: uuid('muted_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('user_mutes_pair_uidx').on(table.muterUserId, table.mutedUserId),
    index('user_mutes_muted_idx').on(table.mutedUserId),
    check('user_mutes_no_self_chk', sql`${table.muterUserId} <> ${table.mutedUserId}`),
  ],
);

export const securityEvents = pgTable(
  'security_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    eventType: varchar('event_type', { length: 64 }).notNull(),
    outcome: securityEventOutcomeEnum('outcome').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    correlationId: varchar('correlation_id', { length: 64 }).notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
  },
  (table) => [
    index('security_events_user_id_idx').on(table.userId),
    index('security_events_event_type_idx').on(table.eventType),
    index('security_events_created_at_idx').on(table.createdAt),
  ],
);

export const termsConsents = pgTable(
  'terms_consents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    consentType: consentTypeEnum('consent_type').notNull(),
    documentVersion: varchar('document_version', { length: 32 }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('terms_consents_user_id_idx').on(table.userId),
    uniqueIndex('terms_consents_user_type_version_uidx').on(
      table.userId,
      table.consentType,
      table.documentVersion,
    ),
  ],
);

export const provinces = pgTable(
  'provinces',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: integer('code').notNull(),
    name: varchar('name', { length: 80 }).notNull(),
    slug: varchar('slug', { length: 80 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('provinces_code_uidx').on(table.code),
    uniqueIndex('provinces_slug_uidx').on(table.slug),
    check('provinces_slug_url_safe_chk', sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  ],
);

export const districts = pgTable(
  'districts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    provinceId: uuid('province_id')
      .notNull()
      .references(() => provinces.id, { onDelete: 'restrict' }),
    code: integer('code').notNull(),
    name: varchar('name', { length: 80 }).notNull(),
    slug: varchar('slug', { length: 80 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('districts_code_uidx').on(table.code),
    uniqueIndex('districts_province_slug_uidx').on(table.provinceId, table.slug),
    index('districts_province_id_idx').on(table.provinceId),
    check('districts_slug_url_safe_chk', sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  ],
);

export const userLocations = pgTable(
  'user_locations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provinceId: uuid('province_id')
      .notNull()
      .references(() => provinces.id, { onDelete: 'restrict' }),
    districtId: uuid('district_id')
      .notNull()
      .references(() => districts.id, { onDelete: 'restrict' }),
    isActive: boolean('is_active').notNull().default(true),
    selectedAt: timestamp('selected_at', { withTimezone: true }).notNull().defaultNow(),
    changedAt: timestamp('changed_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('user_locations_one_active_uidx')
      .on(table.userId)
      .where(sql`${table.isActive} = true`),
    index('user_locations_user_id_idx').on(table.userId),
    index('user_locations_province_district_idx').on(table.provinceId, table.districtId),
  ],
);

export const userLocationHistory = pgTable(
  'user_location_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    previousProvinceId: uuid('previous_province_id').references(() => provinces.id, {
      onDelete: 'restrict',
    }),
    previousDistrictId: uuid('previous_district_id').references(() => districts.id, {
      onDelete: 'restrict',
    }),
    newProvinceId: uuid('new_province_id')
      .notNull()
      .references(() => provinces.id, { onDelete: 'restrict' }),
    newDistrictId: uuid('new_district_id')
      .notNull()
      .references(() => districts.id, { onDelete: 'restrict' }),
    reason: locationChangeReasonEnum('reason').notNull(),
    changedAt: timestamp('changed_at', { withTimezone: true }).notNull().defaultNow(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
  },
  (table) => [
    index('user_location_history_user_changed_idx').on(table.userId, table.changedAt),
    index('user_location_history_new_geo_idx').on(table.newProvinceId, table.newDistrictId),
  ],
);

export const userLocationChangeRequests = pgTable(
  'user_location_change_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    currentProvinceId: uuid('current_province_id')
      .notNull()
      .references(() => provinces.id, { onDelete: 'restrict' }),
    currentDistrictId: uuid('current_district_id')
      .notNull()
      .references(() => districts.id, { onDelete: 'restrict' }),
    requestedProvinceId: uuid('requested_province_id')
      .notNull()
      .references(() => provinces.id, { onDelete: 'restrict' }),
    requestedDistrictId: uuid('requested_district_id')
      .notNull()
      .references(() => districts.id, { onDelete: 'restrict' }),
    status: locationChangeRequestStatusEnum('status').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reviewedByUserId: uuid('reviewed_by').references(() => users.id, { onDelete: 'restrict' }),
    rejectionReason: varchar('rejection_reason', { length: 500 }),
  },
  (table) => [
    uniqueIndex('user_location_change_requests_one_pending_uidx')
      .on(table.userId)
      .where(sql`${table.status} = 'pending'`),
    index('user_location_change_requests_status_created_idx').on(table.status, table.createdAt),
    index('user_location_change_requests_user_created_idx').on(table.userId, table.createdAt),
    check(
      'user_location_change_requests_review_chk',
      sql`(
        (${table.status} = 'pending' AND ${table.reviewedAt} IS NULL AND ${table.reviewedByUserId} IS NULL)
        OR (${table.status} IN ('approved', 'rejected') AND ${table.reviewedAt} IS NOT NULL AND ${table.reviewedByUserId} IS NOT NULL)
        OR (${table.status} = 'cancelled' AND ${table.reviewedAt} IS NOT NULL AND ${table.reviewedByUserId} IS NULL)
      )`,
    ),
    check(
      'user_location_change_requests_rejection_reason_chk',
      sql`${table.status} = 'rejected' OR ${table.rejectionReason} IS NULL`,
    ),
    check(
      'user_location_change_requests_location_changed_chk',
      sql`${table.currentProvinceId} <> ${table.requestedProvinceId} OR ${table.currentDistrictId} <> ${table.requestedDistrictId}`,
    ),
  ],
);

export const platformRoleAssignments = pgTable(
  'platform_role_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: platformRoleEnum('role').notNull(),
    provinceId: uuid('province_id').references(() => provinces.id, { onDelete: 'restrict' }),
    districtId: uuid('district_id').references(() => districts.id, { onDelete: 'restrict' }),
    assignedByUserId: uuid('assigned_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (table) => [
    index('platform_roles_user_active_idx').on(table.userId, table.active),
    index('platform_roles_scope_idx').on(table.role, table.provinceId, table.districtId),
    check(
      'platform_roles_scope_chk',
      sql`
        (${table.role} = 'super_admin' AND ${table.provinceId} IS NULL AND ${table.districtId} IS NULL)
        OR (${table.role} = 'province_admin' AND ${table.provinceId} IS NOT NULL AND ${table.districtId} IS NULL)
        OR (${table.role} = 'district_admin' AND ${table.provinceId} IS NOT NULL AND ${table.districtId} IS NOT NULL)
      `,
    ),
    check(
      'platform_roles_no_self_assign_chk',
      sql`${table.assignedByUserId} IS NULL OR ${table.assignedByUserId} <> ${table.userId}`,
    ),
    // 0005_phase_09_groups.sql ile eklenen kısıt; şemada eksikti (drift).
    // `active = true ⇒ revoked_at IS NULL` garanti eder, böylece yalnızca `active`
    // filtreleyen sorgular da iptal edilmiş rolleri dışarıda bırakır.
    check(
      'platform_roles_revoked_active_chk',
      sql`(${table.active} = true AND ${table.revokedAt} IS NULL) OR (${table.active} = false)`,
    ),
  ],
);

export const groupCategories = pgTable(
  'group_categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: varchar('slug', { length: 80 }).notNull(),
    nameKey: varchar('name_key', { length: 120 }).notNull(),
    active: boolean('active').notNull().default(true),
    position: integer('position').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('group_categories_slug_uidx').on(table.slug),
    index('group_categories_active_position_idx').on(table.active, table.position),
    check('group_categories_slug_url_safe_chk', sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  ],
);

export const groups = pgTable(
  'groups',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    slug: varchar('slug', { length: 120 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    description: varchar('description', { length: 1000 }).notNull(),
    interestCategoryId: uuid('interest_category_id').references(() => interestCategories.id, {
      onDelete: 'set null',
    }),
    interestReviewRequired: boolean('interest_review_required').notNull().default(true),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => groupCategories.id, { onDelete: 'restrict' }),
    creatorUserId: uuid('creator_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    provinceId: uuid('province_id')
      .notNull()
      .references(() => provinces.id, { onDelete: 'restrict' }),
    districtId: uuid('district_id').references(() => districts.id, { onDelete: 'restrict' }),
    scope: groupScopeEnum('scope').notNull(),
    status: groupStatusEnum('status').notNull().default('draft'),
    memberCount: integer('member_count').notNull().default(0),
    postCount: integer('post_count').notNull().default(0),
    avatarKey: varchar('avatar_key', { length: 512 }),
    coverKey: varchar('cover_key', { length: 512 }),
    rejectionReason: varchar('rejection_reason', { length: 1000 }),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    approvedByUserId: uuid('approved_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('groups_public_id_uidx').on(table.publicId),
    uniqueIndex('groups_slug_uidx').on(table.slug),
    index('groups_visible_province_idx').on(table.provinceId, table.status, table.createdAt),
    index('groups_visible_district_idx').on(
      table.provinceId,
      table.districtId,
      table.status,
      table.createdAt,
    ),
    index('groups_creator_status_idx').on(table.creatorUserId, table.status, table.createdAt),
    index('groups_category_idx').on(table.categoryId, table.status, table.createdAt),
    index('groups_interest_category_idx').on(table.interestCategoryId, table.status),
    check('groups_slug_url_safe_chk', sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    check(
      'groups_scope_district_consistency_chk',
      sql`(${table.scope} = 'province' AND ${table.districtId} IS NULL) OR (${table.scope} = 'district' AND ${table.districtId} IS NOT NULL)`,
    ),
    check('groups_member_count_nonnegative_chk', sql`${table.memberCount} >= 0`),
    check('groups_post_count_nonnegative_chk', sql`${table.postCount} >= 0`),
  ],
);

export const groupStatusHistory = pgTable(
  'group_status_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    fromStatus: groupStatusEnum('from_status'),
    toStatus: groupStatusEnum('to_status').notNull(),
    actorUserId: uuid('actor_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    reason: varchar('reason', { length: 1000 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('group_status_history_group_created_idx').on(table.groupId, table.createdAt)],
);

export const groupMemberships = pgTable(
  'group_memberships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: groupMembershipRoleEnum('role').notNull().default('member'),
    status: groupMembershipStatusEnum('status').notNull().default('active'),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('group_memberships_one_active_uidx')
      .on(table.groupId, table.userId)
      .where(sql`${table.status} = 'active'`),
    index('group_memberships_group_status_idx').on(table.groupId, table.status, table.role),
    index('group_memberships_user_status_idx').on(table.userId, table.status, table.joinedAt),
    check(
      'group_memberships_ended_status_chk',
      sql`(${table.status} = 'active' AND ${table.endedAt} IS NULL) OR (${table.status} <> 'active' AND ${table.endedAt} IS NOT NULL)`,
    ),
  ],
);

export const groupBans = pgTable(
  'group_bans',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    bannedByUserId: uuid('banned_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    reason: varchar('reason', { length: 1000 }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    liftedAt: timestamp('lifted_at', { withTimezone: true }),
    liftedByUserId: uuid('lifted_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('group_bans_active_uidx')
      .on(table.groupId, table.userId)
      .where(sql`${table.liftedAt} IS NULL`),
    index('group_bans_group_created_idx').on(table.groupId, table.createdAt),
    check(
      'group_bans_expiry_chk',
      sql`${table.expiresAt} IS NULL OR ${table.expiresAt} > ${table.createdAt}`,
    ),
    check(
      'group_bans_lifted_chk',
      sql`(${table.liftedAt} IS NULL AND ${table.liftedByUserId} IS NULL) OR (${table.liftedAt} IS NOT NULL AND ${table.liftedByUserId} IS NOT NULL)`,
    ),
  ],
);

export const groupModerationActions = pgTable(
  'group_moderation_actions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    actorUserId: uuid('actor_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    action: varchar('action', { length: 80 }).notNull(),
    targetType: varchar('target_type', { length: 40 }).notNull(),
    targetRef: varchar('target_ref', { length: 120 }),
    reason: varchar('reason', { length: 1000 }),
    metadata: jsonb('metadata'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('group_moderation_actions_group_created_idx').on(table.groupId, table.createdAt),
  ],
);

export const groupChannels = pgTable(
  'group_channels',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    slug: varchar('slug', { length: 32 }).notNull(),
    name: varchar('name', { length: 40 }).notNull(),
    topic: varchar('topic', { length: 240 }),
    status: groupChannelStatusEnum('status').notNull().default('active'),
    isDefault: boolean('is_default').notNull().default(false),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }),
    lastMessagePreview: varchar('last_message_preview', { length: 240 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('group_channels_public_id_uidx').on(table.publicId),
    uniqueIndex('group_channels_group_slug_uidx').on(table.groupId, table.slug),
    index('group_channels_group_status_idx').on(table.groupId, table.status, table.slug),
    check('group_channels_slug_chk', sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  ],
);

export const groupChannelMessages = pgTable(
  'group_channel_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    channelId: uuid('channel_id')
      .notNull()
      .references(() => groupChannels.id, { onDelete: 'cascade' }),
    senderUserId: uuid('sender_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    replyToMessageId: uuid('reply_to_message_id'),
    body: varchar('body', { length: 2000 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    deletedByUserId: uuid('deleted_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [
    uniqueIndex('group_channel_messages_public_id_uidx').on(table.publicId),
    index('group_channel_messages_channel_created_idx').on(
      table.channelId,
      table.createdAt,
      table.id,
    ),
    index('group_channel_messages_reply_idx').on(table.replyToMessageId),
    foreignKey({
      columns: [table.replyToMessageId],
      foreignColumns: [table.id],
      name: 'group_channel_messages_reply_to_message_id_fk',
    }).onDelete('set null'),
    check('group_channel_messages_body_not_blank_chk', sql`length(trim(${table.body})) > 0`),
  ],
);

export const groupChannelReads = pgTable(
  'group_channel_reads',
  {
    channelId: uuid('channel_id')
      .notNull()
      .references(() => groupChannels.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    lastReadAt: timestamp('last_read_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('group_channel_reads_pk').on(table.channelId, table.userId),
    index('group_channel_reads_user_idx').on(table.userId, table.lastReadAt),
  ],
);

export const communityRoleApplications = pgTable(
  'community_role_applications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: communityRoleEnum('role').notNull(),
    groupId: uuid('group_id').references(() => groups.id, { onDelete: 'cascade' }),
    provinceId: uuid('province_id').references(() => provinces.id, { onDelete: 'restrict' }),
    districtId: uuid('district_id').references(() => districts.id, { onDelete: 'restrict' }),
    statement: varchar('statement', { length: 2000 }).notNull(),
    experience: varchar('experience', { length: 2000 }),
    status: communityApplicationStatusEnum('status').notNull().default('pending'),
    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reviewReason: varchar('review_reason', { length: 1000 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('community_role_applications_public_id_uidx').on(table.publicId),
    index('community_role_applications_status_created_idx').on(
      table.status,
      table.createdAt,
      table.publicId,
    ),
    index('community_role_applications_user_idx').on(table.userId, table.createdAt),
    check('community_applications_statement_chk', sql`length(trim(${table.statement})) >= 20`),
    check(
      'community_applications_scope_chk',
      sql`
        (${table.role} = 'group_representative' AND ${table.groupId} IS NOT NULL AND ${table.provinceId} IS NULL AND ${table.districtId} IS NULL)
        OR (${table.role} = 'province_representative' AND ${table.groupId} IS NULL AND ${table.provinceId} IS NOT NULL AND ${table.districtId} IS NULL)
        OR (${table.role} = 'district_representative' AND ${table.groupId} IS NULL AND ${table.provinceId} IS NOT NULL AND ${table.districtId} IS NOT NULL)
      `,
    ),
  ],
);

export const communityRoleAssignments = pgTable(
  'community_role_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: communityRoleEnum('role').notNull(),
    previousGroupRole: groupMembershipRoleEnum('previous_group_role'),
    groupRoleManaged: boolean('group_role_managed'),
    groupId: uuid('group_id').references(() => groups.id, { onDelete: 'cascade' }),
    provinceId: uuid('province_id').references(() => provinces.id, { onDelete: 'restrict' }),
    districtId: uuid('district_id').references(() => districts.id, { onDelete: 'restrict' }),
    assignedByUserId: uuid('assigned_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    applicationId: uuid('application_id').references(() => communityRoleApplications.id, {
      onDelete: 'set null',
    }),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('community_role_assignments_public_id_uidx').on(table.publicId),
    index('community_role_assignments_geo_idx').on(
      table.role,
      table.provinceId,
      table.districtId,
      table.active,
    ),
    check(
      'community_assignments_scope_chk',
      sql`
        (${table.role} = 'group_representative' AND ${table.groupId} IS NOT NULL AND ${table.provinceId} IS NULL AND ${table.districtId} IS NULL)
        OR (${table.role} = 'province_representative' AND ${table.groupId} IS NULL AND ${table.provinceId} IS NOT NULL AND ${table.districtId} IS NULL)
        OR (${table.role} = 'district_representative' AND ${table.groupId} IS NULL AND ${table.provinceId} IS NOT NULL AND ${table.districtId} IS NOT NULL)
      `,
    ),
    check(
      'community_assignments_no_self_assign_chk',
      sql`${table.assignedByUserId} IS NULL OR ${table.assignedByUserId} <> ${table.userId}`,
    ),
  ],
);

export const interestCategories = pgTable(
  'interest_categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    slug: varchar('slug', { length: 80 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    description: varchar('description', { length: 500 }),
    active: boolean('active').notNull().default(true),
    position: integer('position').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('interest_categories_public_id_uidx').on(table.publicId),
    uniqueIndex('interest_categories_slug_uidx').on(table.slug),
    check('interest_categories_slug_chk', sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  ],
);

export const interests = pgTable(
  'interests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => interestCategories.id, { onDelete: 'restrict' }),
    slug: varchar('slug', { length: 80 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    active: boolean('active').notNull().default(true),
    mandatory: boolean('mandatory').notNull().default(false),
    groupAdminOnly: boolean('group_admin_only').notNull().default(false),
    position: integer('position').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('interests_public_id_uidx').on(table.publicId),
    uniqueIndex('interests_slug_uidx').on(table.slug),
    check('interests_mandatory_active_chk', sql`not ${table.mandatory} or ${table.active}`),
    index('interests_category_position_idx').on(table.categoryId, table.active, table.position),
    check('interests_slug_chk', sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  ],
);

export const groupInterestLinks = pgTable(
  'group_interest_links',
  {
    adminAssigned: boolean('admin_assigned').notNull().default(false),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    interestId: uuid('interest_id')
      .notNull()
      .references(() => interests.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.groupId, table.interestId] }),
    index('group_interest_links_interest_idx').on(table.interestId, table.groupId),
  ],
);

export const userInterests = pgTable(
  'user_interests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    interestId: uuid('interest_id')
      .notNull()
      .references(() => interests.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('user_interests_user_interest_uidx').on(table.userId, table.interestId),
    index('user_interests_interest_idx').on(table.interestId),
  ],
);

export const surveyQuestions = pgTable(
  'survey_questions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    version: integer('version').notNull().default(1),
    slug: varchar('slug', { length: 80 }).notNull(),
    prompt: varchar('prompt', { length: 240 }).notNull(),
    helpText: varchar('help_text', { length: 500 }),
    kind: surveyQuestionKindEnum('kind').notNull().default('multi_select'),
    required: boolean('required').notNull().default(true),
    active: boolean('active').notNull().default(true),
    position: integer('position').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('survey_questions_public_id_uidx').on(table.publicId),
    uniqueIndex('survey_questions_slug_version_uidx').on(table.slug, table.version),
    index('survey_questions_active_position_idx').on(table.active, table.position),
    check('survey_questions_prompt_chk', sql`length(trim(${table.prompt})) >= 8`),
  ],
);

export const surveyOptions = pgTable(
  'survey_options',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    questionId: uuid('question_id')
      .notNull()
      .references(() => surveyQuestions.id, { onDelete: 'restrict' }),
    label: varchar('label', { length: 120 }).notNull(),
    active: boolean('active').notNull().default(true),
    position: integer('position').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('survey_options_public_id_uidx').on(table.publicId),
    index('survey_options_question_position_idx').on(
      table.questionId,
      table.active,
      table.position,
    ),
    check('survey_options_label_chk', sql`length(trim(${table.label})) >= 2`),
  ],
);

export const surveyOptionInterestWeights = pgTable(
  'survey_option_interest_weights',
  {
    optionId: uuid('option_id')
      .notNull()
      .references(() => surveyOptions.id, { onDelete: 'cascade' }),
    interestId: uuid('interest_id')
      .notNull()
      .references(() => interests.id, { onDelete: 'cascade' }),
    weightMillis: integer('weight_millis').notNull(),
  },
  (table) => [
    uniqueIndex('survey_option_interest_weights_pk').on(table.optionId, table.interestId),
    check('survey_option_weight_chk', sql`${table.weightMillis} BETWEEN -1000 AND 1000`),
  ],
);

export const userSurveyAnswers = pgTable(
  'user_survey_answers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    questionId: uuid('question_id')
      .notNull()
      .references(() => surveyQuestions.id, { onDelete: 'restrict' }),
    optionId: uuid('option_id')
      .notNull()
      .references(() => surveyOptions.id, { onDelete: 'restrict' }),
    answeredAt: timestamp('answered_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('user_survey_answers_unique').on(table.userId, table.questionId, table.optionId),
    index('user_survey_answers_user_idx').on(table.userId, table.answeredAt),
  ],
);

export const userInterestScores = pgTable(
  'user_interest_scores',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    interestId: uuid('interest_id')
      .notNull()
      .references(() => interests.id, { onDelete: 'cascade' }),
    scoreMillis: integer('score_millis').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('user_interest_scores_pk').on(table.userId, table.interestId),
    index('user_interest_scores_user_score_idx').on(table.userId, table.scoreMillis),
    check('user_interest_scores_range_chk', sql`${table.scoreMillis} BETWEEN -1000 AND 1000`),
  ],
);

export const recommendationFeedback = pgTable(
  'recommendation_feedback',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    entityType: recommendationEntityTypeEnum('entity_type').notNull(),
    entityPublicId: uuid('entity_public_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('recommendation_feedback_unique').on(
      table.userId,
      table.entityType,
      table.entityPublicId,
    ),
    index('recommendation_feedback_user_idx').on(table.userId, table.createdAt),
  ],
);

export const eventCategories = pgTable(
  'event_categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: varchar('slug', { length: 80 }).notNull(),
    nameKey: varchar('name_key', { length: 120 }).notNull(),
    active: boolean('active').notNull().default(true),
    position: integer('position').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('event_categories_slug_uidx').on(table.slug),
    uniqueIndex('event_categories_name_normalized_uidx').on(sql`lower(btrim(${table.nameKey}))`),
    index('event_categories_active_position_idx').on(table.active, table.position),
    check('event_categories_slug_url_safe_chk', sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  ],
);

export const events = pgTable(
  'events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    slug: varchar('slug', { length: 140 }).notNull(),
    title: varchar('title', { length: 160 }).notNull(),
    description: varchar('description', { length: 2000 }).notNull(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => eventCategories.id, { onDelete: 'restrict' }),
    organizerType: eventOrganizerTypeEnum('organizer_type').notNull(),
    organizerUserId: uuid('organizer_user_id').references(() => users.id, { onDelete: 'restrict' }),
    organizerGroupId: uuid('organizer_group_id').references(() => groups.id, {
      onDelete: 'restrict',
    }),
    provinceId: uuid('province_id')
      .notNull()
      .references(() => provinces.id, { onDelete: 'restrict' }),
    districtId: uuid('district_id').references(() => districts.id, { onDelete: 'restrict' }),
    scope: eventScopeEnum('scope').notNull(),
    eventType: eventTypeEnum('event_type').notNull().default('scheduled'),
    status: eventStatusEnum('status').notNull().default('draft'),
    hostingMode: eventHostingModeEnum('hosting_mode').notNull().default('direct_venue'),
    isFree: boolean('is_free').notNull().default(true),
    capacity: integer('capacity').notNull(),
    confirmedCount: integer('confirmed_count').notNull().default(0),
    waitlistCount: integer('waitlist_count').notNull().default(0),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    registrationDeadline: timestamp('registration_deadline', { withTimezone: true }).notNull(),
    venueName: varchar('venue_name', { length: 160 }),
    addressText: varchar('address_text', { length: 500 }),
    mapsUrl: varchar('maps_url', { length: 500 }),
    summary: varchar('summary', { length: 280 }),
    agendaText: varchar('agenda_text', { length: 4000 }),
    participantNotes: varchar('participant_notes', { length: 2000 }),
    contactName: varchar('contact_name', { length: 120 }),
    contactPhone: varchar('contact_phone', { length: 40 }),
    contactEmail: varchar('contact_email', { length: 320 }),
    contactUrl: varchar('contact_url', { length: 500 }),
    publicParticipantList: boolean('public_participant_list').notNull().default(false),
    gpsAttendance: jsonb('gps_attendance').$type<{
      latitude: number;
      longitude: number;
      radius: 50 | 100 | 250;
      mode: 'gps' | 'gps_qr';
    }>(),
    attendanceMode: eventAttendanceModeEnum('attendance_mode').notNull().default('self_present'),
    rejectionReason: varchar('rejection_reason', { length: 1000 }),
    coverKey: varchar('cover_key', { length: 512 }),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    approvedByUserId: uuid('approved_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancellationReason: varchar('cancellation_reason', { length: 1000 }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('events_public_id_uidx').on(table.publicId),
    uniqueIndex('events_slug_uidx').on(table.slug),
    index('events_visible_province_idx').on(
      table.provinceId,
      table.status,
      table.startsAt,
      table.publicId,
    ),
    index('events_visible_district_idx').on(
      table.provinceId,
      table.districtId,
      table.status,
      table.startsAt,
      table.publicId,
    ),
    index('events_organizer_user_idx').on(table.organizerUserId, table.status, table.createdAt),
    index('events_organizer_group_idx').on(table.organizerGroupId, table.status, table.createdAt),
    index('events_category_idx').on(table.categoryId, table.status, table.startsAt),
    index('events_hosting_mode_status_idx').on(
      table.hostingMode,
      table.status,
      table.startsAt,
      table.publicId,
    ),
    index('events_published_starts_idx')
      .on(table.startsAt)
      .where(sql`${table.status} = 'published'`),
    check('events_slug_url_safe_chk', sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    check(
      'events_time_order_chk',
      sql`(${table.eventType} = 'scheduled' AND ${table.endsAt} > ${table.startsAt})
        OR (${table.eventType} = 'instant' AND ${table.endsAt} >= ${table.startsAt})`,
    ),
    check(
      'events_registration_deadline_chk',
      sql`(${table.eventType} = 'scheduled' AND ${table.registrationDeadline} <= ${table.startsAt})
        OR (${table.eventType} = 'instant' AND ${table.registrationDeadline} = ${table.endsAt})`,
    ),
    check('events_capacity_positive_chk', sql`${table.capacity} > 0`),
    check(
      'events_counts_nonnegative_chk',
      sql`${table.confirmedCount} >= 0 AND ${table.waitlistCount} >= 0`,
    ),
    check('events_free_only_chk', sql`${table.isFree} = true`),
    check(
      'events_hosting_venue_consistency_chk',
      sql`(${table.hostingMode} = 'no_venue' AND ${table.venueName} IS NULL)
        OR (${table.hostingMode} = 'direct_venue' AND char_length(btrim(${table.venueName})) > 0)
        OR (${table.hostingMode} IN ('hosting_offers', 'sealed_hosting_bid'))`,
    ),
    check(
      'events_scope_district_consistency_chk',
      sql`(${table.scope} = 'province' AND ${table.districtId} IS NULL) OR (${table.scope} = 'district' AND ${table.districtId} IS NOT NULL)`,
    ),
  ],
);

export const eventHostingSettings = pgTable(
  'event_hosting_settings',
  {
    id: boolean('id').primaryKey().notNull().default(true),
    smallMeetingMax: integer('small_meeting_max').notNull().default(9),
    hostingOffersMax: integer('hosting_offers_max').notNull().default(24),
    sealedBidSuggestedMin: integer('sealed_bid_suggested_min').notNull().default(25),
    sealedBidMinRegistrations: integer('sealed_bid_min_registrations').notNull().default(25),
    updatedByUserId: uuid('updated_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('event_hosting_settings_singleton_chk', sql`${table.id}`),
    check(
      'event_hosting_settings_values_chk',
      sql`${table.smallMeetingMax} >= 0
        AND ${table.hostingOffersMax} >= 0
        AND ${table.sealedBidSuggestedMin} >= 0
        AND ${table.sealedBidMinRegistrations} >= 0`,
    ),
  ],
);

export const eventStatusHistory = pgTable(
  'event_status_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    fromStatus: eventStatusEnum('from_status'),
    toStatus: eventStatusEnum('to_status').notNull(),
    actorUserId: uuid('actor_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    reason: varchar('reason', { length: 1000 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('event_status_history_event_created_idx').on(table.eventId, table.createdAt)],
);

export const eventParticipations = pgTable(
  'event_participations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'restrict' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    status: eventParticipationStatusEnum('status').notNull(),
    waitlistPosition: integer('waitlist_position'),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    checkedInAt: timestamp('checked_in_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('event_participations_public_id_uidx').on(table.publicId),
    uniqueIndex('event_participations_one_active_user_uidx')
      .on(table.eventId, table.userId)
      .where(sql`${table.status} IN ('confirmed', 'waitlisted', 'checked_in')`),
    index('event_participations_event_status_idx').on(
      table.eventId,
      table.status,
      table.joinedAt,
      table.publicId,
    ),
    index('event_participations_user_status_idx').on(table.userId, table.status, table.joinedAt),
    index('event_participations_user_active_idx')
      .on(table.userId, table.status)
      .where(sql`${table.status} IN ('confirmed', 'checked_in')`),
  ],
);

export const eventTickets = pgTable(
  'event_tickets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'restrict' }),
    participationId: uuid('participation_id')
      .notNull()
      .references(() => eventParticipations.id, { onDelete: 'restrict' }),
    tokenHash: varchar('token_hash', { length: 128 }).notNull(),
    issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokeReason: varchar('revoke_reason', { length: 500 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('event_tickets_public_id_uidx').on(table.publicId),
    uniqueIndex('event_tickets_token_hash_uidx').on(table.tokenHash),
    uniqueIndex('event_tickets_one_active_participation_uidx')
      .on(table.participationId)
      .where(sql`${table.usedAt} IS NULL AND ${table.revokedAt} IS NULL`),
    index('event_tickets_owner_idx').on(table.eventId, table.participationId),
  ],
);

export const eventCheckInSessions = pgTable(
  'event_check_in_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'restrict' }),
    officialHostAssignmentId: uuid('official_host_assignment_id'),
    openedByUserId: uuid('opened_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    openedAt: timestamp('opened_at', { withTimezone: true }).notNull().defaultNow(),
    closesAt: timestamp('closes_at', { withTimezone: true }).notNull(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    kind: eventCheckInSessionKindEnum('kind').notNull().default('ticket_scan'),
    codeHash: varchar('code_hash', { length: 128 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('event_check_in_sessions_public_id_uidx').on(table.publicId),
    index('event_check_in_sessions_event_open_idx').on(
      table.eventId,
      table.closedAt,
      table.closesAt,
    ),
    index('event_check_in_sessions_official_host_idx').on(table.officialHostAssignmentId),
    uniqueIndex('event_check_in_sessions_open_shared_code_uidx')
      .on(table.eventId)
      .where(sql`${table.kind} = 'shared_code' AND ${table.closedAt} IS NULL`),
    check('event_check_in_sessions_close_order_chk', sql`${table.closesAt} > ${table.openedAt}`),
  ],
);

export const eventCheckIns = pgTable(
  'event_check_ins',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'restrict' }),
    officialHostAssignmentId: uuid('official_host_assignment_id'),
    participationId: uuid('participation_id')
      .notNull()
      .references(() => eventParticipations.id, { onDelete: 'restrict' }),
    ticketId: uuid('ticket_id').references(() => eventTickets.id, { onDelete: 'restrict' }),
    checkInSessionId: uuid('check_in_session_id').references(() => eventCheckInSessions.id, {
      onDelete: 'restrict',
    }),
    checkedInByUserId: uuid('checked_in_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    checkedInAt: timestamp('checked_in_at', { withTimezone: true }).notNull().defaultNow(),
    attendanceLevel: eventAttendanceLevelEnum('attendance_level').notNull().default('verified'),
    verificationSource: eventVerificationSourceEnum('verification_source')
      .notNull()
      .default('ticket_scan'),
    selfPresentAt: timestamp('self_present_at', { withTimezone: true }),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    verifiedByUserId: uuid('verified_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('event_check_ins_participation_uidx').on(table.participationId),
    uniqueIndex('event_check_ins_ticket_uidx')
      .on(table.ticketId)
      .where(sql`${table.ticketId} IS NOT NULL`),
    index('event_check_ins_event_created_idx').on(table.eventId, table.createdAt),
    index('event_check_ins_event_level_idx').on(table.eventId, table.attendanceLevel),
    index('event_check_ins_official_host_idx').on(table.officialHostAssignmentId),
  ],
);

export const organizations = pgTable(
  'organizations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    type: organizationTypeEnum('type').notNull(),
    legalName: varchar('legal_name', { length: 160 }).notNull(),
    registrationNumber: varchar('registration_number', { length: 80 }),
    taxNumberHash: varchar('tax_number_hash', { length: 128 }),
    status: organizationStatusEnum('status').notNull().default('draft'),
    ownerUserId: uuid('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    rejectionReason: varchar('rejection_reason', { length: 1000 }),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    approvedByUserId: uuid('approved_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('organizations_public_id_uidx').on(table.publicId),
    index('organizations_owner_status_idx').on(table.ownerUserId, table.status, table.createdAt),
    index('organizations_status_type_idx').on(table.status, table.type, table.submittedAt),
  ],
);

export const organizationProfiles = pgTable(
  'organization_profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    publicId: uuid('public_id').defaultRandom().notNull(),
    slug: varchar('slug', { length: 160 }).notNull(),
    displayName: varchar('display_name', { length: 160 }).notNull(),
    description: varchar('description', { length: 2000 }),
    provinceId: uuid('province_id')
      .notNull()
      .references(() => provinces.id, { onDelete: 'restrict' }),
    districtId: uuid('district_id')
      .notNull()
      .references(() => districts.id, { onDelete: 'restrict' }),
    addressText: varchar('address_text', { length: 500 }),
    publicPhone: varchar('public_phone', { length: 40 }),
    publicEmail: varchar('public_email', { length: 320 }),
    websiteUrl: varchar('website_url', { length: 500 }),
    logoKey: varchar('logo_key', { length: 512 }),
    coverKey: varchar('cover_key', { length: 512 }),
    status: organizationStatusEnum('status').notNull().default('draft'),
    rejectionReason: varchar('rejection_reason', { length: 1000 }),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    approvedByUserId: uuid('approved_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    followerCount: integer('follower_count').notNull().default(0),
    maxCapacity: integer('max_capacity'),
    hasInternet: boolean('has_internet').notNull().default(false),
    serviceType: businessServiceTypeEnum('service_type'),
    smokingAllowed: boolean('smoking_allowed').notNull().default(false),
    hasKidsArea: boolean('has_kids_area').notNull().default(false),
    hasAlcoholService: boolean('has_alcohol_service').notNull().default(false),
    hasAirConditioning: boolean('has_air_conditioning').notNull().default(false),
    hasMusic: boolean('has_music').notNull().default(false),
    customFacilities: jsonb('custom_facilities').$type<string[]>().notNull().default([]),
    facilitiesUpdatedAt: timestamp('facilities_updated_at', { withTimezone: true }),
    openingHours: jsonb('opening_hours').$type<Record<string, unknown> | null>(),
    verified: boolean('verified').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('organization_profiles_public_id_uidx').on(table.publicId),
    uniqueIndex('organization_profiles_slug_uidx').on(table.slug),
    index('organization_profiles_visible_province_idx').on(
      table.provinceId,
      table.status,
      table.createdAt,
      table.publicId,
    ),
    index('organization_profiles_visible_district_idx').on(
      table.provinceId,
      table.districtId,
      table.status,
      table.createdAt,
      table.publicId,
    ),
    index('organization_profiles_org_status_idx').on(
      table.organizationId,
      table.status,
      table.createdAt,
    ),
    check(
      'organization_profiles_slug_url_safe_chk',
      sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`,
    ),
    check('organization_profiles_follower_count_nonnegative_chk', sql`${table.followerCount} >= 0`),
    check(
      'organization_profiles_max_capacity_range_chk',
      sql`${table.maxCapacity} IS NULL OR (${table.maxCapacity} > 0 AND ${table.maxCapacity} <= 100000)`,
    ),
  ],
);

export const recommendationCampaignCategories = pgTable('recommendation_campaign_categories', {
  id: uuid('id').defaultRandom().primaryKey(),
  category: promoCampaignCategoryEnum('category').notNull().unique(),
});

export const recommendationInterestLinks = pgTable(
  'recommendation_interest_links',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    interestId: uuid('interest_id')
      .notNull()
      .references(() => interests.id, { onDelete: 'cascade' }),
    eventCategoryId: uuid('event_category_id').references(() => eventCategories.id, {
      onDelete: 'cascade',
    }),
    groupCategoryId: uuid('group_category_id').references(() => groupCategories.id, {
      onDelete: 'cascade',
    }),
    campaignCategoryId: uuid('campaign_category_id').references(
      () => recommendationCampaignCategories.id,
      { onDelete: 'cascade' },
    ),
    businessProfileId: uuid('business_profile_id').references(() => organizationProfiles.id, {
      onDelete: 'cascade',
    }),
  },
  (table) => [
    check(
      'recommendation_interest_links_one_target',
      sql`num_nonnulls(${table.eventCategoryId}, ${table.groupCategoryId}, ${table.campaignCategoryId}, ${table.businessProfileId}) = 1`,
    ),
    uniqueIndex('recommendation_interest_links_event_uidx').on(
      table.eventCategoryId,
      table.interestId,
    ),
    uniqueIndex('recommendation_interest_links_group_uidx').on(
      table.groupCategoryId,
      table.interestId,
    ),
    uniqueIndex('recommendation_interest_links_campaign_uidx').on(
      table.campaignCategoryId,
      table.interestId,
    ),
    uniqueIndex('recommendation_interest_links_business_uidx').on(
      table.businessProfileId,
      table.interestId,
    ),
    index('recommendation_interest_links_interest_idx').on(table.interestId),
  ],
);

export const organizationAmenities = pgTable(
  'organization_amenities',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: varchar('slug', { length: 80 }).notNull(),
    nameKey: varchar('name_key', { length: 160 }).notNull(),
    active: boolean('active').notNull().default(true),
    position: integer('position').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('organization_amenities_slug_uidx').on(table.slug),
    index('organization_amenities_active_idx').on(table.active, table.position, table.slug),
    check('organization_amenities_slug_safe_chk', sql`${table.slug} ~ '^[a-z0-9]+(_[a-z0-9]+)*$'`),
  ],
);

export const organizationProfileAmenities = pgTable(
  'organization_profile_amenities',
  {
    organizationProfileId: uuid('organization_profile_id')
      .notNull()
      .references(() => organizationProfiles.id, { onDelete: 'cascade' }),
    amenityId: uuid('amenity_id')
      .notNull()
      .references(() => organizationAmenities.id, { onDelete: 'restrict' }),
    declaredAt: timestamp('declared_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('organization_profile_amenities_pk').on(
      table.organizationProfileId,
      table.amenityId,
    ),
    index('organization_profile_amenities_amenity_idx').on(
      table.amenityId,
      table.organizationProfileId,
    ),
  ],
);

export const organizationDocuments = pgTable(
  'organization_documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id').references(() => organizationProfiles.id, {
      onDelete: 'cascade',
    }),
    documentType: organizationDocumentTypeEnum('document_type').notNull(),
    storageKey: varchar('storage_key', { length: 512 }).notNull(),
    mimeType: varchar('mime_type', { length: 128 }).notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    sha256: varchar('sha256', { length: 64 }).notNull(),
    status: organizationDocumentStatusEnum('status').notNull().default('pending'),
    uploadedByUserId: uuid('uploaded_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    rejectionReason: varchar('rejection_reason', { length: 1000 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('organization_documents_public_id_uidx').on(table.publicId),
    uniqueIndex('organization_documents_storage_key_uidx').on(table.storageKey),
    index('organization_documents_org_status_idx').on(
      table.organizationId,
      table.status,
      table.createdAt,
    ),
    index('organization_documents_profile_status_idx').on(
      table.profileId,
      table.status,
      table.createdAt,
    ),
    check('organization_documents_size_bytes_chk', sql`${table.sizeBytes} > 0`),
    check(
      'organization_documents_mime_chk',
      sql`${table.mimeType} IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')`,
    ),
    check('organization_documents_sha256_chk', sql`${table.sha256} ~ '^[a-f0-9]{64}$'`),
  ],
);

export const organizationMemberships = pgTable(
  'organization_memberships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id').references(() => organizationProfiles.id, {
      onDelete: 'cascade',
    }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: organizationMembershipRoleEnum('role').notNull(),
    status: organizationMembershipStatusEnum('status').notNull().default('active'),
    invitedByUserId: uuid('invited_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    approvedByUserId: uuid('approved_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('organization_memberships_one_active_scope_uidx')
      .on(table.organizationId, table.profileId, table.userId)
      .where(sql`${table.status} = 'active'`),
    index('organization_memberships_org_user_status_idx').on(
      table.organizationId,
      table.userId,
      table.status,
    ),
    index('organization_memberships_profile_user_status_idx').on(
      table.profileId,
      table.userId,
      table.status,
    ),
    check(
      'organization_memberships_owner_org_only_chk',
      sql`${table.role} <> 'owner' OR ${table.profileId} IS NULL`,
    ),
    check(
      'organization_memberships_revoked_status_chk',
      sql`(${table.status} = 'revoked' AND ${table.revokedAt} IS NOT NULL) OR (${table.status} <> 'revoked')`,
    ),
  ],
);

export const organizationInvitations = pgTable(
  'organization_invitations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id').references(() => organizationProfiles.id, {
      onDelete: 'cascade',
    }),
    emailNormalized: varchar('email_normalized', { length: 320 }).notNull(),
    role: organizationMembershipRoleEnum('role').notNull(),
    tokenHash: varchar('token_hash', { length: 128 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    invitedByUserId: uuid('invited_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('organization_invitations_public_id_uidx').on(table.publicId),
    uniqueIndex('organization_invitations_token_hash_uidx').on(table.tokenHash),
    index('organization_invitations_org_active_idx').on(
      table.organizationId,
      table.emailNormalized,
      table.expiresAt,
    ),
    check('organization_invitations_no_owner_chk', sql`${table.role} <> 'owner'`),
  ],
);

export const organizationStatusHistory = pgTable(
  'organization_status_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id').references(() => organizations.id, {
      onDelete: 'cascade',
    }),
    profileId: uuid('profile_id').references(() => organizationProfiles.id, {
      onDelete: 'cascade',
    }),
    fromStatus: organizationStatusEnum('from_status'),
    toStatus: organizationStatusEnum('to_status').notNull(),
    actorUserId: uuid('actor_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    reason: varchar('reason', { length: 1000 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('organization_status_history_org_created_idx').on(table.organizationId, table.createdAt),
    index('organization_status_history_profile_created_idx').on(table.profileId, table.createdAt),
    check(
      'organization_status_history_target_chk',
      sql`(${table.organizationId} IS NOT NULL) OR (${table.profileId} IS NOT NULL)`,
    ),
  ],
);

export const organizationFollows = pgTable(
  'organization_follows',
  {
    organizationProfileId: uuid('organization_profile_id')
      .notNull()
      .references(() => organizationProfiles.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('organization_follows_profile_user_uidx').on(
      table.organizationProfileId,
      table.userId,
    ),
    index('organization_follows_user_created_idx').on(table.userId, table.createdAt),
  ],
);

export const posts = pgTable(
  'posts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    authorUserId: uuid('author_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    groupId: uuid('group_id').references(() => groups.id, { onDelete: 'set null' }),
    organizationId: uuid('organization_id').references(() => organizations.id, {
      onDelete: 'set null',
    }),
    eventId: uuid('event_id').references(() => events.id, { onDelete: 'restrict' }),
    interestId: uuid('interest_id').references(() => interests.id, { onDelete: 'set null' }),
    showInFeed: boolean('show_in_feed').notNull().default(true),
    provinceId: uuid('province_id')
      .notNull()
      .references(() => provinces.id, { onDelete: 'restrict' }),
    districtId: uuid('district_id').references(() => districts.id, { onDelete: 'restrict' }),
    scope: postScopeEnum('scope').notNull(),
    visibility: postVisibilityEnum('visibility').notNull().default('public'),
    kind: postKindEnum('kind').notNull().default('standard'),
    originalPostId: uuid('original_post_id'),
    body: varchar('body', { length: 2000 }),
    likeCount: integer('like_count').notNull().default(0),
    commentCount: integer('comment_count').notNull().default(0),
    status: postStatusEnum('status').notNull().default('published'),
    publishedAt: timestamp('published_at', { withTimezone: true }).notNull().defaultNow(),
    editedAt: timestamp('edited_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('posts_public_id_uidx').on(table.publicId),
    uniqueIndex('posts_author_original_repost_uidx')
      .on(table.authorUserId, table.originalPostId)
      .where(
        sql`${table.kind} = 'repost' AND ${table.originalPostId} IS NOT NULL AND ${table.status} = 'published'`,
      ),
    index('posts_author_created_idx').on(table.authorUserId, table.createdAt),
    index('posts_original_post_idx').on(table.originalPostId),
    index('posts_group_feed_idx').on(
      table.groupId,
      table.status,
      table.publishedAt,
      table.publicId,
    ),
    index('posts_organization_feed_idx').on(
      table.organizationId,
      table.status,
      table.publishedAt,
      table.publicId,
    ),
    index('posts_event_feed_idx').on(
      table.eventId,
      table.status,
      table.publishedAt,
      table.publicId,
    ),
    index('posts_author_event_idx').on(table.authorUserId, table.eventId, table.createdAt),
    index('posts_feed_province_idx').on(
      table.provinceId,
      table.status,
      table.publishedAt,
      table.id,
    ),
    index('posts_feed_district_idx').on(
      table.provinceId,
      table.districtId,
      table.status,
      table.publishedAt,
      table.id,
    ),
    check(
      'posts_scope_district_consistency_chk',
      sql`(${table.scope} = 'province' AND ${table.districtId} IS NULL) OR (${table.scope} = 'district' AND ${table.districtId} IS NOT NULL)`,
    ),
    check(
      'posts_deleted_status_consistency_chk',
      sql`(${table.status} = 'deleted' AND ${table.deletedAt} IS NOT NULL) OR (${table.status} <> 'deleted')`,
    ),
    check('posts_like_count_nonnegative_chk', sql`${table.likeCount} >= 0`),
    check('posts_comment_count_nonnegative_chk', sql`${table.commentCount} >= 0`),
    check(
      'posts_repost_consistency_chk',
      sql`(${table.kind} = 'repost' AND ${table.originalPostId} IS NOT NULL) OR (${table.kind} <> 'repost' AND ${table.originalPostId} IS NULL)`,
    ),
    index('posts_interest_feed_idx').on(
      table.interestId,
      table.status,
      table.publishedAt,
      table.id,
    ),
  ],
);

export const boostedPosts = pgTable(
  'boosted_posts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    packageType: varchar('package_type', { length: 16 }).notNull(),
    participationCost: integer('participation_cost').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull().defaultNow(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('boosted_posts_active_post_uidx')
      .on(table.postId)
      .where(sql`${table.active} = true`),
    index('boosted_posts_active_window_idx').on(table.active, table.endsAt),
    index('boosted_posts_organization_idx').on(table.organizationId, table.createdAt),
    check('boosted_posts_package_chk', sql`${table.packageType} in ('1_day', '7_days')`),
    check('boosted_posts_window_chk', sql`${table.endsAt} > ${table.startsAt}`),
    check('boosted_posts_cost_chk', sql`${table.participationCost} > 0`),
  ],
);

export const eventPostQuotas = pgTable(
  'event_post_quotas',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'restrict' }),
    consumedPostCount: integer('consumed_post_count').notNull().default(0),
    consumedFeedCount: integer('consumed_feed_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.eventId], name: 'event_post_quotas_pk' }),
    index('event_post_quotas_event_idx').on(table.eventId),
    check(
      'event_post_quotas_post_count_chk',
      sql`${table.consumedPostCount} >= 0 AND ${table.consumedPostCount} <= 3`,
    ),
    check(
      'event_post_quotas_feed_count_chk',
      sql`${table.consumedFeedCount} >= 0 AND ${table.consumedFeedCount} <= 2`,
    ),
    check(
      'event_post_quotas_feed_lte_post_chk',
      sql`${table.consumedFeedCount} <= ${table.consumedPostCount}`,
    ),
  ],
);

export const postFriendTags = pgTable(
  'post_friend_tags',
  {
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    taggedUserId: uuid('tagged_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.postId, table.taggedUserId], name: 'post_friend_tags_pk' }),
    index('post_friend_tags_user_idx').on(table.taggedUserId, table.createdAt),
  ],
);

export const postBusinessTags = pgTable(
  'post_business_tags',
  {
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    organizationProfileId: uuid('organization_profile_id')
      .notNull()
      .references(() => organizationProfiles.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      columns: [table.postId, table.organizationProfileId],
      name: 'post_business_tags_pk',
    }),
    index('post_business_tags_profile_idx').on(table.organizationProfileId, table.createdAt),
  ],
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    recipientUserId: uuid('recipient_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    type: notificationTypeEnum('type').notNull(),
    entityType: notificationEntityTypeEnum('entity_type'),
    entityPublicId: uuid('entity_public_id'),
    titleKey: varchar('title_key', { length: 160 }).notNull(),
    messageKey: varchar('message_key', { length: 160 }).notNull(),
    metadataJson: jsonb('metadata_json').notNull().default({}),
    dedupeKey: varchar('dedupe_key', { length: 240 }).notNull(),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('notifications_public_id_uidx').on(table.publicId),
    uniqueIndex('notifications_dedupe_uidx').on(table.recipientUserId, table.dedupeKey),
    index('notifications_recipient_created_idx').on(
      table.recipientUserId,
      table.createdAt,
      table.publicId,
    ),
    index('notifications_recipient_unread_idx')
      .on(table.recipientUserId, table.createdAt)
      .where(sql`${table.readAt} IS NULL`),
  ],
);

export const notificationPreferences = pgTable('notification_preferences', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  friendRequestReceived: boolean('friend_request_received').notNull().default(true),
  friendRequestAccepted: boolean('friend_request_accepted').notNull().default(true),
  postLiked: boolean('post_liked').notNull().default(true),
  postCommented: boolean('post_commented').notNull().default(true),
  postMentioned: boolean('post_mentioned').notNull().default(true),
  commentMentioned: boolean('comment_mentioned').notNull().default(true),
  groupMembership: boolean('group_membership').notNull().default(true),
  eventUpdate: boolean('event_update').notNull().default(true),
  organizationApproval: boolean('organization_approval').notNull().default(true),
  organizationUpdates: boolean('organization_updates').notNull().default(true),
  adApproval: boolean('ad_approval').notNull().default(true),
  auctionResult: boolean('auction_result').notNull().default(true),
  eftUpdate: boolean('eft_update').notNull().default(true),
  premiumUpdate: boolean('premium_update').notNull().default(true),
  moderationUpdate: boolean('moderation_update').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const postLikes = pgTable(
  'post_likes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('post_likes_post_user_uidx').on(table.postId, table.userId),
    index('post_likes_post_id_idx').on(table.postId),
    index('post_likes_user_id_idx').on(table.userId),
  ],
);

export const postComments = pgTable(
  'post_comments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    authorUserId: uuid('author_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    clientMutationId: uuid('client_mutation_id'),
    body: varchar('body', { length: 1000 }).notNull(),
    status: postCommentStatusEnum('status').notNull().default('published'),
    editedAt: timestamp('edited_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('post_comments_public_id_uidx').on(table.publicId),
    uniqueIndex('post_comments_post_author_client_mutation_uidx')
      .on(table.postId, table.authorUserId, table.clientMutationId)
      .where(sql`${table.clientMutationId} IS NOT NULL`),
    index('post_comments_post_created_idx').on(
      table.postId,
      table.status,
      table.createdAt,
      table.id,
    ),
    index('post_comments_author_user_id_idx').on(table.authorUserId),
    check('post_comments_body_not_blank_chk', sql`length(btrim(${table.body})) > 0`),
    check(
      'post_comments_deleted_status_consistency_chk',
      sql`(${table.status} = 'deleted' AND ${table.deletedAt} IS NOT NULL) OR (${table.status} <> 'deleted')`,
    ),
  ],
);

export const postMedia = pgTable(
  'post_media',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    storageKey: varchar('storage_key', { length: 512 }).notNull(),
    mediaType: postMediaTypeEnum('media_type').notNull(),
    mimeType: varchar('mime_type', { length: 128 }).notNull(),
    width: integer('width'),
    height: integer('height'),
    sizeBytes: integer('size_bytes').notNull(),
    position: integer('position').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('post_media_storage_key_uidx').on(table.storageKey),
    uniqueIndex('post_media_post_position_uidx').on(table.postId, table.position),
    index('post_media_post_id_idx').on(table.postId),
    check('post_media_position_chk', sql`${table.position} >= 0 AND ${table.position} < 4`),
    check('post_media_size_bytes_chk', sql`${table.sizeBytes} > 0`),
    check(
      'post_media_dimensions_chk',
      sql`
      (${table.width} IS NULL AND ${table.height} IS NULL)
      OR (${table.width} > 0 AND ${table.height} > 0)
    `,
    ),
    check(
      'post_media_image_mime_chk',
      sql`${table.mimeType} IN ('image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm')`,
    ),
  ],
);

export const postMediaUploads = pgTable(
  'post_media_uploads',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUserId: uuid('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    storageKey: varchar('storage_key', { length: 512 }).notNull(),
    mediaType: postMediaTypeEnum('media_type').notNull(),
    mimeType: varchar('mime_type', { length: 128 }).notNull(),
    width: integer('width'),
    height: integer('height'),
    sizeBytes: integer('size_bytes').notNull(),
    hasAudio: boolean('has_audio'),
    status: postMediaUploadStatusEnum('status').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    attachedAt: timestamp('attached_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('post_media_uploads_storage_key_uidx').on(table.storageKey),
    index('post_media_uploads_owner_status_idx').on(table.ownerUserId, table.status),
    index('post_media_uploads_created_idx').on(table.createdAt),
    check('post_media_uploads_size_bytes_chk', sql`${table.sizeBytes} > 0`),
    check(
      'post_media_uploads_image_mime_chk',
      sql`${table.mimeType} IN ('image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm')`,
    ),
  ],
);

export const localReporters = pgTable(
  'local_reporters',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    provinceId: uuid('province_id')
      .notNull()
      .references(() => provinces.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 16 }).notNull(),
    grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.provinceId] }),
    check('local_reporters_status_check', sql`${t.status} IN ('active','revoked')`),
  ],
);

export const editorialAiSettings = pgTable(
  'editorial_ai_settings',
  {
    id: integer('id').primaryKey().default(1),
    enabled: boolean('enabled').notNull().default(false),
    encryptedKey: text('encrypted_key'),
    apiBaseUrl: varchar('api_base_url', { length: 512 })
      .notNull()
      .default('https://openrouter.ai/api/v1'),
    automationLeaseId: uuid('automation_lease_id'),
    automationLeaseUntil: timestamp('automation_lease_until', { withTimezone: true }),
    textModel: varchar('text_model', { length: 160 }).notNull().default('openai/gpt-4.1-mini'),
    imageModel: varchar('image_model', { length: 160 })
      .notNull()
      .default('black-forest-labs/flux.2-pro'),
    rules: varchar('rules', { length: 4000 }).notNull().default(''),
    sourceHosts: text('source_hosts').array(),
    publisherUserId: uuid('publisher_user_id').references(() => users.id, { onDelete: 'set null' }),
    version: integer('version').notNull().default(1),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('editorial_ai_settings_id_check', sql`${table.id} = 1`),
    check('editorial_ai_settings_version_check', sql`${table.version} > 0`),
  ],
);

export const editorialAiAgents = pgTable(
  'editorial_ai_agents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: varchar('name', { length: 100 }).notNull(),
    sourceUrl: varchar('source_url', { length: 2048 }).notNull(),
    provinceId: uuid('province_id')
      .notNull()
      .references(() => provinces.id, { onDelete: 'restrict' }),
    districtId: uuid('district_id').references(() => districts.id, { onDelete: 'restrict' }),
    publisherUserId: uuid('publisher_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    category: varchar('category', { length: 24 }).notNull(),
    textModel: varchar('text_model', { length: 160 }).notNull(),
    imageModel: varchar('image_model', { length: 160 }).notNull(),
    rules: text('rules').notNull().default(''),
    enabled: boolean('enabled').notNull().default(false),
    activatedAt: timestamp('activated_at', { withTimezone: true }),
    nextScanAt: timestamp('next_scan_at', { withTimezone: true }).notNull().defaultNow(),
    lastScanAt: timestamp('last_scan_at', { withTimezone: true }),
    lastPublishedAt: timestamp('last_published_at', { withTimezone: true }),
    lastResult: varchar('last_result', { length: 80 }),
    version: integer('version').notNull().default(1),
    actorUserId: uuid('actor_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    index('editorial_ai_agents_scan_idx')
      .on(table.nextScanAt, table.id)
      .where(sql`${table.enabled}`),
    index('editorial_ai_agents_publisher_idx').on(
      table.publisherUserId,
      table.provinceId,
      table.districtId,
    ),
    check(
      'editorial_ai_agents_category_check',
      sql`${table.category} IN ('news', 'announcements', 'culture', 'sports', 'community')`,
    ),
    check('editorial_ai_agents_version_check', sql`${table.version} > 0`),
    check(
      'editorial_ai_agents_check',
      sql`NOT ${table.enabled} OR ${table.activatedAt} IS NOT NULL`,
    ),
  ],
);

export const editorialAiAgentSkips = pgTable(
  'editorial_ai_agent_skips',
  {
    agentId: uuid('agent_id')
      .notNull()
      .references(() => editorialAiAgents.id, { onDelete: 'cascade' }),
    agentVersion: integer('agent_version').notNull(),
    sourceUrl: varchar('source_url', { length: 2048 }).notNull(),
    skippedAt: timestamp('skipped_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.agentId, table.agentVersion, table.sourceUrl] })],
);

export const editorialNews = pgTable(
  'editorial_news',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    publicId: uuid('public_id').notNull().unique().defaultRandom(),
    slug: varchar('slug', { length: 180 }).notNull().unique(),
    provinceId: uuid('province_id')
      .notNull()
      .references(() => provinces.id, { onDelete: 'restrict' }),
    districtId: uuid('district_id').references(() => districts.id, { onDelete: 'restrict' }),
    agentId: uuid('agent_id').references(() => editorialAiAgents.id, { onDelete: 'restrict' }),
    sourcePublishedAt: timestamp('source_published_at', { withTimezone: true }),
    sourceStorySignature: jsonb('source_story_signature'),
    sourceStoryHash: text('source_story_hash'),
    sourceUrl: text('source_url').notNull(),
    sourceName: varchar('source_name', { length: 160 }).notNull(),
    postId: uuid('post_id')
      .unique()
      .references(() => posts.id, { onDelete: 'set null' }),
    imageStorageKey: varchar('image_storage_key', { length: 512 }),
    imageGenerated: boolean('image_generated').notNull().default(true),
    imageWidth: integer('image_width'),
    imageHeight: integer('image_height'),
    imageSizeBytes: integer('image_size_bytes'),
    aiSettingsVersion: integer('ai_settings_version'),
    title: varchar('title', { length: 140 }).notNull(),
    summary: varchar('summary', { length: 320 }).notNull(),
    body: varchar('body', { length: 6000 }).notNull(),
    category: varchar('category', { length: 24 }).notNull(),
    status: varchar('status', { length: 16 }).notNull().default('draft'),
    version: integer('version').notNull().default(1),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    updatedByUserId: uuid('updated_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('editorial_news_province_source_unique').on(table.provinceId, table.sourceUrl),
    check(
      'editorial_news_category_check',
      sql`${table.category} IN ('news', 'announcements', 'culture', 'sports', 'community')`,
    ),
    check(
      'editorial_news_status_check',
      sql`${table.status} IN ('draft', 'published', 'withdrawn')`,
    ),
    check('editorial_news_version_check', sql`${table.version} > 0`),
    check(
      'editorial_news_image_metadata_check',
      sql`
      (${table.imageStorageKey} IS NULL AND ${table.imageWidth} IS NULL AND ${table.imageHeight} IS NULL
        AND ${table.imageSizeBytes} IS NULL AND ${table.aiSettingsVersion} IS NULL) OR
      (${table.imageStorageKey} IS NOT NULL AND ${table.imageWidth} IS NOT NULL AND ${table.imageWidth} > 0
        AND ${table.imageHeight} IS NOT NULL AND ${table.imageHeight} > 0 AND ${table.imageSizeBytes} IS NOT NULL
        AND ${table.imageSizeBytes} > 0 AND ${table.aiSettingsVersion} IS NOT NULL AND ${table.aiSettingsVersion} > 0)
    `,
    ),
    check(
      'editorial_news_publication_date',
      sql`${table.status} <> 'published' OR ${table.publishedAt} IS NOT NULL`,
    ),
    index('editorial_news_public_order_idx')
      .on(table.publishedAt.desc(), table.publicId.desc())
      .where(sql`${table.status} = 'published'`),
    index('editorial_news_province_order_idx')
      .on(table.provinceId, table.publishedAt.desc(), table.publicId.desc())
      .where(sql`${table.status} = 'published'`),
    index('editorial_news_story_date_idx')
      .on(sql`coalesce(${table.sourcePublishedAt}, ${table.publishedAt})`)
      .where(sql`${table.publishedAt} IS NOT NULL`),
    index('editorial_news_story_hash_idx')
      .on(table.sourceStoryHash)
      .where(sql`${table.publishedAt} IS NOT NULL AND ${table.sourceStoryHash} IS NOT NULL`),
    index('editorial_news_published_source_idx')
      .on(table.sourceUrl)
      .where(sql`${table.publishedAt} IS NOT NULL`),
  ],
);

export const localNews = pgTable(
  'local_news',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').notNull().defaultRandom().unique(),
    publicSlug: text('public_slug').unique(),
    publicPublishedAt: timestamp('public_published_at', { withTimezone: true }),
    authorUserId: uuid('author_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    provinceId: uuid('province_id')
      .notNull()
      .references(() => provinces.id, { onDelete: 'restrict' }),
    districtId: uuid('district_id')
      .notNull()
      .references(() => districts.id, { onDelete: 'restrict' }),
    postId: uuid('post_id')
      .unique()
      .references(() => posts.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 24 }).notNull().default('pending'),
    currentRevision: integer('current_revision').notNull().default(1),
    publishedRevision: integer('published_revision'),
    firstApprovedAt: timestamp('first_approved_at', { withTimezone: true }),
    reason: varchar('reason', { length: 1000 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('local_news_author_created_idx').on(t.authorUserId, t.createdAt),
    index('local_news_review_idx').on(t.provinceId, t.districtId, t.status, t.createdAt),
    index('local_news_approvals_idx')
      .on(t.authorUserId, t.provinceId)
      .where(sql`${t.firstApprovedAt} IS NOT NULL`),
    check(
      'local_news_status_check',
      sql`${t.status} IN ('pending','approved','rejected','changes_requested','removed')`,
    ),
    check('local_news_current_revision_check', sql`${t.currentRevision} > 0`),
    check('local_news_published_revision_check', sql`${t.publishedRevision} > 0`),
  ],
);

export const localNewsRevisions = pgTable(
  'local_news_revisions',
  {
    newsId: uuid('news_id')
      .notNull()
      .references(() => localNews.id, { onDelete: 'restrict' }),
    revision: integer('revision').notNull(),
    title: varchar('title', { length: 140 }).notNull(),
    body: varchar('body', { length: 1800 }).notNull(),
    originalMediaConfirmed: boolean('original_media_confirmed').notNull(),
    publicArchive: boolean('public_archive').notNull().default(false),
    category: varchar('category', { length: 24 }).notNull().default('news'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.newsId, t.revision] }),
    check('local_news_revisions_revision_check', sql`${t.revision} > 0`),
    check('local_news_revisions_original_media_confirmed_check', sql`${t.originalMediaConfirmed}`),
    check(
      'local_news_revisions_category_check',
      sql`${t.category} IN ('news', 'announcements', 'culture', 'sports', 'community')`,
    ),
  ],
);

export const localNewsRevisionMedia = pgTable(
  'local_news_revision_media',
  {
    newsId: uuid('news_id').notNull(),
    revision: integer('revision').notNull(),
    uploadId: uuid('upload_id')
      .notNull()
      .references(() => postMediaUploads.id, { onDelete: 'restrict' }),
    sortOrder: integer('sort_order').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.newsId, t.revision, t.uploadId] }),
    unique('local_news_revision_media_news_id_revision_sort_order_key').on(
      t.newsId,
      t.revision,
      t.sortOrder,
    ),
    foreignKey({
      columns: [t.newsId, t.revision],
      foreignColumns: [localNewsRevisions.newsId, localNewsRevisions.revision],
    }).onDelete('restrict'),
  ],
);

export const localNewsHistory = pgTable(
  'local_news_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    newsId: uuid('news_id').references(() => localNews.id, { onDelete: 'restrict' }),
    actorUserId: uuid('actor_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    targetUserId: uuid('target_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    provinceId: uuid('province_id')
      .notNull()
      .references(() => provinces.id, { onDelete: 'restrict' }),
    action: varchar('action', { length: 64 }).notNull(),
    revision: integer('revision'),
    reason: varchar('reason', { length: 1000 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('local_news_history_news_idx').on(t.newsId, t.createdAt)],
);

export const postPolls = pgTable(
  'post_polls',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    question: varchar('question', { length: 240 }),
    closesAt: timestamp('closes_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('post_polls_public_id_uidx').on(table.publicId),
    uniqueIndex('post_polls_post_uidx').on(table.postId),
    check(
      'post_polls_closes_future_chk',
      sql`${table.closesAt} IS NULL OR ${table.closesAt} > ${table.createdAt}`,
    ),
  ],
);

export const postPollOptions = pgTable(
  'post_poll_options',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    pollId: uuid('poll_id')
      .notNull()
      .references(() => postPolls.id, { onDelete: 'cascade' }),
    body: varchar('body', { length: 160 }).notNull(),
    position: integer('position').notNull(),
    voteCount: integer('vote_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('post_poll_options_public_id_uidx').on(table.publicId),
    uniqueIndex('post_poll_options_poll_position_uidx').on(table.pollId, table.position),
    uniqueIndex('post_poll_options_poll_body_uidx').on(table.pollId, table.body),
    check('post_poll_options_position_chk', sql`${table.position} >= 0 AND ${table.position} < 6`),
    check('post_poll_options_vote_count_chk', sql`${table.voteCount} >= 0`),
    check('post_poll_options_body_not_blank_chk', sql`length(btrim(${table.body})) > 0`),
  ],
);

export const postPollVotes = pgTable(
  'post_poll_votes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    pollId: uuid('poll_id')
      .notNull()
      .references(() => postPolls.id, { onDelete: 'cascade' }),
    optionId: uuid('option_id')
      .notNull()
      .references(() => postPollOptions.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('post_poll_votes_poll_user_uidx').on(table.pollId, table.userId),
    index('post_poll_votes_option_idx').on(table.optionId),
  ],
);

export const contentMentions = pgTable(
  'content_mentions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    entityType: contentMentionEntityTypeEnum('entity_type').notNull(),
    entityId: uuid('entity_id').notNull(),
    mentionedUserId: uuid('mentioned_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('content_mentions_unique_uidx').on(
      table.entityType,
      table.entityId,
      table.mentionedUserId,
    ),
    index('content_mentions_mentioned_idx').on(table.mentionedUserId, table.createdAt),
  ],
);

export const stories = pgTable(
  'stories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provinceId: uuid('province_id')
      .notNull()
      .references(() => provinces.id, { onDelete: 'restrict' }),
    districtId: uuid('district_id')
      .notNull()
      .references(() => districts.id, { onDelete: 'restrict' }),
    visibility: storyVisibilityEnum('visibility').notNull().default('public'),
    text: varchar('text', { length: 240 }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('stories_public_id_uidx').on(table.publicId),
    index('stories_scope_active_idx')
      .on(table.provinceId, table.districtId, table.expiresAt, table.createdAt)
      .where(sql`${table.deletedAt} IS NULL`),
    index('stories_user_created_idx').on(table.userId, table.createdAt),
    index('stories_archive_idx')
      .on(table.userId, table.archivedAt, table.createdAt)
      .where(sql`${table.deletedAt} IS NULL`),
    check('stories_expiry_chk', sql`${table.expiresAt} > ${table.createdAt}`),
  ],
);

export const storyMedia = pgTable(
  'story_media',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    storyId: uuid('story_id')
      .notNull()
      .references(() => stories.id, { onDelete: 'cascade' }),
    storageKey: varchar('storage_key', { length: 512 }).notNull(),
    mediaType: storyMediaTypeEnum('media_type').notNull(),
    mimeType: varchar('mime_type', { length: 128 }).notNull(),
    width: integer('width'),
    height: integer('height'),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('story_media_story_uidx').on(table.storyId),
    uniqueIndex('story_media_storage_key_uidx').on(table.storageKey),
    check('story_media_size_bytes_chk', sql`${table.sizeBytes} > 0`),
    check(
      'story_media_image_mime_chk',
      sql`${table.mimeType} IN ('image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm')`,
    ),
  ],
);

export const storyViews = pgTable(
  'story_views',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    storyId: uuid('story_id')
      .notNull()
      .references(() => stories.id, { onDelete: 'cascade' }),
    viewerUserId: uuid('viewer_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('story_views_story_viewer_uidx').on(table.storyId, table.viewerUserId),
    index('story_views_story_created_idx').on(table.storyId, table.createdAt),
  ],
);

export const storyLikes = pgTable(
  'story_likes',
  {
    storyId: uuid('story_id')
      .notNull()
      .references(() => stories.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Composite primary key: bir kullanıcı bir hikayeyi yalnızca bir kez beğenebilir.
    primaryKey({ columns: [table.storyId, table.userId] }),
    index('story_likes_user_created_idx').on(table.userId, table.createdAt),
  ],
);

export const eventAuctions = pgTable(
  'event_auctions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'restrict' }),
    mode: eventHostingModeEnum('mode').notNull().default('sealed_hosting_bid'),
    financialModel: varchar('financial_model', { length: 30 }).notNull().default('legacy_money'),
    requiredParticipationCredits: integer('required_participation_credits'),
    participationLockedAt: timestamp('participation_locked_at', { withTimezone: true }),
    participationRound: integer('participation_round').notNull().default(1),
    status: auctionStatusEnum('status').notNull().default('draft'),
    approvalStatus: varchar('approval_status', { length: 30 })
      .notNull()
      .default('pending_approval'),
    approvalReason: varchar('approval_reason', { length: 1000 }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    provinceId: uuid('province_id')
      .notNull()
      .references(() => provinces.id, { onDelete: 'restrict' }),
    districtId: uuid('district_id').references(() => districts.id, { onDelete: 'restrict' }),
    scope: auctionScopeEnum('scope').notNull(),
    minimumCapacity: integer('minimum_capacity').notNull(),
    minimumRegistrationCount: integer('minimum_registration_count').notNull(),
    opensAt: timestamp('opens_at', { withTimezone: true }).notNull(),
    closesAt: timestamp('closes_at', { withTimezone: true }).notNull(),
    paymentWindowHours: integer('payment_window_hours').notNull().default(24),
    organizationDescription: varchar('organization_description', { length: 8000 }),
    requiredFacilities: jsonb('required_facilities')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    selectedBidId: uuid('selected_bid_id'),
    winnerSelectedAt: timestamp('winner_selected_at', { withTimezone: true }),
    paymentDueAt: timestamp('payment_due_at', { withTimezone: true }),
    awardedAt: timestamp('awarded_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancellationReason: varchar('cancellation_reason', { length: 1000 }),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('event_auctions_public_id_uidx').on(table.publicId),
    uniqueIndex('event_auctions_id_event_uidx').on(table.id, table.eventId),
    index('event_auctions_event_mode_status_idx').on(
      table.eventId,
      table.mode,
      table.status,
      table.createdAt,
    ),
    index('event_auctions_status_time_idx').on(table.status, table.opensAt, table.closesAt),
    index('event_auctions_scope_idx').on(
      table.provinceId,
      table.districtId,
      table.status,
      table.closesAt,
      table.publicId,
    ),
    check('event_auctions_min_capacity_chk', sql`${table.minimumCapacity} > 0`),
    check(
      'event_auctions_approval_status_chk',
      sql`${table.approvalStatus} IN ('pending_approval', 'approved', 'changes_requested', 'rejected')`,
    ),
    check(
      'event_auctions_hosting_mode_chk',
      sql`${table.mode} IN ('hosting_offers', 'sealed_hosting_bid')`,
    ),
    check('event_auctions_min_registrations_chk', sql`${table.minimumRegistrationCount} >= 0`),
    check('event_auctions_time_order_chk', sql`${table.closesAt} > ${table.opensAt}`),
    check(
      'event_auctions_payment_window_chk',
      sql`${table.paymentWindowHours} > 0 AND ${table.paymentWindowHours} <= 168`,
    ),
  ],
);

export const auctionRequiredAmenities = pgTable(
  'auction_required_amenities',
  {
    auctionId: uuid('auction_id')
      .notNull()
      .references(() => eventAuctions.id, { onDelete: 'cascade' }),
    amenityId: uuid('amenity_id')
      .notNull()
      .references(() => organizationAmenities.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('auction_required_amenities_pk').on(table.auctionId, table.amenityId)],
);

export const auctionCodeHolderBenefits = pgTable(
  'auction_code_holder_benefits',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    auctionId: uuid('auction_id')
      .notNull()
      .references(() => eventAuctions.id, { onDelete: 'cascade' }),
    position: integer('position').notNull().default(0),
    title: varchar('title', { length: 160 }).notNull(),
    description: varchar('description', { length: 1000 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('auction_code_holder_benefits_auction_idx').on(table.auctionId, table.position, table.id),
    check('auction_code_holder_benefits_position_chk', sql`${table.position} >= 0`),
    check('auction_code_holder_benefits_title_chk', sql`char_length(btrim(${table.title})) > 0`),
    check(
      'auction_code_holder_benefits_description_chk',
      sql`char_length(btrim(${table.description})) > 0`,
    ),
  ],
);

export const auctionBids = pgTable(
  'auction_bids',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    auctionId: uuid('auction_id')
      .notNull()
      .references(() => eventAuctions.id, { onDelete: 'restrict' }),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'restrict' }),
    organizationProfileId: uuid('organization_profile_id')
      .notNull()
      .references(() => organizationProfiles.id, { onDelete: 'restrict' }),
    submittedByUserId: uuid('submitted_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    amountKurus: bigint('amount_kurus', { mode: 'bigint' }),
    participantBenefit: text('participant_benefit'),
    message: varchar('message', { length: 2000 }),
    offerTermsJson: jsonb('offer_terms_json')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    status: auctionBidStatusEnum('status').notNull().default('submitted'),
    revisionNumber: integer('revision_number').notNull().default(1),
    capacitySnapshot: integer('capacity_snapshot').notNull(),
    amenitySnapshotJson: jsonb('amenity_snapshot_json').notNull(),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    withdrawnAt: timestamp('withdrawn_at', { withTimezone: true }),
    disqualifiedAt: timestamp('disqualified_at', { withTimezone: true }),
    disqualificationReason: varchar('disqualification_reason', { length: 1000 }),
  },
  (table) => [
    uniqueIndex('auction_bids_public_id_uidx').on(table.publicId),
    uniqueIndex('auction_bids_id_auction_uidx').on(table.id, table.auctionId),
    uniqueIndex('auction_bids_round_profile_uidx').on(table.auctionId, table.organizationProfileId),
    uniqueIndex('auction_bids_id_round_profile_uidx').on(
      table.id,
      table.auctionId,
      table.organizationProfileId,
    ),
    foreignKey({
      name: 'auction_bids_round_event_fk',
      columns: [table.auctionId, table.eventId],
      foreignColumns: [eventAuctions.id, eventAuctions.eventId],
    }).onDelete('restrict'),
    index('auction_bids_auction_status_idx').on(
      table.auctionId,
      table.status,
      table.submittedAt,
      table.publicId,
    ),
    index('auction_bids_profile_idx').on(
      table.organizationProfileId,
      table.status,
      table.submittedAt,
    ),
    index('auction_bids_event_status_idx').on(
      table.eventId,
      table.status,
      table.submittedAt,
      table.publicId,
    ),
    check(
      'auction_bids_amount_nonnegative_chk',
      sql`${table.amountKurus} IS NULL OR ${table.amountKurus} >= 0`,
    ),
    check(
      'auction_bids_offer_terms_object_chk',
      sql`jsonb_typeof(${table.offerTermsJson}) = 'object'`,
    ),
    check('auction_bids_revision_positive_chk', sql`${table.revisionNumber} > 0`),
    check('auction_bids_capacity_snapshot_positive_chk', sql`${table.capacitySnapshot} > 0`),
  ],
);

export const auctionBidRevisions = pgTable(
  'auction_bid_revisions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bidId: uuid('bid_id')
      .notNull()
      .references(() => auctionBids.id, { onDelete: 'restrict' }),
    revisionNumber: integer('revision_number').notNull(),
    amountKurus: bigint('amount_kurus', { mode: 'bigint' }),
    capacitySnapshot: integer('capacity_snapshot').notNull(),
    amenitySnapshotJson: jsonb('amenity_snapshot_json').notNull(),
    participantBenefit: text('participant_benefit'),
    message: varchar('message', { length: 2000 }),
    offerTermsJson: jsonb('offer_terms_json')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    changedByUserId: uuid('changed_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    idempotencyKey: varchar('idempotency_key', { length: 160 }),
    requestHash: varchar('request_hash', { length: 128 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('auction_bid_revisions_bid_revision_uidx').on(table.bidId, table.revisionNumber),
    uniqueIndex('auction_bid_revisions_idempotency_uidx').on(table.bidId, table.idempotencyKey),
    index('auction_bid_revisions_bid_created_idx').on(table.bidId, table.createdAt),
    check(
      'auction_bid_revisions_amount_nonnegative_chk',
      sql`${table.amountKurus} IS NULL OR ${table.amountKurus} >= 0`,
    ),
    check(
      'auction_bid_revisions_offer_terms_object_chk',
      sql`jsonb_typeof(${table.offerTermsJson}) = 'object'`,
    ),
  ],
);

export const auctionPaymentObligations = pgTable('auction_payment_obligations', {
  id: uuid('id').defaultRandom().primaryKey(),
  publicId: uuid('public_id').defaultRandom().notNull(),
  auctionId: uuid('auction_id').notNull(),
  bidId: uuid('bid_id').notNull(),
  organizationProfileId: uuid('organization_profile_id')
    .notNull()
    .references(() => organizationProfiles.id, { onDelete: 'restrict' }),
  amountDueKurus: bigint('amount_due_kurus', { mode: 'bigint' }).notNull(),
  dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
  status: auctionPaymentObligationStatusEnum('status').notNull().default('pending'),
  confirmationMethod: auctionPaymentConfirmationMethodEnum('confirmation_method'),
  confirmedByUserId: uuid('confirmed_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  defaultedAt: timestamp('defaulted_at', { withTimezone: true }),
  ledgerTransactionId: uuid('ledger_transaction_id').references(() => ledgerTransactions.id, {
    onDelete: 'restrict',
  }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const auctionPenalties = pgTable('auction_penalties', {
  id: uuid('id').defaultRandom().primaryKey(),
  publicId: uuid('public_id').defaultRandom().notNull(),
  organizationProfileId: uuid('organization_profile_id')
    .notNull()
    .references(() => organizationProfiles.id, { onDelete: 'restrict' }),
  auctionId: uuid('auction_id')
    .notNull()
    .references(() => eventAuctions.id, { onDelete: 'restrict' }),
  bidId: uuid('bid_id').references(() => auctionBids.id, { onDelete: 'restrict' }),
  type: auctionPenaltyTypeEnum('type').notNull(),
  status: auctionPenaltyStatusEnum('status').notNull().default('active'),
  reason: varchar('reason', { length: 1000 }).notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull().defaultNow(),
  endsAt: timestamp('ends_at', { withTimezone: true }),
  createdByUserId: uuid('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  resolvedByUserId: uuid('resolved_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const auctionStatusHistory = pgTable('auction_status_history', {
  id: uuid('id').defaultRandom().primaryKey(),
  auctionId: uuid('auction_id')
    .notNull()
    .references(() => eventAuctions.id, { onDelete: 'restrict' }),
  fromStatus: auctionStatusEnum('from_status'),
  toStatus: auctionStatusEnum('to_status').notNull(),
  actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  reason: varchar('reason', { length: 1000 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const ledgerAccounts = pgTable(
  'ledger_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    ownerType: ledgerOwnerTypeEnum('owner_type').notNull(),
    ownerId: uuid('owner_id'),
    accountType: ledgerAccountTypeEnum('account_type').notNull(),
    currency: varchar('currency', { length: 3 }).notNull().default('TRY'),
    status: ledgerAccountStatusEnum('status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ledger_accounts_public_id_uidx').on(table.publicId),
    uniqueIndex('ledger_accounts_owner_type_currency_uidx').on(
      table.ownerType,
      table.ownerId,
      table.accountType,
      table.currency,
    ),
    check('ledger_accounts_currency_try_chk', sql`${table.currency} = 'TRY'`),
    check(
      'ledger_accounts_owner_consistency_chk',
      sql`(${table.ownerType} = 'platform' AND ${table.ownerId} IS NULL) OR (${table.ownerType} <> 'platform' AND ${table.ownerId} IS NOT NULL)`,
    ),
  ],
);

export const ledgerTransactions = pgTable(
  'ledger_transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    transactionType: varchar('transaction_type', { length: 80 }).notNull(),
    status: ledgerTransactionStatusEnum('status').notNull().default('posted'),
    correlationId: varchar('correlation_id', { length: 160 }).notNull(),
    idempotencyActorId: uuid('idempotency_actor_id'),
    idempotencyOperation: varchar('idempotency_operation', { length: 120 }).notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 180 }).notNull(),
    requestHash: varchar('request_hash', { length: 128 }).notNull(),
    descriptionCode: varchar('description_code', { length: 120 }).notNull(),
    reversedTransactionId: uuid('reversed_transaction_id'),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ledger_transactions_public_id_uidx').on(table.publicId),
    uniqueIndex('ledger_transactions_idempotency_uidx').on(
      table.idempotencyActorId,
      table.idempotencyOperation,
      table.idempotencyKey,
    ),
    uniqueIndex('ledger_transactions_reversal_once_uidx')
      .on(table.reversedTransactionId)
      .where(sql`${table.reversedTransactionId} IS NOT NULL`),
    index('ledger_transactions_created_idx').on(table.createdAt, table.publicId),
    check(
      'ledger_transactions_reversal_not_self_chk',
      sql`${table.reversedTransactionId} IS NULL OR ${table.reversedTransactionId} <> ${table.id}`,
    ),
  ],
);

export const ledgerEntries = pgTable(
  'ledger_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    transactionId: uuid('transaction_id')
      .notNull()
      .references(() => ledgerTransactions.id, { onDelete: 'restrict' }),
    accountId: uuid('account_id')
      .notNull()
      .references(() => ledgerAccounts.id, { onDelete: 'restrict' }),
    direction: ledgerEntryDirectionEnum('direction').notNull(),
    amountKurus: bigint('amount_kurus', { mode: 'bigint' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('ledger_entries_account_created_idx').on(table.accountId, table.createdAt),
    index('ledger_entries_transaction_idx').on(table.transactionId),
    check('ledger_entries_amount_positive_chk', sql`${table.amountKurus} > 0`),
  ],
);

export const eventHostAssignments = pgTable(
  'event_host_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'restrict' }),
    organizationProfileId: uuid('organization_profile_id')
      .notNull()
      .references(() => organizationProfiles.id, { onDelete: 'restrict' }),
    hostingRoundId: uuid('hosting_round_id'),
    sourceOfferId: uuid('source_offer_id'),
    assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
    assignedByUserId: uuid('assigned_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    status: eventHostAssignmentStatusEnum('status').notNull().default('active'),
    financialBidAmountKurus: bigint('financial_bid_amount_kurus', { mode: 'bigint' }),
    participantBenefitSnapshot: text('participant_benefit_snapshot'),
    reservedCapacitySnapshot: integer('reserved_capacity_snapshot').notNull(),
    requiredFacilitiesSnapshot: jsonb('required_facilities_snapshot')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    officialVenueSnapshot: jsonb('official_venue_snapshot')
      .$type<Record<string, unknown>>()
      .notNull(),
    relevantOfferTermsSnapshot: jsonb('relevant_offer_terms_snapshot')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    paymentState: eventHostPaymentStateEnum('payment_state').notNull().default('not_required'),
    auctionPaymentObligationId: uuid('auction_payment_obligation_id').references(
      () => auctionPaymentObligations.id,
      { onDelete: 'restrict' },
    ),
    paymentLedgerTransactionId: uuid('payment_ledger_transaction_id').references(
      () => ledgerTransactions.id,
      { onDelete: 'restrict' },
    ),
    refundLedgerTransactionId: uuid('refund_ledger_transaction_id').references(
      () => ledgerTransactions.id,
      { onDelete: 'restrict' },
    ),
    cancellationReason: varchar('cancellation_reason', { length: 1000 }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelledByUserId: uuid('cancelled_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    auditMetadata: jsonb('audit_metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('event_host_assignments_public_id_uidx').on(table.publicId),
    uniqueIndex('event_host_assignments_one_active_event_uidx')
      .on(table.eventId)
      .where(sql`${table.status} = 'active'`),
    uniqueIndex('event_host_assignments_payment_obligation_uidx')
      .on(table.auctionPaymentObligationId)
      .where(sql`${table.auctionPaymentObligationId} IS NOT NULL`),
    index('event_host_assignments_business_status_idx').on(
      table.organizationProfileId,
      table.status,
      table.assignedAt,
    ),
    index('event_host_assignments_round_status_idx').on(
      table.hostingRoundId,
      table.status,
      table.assignedAt,
    ),
    foreignKey({
      name: 'event_host_assignments_round_event_fk',
      columns: [table.hostingRoundId, table.eventId],
      foreignColumns: [eventAuctions.id, eventAuctions.eventId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'event_host_assignments_offer_round_business_fk',
      columns: [table.sourceOfferId, table.hostingRoundId, table.organizationProfileId],
      foreignColumns: [auctionBids.id, auctionBids.auctionId, auctionBids.organizationProfileId],
    }).onDelete('restrict'),
    check(
      'event_host_assignments_source_pair_chk',
      sql`(${table.hostingRoundId} IS NULL AND ${table.sourceOfferId} IS NULL)
        OR (${table.hostingRoundId} IS NOT NULL AND ${table.sourceOfferId} IS NOT NULL)`,
    ),
    check(
      'event_host_assignments_amount_nonnegative_chk',
      sql`${table.financialBidAmountKurus} IS NULL OR ${table.financialBidAmountKurus} >= 0`,
    ),
    check(
      'event_host_assignments_capacity_positive_chk',
      sql`${table.reservedCapacitySnapshot} > 0`,
    ),
    check(
      'event_host_assignments_snapshot_objects_chk',
      sql`jsonb_typeof(${table.requiredFacilitiesSnapshot}) = 'object'
        AND jsonb_typeof(${table.officialVenueSnapshot}) = 'object'
        AND jsonb_typeof(${table.relevantOfferTermsSnapshot}) = 'object'
        AND jsonb_typeof(${table.auditMetadata}) = 'object'`,
    ),
    check(
      'event_host_assignments_cancellation_consistency_chk',
      sql`(${table.status} = 'active' AND ${table.cancelledAt} IS NULL AND ${table.cancellationReason} IS NULL)
        OR (${table.status} IN ('cancelled', 'replaced') AND ${table.cancelledAt} IS NOT NULL AND ${table.cancellationReason} IS NOT NULL)`,
    ),
    check(
      'event_host_assignments_payment_requirement_chk',
      sql`(coalesce(${table.financialBidAmountKurus}, 0) = 0 AND ${table.paymentState} = 'not_required')
        OR (coalesce(${table.financialBidAmountKurus}, 0) > 0 AND ${table.paymentState} <> 'not_required')`,
    ),
  ],
);

export const eventHostProvisionalWinners = pgTable(
  'event_host_provisional_winners',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'restrict' }),
    organizationProfileId: uuid('organization_profile_id')
      .notNull()
      .references(() => organizationProfiles.id, { onDelete: 'restrict' }),
    hostingRoundId: uuid('hosting_round_id')
      .notNull()
      .references(() => eventAuctions.id, { onDelete: 'restrict' }),
    sourceBidId: uuid('source_bid_id')
      .notNull()
      .references(() => auctionBids.id, { onDelete: 'restrict' }),
    selectedByUserId: uuid('selected_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    financialBidAmountKurus: bigint('financial_bid_amount_kurus', { mode: 'bigint' }).notNull(),
    participantBenefitSnapshot: text('participant_benefit_snapshot').notNull(),
    reservedCapacitySnapshot: integer('reserved_capacity_snapshot').notNull(),
    requiredFacilitiesSnapshot: jsonb('required_facilities_snapshot')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    officialVenueSnapshot: jsonb('official_venue_snapshot')
      .$type<Record<string, unknown>>()
      .notNull(),
    relevantOfferTermsSnapshot: jsonb('relevant_offer_terms_snapshot')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    paymentState: eventHostPaymentStateEnum('payment_state').notNull().default('payment_pending'),
    auctionPaymentObligationId: uuid('auction_payment_obligation_id')
      .notNull()
      .references(() => auctionPaymentObligations.id, { onDelete: 'restrict' }),
    state: varchar('state', { length: 40 }).notNull().default('payment_pending'),
    selectionReason: varchar('selection_reason', { length: 1000 }).notNull(),
    auditMetadata: jsonb('audit_metadata').$type<Record<string, unknown>>().notNull().default({}),
    selectedAt: timestamp('selected_at', { withTimezone: true }).notNull().defaultNow(),
    promotedAt: timestamp('promoted_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('event_host_provisional_winners_public_id_uidx').on(table.publicId),
    uniqueIndex('event_host_provisional_winners_one_pending_round_uidx')
      .on(table.hostingRoundId)
      .where(sql`${table.state} = 'payment_pending'`),
    uniqueIndex('event_host_provisional_winners_bid_uidx').on(table.sourceBidId),
    uniqueIndex('event_host_provisional_winners_obligation_uidx').on(
      table.auctionPaymentObligationId,
    ),
    uniqueIndex('event_host_provisional_winners_one_pending_event_uidx')
      .on(table.eventId)
      .where(sql`${table.state} = 'payment_pending'`),
    index('event_host_provisional_winners_business_state_idx').on(
      table.organizationProfileId,
      table.state,
      table.selectedAt,
    ),
    foreignKey({
      name: 'event_host_provisional_winners_round_event_fk',
      columns: [table.hostingRoundId, table.eventId],
      foreignColumns: [eventAuctions.id, eventAuctions.eventId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'event_host_provisional_winners_bid_round_business_fk',
      columns: [table.sourceBidId, table.hostingRoundId, table.organizationProfileId],
      foreignColumns: [auctionBids.id, auctionBids.auctionId, auctionBids.organizationProfileId],
    }).onDelete('restrict'),
    check('event_host_provisional_winners_amount_chk', sql`${table.financialBidAmountKurus} > 0`),
    check(
      'event_host_provisional_winners_capacity_chk',
      sql`${table.reservedCapacitySnapshot} > 0`,
    ),
  ],
);

export const walletBalanceSnapshots = pgTable(
  'wallet_balance_snapshots',
  {
    accountId: uuid('account_id')
      .primaryKey()
      .references(() => ledgerAccounts.id, { onDelete: 'restrict' }),
    balanceKurus: bigint('balance_kurus', { mode: 'bigint' }).notNull().default(0n),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [check('wallet_balance_snapshots_nonnegative_chk', sql`${table.balanceKurus} >= 0`)],
);

export const bankTransferRequests = pgTable(
  'bank_transfer_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    amountKurus: bigint('amount_kurus', { mode: 'bigint' }).notNull(),
    referenceCode: varchar('reference_code', { length: 40 }).notNull(),
    status: bankTransferRequestStatusEnum('status').notNull().default('pending'),
    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    rejectionReason: varchar('rejection_reason', { length: 1000 }),
    ledgerTransactionId: uuid('ledger_transaction_id').references(() => ledgerTransactions.id, {
      onDelete: 'restrict',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('bank_transfer_requests_public_id_uidx').on(table.publicId),
    uniqueIndex('bank_transfer_requests_reference_code_uidx').on(table.referenceCode),
    index('bank_transfer_requests_user_created_idx').on(table.userId, table.createdAt),
    index('bank_transfer_requests_status_created_idx').on(table.status, table.createdAt),
    check('bank_transfer_requests_amount_positive_chk', sql`${table.amountKurus} > 0`),
  ],
);

export const paymentProviderConfigs = pgTable(
  'payment_provider_configs',
  {
    provider: paymentProviderEnum('provider').primaryKey(),
    enabled: boolean('enabled').notNull().default(false),
    environment: varchar('environment', { length: 20 }).notNull().default('test'),
    encryptedCredentials: text('encrypted_credentials').notNull().default(''),
    credentialVersion: integer('credential_version').notNull().default(0),
    updatedByUserId: uuid('updated_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('payment_provider_configs_environment_chk', sql`${table.environment} IN ('test','live')`),
  ],
);

export const shopierProducts = pgTable('shopier_products', {
  sku: varchar('sku', { length: 16 }).primaryKey(),
  quantity: integer('quantity').unique(),
  priceKurus: bigint('price_kurus', { mode: 'bigint' }),
  productId: varchar('product_id', { length: 40 }).unique(),
  creationStartedAt: timestamp('creation_started_at', { withTimezone: true }),
  creating: boolean('creating').notNull().default(false),
  syncedAt: timestamp('synced_at', { withTimezone: true }),
});
export const paymentIntents = pgTable(
  'payment_intents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'restrict' }),
    organizationProfileId: uuid('organization_profile_id').references(
      () => organizationProfiles.id,
      {
        onDelete: 'restrict',
      },
    ),
    auctionPaymentObligationId: uuid('auction_payment_obligation_id').references(
      () => auctionPaymentObligations.id,
      { onDelete: 'restrict' },
    ),
    provider: paymentProviderEnum('provider').notNull(),
    purpose: varchar('purpose', { length: 40 }).notNull(),
    productSnapshot: jsonb('product_snapshot').$type<Record<string, unknown>>(),
    providerPaymentId: varchar('provider_payment_id', { length: 180 }),
    amountKurus: bigint('amount_kurus', { mode: 'bigint' }).notNull(),
    currency: varchar('currency', { length: 3 }).notNull().default('TRY'),
    status: paymentIntentStatusEnum('status').notNull().default('created'),
    providerReference: varchar('provider_reference', { length: 180 }),
    redirectUrl: text('redirect_url'),
    ledgerTransactionId: uuid('ledger_transaction_id').references(() => ledgerTransactions.id, {
      onDelete: 'restrict',
    }),
    idempotencyKey: varchar('idempotency_key', { length: 180 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('payment_intents_public_id_uidx').on(table.publicId),
    uniqueIndex('payment_intents_user_idempotency_uidx').on(
      table.userId,
      table.provider,
      table.purpose,
      table.idempotencyKey,
    ),
    uniqueIndex('payment_intents_provider_reference_uidx')
      .on(table.provider, table.providerReference)
      .where(sql`${table.providerReference} IS NOT NULL`),
    index('payment_intents_user_created_idx').on(table.userId, table.createdAt),
    check('payment_intents_amount_positive_chk', sql`${table.amountKurus} > 0`),
    check('payment_intents_currency_try_chk', sql`${table.currency} = 'TRY'`),
  ],
);

export const paymentWebhookEvents = pgTable(
  'payment_webhook_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    provider: paymentProviderEnum('provider').notNull(),
    providerEventId: varchar('provider_event_id', { length: 220 }).notNull(),
    payloadHash: varchar('payload_hash', { length: 128 }).notNull(),
    processingStatus: paymentWebhookProcessingStatusEnum('processing_status')
      .notNull()
      .default('received'),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    errorCode: varchar('error_code', { length: 120 }),
  },
  (table) => [
    uniqueIndex('payment_webhook_events_provider_event_uidx').on(
      table.provider,
      table.providerEventId,
    ),
  ],
);

export const adminAuditEvents = pgTable(
  'admin_audit_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorRole: varchar('actor_role', { length: 32 }),
    action: varchar('action', { length: 120 }).notNull(),
    targetType: varchar('target_type', { length: 80 }).notNull(),
    targetPublicId: varchar('target_public_id', { length: 120 }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    // Aktörün aktif platform rolünün coğrafi kapsamı (0064 migration).
    // NULL = kapsamsız (süper admin) kayıt; yalnızca süper adminlere görünür.
    provinceId: uuid('province_id').references(() => provinces.id, { onDelete: 'restrict' }),
    districtId: uuid('district_id').references(() => districts.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('admin_audit_events_public_id_uidx').on(table.publicId),
    index('admin_audit_events_created_idx').on(table.createdAt, table.publicId),
    index('admin_audit_events_actor_idx').on(table.actorUserId, table.createdAt),
    index('admin_audit_events_action_idx').on(table.action, table.createdAt),
    index('admin_audit_events_target_idx').on(
      table.targetType,
      table.targetPublicId,
      table.createdAt,
    ),
    index('admin_audit_events_scope_idx').on(
      table.provinceId,
      table.districtId,
      table.createdAt,
      table.publicId,
    ),
    index('admin_audit_actor_time_idx').on(
      table.actorUserId,
      table.createdAt.desc(),
      table.publicId.desc(),
    ),
  ],
);

export const adminRequestAuditEvents = pgTable(
  'admin_request_audit_events',
  {
    publicId: uuid('public_id').defaultRandom().primaryKey(),
    requestId: uuid('request_id').notNull(),
    phase: varchar('phase', { length: 16 }).notNull(),
    actorUserId: uuid('actor_user_id').notNull(),
    actorRole: varchar('actor_role', { length: 32 }).notNull(),
    actorUsername: varchar('actor_username', { length: 120 }),
    actorDisplayName: varchar('actor_display_name', { length: 240 }),
    provinceId: uuid('province_id').references(() => provinces.id, { onDelete: 'restrict' }),
    districtId: uuid('district_id').references(() => districts.id, { onDelete: 'restrict' }),
    action: varchar('action', { length: 240 }).notNull(),
    targetType: varchar('target_type', { length: 80 }).notNull(),
    targetPublicId: varchar('target_public_id', { length: 120 }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('admin_request_audit_events_request_id_phase_key').on(table.requestId, table.phase),
    index('admin_request_audit_time_idx').on(table.createdAt.desc(), table.publicId.desc()),
    index('admin_request_audit_actor_idx').on(table.actorUserId, table.createdAt.desc()),
    index('admin_request_audit_scope_idx').on(
      table.provinceId,
      table.districtId,
      table.createdAt.desc(),
    ),
    check(
      'admin_request_audit_events_phase_check',
      sql`${table.phase} IN ('started', 'completed')`,
    ),
    check(
      'admin_request_audit_events_actor_role_check',
      sql`${table.actorRole} IN ('super_admin', 'province_admin', 'district_admin')`,
    ),
  ],
);

export const financeAdminAuditEvents = pgTable('finance_admin_audit_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  action: varchar('action', { length: 120 }).notNull(),
  targetPublicId: varchar('target_public_id', { length: 120 }),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const promoCampaigns = pgTable(
  'promo_campaigns',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    organizationProfileId: uuid('organization_profile_id')
      .notNull()
      .references(() => organizationProfiles.id, { onDelete: 'cascade' }),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    title: varchar('title', { length: 120 }).notNull(),
    description: varchar('description', { length: 2000 }).notNull(),
    benefitText: varchar('benefit_text', { length: 240 }).notNull(),
    termsText: varchar('terms_text', { length: 4000 }).notNull(),
    revision: integer('revision').notNull().default(1),
    category: promoCampaignCategoryEnum('category').notNull().default('other'),
    imageStorageKey: varchar('image_storage_key', { length: 512 }),
    provinceId: uuid('province_id')
      .notNull()
      .references(() => provinces.id, { onDelete: 'restrict' }),
    districtId: uuid('district_id').references(() => districts.id, { onDelete: 'restrict' }),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    status: promoCampaignStatusEnum('status').notNull().default('draft'),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    approvedByUserId: uuid('approved_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    rejectionReason: varchar('rejection_reason', { length: 1000 }),
    followersNotifiedAt: timestamp('followers_notified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('promo_campaigns_public_id_uidx').on(table.publicId),
    index('promo_campaigns_scope_status_idx').on(
      table.provinceId,
      table.districtId,
      table.status,
      table.startsAt,
      table.endsAt,
    ),
    index('promo_campaigns_organization_idx').on(table.organizationId, table.status),
    check('promo_campaigns_window_chk', sql`${table.endsAt} > ${table.startsAt}`),
  ],
);

export const promoCampaignStatusHistory = pgTable('promo_campaign_status_history', {
  id: uuid('id').defaultRandom().primaryKey(),
  campaignId: uuid('campaign_id')
    .notNull()
    .references(() => promoCampaigns.id, { onDelete: 'cascade' }),
  fromStatus: promoCampaignStatusEnum('from_status'),
  toStatus: promoCampaignStatusEnum('to_status').notNull(),
  actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  reason: varchar('reason', { length: 1000 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const promoCampaignParticipations = pgTable(
  'promo_campaign_participations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => promoCampaigns.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    code: varchar('code', { length: 16 }).notNull(),
    status: promoParticipationStatusEnum('status').notNull().default('issued'),
    campaignTitle: varchar('campaign_title', { length: 120 }).notNull(),
    benefitText: varchar('benefit_text', { length: 240 }).notNull(),
    termsText: varchar('terms_text', { length: 4000 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    redeemedAt: timestamp('redeemed_at', { withTimezone: true }),
    redeemedByUserId: uuid('redeemed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('promo_campaign_participations_public_id_uidx').on(table.publicId),
    uniqueIndex('promo_campaign_participations_code_uidx').on(table.code),
    uniqueIndex('promo_campaign_participations_user_campaign_uidx').on(
      table.campaignId,
      table.userId,
    ),
  ],
);

export const userOnlineActivity = pgTable('user_online_activity', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  lastAccountedAt: timestamp('last_accounted_at', { withTimezone: true }).notNull().defaultNow(),
});
export const userOnlineSessions = pgTable(
  'user_online_sessions',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sessionId: uuid('session_id').notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.sessionId] })],
);
export const userOnlineDays = pgTable(
  'user_online_days',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    day: date('day').notNull(),
    milliseconds: bigint('milliseconds', { mode: 'number' }).notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.day] }),
    check('user_online_days_milliseconds_check', sql`${table.milliseconds} between 0 and 86400000`),
  ],
);

export const badgeDefinitions = pgTable(
  'badge_definitions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: varchar('slug', { length: 80 }).notNull(),
    category: badgeCategoryEnum('category').notNull(),
    nameTr: varchar('name_tr', { length: 80 }).notNull(),
    nameEn: varchar('name_en', { length: 80 }).notNull(),
    nameDe: varchar('name_de', { length: 80 }).notNull(),
    descriptionTr: varchar('description_tr', { length: 240 }).notNull(),
    descriptionEn: varchar('description_en', { length: 240 }).notNull(),
    descriptionDe: varchar('description_de', { length: 240 }).notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    iconKey: varchar('icon_key', { length: 512 }),
    active: boolean('active').notNull().default(true),
    requirementType: badgeRequirementTypeEnum('requirement_type')
      .notNull()
      .default('event_attendance_count'),
    requirementThreshold: integer('requirement_threshold').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('badge_definitions_slug_uidx').on(table.slug),
    check('badge_definitions_threshold_positive_chk', sql`${table.requirementThreshold} > 0`),
  ],
);

export const userBadges = pgTable(
  'user_badges',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    badgeId: uuid('badge_id')
      .notNull()
      .references(() => badgeDefinitions.id, { onDelete: 'restrict' }),
    earnedAt: timestamp('earned_at', { withTimezone: true }).notNull().defaultNow(),
    source: varchar('source', { length: 80 }).notNull(),
    reason: jsonb('reason_json').$type<Record<string, unknown>>().notNull().default({}),
  },
  (table) => [
    uniqueIndex('user_badges_user_badge_uidx').on(table.userId, table.badgeId),
    index('user_badges_user_earned_idx').on(table.userId, table.earnedAt, table.id),
  ],
);

export const organizationMenuCategories = pgTable(
  'organization_menu_categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationProfileId: uuid('organization_profile_id')
      .notNull()
      .references(() => organizationProfiles.id, { onDelete: 'cascade' }),
    publicId: uuid('public_id').defaultRandom().notNull(),
    name: varchar('name', { length: 80 }).notNull(),
    position: integer('position').notNull().default(0),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('organization_menu_categories_public_id_uidx').on(table.publicId),
    index('organization_menu_categories_profile_idx').on(
      table.organizationProfileId,
      table.position,
      table.publicId,
    ),
  ],
);

export const organizationMenuItems = pgTable(
  'organization_menu_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => organizationMenuCategories.id, { onDelete: 'cascade' }),
    publicId: uuid('public_id').defaultRandom().notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    description: varchar('description', { length: 400 }),
    priceKurus: bigint('price_kurus', { mode: 'number' }).notNull(),
    imageKey: varchar('image_key', { length: 512 }),
    position: integer('position').notNull().default(0),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('organization_menu_items_public_id_uidx').on(table.publicId),
    index('organization_menu_items_category_idx').on(
      table.categoryId,
      table.position,
      table.publicId,
    ),
    check('organization_menu_items_price_nonnegative_chk', sql`${table.priceKurus} >= 0`),
  ],
);

export const organizationGalleryImages = pgTable(
  'organization_gallery_images',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationProfileId: uuid('organization_profile_id')
      .notNull()
      .references(() => organizationProfiles.id, { onDelete: 'cascade' }),
    publicId: uuid('public_id').defaultRandom().notNull(),
    storageKey: varchar('storage_key', { length: 512 }).notNull(),
    altText: varchar('alt_text', { length: 160 }),
    position: integer('position').notNull().default(0),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('organization_gallery_images_public_id_uidx').on(table.publicId),
    index('organization_gallery_images_profile_idx').on(
      table.organizationProfileId,
      table.position,
      table.publicId,
    ),
  ],
);

export const organizationAnnouncements = pgTable(
  'organization_announcements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    title: varchar('title', { length: 120 }).notNull(),
    body: varchar('body', { length: 4000 }).notNull(),
    status: organizationAnnouncementStatusEnum('status').notNull().default('draft'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    followersNotifiedAt: timestamp('followers_notified_at', { withTimezone: true }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('organization_announcements_public_id_uidx').on(table.publicId),
    index('organization_announcements_org_status_idx').on(
      table.organizationId,
      table.status,
      table.publishedAt,
      table.id,
    ),
    index('organization_announcements_org_updated_idx').on(
      table.organizationId,
      table.updatedAt,
      table.id,
    ),
  ],
);

export const dmConversations = pgTable(
  'dm_conversations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    userLowId: uuid('user_low_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    userHighId: uuid('user_high_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    eventId: uuid('event_id').references(() => events.id, { onDelete: 'restrict' }),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }),
    lastMessagePreview: varchar('last_message_preview', { length: 240 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('dm_conversations_public_id_uidx').on(table.publicId),
    uniqueIndex('dm_conversations_pair_uidx')
      .on(table.userLowId, table.userHighId)
      .where(sql`${table.eventId} IS NULL`),
    uniqueIndex('dm_conversations_event_pair_uidx')
      .on(table.eventId, table.userLowId, table.userHighId)
      .where(sql`${table.eventId} IS NOT NULL`),
    index('dm_conversations_last_message_idx').on(table.lastMessageAt, table.publicId),
    check('dm_conversations_pair_order_chk', sql`${table.userLowId} < ${table.userHighId}`),
    check('dm_conversations_not_self_chk', sql`${table.userLowId} <> ${table.userHighId}`),
  ],
);

export const dmParticipants = pgTable(
  'dm_participants',
  {
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => dmConversations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    lastReadAt: timestamp('last_read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('dm_participants_pk').on(table.conversationId, table.userId),
    index('dm_participants_user_idx').on(table.userId, table.conversationId),
  ],
);

export const dmMessages = pgTable(
  'dm_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => dmConversations.id, { onDelete: 'cascade' }),
    senderUserId: uuid('sender_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    body: varchar('body', { length: 2000 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    deletedByUserId: uuid('deleted_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [
    uniqueIndex('dm_messages_public_id_uidx').on(table.publicId),
    index('dm_messages_conversation_created_idx').on(
      table.conversationId,
      table.createdAt,
      table.id,
    ),
    check('dm_messages_body_not_blank_chk', sql`length(trim(${table.body})) > 0`),
  ],
);

export const chatBlockedTerms = pgTable(
  'chat_blocked_terms',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    locale: varchar('locale', { length: 8 }).notNull().default('tr'),
    term: varchar('term', { length: 64 }).notNull(),
    normalizedTerm: varchar('normalized_term', { length: 64 }).notNull(),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('chat_blocked_terms_public_id_uidx').on(table.publicId),
    uniqueIndex('chat_blocked_terms_locale_normalized_uidx').on(table.locale, table.normalizedTerm),
    index('chat_blocked_terms_active_idx').on(table.active),
  ],
);

export const chatSendCooldowns = pgTable('chat_send_cooldowns', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  lastSentAt: timestamp('last_sent_at', { withTimezone: true }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const chatSafetyMetrics = pgTable(
  'chat_safety_metrics',
  {
    day: date('day').notNull(),
    code: varchar('code', { length: 64 }).notNull(),
    hits: integer('hits').notNull().default(0),
  },
  (table) => [uniqueIndex('chat_safety_metrics_day_code_uidx').on(table.day, table.code)],
);

export const savedItems = pgTable(
  'saved_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    entityType: savedEntityTypeEnum('entity_type').notNull(),
    entityPublicId: uuid('entity_public_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('saved_items_user_entity_uidx').on(
      table.userId,
      table.entityType,
      table.entityPublicId,
    ),
    index('saved_items_user_created_idx').on(table.userId, table.createdAt, table.id),
    index('saved_items_user_type_created_idx').on(
      table.userId,
      table.entityType,
      table.createdAt,
      table.id,
    ),
  ],
);

export const manualAds = pgTable(
  'manual_ads',
  {
    publicId: uuid('public_id').defaultRandom().primaryKey(),
    organizationProfileId: uuid('organization_profile_id').references(
      () => organizationProfiles.id,
      { onDelete: 'set null' },
    ),
    title: varchar('title', { length: 120 }).notNull(),
    body: varchar('body', { length: 500 }).notNull(),
    targetScope: varchar('target_scope', { length: 16 }).notNull(),
    provinceId: uuid('province_id').references(() => provinces.id, { onDelete: 'restrict' }),
    districtId: uuid('district_id').references(() => districts.id, { onDelete: 'restrict' }),
    targetProvinces: jsonb('target_provinces').$type<string[]>().notNull().default([]),
    targetUrl: varchar('target_url', { length: 1000 }),
    active: boolean('active').notNull().default(false),
    impressions: integer('impressions').notNull().default(0),
    clicks: integer('clicks').notNull().default(0),
    trackingStartedAt: timestamp('tracking_started_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    imageStorageKey: text('image_storage_key'),
    imageMobileStorageKey: text('image_mobile_storage_key'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('manual_ads_business_idx').on(table.organizationProfileId),
    check('manual_ads_impressions_check', sql`${table.impressions} >= 0`),
    check('manual_ads_clicks_check', sql`${table.clicks} >= 0`),
    index('manual_ads_region_idx').on(table.targetScope, table.provinceId, table.districtId),
    check(
      'manual_ads_target_scope_check',
      sql`${table.targetScope} in ('province', 'district', 'custom')`,
    ),
  ],
);

export const contactTickets = pgTable(
  'contact_tickets',
  {
    publicId: uuid('public_id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    topic: varchar('topic', { length: 20 }).notNull(),
    email: varchar('email', { length: 254 }),
    subject: varchar('subject', { length: 180 }).notNull(),
    body: varchar('body', { length: 8000 }).notNull(),
    resolved: boolean('resolved').notNull().default(false),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('contact_tickets_owner_idx').on(table.userId, table.publicId),
    index('contact_tickets_queue_idx').on(table.resolved, table.createdAt),
    check(
      'contact_tickets_topic_check',
      sql`${table.topic} in ('support', 'advertising', 'rules', 'other')`,
    ),
  ],
);

export const contactTicketReplies = pgTable(
  'contact_ticket_replies',
  {
    publicId: uuid('public_id').defaultRandom().primaryKey(),
    ticketPublicId: uuid('ticket_public_id')
      .notNull()
      .references(() => contactTickets.publicId, { onDelete: 'restrict' }),
    authorUserId: uuid('author_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    fromAdmin: boolean('from_admin').notNull(),
    body: varchar('body', { length: 8000 }).notNull(),
    idempotencyKey: uuid('idempotency_key').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('contact_ticket_replies_attempt_unique').on(
      table.authorUserId,
      table.idempotencyKey,
    ),
    index('contact_ticket_replies_thread_idx').on(
      table.ticketPublicId,
      table.createdAt,
      table.publicId,
    ),
    check('contact_ticket_replies_body_check', sql`length(trim(${table.body})) > 0`),
  ],
);

export const systemMessageBroadcasts = pgTable(
  'system_message_broadcasts',
  {
    publicId: uuid('public_id').defaultRandom().primaryKey(),
    actorUserId: uuid('actor_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    idempotencyKey: uuid('idempotency_key').notNull(),
    subject: varchar('subject', { length: 180 }).notNull(),
    body: varchar('body', { length: 8000 }).notNull(),
    recipientCount: integer('recipient_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('system_message_broadcasts_actor_key').on(table.actorUserId, table.idempotencyKey),
    check('system_message_broadcasts_recipient_count_check', sql`${table.recipientCount} >= 0`),
  ],
);

export const systemMessages = pgTable(
  'system_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    recipientUserId: uuid('recipient_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    templateKey: varchar('template_key', { length: 80 }).notNull(),
    subject: varchar('subject', { length: 180 }).notNull(),
    body: varchar('body', { length: 8000 }).notNull(),
    senderLabel: varchar('sender_label', { length: 80 }).notNull().default('SosyoSpark'),
    entityType: varchar('entity_type', { length: 80 }),
    entityPublicId: uuid('entity_public_id'),
    ctaLabel: varchar('cta_label', { length: 80 }),
    ctaPath: varchar('cta_path', { length: 300 }),
    metadata: jsonb('metadata_json').$type<Record<string, unknown>>().notNull().default({}),
    readAt: timestamp('read_at', { withTimezone: true }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('system_messages_public_id_uidx').on(table.publicId),
    index('system_messages_inbox_idx').on(table.recipientUserId, table.archivedAt, table.createdAt),
  ],
);

export const showcaseItems = pgTable(
  'showcase_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    ownerUserId: uuid('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    title: varchar('title', { length: 120 }).notNull(),
    description: text('description').notNull(),
    itemType: showcaseItemTypeEnum('item_type').notNull(),
    priceKurus: bigint('price_kurus', { mode: 'bigint' }).notNull(),
    status: showcaseItemStatusEnum('status').notNull().default('draft'),
    provinceId: uuid('province_id')
      .notNull()
      .references(() => provinces.id),
    districtId: uuid('district_id')
      .notNull()
      .references(() => districts.id),
    deliveryMethod: showcaseDeliveryMethodEnum('delivery_method').notNull().default('negotiable'),
    moderationNote: varchar('moderation_note', { length: 1000 }),
    removedByUserId: uuid('removed_by_user_id').references(() => users.id),
    removedAt: timestamp('removed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('showcase_items_public_id_uidx').on(table.publicId),
    index('showcase_items_owner_status_idx').on(table.ownerUserId, table.status),
    index('showcase_items_owner_created_idx').on(table.ownerUserId, table.createdAt.desc()),
    index('showcase_items_province_status_idx').on(
      table.provinceId,
      table.status,
      table.createdAt.desc(),
    ),
    check('showcase_items_price_positive_chk', sql`${table.priceKurus} > 0`),
    check('showcase_items_title_len_chk', sql`char_length(btrim(${table.title})) >= 3`),
    check(
      'showcase_items_description_len_chk',
      sql`char_length(btrim(${table.description})) >= 10`,
    ),
  ],
);

export const showcaseItemImages = pgTable(
  'showcase_item_images',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    itemId: uuid('item_id')
      .notNull()
      .references(() => showcaseItems.id, { onDelete: 'cascade' }),
    imageKey: varchar('image_key', { length: 512 }).notNull(),
    sortOrder: smallint('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('showcase_item_images_item_order_uidx').on(table.itemId, table.sortOrder),
    index('showcase_item_images_item_idx').on(table.itemId),
    check(
      'showcase_item_images_sort_order_chk',
      sql`${table.sortOrder} >= 0 AND ${table.sortOrder} < 5`,
    ),
  ],
);

export const showcaseConversations = pgTable(
  'showcase_conversations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    itemId: uuid('item_id')
      .notNull()
      .references(() => showcaseItems.id, { onDelete: 'restrict' }),
    buyerUserId: uuid('buyer_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    sellerUserId: uuid('seller_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }),
    lastMessagePreview: varchar('last_message_preview', { length: 240 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('showcase_conversations_public_id_uidx').on(table.publicId),
    uniqueIndex('showcase_conversations_item_buyer_uidx').on(table.itemId, table.buyerUserId),
    index('showcase_conversations_buyer_last_msg_idx').on(
      table.buyerUserId,
      table.lastMessageAt.desc(),
    ),
    index('showcase_conversations_seller_last_msg_idx').on(
      table.sellerUserId,
      table.lastMessageAt.desc(),
    ),
    check(
      'showcase_conversations_not_self_chk',
      sql`${table.buyerUserId} <> ${table.sellerUserId}`,
    ),
  ],
);

export const showcaseMessages = pgTable(
  'showcase_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => showcaseConversations.id, { onDelete: 'cascade' }),
    senderUserId: uuid('sender_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('showcase_messages_public_id_uidx').on(table.publicId),
    index('showcase_messages_conversation_created_idx').on(
      table.conversationId,
      table.createdAt.desc(),
      table.publicId.desc(),
    ),
    check(
      'showcase_messages_body_len_chk',
      sql`char_length(btrim(${table.body})) >= 1 AND char_length(${table.body}) <= 2000`,
    ),
  ],
);

export const showcaseConversationReads = pgTable(
  'showcase_conversation_reads',
  {
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => showcaseConversations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    lastReadAt: timestamp('last_read_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.conversationId, table.userId] })],
);

export const passportStampDefinitions = pgTable('passport_stamp_definitions', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: varchar('code', { length: 80 }).notNull().unique(),
  title: varchar('title', { length: 120 }).notNull(),
  description: varchar('description', { length: 500 }).notNull(),
  iconKey: varchar('icon_key', { length: 80 }).notNull(),
  category: varchar('category', { length: 80 }).notNull(),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const userPassportStamps = pgTable(
  'user_passport_stamps',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    stampDefinitionId: uuid('stamp_definition_id')
      .notNull()
      .references(() => passportStampDefinitions.id, { onDelete: 'restrict' }),
    earnedAt: timestamp('earned_at', { withTimezone: true }).notNull(),
    sourceType: varchar('source_type', { length: 80 }).notNull(),
    sourceId: uuid('source_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('user_passport_stamps_user_definition_unique').on(
      table.userId,
      table.stampDefinitionId,
    ),
    index('user_passport_stamps_definition_idx').on(table.stampDefinitionId),
  ],
);

export const participationAccounts = pgTable(
  'participation_accounts',
  {
    organizationProfileId: uuid('organization_profile_id')
      .primaryKey()
      .references(() => organizationProfiles.id, { onDelete: 'restrict' }),
    availableCredits: integer('available_credits').notNull().default(0),
    reservedCredits: integer('reserved_credits').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('participation_available_nonnegative', sql`${table.availableCredits} >= 0`),
    check('participation_reserved_nonnegative', sql`${table.reservedCredits} >= 0`),
  ],
);

export const participationReservations = pgTable(
  'participation_reservations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationProfileId: uuid('organization_profile_id')
      .notNull()
      .references(() => participationAccounts.organizationProfileId, { onDelete: 'restrict' }),
    auctionId: uuid('auction_id')
      .notNull()
      .references(() => eventAuctions.id, { onDelete: 'restrict' }),
    bidId: uuid('bid_id')
      .notNull()
      .references(() => auctionBids.id, { onDelete: 'restrict' }),
    participationRound: integer('participation_round').notNull(),
    quantity: integer('quantity').notNull(),
    state: varchar('state', { length: 20 }).notNull().default('RESERVED'),
    reference: uuid('reference').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('participation_reservation_round').on(table.bidId, table.participationRound),
    uniqueIndex('participation_one_open_reservation')
      .on(table.auctionId, table.organizationProfileId)
      .where(sql`${table.state} = 'RESERVED'`),
    check('participation_quantity_positive', sql`${table.quantity} > 0`),
  ],
);

export const participationMovements = pgTable(
  'participation_movements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationProfileId: uuid('organization_profile_id')
      .notNull()
      .references(() => participationAccounts.organizationProfileId, { onDelete: 'restrict' }),
    quantity: integer('quantity').notNull(),
    type: varchar('type', { length: 20 }).notNull(),
    reason: text('reason').notNull(),
    auctionId: uuid('auction_id').references(() => eventAuctions.id, { onDelete: 'restrict' }),
    paymentId: uuid('payment_id').references(() => paymentIntents.id, { onDelete: 'restrict' }),
    storePurchaseId: uuid('store_purchase_id').references(() => mobileStorePurchases.id, {
      onDelete: 'restrict',
    }),
    boostId: uuid('boost_id')
      .unique()
      .references(() => boostedPosts.id, { onDelete: 'restrict' }),
    reservationId: uuid('reservation_id').references(() => participationReservations.id, {
      onDelete: 'restrict',
    }),
    reference: text('reference').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('participation_purchase_once').on(table.paymentId, table.type),
    uniqueIndex('participation_reservation_movement_once').on(table.reservationId, table.type),
    index('participation_history').on(table.organizationProfileId, table.createdAt),
    check('participation_movement_positive', sql`${table.quantity} > 0`),
  ],
);

export const adPackages = pgTable(
  'ad_packages',
  {
    code: varchar('code', { length: 20 }).primaryKey(),
    durationDays: integer('duration_days').notNull(),
    priceKurus: bigint('price_kurus', { mode: 'bigint' }),
    updatedByUserId: uuid('updated_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ad_package_canonical_duration',
      sql`(${table.code} = 'weekly' AND ${table.durationDays} = 7) OR (${table.code} = 'monthly' AND ${table.durationDays} = 30)`,
    ),
    check('ad_package_price_positive', sql`${table.priceKurus} > 0`),
  ],
);

export const eventReviews = pgTable(
  'event_reviews',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: uuid('public_id').defaultRandom().notNull(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id),
    participationId: uuid('participation_id')
      .notNull()
      .references(() => eventParticipations.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    target: varchar('target', { length: 16 }).$type<'event' | 'business'>().notNull(),
    organizationProfileId: uuid('organization_profile_id').references(
      () => organizationProfiles.id,
    ),
    officialHostAssignmentId: uuid('official_host_assignment_id').references(
      () => eventHostAssignments.id,
    ),
    provinceId: uuid('province_id')
      .notNull()
      .references(() => provinces.id),
    districtId: uuid('district_id').references(() => districts.id),
    scope: eventScopeEnum('scope').notNull(),
    rating: smallint('rating').notNull(),
    body: text('body').notNull(),
    status: varchar('status', { length: 16 })
      .$type<'published' | 'deleted' | 'removed'>()
      .default('published')
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('event_reviews_public_id_uq').on(t.publicId),
    uniqueIndex('event_reviews_user_event_target_uq').on(t.userId, t.eventId, t.target),
    index('event_reviews_event_published_idx')
      .on(t.eventId, t.createdAt.desc(), t.publicId.desc())
      .where(sql`${t.status} = 'published' and ${t.target} = 'event'`),
    index('event_reviews_business_published_idx')
      .on(t.organizationProfileId, t.createdAt.desc(), t.publicId.desc())
      .where(sql`${t.status} = 'published' and ${t.target} = 'business'`),
    check('event_reviews_target_check', sql`${t.target} in ('event', 'business')`),
    check('event_reviews_rating_check', sql`${t.rating} between 1 and 5`),
    check('event_reviews_body_check', sql`char_length(btrim(${t.body})) between 3 and 2000`),
    check('event_reviews_status_check', sql`${t.status} in ('published', 'deleted', 'removed')`),
    check(
      'event_reviews_business_check',
      sql`(${t.target} = 'business' and ${t.organizationProfileId} is not null and ${t.officialHostAssignmentId} is not null) or (${t.target} = 'event' and ${t.organizationProfileId} is null and ${t.officialHostAssignmentId} is null)`,
    ),
    check(
      'event_reviews_district_check',
      sql`${t.scope} <> 'district' or ${t.districtId} is not null`,
    ),
  ],
);

export const schema = {
  eventReviews,
  userOnlineActivity,
  userOnlineSessions,
  userOnlineDays,
  manualAds,
  contactTickets,
  systemMessageBroadcasts,
  participationAccounts,
  participationReservations,
  participationMovements,
  adPackages,
  passportStampDefinitions,
  userPassportStamps,
  users,
  authAccounts,
  sessions,
  passwordResetTokens,
  emailVerificationTokens,
  passwordChangeCodes,
  userProfiles,
  securityEvents,
  termsConsents,
  provinces,
  districts,
  userLocations,
  userLocationHistory,
  userLocationChangeRequests,
  platformRoleAssignments,
  communityRoleApplications,
  communityRoleAssignments,
  interestCategories,
  interests,
  groupInterestLinks,
  userInterests,
  surveyQuestions,
  surveyOptions,
  surveyOptionInterestWeights,
  userSurveyAnswers,
  userInterestScores,
  recommendationFeedback,
  recommendationCampaignCategories,
  recommendationInterestLinks,
  groupCategories,
  groups,
  groupStatusHistory,
  groupMemberships,
  groupBans,
  groupModerationActions,
  groupChannels,
  groupChannelMessages,
  groupChannelReads,
  eventCategories,
  events,
  eventHostingSettings,
  eventStatusHistory,
  eventParticipations,
  eventTickets,
  eventCheckInSessions,
  eventCheckIns,
  eventPostQuotas,
  organizations,
  organizationProfiles,
  organizationDocuments,
  organizationMemberships,
  organizationInvitations,
  organizationStatusHistory,
  organizationFollows,
  organizationAmenities,
  organizationProfileAmenities,
  organizationMenuCategories,
  organizationMenuItems,
  organizationGalleryImages,
  eventAuctions,
  auctionRequiredAmenities,
  auctionCodeHolderBenefits,
  auctionBids,
  auctionBidRevisions,
  auctionPaymentObligations,
  auctionPenalties,
  auctionStatusHistory,
  ledgerAccounts,
  ledgerTransactions,
  ledgerEntries,
  eventHostAssignments,
  eventHostProvisionalWinners,
  walletBalanceSnapshots,
  bankTransferRequests,
  paymentProviderConfigs,
  shopierProducts,
  paymentIntents,
  paymentWebhookEvents,
  financeAdminAuditEvents,
  adminAuditEvents,
  adminRequestAuditEvents,
  promoCampaigns,
  promoCampaignStatusHistory,
  promoCampaignParticipations,
  badgeDefinitions,
  userBadges,
  organizationAnnouncements,
  dmConversations,
  dmParticipants,
  dmMessages,
  chatBlockedTerms,
  chatSendCooldowns,
  chatSafetyMetrics,
  savedItems,
  systemMessages,
  showcaseItems,
  showcaseItemImages,
  showcaseConversations,
  showcaseMessages,
  showcaseConversationReads,
  posts,
  boostedPosts,
  notifications,
  notificationPreferences,
  postLikes,
  postFriendTags,
  postBusinessTags,
  postComments,
  postMedia,
  postMediaUploads,
  localReporters,
  localNews,
  editorialAiSettings,
  editorialNews,
  localNewsRevisions,
  localNewsRevisionMedia,
  localNewsHistory,
  postPolls,
  postPollOptions,
  postPollVotes,
  contentMentions,
  stories,
  storyMedia,
  storyViews,
  storyLikes,
  friendRequests,
  friendships,
  userBlocks,
  userMutes,
  userStatusEnum,
  authProviderEnum,
  securityEventOutcomeEnum,
  consentTypeEnum,
  locationChangeReasonEnum,
  locationChangeRequestStatusEnum,
  postScopeEnum,
  postVisibilityEnum,
  postKindEnum,
  notificationTypeEnum,
  notificationEntityTypeEnum,
  contentMentionEntityTypeEnum,
  storyVisibilityEnum,
  storyMediaTypeEnum,
  friendRequestStatusEnum,
  friendListVisibilityEnum,
  themePreferenceEnum,
  accountKindEnum,
  promoCampaignStatusEnum,
  promoCampaignCategoryEnum,
  promoParticipationStatusEnum,
  savedEntityTypeEnum,
  showcaseItemTypeEnum,
  showcaseItemStatusEnum,
  showcaseDeliveryMethodEnum,
  surveyQuestionKindEnum,
  recommendationEntityTypeEnum,
  badgeCategoryEnum,
  badgeRequirementTypeEnum,
  organizationAnnouncementStatusEnum,
  postStatusEnum,
  postMediaTypeEnum,
  postCommentStatusEnum,
  postMediaUploadStatusEnum,
  platformRoleEnum,
  communityRoleEnum,
  communityApplicationStatusEnum,
  groupScopeEnum,
  groupStatusEnum,
  groupMembershipRoleEnum,
  groupMembershipStatusEnum,
  groupChannelStatusEnum,
  eventOrganizerTypeEnum,
  eventScopeEnum,
  eventTypeEnum,
  eventStatusEnum,
  eventHostingModeEnum,
  eventHostAssignmentStatusEnum,
  eventHostPaymentStateEnum,
  eventParticipationStatusEnum,
  businessServiceTypeEnum,
  organizationTypeEnum,
  organizationStatusEnum,
  organizationDocumentTypeEnum,
  organizationDocumentStatusEnum,
  organizationMembershipRoleEnum,
  organizationMembershipStatusEnum,
  auctionStatusEnum,
  auctionScopeEnum,
  auctionBidStatusEnum,
  auctionPaymentObligationStatusEnum,
  auctionPaymentConfirmationMethodEnum,
  auctionPenaltyTypeEnum,
  auctionPenaltyStatusEnum,
  ledgerOwnerTypeEnum,
  ledgerAccountTypeEnum,
  ledgerAccountStatusEnum,
  ledgerTransactionStatusEnum,
  ledgerEntryDirectionEnum,
  bankTransferRequestStatusEnum,
  paymentProviderEnum,
  paymentIntentPurposeEnum,
  paymentIntentStatusEnum,
  paymentWebhookProcessingStatusEnum,
};

// Native notification delivery is opt-in and separate from browser notifications.
export const mobilePushDevices = pgTable(
  'mobile_push_devices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    installationId: uuid('installation_id').notNull().unique(),
    token: text('token').notNull().unique(),
    enabled: boolean('enabled').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('mobile_push_devices_user_idx').on(t.userId)],
);

export const mobilePushJobs = pgTable(
  'mobile_push_jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    deviceId: uuid('device_id')
      .notNull()
      .references(() => mobilePushDevices.id, { onDelete: 'cascade' }),
    eventKey: text('event_key').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    data: jsonb('data').$type<Record<string, string>>().notNull(),
    status: text('status').notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    availableAt: timestamp('available_at', { withTimezone: true }).notNull().defaultNow(),
    leaseUntil: timestamp('lease_until', { withTimezone: true }),
    lastErrorCode: text('last_error_code'),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('mobile_push_jobs_device_event').on(t.deviceId, t.eventKey),
    index('mobile_push_jobs_pending_idx').on(t.status, t.availableAt),
    check('mobile_push_jobs_status', sql`${t.status} in ('pending','processing','sent','failed')`),
    check('mobile_push_jobs_attempts', sql`${t.attempts} >= 0`),
  ],
);

export const mobileStoreCheckouts = pgTable(
  'mobile_store_checkouts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    productKey: text('product_key').notNull(),
    productId: text('product_id').notNull(),
    accountBinding: char('account_binding', { length: 64 }).notNull(),
    organizationProfileId: uuid('organization_profile_id').references(
      () => organizationProfiles.id,
      { onDelete: 'restrict' },
    ),
    // Premium and its plan table are maintained by forward-only SQL, as before.
    planId: uuid('plan_id'),
    durationDays: integer('duration_days'),
    quantity: integer('quantity'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true })
      .notNull()
      .default(sql`now() + interval '1 hour'`),
  },
  (t) => [index('mobile_store_checkouts_user_idx').on(t.userId, t.createdAt)],
);

export const mobileStorePurchases = pgTable(
  'mobile_store_purchases',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    checkoutId: uuid('checkout_id')
      .notNull()
      .unique()
      .references(() => mobileStoreCheckouts.id, { onDelete: 'restrict' }),
    tokenHash: char('token_hash', { length: 64 }).notNull().unique(),
    tokenCiphertext: text('token_ciphertext').notNull(),
    orderId: text('order_id').notNull().unique(),
    amountKurus: bigint('amount_kurus', { mode: 'bigint' }).notNull(),
    currency: char('currency', { length: 3 }).notNull().default('TRY'),
    isTest: boolean('is_test').notNull().default(false),
    status: text('status').notNull().default('completed'),
    ledgerTransactionId: uuid('ledger_transaction_id').references(() => ledgerTransactions.id, {
      onDelete: 'restrict',
    }),
    reversalTransactionId: uuid('reversal_transaction_id').references(() => ledgerTransactions.id, {
      onDelete: 'restrict',
    }),
    subscriptionId: uuid('subscription_id'),
    entitlementStartsAt: timestamp('entitlement_starts_at', { withTimezone: true }),
    entitlementEndsAt: timestamp('entitlement_ends_at', { withTimezone: true }),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }),
    refundedAt: timestamp('refunded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('mobile_store_purchases_reconcile_idx')
      .on(t.lastCheckedAt, t.createdAt)
      .where(sql`${t.status} = 'completed'`),
  ],
);

export const mobileStoreEvents = pgTable(
  'mobile_store_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    purchaseId: uuid('purchase_id')
      .notNull()
      .references(() => mobileStorePurchases.id, { onDelete: 'restrict' }),
    eventType: text('event_type').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique('mobile_store_events_purchase_event').on(t.purchaseId, t.eventType)],
);
