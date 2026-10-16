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
import {
  aggregateInterestScores,
  isSensitiveSlug,
  millisToScore,
} from '../recommendations/scoring.js';

type QuestionRow = {
  public_id: string;
  slug: string;
  version: number;
  prompt: string;
  help_text: string | null;
  kind: 'single_select' | 'multi_select';
  required: boolean;
  active: boolean;
  position: number;
};

type OptionRow = {
  public_id: string;
  question_public_id: string;
  label: string;
  position: number;
  active: boolean;
};

@Injectable()
export class SurveyService {
  constructor(@Inject(DATABASE_CLIENT) private readonly database: DatabaseClient) {}

  async memberQuestions(userId: string) {
    const completed = await this.isCompleted(userId);
    const questions = await this.database.sql<QuestionRow[]>`
      select public_id, slug, version, prompt, help_text, kind, required, active, position
      from survey_questions
      where active = true
      order by position asc, created_at asc, public_id asc
    `;
    const options = await this.database.sql<OptionRow[]>`
      select o.public_id, q.public_id as question_public_id, o.label, o.position, o.active
      from survey_options o
      join survey_questions q on q.id = o.question_id
      where q.active = true and o.active = true
      order by o.position asc, o.created_at asc, o.public_id asc
    `;
    return {
      completed,
      questions: questions.map((question) => ({
        publicId: question.public_id,
        slug: question.slug,
        version: question.version,
        prompt: question.prompt,
        helpText: question.help_text,
        kind: question.kind,
        required: question.required,
        position: question.position,
        options: options
          .filter((option) => option.question_public_id === question.public_id)
          .map((option) => ({
            publicId: option.public_id,
            label: option.label,
            position: option.position,
          })),
      })),
    };
  }

  async submit(userId: string, accountKind: string, input: SubmitSurveyAnswersRequest) {
    if (accountKind !== 'member') {
      throw surveyError('ACCOUNT_KIND_FORBIDDEN', HttpStatus.FORBIDDEN, 'Survey is member-only');
    }
    const catalog = await this.memberQuestions(userId);
    const byQuestion = new Map(catalog.questions.map((item) => [item.publicId, item]));
    if (new Set(input.answers.map((item) => item.questionPublicId)).size !== input.answers.length) {
      throw surveyError(
        'SURVEY_DUPLICATE_QUESTION',
        HttpStatus.BAD_REQUEST,
        'Each question can only be submitted once',
      );
    }
    for (const question of catalog.questions) {
      if (!question.required) continue;
      const answer = input.answers.find((item) => item.questionPublicId === question.publicId);
      if (!answer || answer.optionPublicIds.length === 0) {
        throw surveyError(
          'SURVEY_REQUIRED_QUESTION',
          HttpStatus.BAD_REQUEST,
          'Required question unanswered',
        );
      }
    }
    for (const answer of input.answers) {
      const question = byQuestion.get(answer.questionPublicId);
      if (!question) {
        throw surveyError('SURVEY_QUESTION_UNKNOWN', HttpStatus.BAD_REQUEST, 'Unknown question');
      }
      const allowed = new Set(question.options.map((item) => item.publicId));
      if (answer.optionPublicIds.some((id) => !allowed.has(id))) {
        throw surveyError('SURVEY_OPTION_UNKNOWN', HttpStatus.BAD_REQUEST, 'Unknown option');
      }
      if (new Set(answer.optionPublicIds).size !== answer.optionPublicIds.length) {
        throw surveyError(
          'SURVEY_DUPLICATE_OPTION',
          HttpStatus.BAD_REQUEST,
          'An option can only be selected once',
        );
      }
      if (question.kind === 'single_select' && answer.optionPublicIds.length !== 1) {
        throw surveyError('SURVEY_SINGLE_SELECT', HttpStatus.BAD_REQUEST, 'Single select required');
      }
    }

    await this.database.sql.begin(async (sql) => {
      await sql`delete from user_survey_answers where user_id = ${userId}`;
      for (const answer of input.answers) {
        for (const optionPublicId of answer.optionPublicIds) {
          const inserted = await sql<{ option_id: string }[]>`
            insert into user_survey_answers (user_id, question_id, option_id)
            select ${userId}, q.id, o.id
            from survey_questions q
            join survey_options o on o.question_id = q.id
            where q.public_id = ${answer.questionPublicId}
              and o.public_id = ${optionPublicId}
              and q.active = true
              and o.active = true
            on conflict (user_id, question_id, option_id) do nothing
            returning option_id
          `;
          if (inserted.length !== 1) {
            throw surveyError(
              'SURVEY_OPTION_UNAVAILABLE',
              HttpStatus.BAD_REQUEST,
              'Question or option is no longer available',
            );
          }
        }
      }
    });

    const scores = await this.recomputeScores(userId);
    await this.ensureUserInterestsFromScores(userId);
    await this.database.sql`
      update user_profiles
      set interest_survey_completed_at = coalesce(interest_survey_completed_at, now()),
          interest_survey_required = false,
          updated_at = now()
      where user_id = ${userId}
    `;
    return { completed: true as const, scores };
  }

