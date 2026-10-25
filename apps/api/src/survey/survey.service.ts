import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  AdminInterestCategoryRequest,
  AdminInterestRequest,
  AdminInterestPatchRequest,
  AdminSurveyOptionRequest,
  AdminSurveyOptionPatchRequest,
  AdminSurveyQuestionRequest,
  AdminSurveyQuestionPatchRequest,
  SubmitSurveyAnswersRequest,
  UpdateMemberInterestsRequest,
} from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import { DATABASE_CLIENT } from '../tokens.js';
import { auditScopeColumns } from '../common/audit-scope.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { isSensitiveSlug } from '../recommendations/scoring.js';

@Injectable()
export class SurveyService {
  constructor(@Inject(DATABASE_CLIENT) private readonly database: DatabaseClient) {}

  // Compatibility reads remain empty. The question/answer system is retired.
  async memberQuestions(userId: string) {
    return { completed: await this.isCompleted(userId), questions: [] };
  }

  async submit(_userId: string, _accountKind: string, _input: SubmitSurveyAnswersRequest) {
    throw surveyError('SURVEY_RETIRED', HttpStatus.GONE, 'Use interest selection');
  }

  async scores(_userId: string) {
    return [];
  }

  async memberInterests(userId: string) {
    const rows = await this.database.sql<
      {
        public_id: string;
        slug: string;
        name: string;
        category_public_id: string;
        category_name: string;
        selected: boolean;
        mandatory: boolean;
        group_admin_only: boolean;
      }[]
    >`
      select
        i.public_id,
        i.slug,
        i.name,
        c.public_id as category_public_id,
        c.name as category_name,
        (ui.user_id is not null or i.mandatory) as selected,
        i.mandatory, i.group_admin_only
      from interests i
      join interest_categories c on c.id = i.category_id
      left join user_interests ui on ui.interest_id = i.id and ui.user_id = ${userId}
      where i.active = true and c.active = true
      order by c.position asc, c.name asc, i.position asc, i.name asc
    `;
    return {
      interests: rows.map((row) => ({
        publicId: row.public_id,
        slug: row.slug,
        name: row.name,
        categoryPublicId: row.category_public_id,
        categoryName: row.category_name,
        selected: row.selected,
        mandatory: row.mandatory,
        groupAdminOnly: row.group_admin_only,
      })),
    };
  }

  async updateMemberInterests(
    userId: string,
    input: UpdateMemberInterestsRequest,
    complete = false,
  ) {
    await this.database.sql.begin(async (sql) => {
      // Same order as catalog writes and registration: serialize mandatory-policy changes.
      await sql`select pg_advisory_xact_lock(hashtextextended('interest-catalog', 0))`;
      await sql`select pg_advisory_xact_lock(hashtextextended(${`${userId}:member-interests`}, 0))`;
      const available = await sql<{ id: string; mandatory: boolean }[]>`
        select i.id, i.mandatory from interests i
        join interest_categories c on c.id = i.category_id
        where i.public_id = any(${input.interestPublicIds}::uuid[]) and i.active and c.active
      `;
      if (available.length !== input.interestPublicIds.length) {
        throw surveyError(
          'SURVEY_INTEREST_UNAVAILABLE',
          HttpStatus.BAD_REQUEST,
          'One or more interests are unavailable',
        );
      }
      if (available.filter((interest) => !interest.mandatory).length > 12) {
        throw surveyError(
          'INTEREST_OPTIONAL_LIMIT',
          HttpStatus.BAD_REQUEST,
          'At most 12 optional interests',
        );
      }
      await sql`delete from user_interests ui using interests i
        where ui.user_id = ${userId} and i.id = ui.interest_id and not i.mandatory`;
      await sql`
        insert into user_interests (user_id, interest_id)
        select ${userId}, i.id from interests i join interest_categories c on c.id = i.category_id
        where i.active and c.active and (i.mandatory or i.public_id = any(${input.interestPublicIds}::uuid[]))
        on conflict (user_id, interest_id) do nothing
      `;
      if (complete) {
        await sql`update user_profiles set interest_survey_completed_at = coalesce(interest_survey_completed_at, now()),
          interest_survey_required = false, updated_at = now() where user_id = ${userId}`;
      }
    });
    return this.memberInterests(userId);
  }

