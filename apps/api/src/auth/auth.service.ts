import { matchesBusinessDistrict } from '../locations/discovery-location.service.js';
import { PROFILE_IMAGE_MAX_BYTES } from '@sosyospark/contracts';
import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { StreamableFile } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import type {
  AccountKind,
  ChangePasswordRequest,
  ResendEmailVerificationRequest,
  ForgotPasswordRequest,
  LoginRequest,
  RegisterBusinessRequest,
  RegisterInstitutionRequest,
  RegisterRequest,
  RegisterLocale,
  ResetPasswordRequest,
  SessionUser,
  UpdateProfileRequest,
} from '@sosyospark/contracts';
import { isReservedUsername } from '@sosyospark/contracts';
import {
  authAccounts,
  districts,
  provinces,
  emailVerificationTokens,
  organizationMemberships,
  organizationProfiles,
  organizationStatusHistory,
  organizations,
  passwordChangeCodes,
  passwordResetTokens,
  securityEvents,
  sessions,
  slugifyLocationName,
  termsConsents,
  userLocationHistory,
  userLocations,
  userProfiles,
  users,
  type DatabaseClient,
} from '@sosyospark/database';
import { and, desc, eq, isNull, ne, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { API_ENV, DATABASE_CLIENT } from '../tokens.js';
import { createOptimizedPlatformImage } from '../posts/image-derivatives.js';
import { MediaAuditService } from '../posts/media-audit.service.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';
import { AuthHttpException } from './auth.errors.js';
import { isAtLeastAge } from './lib/age.js';
import {
  generateEmailVerificationToken,
  hashEmailVerificationToken,
} from './lib/email-verification-token.js';
import { normalizeEmail } from './lib/normalize-email.js';
import { normalizeUsername } from './lib/normalize-username.js';
import { validatePasswordPolicy } from './lib/password-policy.js';
import {
  digestPasswordChangeCode,
  generatePasswordChangeCode,
  passwordChangeCodeMatches,
} from './lib/password-change-code.js';
import { generatePasswordResetToken, hashPasswordResetToken } from './lib/password-reset-token.js';
import { PasswordService } from './password.service.js';
import { PasswordResetMailer } from './password-reset-mailer.service.js';
import { RateLimitService } from './rate-limit.service.js';
import { TurnstileService } from './turnstile.service.js';
import { SessionService } from './session.service.js';
import { emailVerificationPath } from './verification-path.js';

/**
 * Kayıt isteklerinin bağlamı. `captchaToken` yalnız kayıt uçlarında taşınır:
 * giriş ve şifre işlemleri captcha istemez.
 */
type RegisterContext = {
  ip?: string;
  userAgent?: string;
  correlationId: string;
  captchaToken?: string;
};

/**
 * Turnstile widget'ının üretmesi beklenen eylem adı. Widget `action` alanını
 * bu değerle gönderdiğinde token yalnızca kayıt akışı için geçerli olur; başka
 * bir eylem için üretilmiş token reddedilir (denetim BULGU-03).
 */
const TURNSTILE_ACTION = 'register';

@Injectable()
export class AuthService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(PasswordService) private readonly passwords: PasswordService,
    @Inject(PasswordResetMailer) private readonly passwordResetMailer: PasswordResetMailer,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(RateLimitService) private readonly rateLimits: RateLimitService,
    @Inject(TurnstileService) private readonly turnstile: TurnstileService,
    @Inject(ObjectStorageService) private readonly storage: ObjectStorageService,
    @Inject(MediaAuditService) private readonly mediaAudit: MediaAuditService,
  ) {}

  async register(
    input: RegisterRequest,
    context: RegisterContext,
  ): Promise<{ verificationRequired: true }> {
    await this.rateLimits.assertRegisterIp(context.ip);
    await this.turnstile.assertToken(context.captchaToken, context.ip, TURNSTILE_ACTION);
    assertUsernameAvailable(input.username);

    const policy = validatePasswordPolicy(input.password);
    if (!policy.ok) {
      throw new AuthHttpException(
        'VALIDATION_FAILED',
        HttpStatus.BAD_REQUEST,
        'Validation failed',
        { password: policy.reasons },
      );
    }

    if (!isAtLeastAge(input.birthDate, 18)) {
      throw new AuthHttpException('UNDERAGE', HttpStatus.BAD_REQUEST, 'Validation failed', {
        birthDate: ['UNDERAGE'],
      });
    }

    if (!input.termsAccepted || !input.privacyAccepted) {
      throw new AuthHttpException('CONSENT_REQUIRED', HttpStatus.BAD_REQUEST, 'Validation failed');
    }

    const email = input.email.trim();
    const normalizedEmail = normalizeEmail(email);
    const username = input.username.trim();
    const normalizedUsername = normalizeUsername(username);
    const passwordHash = await this.passwords.hashPassword(input.password);
    const verificationToken = generateEmailVerificationToken();
    const verificationTokenHash = hashEmailVerificationToken(verificationToken);
    const now = new Date();
    const verificationExpiresAt = new Date(now.getTime() + EMAIL_VERIFICATION_TTL_MS);

    try {
      const userId = await this.database.db.transaction(async (tx) => {
        const [user] = await tx
          .insert(users)
          .values({
            email,
            normalizedEmail,
            phone: input.phone,
            status: 'active',
            accountKind: 'member',
          })
          .returning({ id: users.id });

        if (!user) {
          throw new Error('user insert failed');
        }

        await tx.insert(authAccounts).values({
          userId: user.id,
          provider: 'email_password',
          providerAccountId: normalizedEmail,
          passwordHash,
        });

        await tx.insert(userProfiles).values({
          userId: user.id,
          username,
          normalizedUsername,
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          birthDate: input.birthDate,
          hideLastName: input.hideLastName,
          bio: null,
          interestSurveyRequired: true,
        });

        await tx.insert(termsConsents).values([
          {
            userId: user.id,
            consentType: 'terms',
            documentVersion: this.env.TERMS_DOCUMENT_VERSION,
          },
          {
            userId: user.id,
            consentType: 'privacy',
            documentVersion: this.env.PRIVACY_DOCUMENT_VERSION,
          },
        ]);

        await tx.insert(securityEvents).values({
          userId: user.id,
          eventType: 'auth.register',
          outcome: 'success',
          correlationId: context.correlationId,
          metadata: { provider: 'email_password' },
        });

        await tx.insert(emailVerificationTokens).values({
          userId: user.id,
          tokenHash: verificationTokenHash,
          createdAt: now,
          expiresAt: verificationExpiresAt,
        });

        return user.id;
      });

      const invitation = input.invitation;
      if (invitation)
        await this.rateLimits
          .securityStore()
          .then((store) => store.set('member:invite:' + userId, invitation, 'EX', 7 * 86400))
          .catch(() => undefined);
      await this.ensureWelcomeSystemNotification({
        userId,
        body: 'Hesabınız oluşturuldu. Yerel akışınız, gruplar, etkinlikler ve işletme kampanyaları konumunuza göre açılır. Bildirimler kısa hatırlatmalardır; bu gelen kutusu ise platformun size gönderdiği kalıcı mesajlar içindir.',
        ctaLabel: input.invitation ? 'Davetine geri dön' : 'Akışa git',
        ctaPath: input.invitation ?? '/',
      }).catch(() => undefined);

      const verificationUrl = new URL(emailVerificationPath(input.locale), this.env.APP_ORIGIN);
      verificationUrl.searchParams.set('token', verificationToken);
      const sent = await this.passwordResetMailer.sendEmailVerification({
        email,
        verificationUrl: verificationUrl.toString(),
      });
      if (!sent) {
        await this.database.db
          .update(emailVerificationTokens)
          .set({ revokedAt: new Date() })
          .where(
            and(
              eq(emailVerificationTokens.tokenHash, verificationTokenHash),
              isNull(emailVerificationTokens.usedAt),
            ),
          );
      }

      return { verificationRequired: true };
    } catch (error) {
      throw this.mapRegisterError(error);
    }
  }

  async registerBusiness(
    input: RegisterBusinessRequest,
    context: RegisterContext,
  ): Promise<{ verificationRequired: true }> {
    return this.registerOperatorAccount({
      accountKind: 'business',
      businessHandle: input.businessHandle,
      mapLocation: input.mapLocation,
      email: input.email,
      password: input.password,
      legalName: input.legalName,
      addressText: input.addressText,
      phone: input.phone,
      locale: input.locale,
      provinceId: input.provinceId,
      districtId: input.districtId,
      termsAccepted: input.termsAccepted,
      privacyAccepted: input.privacyAccepted,
      context,
    });
  }

  async registerInstitution(
    input: RegisterInstitutionRequest,
    context: RegisterContext,
  ): Promise<{ verificationRequired: true }> {
    return this.registerOperatorAccount({
      accountKind: 'institution',
      email: input.email,
      password: input.password,
      legalName: input.legalName,
      addressText: input.addressText,
      phone: input.phone,
      locale: input.locale,
      provinceId: input.provinceId,
      districtId: input.districtId,
      termsAccepted: input.termsAccepted,
      privacyAccepted: input.privacyAccepted,
      context,
    });
  }

  private async registerOperatorAccount(params: {
    accountKind: Extract<AccountKind, 'business' | 'institution'>;
    businessHandle?: string | undefined;
    mapLocation?: RegisterBusinessRequest['mapLocation'];
    email: string;
    password: string;
    legalName: string;
    addressText: string;
    phone: string;
    locale: RegisterLocale | undefined;
    provinceId: string;
    districtId: string;
    termsAccepted: boolean;
    privacyAccepted: boolean;
    context: RegisterContext;
  }): Promise<{ verificationRequired: true }> {
    await this.rateLimits.assertRegisterIp(params.context.ip);
    await this.turnstile.assertToken(
      params.context.captchaToken,
      params.context.ip,
      TURNSTILE_ACTION,
    );

    const policy = validatePasswordPolicy(params.password);
    if (!policy.ok) {
      throw new AuthHttpException(
        'VALIDATION_FAILED',
        HttpStatus.BAD_REQUEST,
        'Validation failed',
        { password: policy.reasons },
      );
    }

    if (!params.termsAccepted || !params.privacyAccepted) {
      throw new AuthHttpException('CONSENT_REQUIRED', HttpStatus.BAD_REQUEST, 'Validation failed');
    }

    const email = params.email.trim();
    const normalizedEmail = normalizeEmail(email);
    const legalName = params.legalName.trim();
    const addressText = params.addressText.trim();
    const phone = params.phone?.trim() || null;
    const passwordHash = await this.passwords.hashPassword(params.password);
    const verificationToken = generateEmailVerificationToken();
    const verificationTokenHash = hashEmailVerificationToken(verificationToken);
    const orgType = params.accountKind === 'business' ? 'business' : 'institution';
    const lastName = params.accountKind === 'business' ? 'İşletme' : 'Kurum';
    const welcomeCta = params.accountKind === 'business' ? '/isletme-paneli' : '/kurum-paneli';
    const welcomeBody =
      params.accountKind === 'business'
        ? 'İşletme hesabınız oluşturuldu. E-postanızı doğruladıktan sonra İşletme Paneli üzerinden logo ve belgelerinizi yükleyip başvurunuzu incelemeye gönderebilirsiniz.'
        : 'Kurum hesabınız oluşturuldu. E-postanızı doğruladıktan sonra Kurum Paneli üzerinden logo ve belgelerinizi yükleyip başvurunuzu incelemeye gönderebilirsiniz.';

    try {
      const userId = await this.database.db.transaction(async (tx) => {
        const districtRows = await tx
          .select({ id: districts.id, district: districts.name, province: provinces.name })
          .from(districts)
          .innerJoin(provinces, eq(districts.provinceId, provinces.id))
          .where(
            and(eq(districts.id, params.districtId), eq(districts.provinceId, params.provinceId)),
          )
          .limit(1);
        if (!districtRows[0]) {
          throw new AuthHttpException(
            'VALIDATION_FAILED',
            HttpStatus.BAD_REQUEST,
            'Validation failed',
            { districtId: ['LOCATION_RELATION_INVALID'] },
          );
        }

        const [user] = await tx
          .insert(users)
          .values({
            email,
            normalizedEmail,
            phone,
            status: 'active',
            accountKind: params.accountKind,
          })
          .returning({ id: users.id });

        if (!user) {
          throw new Error('user insert failed');
        }

        const username = params.businessHandle ?? syntheticUsername(params.accountKind, user.id);
        const now = new Date();

        await tx.insert(authAccounts).values({
          userId: user.id,
          provider: 'email_password',
          providerAccountId: normalizedEmail,
          passwordHash,
        });

        await tx.insert(userProfiles).values({
          userId: user.id,
          username,
          normalizedUsername: normalizeUsername(username),
          firstName: legalName.slice(0, 80),
          lastName,
          birthDate: OPERATOR_SENTINEL_BIRTH_DATE,
          hideLastName: true,
          bio: null,
        });

        await tx.insert(termsConsents).values([
          {
            userId: user.id,
            consentType: 'terms',
            documentVersion: this.env.TERMS_DOCUMENT_VERSION,
          },
          {
            userId: user.id,
            consentType: 'privacy',
            documentVersion: this.env.PRIVACY_DOCUMENT_VERSION,
          },
        ]);

        await tx.insert(userLocations).values({
          userId: user.id,
          provinceId: params.provinceId,
          districtId: params.districtId,
          isActive: true,
          selectedAt: now,
          changedAt: now,
          createdAt: now,
          updatedAt: now,
        });

        await tx.insert(userLocationHistory).values({
          userId: user.id,
          previousProvinceId: null,
          previousDistrictId: null,
          newProvinceId: params.provinceId,
          newDistrictId: params.districtId,
          reason: 'initial_selection',
          changedAt: now,
          metadata: { source: 'operator_register' },
        });

        const slugBase = slugifyLocationName(legalName) || params.accountKind;
        const slug = params.businessHandle ?? `${slugBase}-${randomUUID().slice(0, 8)}`;

        const [organization] = await tx
          .insert(organizations)
          .values({
            type: orgType,
            legalName,
            status: 'draft',
            ownerUserId: user.id,
          })
          .returning({ id: organizations.id, publicId: organizations.publicId });

        if (!organization) {
          throw new Error('organization insert failed');
        }

        const [profile] = await tx
          .insert(organizationProfiles)
          .values({
            organizationId: organization.id,
            slug,
            displayName: legalName,
            description: null,
            provinceId: params.provinceId,
            districtId: params.districtId,
            addressText,
            publicPhone: phone,
            publicEmail: email,
            websiteUrl: null,
            status: 'draft',
          })
          .returning({ id: organizationProfiles.id });

        if (orgType === 'business') {
          const point = params.mapLocation;
          if (
            !point ||
            !matchesBusinessDistrict(point, districtRows[0].province, districtRows[0].district)
          )
            throw new AuthHttpException(
              'VALIDATION_FAILED',
              HttpStatus.BAD_REQUEST,
              'Validation failed',
              { mapLocation: ['MAP_DISTRICT'] },
            );
          if (!profile) throw new Error('profile insert failed');
          await tx.execute(
            sql`insert into mobile_map_venues(profile_id,latitude,longitude,category) values(${profile.id},${point.latitude},${point.longitude},'other')`,
          );
        }
        await tx.insert(organizationMemberships).values({
          organizationId: organization.id,
          profileId: null,
          userId: user.id,
          role: 'owner',
          status: 'active',
          approvedByUserId: user.id,
          approvedAt: now,
        });

        await tx.insert(organizationStatusHistory).values({
          organizationId: organization.id,
          fromStatus: null,
          toStatus: 'draft',
          actorUserId: user.id,
        });

        if (profile) {
          await tx.insert(organizationStatusHistory).values({
            profileId: profile.id,
            fromStatus: null,
            toStatus: 'draft',
            actorUserId: user.id,
          });
        }

        await tx.insert(securityEvents).values({
          userId: user.id,
          eventType: 'auth.register',
          outcome: 'success',
          correlationId: params.context.correlationId,
          metadata: { provider: 'email_password', accountKind: params.accountKind },
        });

        await tx.insert(emailVerificationTokens).values({
          userId: user.id,
          tokenHash: verificationTokenHash,
          createdAt: now,
          expiresAt: new Date(now.getTime() + EMAIL_VERIFICATION_TTL_MS),
        });

        return user.id;
      });

      await this.ensureWelcomeSystemNotification({
        userId,
        body: welcomeBody,
        ctaLabel: 'Panele git',
        ctaPath: welcomeCta,
      }).catch(() => undefined);

      const verificationUrl = new URL(emailVerificationPath(params.locale), this.env.APP_ORIGIN);
      verificationUrl.searchParams.set('token', verificationToken);
      const sent = await this.passwordResetMailer.sendEmailVerification({
        email,
        verificationUrl: verificationUrl.toString(),
      });
      if (!sent) {
        await this.database.db
          .update(emailVerificationTokens)
          .set({ revokedAt: new Date() })
          .where(
            and(
              eq(emailVerificationTokens.tokenHash, verificationTokenHash),
              isNull(emailVerificationTokens.usedAt),
            ),
          );
      }
      return { verificationRequired: true };
    } catch (error) {
      throw this.mapRegisterError(error);
    }
  }

  private mapRegisterError(error: unknown): never {
    if (error instanceof AuthHttpException) {
      throw error;
    }
    if (isUniqueViolation(error)) {
      const constraint = getConstraintName(error);
      if (constraint?.includes('normalized_email')) {
        throw new AuthHttpException('EMAIL_TAKEN', HttpStatus.CONFLICT, 'Conflict');
      }
      if (
        constraint?.includes('normalized_username') ||
        constraint === 'organization_profiles_slug_uidx' ||
        constraint === 'organization_profile_addresses_pkey'
      ) {
        throw new AuthHttpException('USERNAME_TAKEN', HttpStatus.CONFLICT, 'Conflict');
      }
      if (constraint?.includes('provider_account')) {
        throw new AuthHttpException('EMAIL_TAKEN', HttpStatus.CONFLICT, 'Conflict');
      }
      throw new AuthHttpException('EMAIL_TAKEN', HttpStatus.CONFLICT, 'Conflict');
    }
    throw error;
  }

  async ensureWelcomeSystemNotification(params: {
    userId: string;
    body: string;
    ctaLabel: string;
    ctaPath: string;
  }): Promise<void> {
    await this.database.sql`
      with welcome_lock as materialized (
        select pg_advisory_xact_lock(
          hashtextextended(${params.userId} || ':system-message:welcome', 0)
        )
      ),
      existing_message as materialized (
        select sm.public_id
        from system_messages sm
        cross join welcome_lock
        where sm.recipient_user_id = ${params.userId}
          and sm.template_key = 'welcome'
        order by sm.created_at asc, sm.public_id asc
        limit 1
      ),
      inserted_message as (
        insert into system_messages (
          recipient_user_id, template_key, subject, body, sender_label, cta_label, cta_path
        )
        select
          ${params.userId}, 'welcome', ${"SosyoSpark'a hoş geldiniz"}, ${params.body},
          'SosyoSpark', ${params.ctaLabel}, ${params.ctaPath}
        from welcome_lock
        where not exists (select 1 from existing_message)
        returning public_id
      ),
      welcome_message as (
        select public_id from existing_message
        union all
        select public_id from inserted_message
        limit 1
      )
      insert into notifications (
        recipient_user_id, actor_user_id, type, entity_type, entity_public_id,
        title_key, message_key, metadata_json, dedupe_key
      )
      select
        ${params.userId}, null, 'system_message', 'system_message', wm.public_id,
        'notifications.system_message.title', 'notifications.system_message.message',
        '{}'::jsonb, 'system-message:welcome'
      from welcome_message wm
      on conflict (recipient_user_id, dedupe_key) do nothing
    `;
  }

  async login(
    input: LoginRequest,
    context: { ip?: string; userAgent?: string; correlationId: string },
  ): Promise<{ token: string; user: SessionUser }> {
    await this.rateLimits.assertLoginIp(context.ip);
    const normalizedEmail = normalizeEmail(input.email);
    const attempt = await this.rateLimits.beginLogin(normalizedEmail);
    let finished = false;
    try {
      await this.rateLimits.assertLoginAccount(normalizedEmail);

      const rows = await this.database.db
        .select({
          userId: users.id,
          status: users.status,
          accountKind: users.accountKind,
          emailVerifiedAt: users.emailVerifiedAt,
          passwordHash: authAccounts.passwordHash,
        })
        .from(users)
        .innerJoin(
          authAccounts,
          and(eq(authAccounts.userId, users.id), eq(authAccounts.provider, 'email_password')),
        )
        .where(eq(users.normalizedEmail, normalizedEmail))
        .limit(1);

      const row = rows[0];
      const dummyHash =
        '$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
      const passwordHash = row?.passwordHash ?? dummyHash;
      const passwordOk = await this.passwords.verifyPassword(passwordHash, input.password);

      if (!row || !row.passwordHash || !passwordOk) {
        finished = true;
        await attempt('failure');
        await this.writeSecurityEvent({
          userId: row?.userId ?? null,
          eventType: 'auth.login',
          outcome: 'failure',
          correlationId: context.correlationId,
          metadata: { reason: 'invalid_credentials' },
        });
        throw new AuthHttpException(
          'INVALID_CREDENTIALS',
          HttpStatus.UNAUTHORIZED,
          'Invalid credentials',
        );
      }

      if (row.status !== 'active') {
        await this.writeSecurityEvent({
          userId: row.userId,
          eventType: 'auth.login',
          outcome: 'denied',
          correlationId: context.correlationId,
          metadata: { reason: 'account_unavailable' },
        });
        throw new AuthHttpException(
          'ACCOUNT_UNAVAILABLE',
          HttpStatus.FORBIDDEN,
          'Account unavailable',
        );
      }

      if (!row.emailVerifiedAt) {
        await this.writeSecurityEvent({
          userId: row.userId,
          eventType: 'auth.login',
          outcome: 'denied',
          correlationId: context.correlationId,
          metadata: { reason: 'email_not_verified' },
        });
        throw new AuthHttpException(
          'EMAIL_NOT_VERIFIED',
          HttpStatus.FORBIDDEN,
          'Email verification required',
        );
      }

      finished = true;
      await attempt('success');
      const created = await this.sessions.createSession({
        userId: row.userId,
        userAgent: context.userAgent,
        ip: context.ip,
      });

      await this.database.db
        .update(users)
        .set({ lastLoginAt: new Date(), updatedAt: new Date() })
        .where(eq(users.id, row.userId));

      await this.writeSecurityEvent({
        userId: row.userId,
        eventType: 'auth.login',
        outcome: 'success',
        correlationId: context.correlationId,
        metadata: {},
      });

      return { token: created.token, user: created.user };
    } finally {
      if (!finished) await attempt('cancel');
    }
  }

  async logout(params: {
    sessionId: string;
    userId: string;
    correlationId: string;
  }): Promise<void> {
    await this.sessions.revokeSession(params.sessionId, 'logout');
    await this.writeSecurityEvent({
      userId: params.userId,
      eventType: 'auth.logout',
      outcome: 'success',
      correlationId: params.correlationId,
      metadata: { sessionId: params.sessionId },
    });
  }

  async resendEmailVerification(
    input: ResendEmailVerificationRequest,
    context: { ip?: string },
  ): Promise<void> {
    await this.rateLimits.assertPasswordResetIp(context.ip);
    const normalizedEmail = normalizeEmail(input.email);
    const rows = await this.database.db
      .select({ userId: users.id, email: users.email })
      .from(users)
      .innerJoin(
        authAccounts,
        and(eq(authAccounts.userId, users.id), eq(authAccounts.provider, 'email_password')),
      )
      .where(
        and(
          eq(users.normalizedEmail, normalizedEmail),
          eq(users.status, 'active'),
          isNull(users.emailVerifiedAt),
        ),
      )
      .limit(1);
    const account = rows[0];
    if (!account) return;

    const token = generateEmailVerificationToken();
    const tokenHash = hashEmailVerificationToken(token);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + EMAIL_VERIFICATION_TTL_MS);
    const [created] = await this.database.db.transaction(async (tx) => {
      await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, account.userId))
        .limit(1)
        .for('update');
      await tx
        .update(emailVerificationTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(emailVerificationTokens.userId, account.userId),
            isNull(emailVerificationTokens.usedAt),
            isNull(emailVerificationTokens.revokedAt),
          ),
        );
      return tx
        .insert(emailVerificationTokens)
        .values({ userId: account.userId, tokenHash, createdAt: now, expiresAt })
        .returning({ id: emailVerificationTokens.id });
    });
    if (!created) return;

    const verificationUrl = new URL(emailVerificationPath(input.locale), this.env.APP_ORIGIN);
    verificationUrl.searchParams.set('token', token);
    const sent = await this.passwordResetMailer.sendEmailVerification({
      email: account.email,
      verificationUrl: verificationUrl.toString(),
    });
    if (!sent) {
      await this.database.db
        .update(emailVerificationTokens)
        .set({ revokedAt: new Date() })
        .where(
          and(eq(emailVerificationTokens.id, created.id), isNull(emailVerificationTokens.usedAt)),
        );
    }
  }

  async verifyEmail(token: string): Promise<void> {
    const tokenHash = hashEmailVerificationToken(token);
    const now = new Date();
    const verified = await this.database.db.transaction(async (tx) => {
      const rows = await tx
        .select({
          id: emailVerificationTokens.id,
          userId: emailVerificationTokens.userId,
          expiresAt: emailVerificationTokens.expiresAt,
          usedAt: emailVerificationTokens.usedAt,
          revokedAt: emailVerificationTokens.revokedAt,
        })
        .from(emailVerificationTokens)
        .where(eq(emailVerificationTokens.tokenHash, tokenHash))
        .limit(1)
        .for('update');
      const verification = rows[0];
      if (
        !verification ||
        verification.usedAt ||
        verification.revokedAt ||
        verification.expiresAt.getTime() <= now.getTime()
      ) {
        return false;
      }

      const consumed = await tx
        .update(emailVerificationTokens)
        .set({ usedAt: now })
        .where(
          and(
            eq(emailVerificationTokens.id, verification.id),
            isNull(emailVerificationTokens.usedAt),
            isNull(emailVerificationTokens.revokedAt),
          ),
        )
        .returning({ id: emailVerificationTokens.id });
      if (!consumed[0]) return false;

      await tx
        .update(users)
        .set({ emailVerifiedAt: now, updatedAt: now })
        .where(eq(users.id, verification.userId));
      await tx
        .update(emailVerificationTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(emailVerificationTokens.userId, verification.userId),
            ne(emailVerificationTokens.id, verification.id),
            isNull(emailVerificationTokens.usedAt),
            isNull(emailVerificationTokens.revokedAt),
          ),
        );
      return true;
    });
    if (!verified) {
      throw new AuthHttpException(
        'EMAIL_VERIFICATION_TOKEN_INVALID',
        HttpStatus.BAD_REQUEST,
        'Invalid or expired email verification token',
      );
    }
  }

  async forgotPassword(
    input: ForgotPasswordRequest,
    context: { ip?: string; correlationId: string },
  ): Promise<void> {
    await this.rateLimits.assertPasswordResetIp(context.ip);

    const normalizedEmail = normalizeEmail(input.email);
    const rows = await this.database.db
      .select({ userId: users.id, email: users.email })
      .from(users)
      .innerJoin(
        authAccounts,
        and(eq(authAccounts.userId, users.id), eq(authAccounts.provider, 'email_password')),
      )
      .where(and(eq(users.normalizedEmail, normalizedEmail), eq(users.status, 'active')))
      .limit(1);
    const account = rows[0];
    if (!account) {
      return;
    }

    const token = generatePasswordResetToken();
    const tokenHash = hashPasswordResetToken(token);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MS);
    const [created] = await this.database.db.transaction(async (tx) => {
      await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, account.userId))
        .limit(1)
        .for('update');
      await tx
        .update(passwordResetTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(passwordResetTokens.userId, account.userId),
            isNull(passwordResetTokens.usedAt),
            isNull(passwordResetTokens.revokedAt),
          ),
        );

      return tx
        .insert(passwordResetTokens)
        .values({
          userId: account.userId,
          tokenHash,
          createdAt: now,
          expiresAt,
        })
        .returning({ id: passwordResetTokens.id });
    });
    if (!created) {
      return;
    }

    const resetUrl = new URL('/sifre-sifirla', this.env.APP_ORIGIN);
    resetUrl.searchParams.set('token', token);
    const sent = await this.passwordResetMailer.sendPasswordReset({
      email: account.email,
      resetUrl: resetUrl.toString(),
    });
    if (!sent) {
      await this.database.db
        .update(passwordResetTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(passwordResetTokens.id, created.id), isNull(passwordResetTokens.usedAt)));
    }
  }

  async resetPassword(
    input: ResetPasswordRequest,
    context: { ip?: string; correlationId: string },
  ): Promise<void> {
    await this.rateLimits.assertPasswordResetIp(context.ip);

    const policy = validatePasswordPolicy(input.password);
    if (!policy.ok) {
      throw new AuthHttpException(
        'VALIDATION_FAILED',
        HttpStatus.BAD_REQUEST,
        'Validation failed',
        { password: policy.reasons },
      );
    }

    const passwordHash = await this.passwords.hashPassword(input.password);
    const tokenHash = hashPasswordResetToken(input.token);
    const now = new Date();

    const userId = await this.database.db.transaction(async (tx) => {
      const tokenRows = await tx
        .select({
          id: passwordResetTokens.id,
          userId: passwordResetTokens.userId,
          expiresAt: passwordResetTokens.expiresAt,
          usedAt: passwordResetTokens.usedAt,
          revokedAt: passwordResetTokens.revokedAt,
        })
        .from(passwordResetTokens)
        .where(eq(passwordResetTokens.tokenHash, tokenHash))
        .limit(1)
        .for('update');
      const resetToken = tokenRows[0];
      if (
        !resetToken ||
        resetToken.usedAt ||
        resetToken.revokedAt ||
        resetToken.expiresAt.getTime() <= now.getTime()
      ) {
        throw invalidPasswordResetToken();
      }

      const accounts = await tx
        .select({ id: authAccounts.id })
        .from(authAccounts)
        .where(
          and(
            eq(authAccounts.userId, resetToken.userId),
            eq(authAccounts.provider, 'email_password'),
          ),
        )
        .limit(1);
      const account = accounts[0];
      if (!account) {
        throw invalidPasswordResetToken();
      }

      await tx
        .update(authAccounts)
        .set({ passwordHash, updatedAt: now })
        .where(eq(authAccounts.id, account.id));
      await tx
        .update(passwordResetTokens)
        .set({ usedAt: now })
        .where(
          and(
            eq(passwordResetTokens.id, resetToken.id),
            isNull(passwordResetTokens.usedAt),
            isNull(passwordResetTokens.revokedAt),
          ),
        );
      await tx
        .update(passwordResetTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(passwordResetTokens.userId, resetToken.userId),
            ne(passwordResetTokens.id, resetToken.id),
            isNull(passwordResetTokens.usedAt),
            isNull(passwordResetTokens.revokedAt),
          ),
        );
      await tx
        .update(sessions)
        .set({ revokedAt: now, revokeReason: 'password_reset' })
        .where(and(eq(sessions.userId, resetToken.userId), isNull(sessions.revokedAt)));

      return resetToken.userId;
    });

    await this.writeSecurityEvent({
      userId,
      eventType: 'auth.password_reset',
      outcome: 'success',
      correlationId: context.correlationId,
      metadata: { revokedSessions: true },
    });
  }

  async requestPasswordChangeCode(userId: string): Promise<{ maskedEmail: string }> {
    await this.rateLimits.assertUserAction(userId, 'chpwd-code', 5, 15 * 60);
    const rows = await this.database.db
      .select({ email: users.email, emailVerifiedAt: users.emailVerifiedAt })
      .from(users)
      .where(and(eq(users.id, userId), eq(users.status, 'active')))
      .limit(1);
    const account = rows[0];
    if (!account?.emailVerifiedAt) {
      throw new AuthHttpException(
        'EMAIL_NOT_VERIFIED',
        HttpStatus.FORBIDDEN,
        'Email verification required',
      );
    }

    const code = generatePasswordChangeCode();
    const codeDigest = digestPasswordChangeCode(code, this.env.SESSION_SECRET);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + PASSWORD_CHANGE_CODE_TTL_MS);
    const [created] = await this.database.db.transaction(async (tx) => {
      await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1)
        .for('update');
      await tx
        .update(passwordChangeCodes)
        .set({ revokedAt: now })
        .where(
          and(
            eq(passwordChangeCodes.userId, userId),
            isNull(passwordChangeCodes.usedAt),
            isNull(passwordChangeCodes.revokedAt),
          ),
        );
      return tx
        .insert(passwordChangeCodes)
        .values({ userId, codeDigest, createdAt: now, expiresAt })
        .returning({ id: passwordChangeCodes.id });
    });
    if (!created) {
      throw new AuthHttpException('ACCOUNT_UNAVAILABLE', HttpStatus.SERVICE_UNAVAILABLE);
    }

    const sent = await this.passwordResetMailer.sendPasswordChangeCode({
      email: account.email,
      code,
    });
    if (!sent) {
      await this.database.db
        .update(passwordChangeCodes)
        .set({ revokedAt: new Date() })
        .where(and(eq(passwordChangeCodes.id, created.id), isNull(passwordChangeCodes.usedAt)));
      throw new AuthHttpException('ACCOUNT_UNAVAILABLE', HttpStatus.SERVICE_UNAVAILABLE);
    }
    return { maskedEmail: maskEmail(account.email) };
  }

  async changePassword(
    userId: string,
    sessionId: string,
    input: ChangePasswordRequest,
    correlationId: string,
  ): Promise<void> {
    await this.rateLimits.assertChangePassword(userId);

    const policy = validatePasswordPolicy(input.newPassword);
    if (!policy.ok) {
      throw new AuthHttpException(
        'VALIDATION_FAILED',
        HttpStatus.BAD_REQUEST,
        'Validation failed',
        { newPassword: policy.reasons },
      );
    }

    if (input.currentPassword === input.newPassword) {
      throw new AuthHttpException('PASSWORD_REUSE', HttpStatus.BAD_REQUEST, 'Validation failed');
    }

    const rows = await this.database.db
      .select({
        accountId: authAccounts.id,
        passwordHash: authAccounts.passwordHash,
      })
      .from(authAccounts)
      .where(and(eq(authAccounts.userId, userId), eq(authAccounts.provider, 'email_password')))
      .limit(1);

    const account = rows[0];
    if (!account?.passwordHash) {
      throw new AuthHttpException(
        'CURRENT_PASSWORD_INVALID',
        HttpStatus.BAD_REQUEST,
        'Validation failed',
      );
    }

    const currentOk = await this.passwords.verifyPassword(
      account.passwordHash,
      input.currentPassword,
    );
    if (!currentOk) {
      await this.writeSecurityEvent({
        userId,
        eventType: 'auth.change_password',
        outcome: 'failure',
        correlationId,
        metadata: { reason: 'current_password_invalid' },
      });
      throw new AuthHttpException(
        'CURRENT_PASSWORD_INVALID',
        HttpStatus.BAD_REQUEST,
        'Validation failed',
      );
    }

    const verifiedRows = await this.database.db
      .select({ emailVerifiedAt: users.emailVerifiedAt })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!verifiedRows[0]?.emailVerifiedAt) {
      throw new AuthHttpException(
        'EMAIL_NOT_VERIFIED',
        HttpStatus.FORBIDDEN,
        'Email verification required',
      );
    }

    const newHash = await this.passwords.hashPassword(input.newPassword);
    const now = new Date();
    const result = await this.database.db.transaction(async (tx) => {
      const codeRows = await tx
        .select({
          id: passwordChangeCodes.id,
          codeDigest: passwordChangeCodes.codeDigest,
          expiresAt: passwordChangeCodes.expiresAt,
          failedAttempts: passwordChangeCodes.failedAttempts,
        })
        .from(passwordChangeCodes)
        .where(
          and(
            eq(passwordChangeCodes.userId, userId),
            isNull(passwordChangeCodes.usedAt),
            isNull(passwordChangeCodes.revokedAt),
          ),
        )
        .orderBy(desc(passwordChangeCodes.createdAt))
        .limit(1)
        .for('update');
      const challenge = codeRows[0];
      if (
        !challenge ||
        challenge.expiresAt.getTime() <= now.getTime() ||
        challenge.failedAttempts >= PASSWORD_CHANGE_MAX_ATTEMPTS
      ) {
        return { ok: false as const };
      }
      if (!passwordChangeCodeMatches(input.code, challenge.codeDigest, this.env.SESSION_SECRET)) {
        const failedAttempts = challenge.failedAttempts + 1;
        await tx
          .update(passwordChangeCodes)
          .set({
            failedAttempts,
            ...(failedAttempts >= PASSWORD_CHANGE_MAX_ATTEMPTS ? { revokedAt: now } : {}),
          })
          .where(eq(passwordChangeCodes.id, challenge.id));
        return { ok: false as const };
      }

      const consumed = await tx
        .update(passwordChangeCodes)
        .set({ usedAt: now })
        .where(
          and(
            eq(passwordChangeCodes.id, challenge.id),
            isNull(passwordChangeCodes.usedAt),
            isNull(passwordChangeCodes.revokedAt),
          ),
        )
        .returning({ id: passwordChangeCodes.id });
      if (!consumed[0]) return { ok: false as const };

      await tx
        .update(authAccounts)
        .set({ passwordHash: newHash, updatedAt: now })
        .where(eq(authAccounts.id, account.accountId));
      await tx
        .update(passwordChangeCodes)
        .set({ revokedAt: now })
        .where(
          and(
            eq(passwordChangeCodes.userId, userId),
            ne(passwordChangeCodes.id, challenge.id),
            isNull(passwordChangeCodes.usedAt),
            isNull(passwordChangeCodes.revokedAt),
          ),
        );
      await tx
        .update(sessions)
        .set({ revokedAt: now, revokeReason: 'password_change' })
        .where(
          and(eq(sessions.userId, userId), ne(sessions.id, sessionId), isNull(sessions.revokedAt)),
        );
      return { ok: true as const };
    });

    if (!result.ok) {
      await this.writeSecurityEvent({
        userId,
        eventType: 'auth.change_password',
        outcome: 'failure',
        correlationId,
        metadata: { reason: 'verification_code_invalid' },
      });
      throw new AuthHttpException(
        'PASSWORD_CHANGE_CODE_INVALID',
        HttpStatus.BAD_REQUEST,
        'Invalid or expired password change code',
      );
    }

    await this.writeSecurityEvent({
      userId,
      eventType: 'auth.change_password',
      outcome: 'success',
      correlationId,
      metadata: { revokedOtherSessions: true },
    });
  }

  async getProfile(userId: string): Promise<SessionUser> {
    return this.sessions.loadSessionUser(userId);
  }

  async updateProfile(userId: string, input: UpdateProfileRequest): Promise<SessionUser> {
    if (input.username !== undefined) {
      assertUsernameAvailable(input.username);
    }
    await this.database.sql.begin(async (tx) => {
      const [user] =
        await tx`select id from users where id=${userId} and status='active' for update`;
      if (!user) throw new AuthHttpException('UNAUTHORIZED', HttpStatus.UNAUTHORIZED);
      const [profile] =
        await tx`select first_name,last_name,username from user_profiles where user_id=${userId} for update`;
      if (!profile) throw new AuthHttpException('UNAUTHORIZED', HttpStatus.UNAUTHORIZED);
      const first =
        input.firstName && input.firstName !== profile.first_name ? input.firstName : null;
      const last = input.lastName && input.lastName !== profile.last_name ? input.lastName : null;
      const username =
        input.username && input.username !== profile.username ? input.username : null;
      if (username) {
        const normalized = normalizeUsername(username);
        const [taken] =
          await tx`select 1 from user_profiles where normalized_username=${normalized} and user_id<>${userId}
          union all select 1 from organization_profile_addresses where slug=${normalized} and pending_owner_id<>${userId} limit 1`;
        if (taken) throw new AuthHttpException('USERNAME_TAKEN', HttpStatus.CONFLICT, 'Conflict');
      }
      if (first || last || username) {
        // A replacement gets a fresh review id so an old browser tab can never approve new values.
        await tx`insert into pending_profile_changes(user_id,first_name,last_name,username)
          values(${userId},${first},${last},${username})
          on conflict(user_id) do update set id=excluded.id, requested_at=excluded.requested_at,
          first_name=excluded.first_name,last_name=excluded.last_name,username=excluded.username
          where (pending_profile_changes.first_name,pending_profile_changes.last_name,pending_profile_changes.username)
          is distinct from (excluded.first_name,excluded.last_name,excluded.username)`;
      }
      const updates = {
        updated_at: new Date().toISOString(),
        ...(input.hideLastName !== undefined ? { hide_last_name: input.hideLastName } : {}),
        ...(input.friendListVisibility !== undefined
          ? { friend_list_visibility: input.friendListVisibility }
          : {}),
        ...(input.bio !== undefined ? { bio: input.bio?.trim() || null } : {}),
        ...(input.themePreference !== undefined ? { theme_preference: input.themePreference } : {}),
      };
      await tx`update user_profiles set ${tx(updates)} where user_id=${userId}`;
      await tx`update users set updated_at=now() where id=${userId}`;
    });

    return this.sessions.loadSessionUser(userId);
  }

  async uploadAvatar(
    userId: string,
    body: Buffer,
    contentType: string | undefined,
  ): Promise<SessionUser> {
    const declaredType = normalizeImageContentType(contentType);
    if (!declaredType) {
      throw mediaError('AVATAR_UNSUPPORTED_TYPE', HttpStatus.BAD_REQUEST);
    }
    if (body.length === 0) {
      throw mediaError('AVATAR_EMPTY', HttpStatus.BAD_REQUEST);
    }
    if (body.length > AVATAR_MAX_BYTES) {
      throw mediaError('AVATAR_TOO_LARGE', HttpStatus.PAYLOAD_TOO_LARGE);
    }

    let optimized;
    try {
      optimized = await createOptimizedPlatformImage(body, { maxEdge: 512, quality: 78 });
    } catch (error) {
      await this.mediaAudit.recordInvalidMedia({
        userId,
        surface: 'avatar',
        reason: error instanceof Error ? error.message : 'MEDIA_INVALID',
        declaredMimeType: contentType,
        sizeBytes: body.length,
      });
      throw mediaError('AVATAR_INVALID_IMAGE', HttpStatus.BAD_REQUEST);
    }
    if (optimized.source.mimeType !== declaredType) {
      await this.mediaAudit.recordInvalidMedia({
        userId,
        surface: 'avatar',
        reason: 'MEDIA_MIME_MISMATCH',
        declaredMimeType: contentType,
        sizeBytes: body.length,
      });
      throw mediaError('AVATAR_CONTENT_TYPE_MISMATCH', HttpStatus.BAD_REQUEST);
    }

    const key = this.storage.createAvatarImageKey(userId, 'webp');
    const existing = await this.database.db
      .select({ avatarKey: userProfiles.avatarKey })
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId))
      .limit(1);
    const previousAvatarKey = existing[0]?.avatarKey;

    await this.storage.putObject({ key, body: optimized.webp, mimeType: 'image/webp' });

    await this.database.db
      .update(userProfiles)
      .set({ avatarKey: key, updatedAt: new Date() })
      .where(eq(userProfiles.userId, userId));

    if (previousAvatarKey && previousAvatarKey !== key) {
      await this.storage.deleteObject(previousAvatarKey).catch(() => undefined);
    }

    await this.database.db.update(users).set({ updatedAt: new Date() }).where(eq(users.id, userId));
    return this.sessions.loadSessionUser(userId);
  }

  async getAvatar(
    viewerUserId: string,
    userId: string,
  ): Promise<{ file: StreamableFile; contentType: string }> {
    await this.assertMediaVisibleToViewer(viewerUserId, userId);
    const rows = await this.database.db
      .select({ avatarKey: userProfiles.avatarKey })
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId))
      .limit(1);
    const avatarKey = rows[0]?.avatarKey;
    if (!avatarKey) {
      throw mediaError('AVATAR_NOT_FOUND', HttpStatus.NOT_FOUND);
    }
    return this.storage.getObject(avatarKey);
  }

  async uploadCover(
    userId: string,
    body: Buffer,
    contentType: string | undefined,
  ): Promise<SessionUser> {
    const declaredType = normalizeImageContentType(contentType);
    if (!declaredType) {
      throw mediaError('COVER_UNSUPPORTED_TYPE', HttpStatus.BAD_REQUEST);
    }
    if (body.length === 0) {
      throw mediaError('COVER_EMPTY', HttpStatus.BAD_REQUEST);
    }
    if (body.length > AVATAR_MAX_BYTES) {
      throw mediaError('COVER_TOO_LARGE', HttpStatus.PAYLOAD_TOO_LARGE);
    }

    let optimized;
    try {
      optimized = await createOptimizedPlatformImage(body, { maxEdge: 1920 });
    } catch (error) {
      await this.mediaAudit.recordInvalidMedia({
        userId,
        surface: 'cover',
        reason: error instanceof Error ? error.message : 'MEDIA_INVALID',
        declaredMimeType: contentType,
        sizeBytes: body.length,
      });
      throw mediaError('COVER_INVALID_IMAGE', HttpStatus.BAD_REQUEST);
    }
    if (optimized.source.mimeType !== declaredType) {
      await this.mediaAudit.recordInvalidMedia({
        userId,
        surface: 'cover',
        reason: 'MEDIA_MIME_MISMATCH',
        declaredMimeType: contentType,
        sizeBytes: body.length,
      });
      throw mediaError('COVER_CONTENT_TYPE_MISMATCH', HttpStatus.BAD_REQUEST);
    }

    const key = this.storage.createCoverImageKey(userId, 'webp');
    await this.storage.putObject({ key, body: optimized.webp, mimeType: 'image/webp' });
    let previousCoverKey: string | null = null;
    try {
      previousCoverKey = await this.database.sql.begin(async (tx) => {
        const [profile] = await tx<{ cover_key: string | null }[]>`
          select cover_key from user_profiles where user_id=${userId} for update`;
        if (!profile) throw mediaError('PROFILE_NOT_FOUND', HttpStatus.NOT_FOUND);
        await tx`update user_profiles set cover_key=${key}, updated_at=now() where user_id=${userId}`;
        await tx`update users set updated_at=now() where id=${userId}`;
        return profile.cover_key;
      });
    } catch (error) {
      await this.storage.deleteObject(key).catch(() => undefined);
      throw error;
    }
    if (previousCoverKey && previousCoverKey !== key) {
      await this.storage.deleteObject(previousCoverKey).catch(() => undefined);
    }
    return this.sessions.loadSessionUser(userId);
  }

  async getCover(
    viewerUserId: string,
    userId: string,
  ): Promise<{ file: StreamableFile; contentType: string }> {
    await this.assertMediaVisibleToViewer(viewerUserId, userId);
    const rows = await this.database.db
      .select({ coverKey: userProfiles.coverKey })
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId))
      .limit(1);
    const coverKey = rows[0]?.coverKey;
    if (!coverKey) {
      throw mediaError('COVER_NOT_FOUND', HttpStatus.NOT_FOUND);
    }
    return this.storage.getObject(coverKey);
  }

  /**
   * Avatar ve kapak uçları ham `userId` ile çağrıldığı için, kullanıcılar arası
   * veri izolasyonu burada uygulanmalıdır. Sosyal profil (`social.service.ts`)
   * engel durumunda kapak ve biyografiyi gizler; doğrudan medya ucu aynı kuralı
   * atlarsa engellenen kullanıcı, engelleyenin kapak görselini yine de
   * çekebilir (denetim BULGU-R2-03).
   *
   * Kural:
   * - Kullanıcı kendi görsellerini her zaman görür.
   * - Hesap `active` değilse (askıya alınmış/devre dışı) görseller gizlenir.
   * - İki yön arasında `user_blocks` kaydı varsa görseller gizlenir.
   *
   * Gizleme 404 ile yapılır; 403 dönmek engelin varlığını doğrulardı.
   */
  private async assertMediaVisibleToViewer(
    viewerUserId: string,
    targetUserId: string,
  ): Promise<void> {
    if (viewerUserId === targetUserId) return;

    const [target] = await this.database.db
      .select({ status: users.status })
      .from(users)
      .where(eq(users.id, targetUserId))
      .limit(1);
    if (!target || target.status !== 'active') {
      throw mediaError('AVATAR_NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    const [block] = await this.database.sql<{ blocker_user_id: string }[]>`
      select blocker_user_id from user_blocks
      where (blocker_user_id = ${viewerUserId} and blocked_user_id = ${targetUserId})
         or (blocker_user_id = ${targetUserId} and blocked_user_id = ${viewerUserId})
      limit 1
    `;
    if (block) {
      throw mediaError('AVATAR_NOT_FOUND', HttpStatus.NOT_FOUND);
    }
  }

  async countUsers(): Promise<number> {
    const rows = await this.database.db.select({ count: sql<number>`count(*)::int` }).from(users);
    return rows[0]?.count ?? 0;
  }

  async setUserStatus(userId: string, status: 'active' | 'suspended' | 'disabled'): Promise<void> {
    await this.database.db
      .update(users)
      .set({ status, updatedAt: new Date() })
      .where(eq(users.id, userId));
  }

  private async writeSecurityEvent(params: {
    userId: string | null;
    eventType: string;
    outcome: 'success' | 'failure' | 'denied';
    correlationId: string;
    metadata: Record<string, unknown>;
  }): Promise<void> {
    await this.database.db.insert(securityEvents).values({
      userId: params.userId,
      eventType: params.eventType,
      outcome: params.outcome,
      correlationId: params.correlationId,
      metadata: params.metadata,
    });
  }
}

function unwrapDbError(error: unknown): Record<string, unknown> | null {
  if (typeof error !== 'object' || error === null) {
    return null;
  }
  const record = error as Record<string, unknown>;
  if (typeof record.cause === 'object' && record.cause !== null) {
    return record.cause as Record<string, unknown>;
  }
  return record;
}

function isUniqueViolation(error: unknown): boolean {
  const cause = unwrapDbError(error);
  return cause?.code === '23505';
}

function getConstraintName(error: unknown): string | undefined {
  const cause = unwrapDbError(error);
  if (cause && typeof cause.constraint_name === 'string') {
    return cause.constraint_name;
  }
  if (cause && typeof cause.constraint === 'string') {
    return cause.constraint;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return undefined;
}

function assertUsernameAvailable(username: string): void {
  if (isReservedUsername(username)) {
    throw new AuthHttpException(
      'USERNAME_RESERVED',
      HttpStatus.BAD_REQUEST,
      'Username is unavailable',
      { username: ['USERNAME_RESERVED'] },
    );
  }
}

const AVATAR_MAX_BYTES = PROFILE_IMAGE_MAX_BYTES;
const OPERATOR_SENTINEL_BIRTH_DATE = '1990-01-01';
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const PASSWORD_CHANGE_CODE_TTL_MS = 10 * 60 * 1000;
const PASSWORD_CHANGE_MAX_ATTEMPTS = 5;

function invalidPasswordResetToken(): AuthHttpException {
  return new AuthHttpException(
    'PASSWORD_RESET_TOKEN_INVALID',
    HttpStatus.BAD_REQUEST,
    'Invalid or expired password reset token',
  );
}

function syntheticUsername(kind: 'business' | 'institution', userId: string): string {
  const prefix = kind === 'business' ? 'biz' : 'ins';
  return `${prefix}_${userId.replace(/-/g, '').slice(0, 12)}`;
}

function maskEmail(email: string): string {
  const separator = email.lastIndexOf('@');
  if (separator <= 0) return '***';
  const local = email.slice(0, separator);
  const domain = email.slice(separator + 1);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function normalizeImageContentType(value: string | undefined): 'image/jpeg' | 'image/png' | null {
  const normalized = value?.split(';')[0]?.trim().toLowerCase();
  if (normalized === 'image/jpeg' || normalized === 'image/png') {
    return normalized;
  }
  return null;
}

function mediaError(code: string, status: HttpStatus): HttpException {
  return new HttpException({ code, message: code }, status);
}