  async scores(userId: string) {
    const rows = await this.database.sql<{ slug: string; name: string; score_millis: number }[]>`
      select i.slug, i.name, uis.score_millis
      from user_interest_scores uis
      join interests i on i.id = uis.interest_id
      where uis.user_id = ${userId}
      order by uis.score_millis desc, i.name asc
    `;
    return rows.map((row) => ({
      slug: row.slug,
      name: row.name,
      score: millisToScore(row.score_millis),
    }));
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
      }[]
    >`
      select
        i.public_id,
        i.slug,
        i.name,
        c.public_id as category_public_id,
        c.name as category_name,
        (ui.user_id is not null) as selected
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
      })),
    };
  }

  async updateMemberInterests(userId: string, input: UpdateMemberInterestsRequest) {
    await this.database.sql.begin(async (sql) => {
      await sql`select pg_advisory_xact_lock(hashtextextended(${`${userId}:member-interests`}, 0))`;
      const available = await sql<{ id: string }[]>`
        select i.id
        from interests i
        join interest_categories c on c.id = i.category_id
        where i.public_id = any(${input.interestPublicIds}::uuid[])
          and i.active = true
          and c.active = true
      `;
      if (available.length !== input.interestPublicIds.length) {
        throw surveyError(
          'SURVEY_INTEREST_UNAVAILABLE',
          HttpStatus.BAD_REQUEST,
          'One or more interests are unavailable',
        );
      }
      await sql`delete from user_interests where user_id = ${userId}`;
      await sql`
        insert into user_interests (user_id, interest_id)
        select ${userId}, i.id
        from interests i
        where i.public_id = any(${input.interestPublicIds}::uuid[])
        on conflict (user_id, interest_id) do nothing
      `;
    });
    return this.memberInterests(userId);
  }

  private async ensureUserInterestsFromScores(userId: string) {
    await this.database.sql`
      insert into user_interests (user_id, interest_id)
      select ${userId}, ranked.interest_id
      from (
        select uis.interest_id
        from user_interest_scores uis
        join interests i on i.id = uis.interest_id and i.active = true
        join interest_categories c on c.id = i.category_id and c.active = true
        where uis.user_id = ${userId} and uis.score_millis > 0
        order by uis.score_millis desc, i.position asc, i.name asc
        limit 12
      ) ranked
      where not exists (select 1 from user_interests where user_id = ${userId})
      on conflict (user_id, interest_id) do nothing
    `;
  }

  async scoreMap(userId: string): Promise<Map<string, number>> {
    const rows = await this.database.sql<{ slug: string; score_millis: number }[]>`
      select i.slug, uis.score_millis
      from user_interest_scores uis
      join interests i on i.id = uis.interest_id
      where uis.user_id = ${userId}
    `;
    return new Map(rows.map((row) => [row.slug, row.score_millis]));
  }

  async recomputeScores(userId: string) {
    const weights = await this.database.sql<{ interest_id: string; weight_millis: number }[]>`
      select
        w.interest_id,
        round(greatest(0, w.weight_millis)::numeric / selected.selected_count)::int
          as weight_millis
      from user_survey_answers a
      join survey_option_interest_weights w on w.option_id = a.option_id
      join (
        select question_id, count(*)::numeric as selected_count
        from user_survey_answers
        where user_id = ${userId}
        group by question_id
      ) selected on selected.question_id = a.question_id
      where a.user_id = ${userId}
        and w.weight_millis > 0
    `;
    const totals = aggregateInterestScores(
      weights.map((row) => ({
        interestId: row.interest_id,
        weightMillis: row.weight_millis,
      })),
    );
    await this.database.sql.begin(async (sql) => {
      await sql`delete from user_interest_scores where user_id = ${userId}`;
      for (const [interestId, scoreMillis] of totals) {
        await sql`
          insert into user_interest_scores (user_id, interest_id, score_millis)
          values (${userId}, ${interestId}, ${scoreMillis})
        `;
      }
    });
    return this.scores(userId);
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
    await this.database.sql`
      update interest_categories
      set name = coalesce(${input.name ?? null}, name),
          description = coalesce(${input.description ?? null}, description),
          active = coalesce(${input.active ?? null}, active),
          position = coalesce(${input.position ?? null}, position),
          updated_at = now()
      where public_id = ${publicId}
    `;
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
        survey_options: number;
        user_scores: number;
        recommendation_links: number;
      }[]
    >`
      select i.public_id, i.slug, i.name, c.public_id as category_public_id, i.active, i.position,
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
    try {
      await this.database.sql.begin(async (sql) => {
        const [row] = await sql<{ public_id: string }[]>`
          insert into interests (category_id, slug, name, active, position)
          select c.id, ${input.slug}, ${input.name}, ${input.active ?? true}, ${input.position ?? 0}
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
    await this.database.sql.begin(async (sql) => {
      const [row] = await sql<{ public_id: string }[]>`
        update interests
        set name = coalesce(${input.name ?? null}, name),
            active = coalesce(${input.active ?? null}, active),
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
          or exists(select 1 from recommendation_interest_links where interest_id = ${interest.id}) as used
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
    const rows = await this.database.sql<QuestionRow[]>`
      select public_id, slug, version, prompt, help_text, kind, required, active, position
      from survey_questions
      order by position, created_at, public_id
    `;
    const options = await this.database.sql<OptionRow[]>`
      select o.public_id, q.public_id as question_public_id, o.label, o.position, o.active
      from survey_options o
      join survey_questions q on q.id = o.question_id
      order by o.position, o.created_at, o.public_id
    `;
    return {
      questions: rows.map((row) => ({
        publicId: row.public_id,
        slug: row.slug,
        version: row.version,
        prompt: row.prompt,
        helpText: row.help_text,
        kind: row.kind,
        required: row.required,
        active: row.active,
        position: row.position,
        options: options
          .filter((option) => option.question_public_id === row.public_id)
          .map((option) => ({
            publicId: option.public_id,
            label: option.label,
            position: option.position,
          })),
      })),
    };
  }

  async adminCreateQuestion(scope: ViewerScope, input: AdminSurveyQuestionRequest) {
    this.assertAdmin(scope);
    const [created] = await this.database.sql<{ public_id: string }[]>`
      insert into survey_questions (slug, prompt, help_text, kind, required, active, position)
      values (
        ${input.slug},
        ${input.prompt},
        ${input.helpText ?? null},
        ${input.kind ?? 'multi_select'},
        ${input.required ?? true},
        ${input.active ?? true},
        ${input.position ?? 0}
      )
      on conflict (slug, version) do nothing
      returning public_id
    `;
    if (!created) {
      throw surveyError('SURVEY_QUESTION_EXISTS', HttpStatus.CONFLICT, 'Question already exists');
    }
    return this.adminQuestions(scope);
  }

  async adminPatchQuestion(
    scope: ViewerScope,
    publicId: string,
    input: AdminSurveyQuestionPatchRequest,
  ) {
    this.assertAdmin(scope);
    await this.database.sql`
      update survey_questions
      set prompt = coalesce(${input.prompt ?? null}, prompt),
          help_text = case
            when ${input.helpText !== undefined} then ${input.helpText ?? null}
            else help_text
          end,
          kind = coalesce(${input.kind ?? null}, kind),
          required = coalesce(${input.required ?? null}, required),
          active = coalesce(${input.active ?? null}, active),
          position = coalesce(${input.position ?? null}, position),
          updated_at = now()
      where public_id = ${publicId}
    `;
    return this.adminQuestions(scope);
  }

  async adminOptions(scope: ViewerScope) {
    this.assertAdmin(scope);
    const rows = await this.database.sql<
      {
        public_id: string;
        question_public_id: string;
        label: string;
        position: number;
        active: boolean;
        interest_public_id: string | null;
        interest_name: string | null;
        weight_millis: number | null;
      }[]
    >`
      select o.public_id, q.public_id as question_public_id, o.label, o.position, o.active,
        i.public_id as interest_public_id, i.name as interest_name, w.weight_millis
      from survey_options o
      join survey_questions q on q.id = o.question_id
      left join survey_option_interest_weights w on w.option_id = o.id
      left join interests i on i.id = w.interest_id
      order by q.position, o.position, i.name
    `;
    const map = new Map<
      string,
      {
        publicId: string;
        questionPublicId: string;
        label: string;
        position: number;
        active: boolean;
        weights: { interestPublicId: string; interestName: string; weight: number }[];
      }
    >();
    for (const row of rows) {
      const current = map.get(row.public_id) ?? {
        publicId: row.public_id,
        questionPublicId: row.question_public_id,
        label: row.label,
        position: row.position,
        active: row.active,
        weights: [],
      };
      if (
        row.interest_public_id &&
        row.interest_name != null &&
        row.weight_millis != null &&
        row.weight_millis > 0
      ) {
        current.weights.push({
          interestPublicId: row.interest_public_id,
          interestName: row.interest_name,
          weight: Math.max(1, Math.min(5, Math.round(row.weight_millis / 200))),
        });
      }
      map.set(row.public_id, current);
    }
    return { options: [...map.values()] };
  }

  async adminCreateOption(scope: ViewerScope, input: AdminSurveyOptionRequest) {
    this.assertAdmin(scope);
    await this.database.sql`
      insert into survey_options (question_id, label, active, position)
      select q.id, ${input.label}, ${input.active ?? true}, ${input.position ?? 0}
      from survey_questions q where q.public_id = ${input.questionPublicId}
    `;
    return this.adminOptions(scope);
  }

  async adminPatchOption(
    scope: ViewerScope,
    publicId: string,
    input: AdminSurveyOptionPatchRequest,
  ) {
    this.assertAdmin(scope);
    await this.database.sql`
      update survey_options
      set label = coalesce(${input.label ?? null}, label),
          active = coalesce(${input.active ?? null}, active),
          position = coalesce(${input.position ?? null}, position),
          updated_at = now()
      where public_id = ${publicId}
    `;
    return this.adminOptions(scope);
  }

  async adminSetWeights(
    scope: ViewerScope,
    optionPublicId: string,
    weights: { interestPublicId: string; weight: number }[],
  ) {
    this.assertAdmin(scope);
    if (new Set(weights.map((item) => item.interestPublicId)).size !== weights.length) {
      throw surveyError(
        'SURVEY_DUPLICATE_INTEREST_WEIGHT',
        HttpStatus.BAD_REQUEST,
        'Duplicate interest mapping',
      );
    }
    const [option] = await this.database.sql<{ public_id: string }[]>`
      select public_id from survey_options where public_id = ${optionPublicId}
    `;
    if (!option) {
      throw surveyError('SURVEY_OPTION_UNKNOWN', HttpStatus.NOT_FOUND, 'Unknown option');
    }
    const affectedUsers = await this.database.sql<{ user_id: string }[]>`
      select distinct a.user_id
      from user_survey_answers a
      join survey_options o on o.id = a.option_id
      where o.public_id = ${optionPublicId}
    `;
    await this.database.sql.begin(async (sql) => {
      await sql`
        delete from survey_option_interest_weights w
        using survey_options o
        where w.option_id = o.id and o.public_id = ${optionPublicId}
      `;
      for (const item of weights) {
        const inserted = await sql<{ option_id: string }[]>`
          insert into survey_option_interest_weights (option_id, interest_id, weight_millis)
          select o.id, i.id, ${item.weight * 200}
          from survey_options o, interests i
          where o.public_id = ${optionPublicId}
            and i.public_id = ${item.interestPublicId}
            and i.active = true
          returning option_id
        `;
        if (inserted.length !== 1) {
          throw surveyError(
            'SURVEY_INTEREST_UNKNOWN',
            HttpStatus.BAD_REQUEST,
            'Unknown or inactive interest',
          );
        }
      }
    });
    for (const user of affectedUsers) await this.recomputeScores(user.user_id);
    return this.adminOptions(scope);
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