  async scoreMap(_userId: string): Promise<Map<string, number>> {
    // Binary explicit-follow matching only; question/answer scores are never read.
    const rows = await this.database.sql<{ slug: string }[]>`
      select i.slug from user_interests ui join interests i on i.id = ui.interest_id
      join interest_categories c on c.id = i.category_id
      where ui.user_id = ${_userId} and i.active and c.active
    `;
    // Existing recommendation overlap expects a 0..1000 normalized signal.
    // This is a binary follow, not a persisted/question-derived member score.
    return new Map(rows.map((row) => [row.slug, 1000]));
  }

  async recomputeScores(_userId: string) {
    return [];
  }

  async adminCategories(scope: ViewerScope) {
    this.assertAdmin(scope);
    const rows = await this.database.sql<
      {
        public_id: string;
        slug: string;
        name: string;
        description: string | null;
        active: boolean;
        position: number;
      }[]
    >`select public_id, slug, name, description, active, position from interest_categories order by position, name`;
    return {
      categories: rows.map((row) => ({
        publicId: row.public_id,
        slug: row.slug,
        name: row.name,
        description: row.description,
        active: row.active,
        position: row.position,
      })),
    };
  }

  async adminCreateCategory(scope: ViewerScope, input: AdminInterestCategoryRequest) {
    this.assertAdmin(scope);
    this.assertNotSensitive(input.slug);
    const [row] = await this.database.sql<{ public_id: string }[]>`
      insert into interest_categories (slug, name, description, active, position)
      values (${input.slug}, ${input.name}, ${input.description ?? null}, ${input.active ?? true}, ${input.position ?? 0})
      returning public_id
    `;
    if (!row)
      throw surveyError('SURVEY_CREATE_FAILED', HttpStatus.CONFLICT, 'Could not create category');
    return this.adminCategories(scope);
  }

  async adminPatchCategory(
    scope: ViewerScope,
    publicId: string,
    input: Partial<{ name: string; description: string | null; active: boolean; position: number }>,
  ) {
    this.assertAdmin(scope);
    await this.database.sql.begin(async (sql) => {
      await sql`select pg_advisory_xact_lock(hashtextextended('interest-catalog', 0))`;
      if (input.active === false) {
        const [used] = await sql<{ found: boolean }[]>`
          select exists(select 1 from interests i join interest_categories c on c.id = i.category_id
            where c.public_id = ${publicId} and i.mandatory) as found`;
        if (used?.found)
          throw surveyError(
            'MANDATORY_INTEREST_LOCKED',
            HttpStatus.CONFLICT,
            'A category with mandatory interests cannot be deactivated',
          );
      }
      await sql`
        update interest_categories
        set name = coalesce(${input.name ?? null}, name),
            description = coalesce(${input.description ?? null}, description),
            active = coalesce(${input.active ?? null}, active),
            position = coalesce(${input.position ?? null}, position),
            updated_at = now()
        where public_id = ${publicId}
      `;
    });
    return this.adminCategories(scope);
  }

  async adminInterests(scope: ViewerScope) {
    this.assertAdmin(scope);
    const rows = await this.database.sql<
      {
        public_id: string;
        slug: string;
        name: string;
        category_public_id: string;
        active: boolean;
        position: number;
        mandatory: boolean;
        survey_options: number;
        user_scores: number;
        recommendation_links: number;
      }[]
    >`
      select i.public_id, i.slug, i.name, c.public_id as category_public_id, i.active, i.mandatory, i.position,
        (select count(*)::int from survey_option_interest_weights where interest_id = i.id) as survey_options,
        (select count(*)::int from user_interest_scores where interest_id = i.id) as user_scores,
        (select count(*)::int from recommendation_interest_links where interest_id = i.id) as recommendation_links
      from interests i
      join interest_categories c on c.id = i.category_id
      order by i.position, i.name
    `;
    return {
      interests: rows.map((row) => ({
        publicId: row.public_id,
        slug: row.slug,
        name: row.name,
        categoryPublicId: row.category_public_id,
        active: row.active,
        mandatory: row.mandatory,
        position: row.position,
        usage: {
          surveyOptions: row.survey_options,
          userScores: row.user_scores,
          recommendationLinks: row.recommendation_links,
        },
      })),
    };
  }

