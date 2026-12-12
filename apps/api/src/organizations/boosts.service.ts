import {
  BOOST_PACKAGES,
  boostPackageCredits,
  boostPackageDurationMs,
  type BoostedPostStatus,
  type BoostPackageType,
} from '@sosyospark/contracts';
import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { DatabaseClient } from '@sosyospark/database';
import { DATABASE_CLIENT } from '../tokens.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { OrganizationsService } from './organizations.service.js';
import { canManageOrganization } from './organization-policy.js';

type BoostRow = {
  package_type: string;
  participation_cost: number;
  starts_at: Date | string;
  ends_at: Date | string;
  active: boolean;
};

function toBoostStatus(row: BoostRow): BoostedPostStatus {
  return {
    packageType: row.package_type as BoostPackageType,
    participationCost: row.participation_cost,
    startsAt: new Date(row.starts_at).toISOString(),
    endsAt: new Date(row.ends_at).toISOString(),
    active: row.active,
  };
}

/**
 * İşletme gönderilerini "Öne Çıkar" akışına alan servis.
 * Ücret, işletmenin katılım hakkı (participation credit) bakiyesinden düşülür;
 * süre dolduğunda kayıt pasifleşir ve gönderi normal akışta kalmaya devam eder.
 */
@Injectable()
export class BoostsService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(OrganizationsService) private readonly organizations: OrganizationsService,
    @Inject(ModerationService) private readonly moderation: ModerationService,
  ) {}

  async status(
    publicId: string,
    userId: string,
    postPublicId: string,
  ): Promise<BoostedPostStatus | null> {
    const manage = await this.requireManager(publicId, userId);
    const rows = await this.database.sql<BoostRow[]>`
      select b.package_type, b.participation_cost, b.starts_at, b.ends_at, b.active
      from boosted_posts b
      join posts p on p.id = b.post_id
      where p.public_id = ${postPublicId}
        and p.organization_id = ${manage.organizationId}
      order by b.created_at desc
      limit 1
    `;
    const row = rows[0];
    return row ? toBoostStatus(row) : null;
  }

  async boost(
    publicId: string,
    userId: string,
    postPublicId: string,
    packageType: BoostPackageType,
  ): Promise<BoostedPostStatus> {
    await this.moderation.assertMutationAllowed(userId, 'organization_actions');
    const manage = await this.requireManager(publicId, userId);
    if (manage.manage.type !== 'business') {
      throw new HttpException(
        { code: 'ORGANIZATION_NOT_FOUND', message: 'Organization not found' },
        HttpStatus.NOT_FOUND,
      );
    }
    const credits = boostPackageCredits(packageType);
    const durationMs = boostPackageDurationMs(packageType);

    return this.database.sql.begin(async (sql) => {
      const postRows = await sql<{ id: string; status: string }[]>`
        select id, status from posts
        where public_id = ${postPublicId}
          and organization_id = ${manage.organizationId}
          and status = 'published'
        for update
      `;
      const post = postRows[0];
      if (!post) {
        throw new HttpException(
          { code: 'POST_NOT_FOUND', message: 'Post not found' },
          HttpStatus.NOT_FOUND,
        );
      }

      const existing = await sql<{ id: string }[]>`
        select id from boosted_posts
        where post_id = ${post.id} and active = true
        limit 1
      `;
      if (existing[0]) {
        throw new HttpException(
          { code: 'POST_ALREADY_BOOSTED', message: 'Post is already boosted' },
          HttpStatus.CONFLICT,
        );
      }

      // Katılım hesabını kilitle ve bakiyeyi düş.
      const accountRows = await sql<{ available_credits: number }[]>`
        select available_credits from participation_accounts
        where organization_profile_id = ${manage.profileId}
        for update
      `;
      const account = accountRows[0];
      if (!account || account.available_credits < credits) {
        throw new HttpException(
          {
            code: 'PARTICIPATION_CREDITS_INSUFFICIENT',
            message: 'Not enough participation credits',
          },
          HttpStatus.PAYMENT_REQUIRED,
        );
      }

      const startsAt = new Date();
      const endsAt = new Date(startsAt.getTime() + durationMs);
      const inserted = await sql<(BoostRow & { id: string })[]>`
        insert into boosted_posts (post_id, organization_id, package_type, participation_cost, starts_at, ends_at, active)
        values (
          ${post.id},
          ${manage.organizationId},
          ${packageType},
          ${credits},
          ${startsAt.toISOString()},
          ${endsAt.toISOString()},
          true
        )
        returning id, package_type, participation_cost, starts_at, ends_at, active
      `;
      const row = inserted[0];
      if (!row) {
        throw new HttpException(
          { code: 'BOOST_CREATE_FAILED', message: 'Boost could not be created' },
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      // The database ties the append-only debit to this exact boost and updates
      // the available balance atomically. A retry cannot debit the same boost twice.
      await sql`insert into participation_movements(organization_profile_id, quantity, type, reason, boost_id, reference)
        values (${manage.profileId}, ${credits}, 'CONSUME', ${`Gönderi öne çıkarma (${packageType})`}, ${row.id}, ${`boost:${row.id}`})`;
      return toBoostStatus(row);
    });
  }

  private async requireManager(publicId: string, userId: string) {
    const manage = await this.organizations.manage(publicId, userId);
    const profile = manage.profiles[0];
    if (!profile || !canManageOrganization(profile.viewerRole)) {
      throw new HttpException(
        { code: 'ORGANIZATION_NOT_FOUND', message: 'Organization not found' },
        HttpStatus.NOT_FOUND,
      );
    }
    const rows = await this.database.sql<{ id: string; organization_id: string; slug: string }[]>`
      select op.id, op.organization_id, op.slug
      from organization_profiles op
      join organizations o on o.id = op.organization_id
      where o.public_id = ${publicId}
      order by op.created_at asc
      limit 1
    `;
    if (!rows[0]) {
      throw new HttpException(
        { code: 'ORGANIZATION_NOT_FOUND', message: 'Organization not found' },
        HttpStatus.NOT_FOUND,
      );
    }
    return {
      profileId: rows[0].id,
      organizationId: rows[0].organization_id,
      slug: rows[0].slug,
      manage,
    };
  }
}

export const BOOST_PACKAGE_OPTIONS = Object.entries(BOOST_PACKAGES).map(([type, value]) => ({
  type: type as BoostPackageType,
  days: value.days,
  credits: value.credits,
}));
