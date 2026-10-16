import { createHash } from 'node:crypto';
import type { TransactionSql } from '@sosyospark/database';

const ACTION = 'interest.catalog.reset.v1';

// Never called by startup, migration, HTTP routes or deployment. The caller must
// open a transaction; a failure rolls back the entire reset, including its audit.
export async function interestResetPlan(sql: TransactionSql) {
  const [counts] = await sql`
    select (select count(*)::int from interest_categories) as categories,
      (select count(*)::int from interests) as interests,
      (select count(*)::int from survey_questions) as questions,
      (select count(*)::int from survey_options) as options,
      (select count(*)::int from user_survey_answers) as answers,
      (select count(*)::int from user_interests) as selections,
      (select count(*)::int from user_interest_scores) as scores
  `;
  const catalog = await sql`select id, updated_at from interests order by id`;
  const categories = await sql`select id, updated_at from interest_categories order by id`;
  const posts = await sql<{ id: string }[]>`
    with recursive targets as (
      select id from posts where interest_id is not null and event_id is null
      union
      select p.id from posts p join targets t on p.original_post_id = t.id
      where p.event_id is null
    ) select id from targets order by id
  `;
  const fingerprint = createHash('sha256')
    .update(JSON.stringify({ counts, catalog, categories, posts }))
    .digest('hex');
  return { ...counts, posts: posts.length, fingerprint };
}

export async function resetInterestCatalog(
  sql: TransactionSql,
  input: {
    actorUserId: string;
    expectedFingerprint: string;
    backupSha256: string;
    restoreVerified: boolean;
  },
) {
  if (!input.restoreVerified || !/^[a-f0-9]{64}$/.test(input.backupSha256))
    throw new Error('VERIFIED_BACKUP_REQUIRED');
  await sql`set local lock_timeout = '5s'`;
  await sql`select pg_advisory_xact_lock(hashtextextended('interest-catalog', 0))`;
  await sql`lock table interests, interest_categories, user_interests, user_interest_scores,
    survey_questions, survey_options, user_survey_answers, survey_option_interest_weights,
    recommendation_interest_links, posts, user_profiles in share row exclusive mode`;
  const [admin] =
    await sql`select 1 from platform_role_assignments where user_id = ${input.actorUserId} and role = 'super_admin'`;
  if (!admin) throw new Error('SUPER_ADMIN_REQUIRED');
  if ((await sql`select 1 from admin_audit_events where action = ${ACTION} limit 1`).length)
    throw new Error('RESET_ALREADY_APPLIED');
  const plan = await interestResetPlan(sql);
  if (plan.fingerprint !== input.expectedFingerprint) throw new Error('RESET_PLAN_CHANGED');

  // Platform-standard deletion: inaccessible to feed/detail/media endpoints,
  // without cascading away boosted-post/payment evidence. Never widen audience
  // by clearing interest_id on a published post. Include non-event reposts.
  await sql`
    with recursive targets as (
      select id from posts where interest_id is not null and event_id is null
      union
      select p.id from posts p join targets t on p.original_post_id = t.id where p.event_id is null
    ) update posts set status = 'deleted', deleted_at = coalesce(deleted_at, now()), updated_at = now()
      where id in (select id from targets)
  `;
  await sql`delete from user_survey_answers`;
  await sql`delete from survey_option_interest_weights`;
  await sql`delete from survey_options`;
  await sql`delete from survey_questions`;
  await sql`delete from user_interest_scores`;
  await sql`delete from user_interests`;
  await sql`delete from recommendation_interest_links`;
  await sql`delete from interests`;
  await sql`delete from interest_categories`;
  await sql`update user_profiles p set interest_survey_completed_at = null, interest_survey_required = true, updated_at = now()
    from users u where u.id = p.user_id and u.account_kind = 'member'`;
  await sql`insert into admin_audit_events (actor_user_id, action, target_type, metadata)
    values (${input.actorUserId}, ${ACTION}, 'interest_catalog', ${JSON.stringify({ ...plan, backupSha256: input.backupSha256, restoreVerified: true })}::jsonb)`;
  return plan;
}