  async adminCreateInterest(scope: ViewerScope, input: AdminInterestRequest) {
    this.assertAdmin(scope);
    this.assertNotSensitive(input.slug);
    if (input.mandatory && scope.platformRole !== 'super_admin')
      throw surveyError('ADMIN_FORBIDDEN', HttpStatus.FORBIDDEN, 'Super admin required');
    try {
      await this.database.sql.begin(async (sql) => {
        await sql`select pg_advisory_xact_lock(hashtextextended('interest-catalog', 0))`;
        if (input.mandatory) {
          const [category] = await sql<
            { active: boolean }[]
          >`select active from interest_categories where public_id = ${input.categoryPublicId}`;
          if (!category?.active || input.active === false)
            throw surveyError(
              'MANDATORY_INTEREST_INACTIVE',
              HttpStatus.CONFLICT,
              'Mandatory interests must be active',
            );
        }
        const [row] = await sql<{ public_id: string }[]>`
          insert into interests (category_id, slug, name, active, mandatory, position)
          select c.id, ${input.slug}, ${input.name}, ${input.active ?? true}, ${input.mandatory ?? false}, ${input.position ?? 0}
          from interest_categories c where c.public_id = ${input.categoryPublicId}
          returning public_id
        `;
        if (!row)
          throw surveyError('SURVEY_CATEGORY_UNKNOWN', HttpStatus.NOT_FOUND, 'Unknown category');
        await sql`
          insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
          values (${scope.userId}, 'interest.create', 'interest', ${row.public_id}, ${JSON.stringify(input)}::jsonb, ${auditScopeColumns(sql, scope.userId)})
        `;
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === '23505'
      ) {
        throw surveyError('SURVEY_INTEREST_EXISTS', HttpStatus.CONFLICT, 'Interest already exists');
      }
      throw error;
    }
    return this.adminInterests(scope);
  }

  async adminPatchInterest(scope: ViewerScope, publicId: string, input: AdminInterestPatchRequest) {
    this.assertAdmin(scope);
    if (input.mandatory !== undefined && scope.platformRole !== 'super_admin')
      throw surveyError('ADMIN_FORBIDDEN', HttpStatus.FORBIDDEN, 'Super admin required');
    await this.database.sql.begin(async (sql) => {
      await sql`select pg_advisory_xact_lock(hashtextextended('interest-catalog', 0))`;
      const [current] = await sql<
        { mandatory: boolean; active: boolean; category_active: boolean }[]
      >`
        select i.mandatory, i.active, c.active as category_active from interests i
        join interest_categories c on c.id = i.category_id where i.public_id = ${publicId} for update of i`;
      if (current?.mandatory && scope.platformRole !== 'super_admin')
        throw surveyError('ADMIN_FORBIDDEN', HttpStatus.FORBIDDEN, 'Super admin required');
      if (
        (input.mandatory ?? current?.mandatory) &&
        (!(input.active ?? current?.active) || !current?.category_active)
      ) {
        throw surveyError(
          'MANDATORY_INTEREST_INACTIVE',
          HttpStatus.CONFLICT,
          'Mandatory interests must be active',
        );
      }
      const [row] = await sql<{ public_id: string }[]>`
        update interests
        set name = coalesce(${input.name ?? null}, name),
            active = coalesce(${input.active ?? null}, active),
            mandatory = coalesce(${input.mandatory ?? null}, mandatory),
            position = coalesce(${input.position ?? null}, position),
            updated_at = now()
        where public_id = ${publicId}
        returning public_id
      `;
      if (!row)
        throw surveyError('SURVEY_INTEREST_UNKNOWN', HttpStatus.NOT_FOUND, 'Unknown interest');
      await sql`
        insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
        values (${scope.userId}, 'interest.update', 'interest', ${publicId}, ${JSON.stringify(input)}::jsonb, ${auditScopeColumns(sql, scope.userId)})
      `;
    });
    return this.adminInterests(scope);
  }

  async adminDeleteInterest(scope: ViewerScope, publicId: string) {
    this.assertAdmin(scope);
    await this.database.sql.begin(async (sql) => {
      await sql`select pg_advisory_xact_lock(hashtextextended('interest-catalog', 0))`;
      const [mandatory] = await sql<
        { mandatory: boolean }[]
      >`select mandatory from interests where public_id = ${publicId}`;
      if (mandatory?.mandatory)
        throw surveyError(
          'MANDATORY_INTEREST_LOCKED',
          HttpStatus.CONFLICT,
          'Remove mandatory status before deleting',
        );
      // All three referencing FKs use CASCADE. Lock the parent before checking
      // usage: FK inserts take KEY SHARE and must not race this deletion.
      const [interest] = await sql<{ id: string; name: string; slug: string }[]>`
        select id, name, slug from interests where public_id = ${publicId} for update
      `;
      if (!interest)
        throw surveyError('SURVEY_INTEREST_UNKNOWN', HttpStatus.NOT_FOUND, 'Unknown interest');
      // A separate statement sees links committed while the lock was awaited.
      const [usage] = await sql<{ used: boolean }[]>`
        select
          exists(select 1 from survey_option_interest_weights where interest_id = ${interest.id})
          or exists(select 1 from user_interest_scores where interest_id = ${interest.id})
          or exists(select 1 from recommendation_interest_links where interest_id = ${interest.id})
          or exists(select 1 from user_interests where interest_id = ${interest.id})
          or exists(select 1 from posts where interest_id = ${interest.id}) as used
      `;
      if (!usage || usage.used) {
        throw surveyError(
          'SURVEY_INTEREST_IN_USE',
          HttpStatus.CONFLICT,
          'Interest is in use; deactivate it instead',
        );
      }
      await sql`delete from interests where id = ${interest.id}`;
      await sql`
        insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
        values (${scope.userId}, 'interest.delete', 'interest', ${publicId},
          ${JSON.stringify({ name: interest.name, slug: interest.slug })}::jsonb,
          ${auditScopeColumns(sql, scope.userId)})
      `;
    });
    return this.adminInterests(scope);
  }

  async adminQuestions(scope: ViewerScope) {
    this.assertAdmin(scope);
    return { questions: [] };
  }

  async adminCreateQuestion(scope: ViewerScope, _input: AdminSurveyQuestionRequest) {
    this.assertAdmin(scope);
    throw surveyError(
      'SURVEY_RETIRED',
      HttpStatus.GONE,
      'Question and answer management is retired',
    );
  }

  async adminPatchQuestion(
    scope: ViewerScope,
    _publicId: string,
    _input: AdminSurveyQuestionPatchRequest,
  ) {
    this.assertAdmin(scope);
    throw surveyError(
      'SURVEY_RETIRED',
      HttpStatus.GONE,
      'Question and answer management is retired',
    );
  }

  async adminOptions(scope: ViewerScope) {
    this.assertAdmin(scope);
    return { options: [] };
  }

  async adminCreateOption(scope: ViewerScope, _input: AdminSurveyOptionRequest) {
    this.assertAdmin(scope);
    throw surveyError(
      'SURVEY_RETIRED',
      HttpStatus.GONE,
      'Question and answer management is retired',
    );
  }

  async adminPatchOption(
    scope: ViewerScope,
    _publicId: string,
    _input: AdminSurveyOptionPatchRequest,
  ) {
    this.assertAdmin(scope);
    throw surveyError(
      'SURVEY_RETIRED',
      HttpStatus.GONE,
      'Question and answer management is retired',
    );
  }

  async adminSetWeights(
    scope: ViewerScope,
    _optionPublicId: string,
    _weights: { interestPublicId: string; weight: number }[],
  ) {
    this.assertAdmin(scope);
    throw surveyError(
      'SURVEY_RETIRED',
      HttpStatus.GONE,
      'Question and answer management is retired',
    );
  }

  private async isCompleted(userId: string) {
    const [row] = await this.database.sql<{ completed: boolean }[]>`
      select (interest_survey_completed_at is not null) as completed
      from user_profiles where user_id = ${userId}
    `;
    return Boolean(row?.completed);
  }

  private assertAdmin(scope: ViewerScope) {
    if (scope.platformRole === 'standard_user') {
      throw surveyError('ADMIN_FORBIDDEN', HttpStatus.FORBIDDEN, 'Forbidden');
    }
  }

  private assertNotSensitive(slug: string) {
    if (isSensitiveSlug(slug)) {
      throw surveyError(
        'SURVEY_SENSITIVE_TAXONOMY',
        HttpStatus.BAD_REQUEST,
        'Sensitive taxonomy is not allowed',
      );
    }
  }
}

function surveyError(code: string, status: HttpStatus, message: string) {
  return new HttpException({ code, message }, status);
}
