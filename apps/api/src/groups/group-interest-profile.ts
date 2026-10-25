import { HttpException } from '@nestjs/common';
import type { TransactionSql } from '@sosyospark/database';

export type GroupInterestSelection = {
  categorySlug?: string | undefined;
  interestCategoryPublicId?: string | undefined;
  interestPublicIds?: string[] | undefined;
};

export async function resolveGroupInterests(sql: TransactionSql, input: GroupInterestSelection) {
  if (input.interestCategoryPublicId === undefined && input.interestPublicIds === undefined) {
    if (input.categorySlug !== undefined)
      throw new HttpException({ code: 'GROUP_INTERESTS_REQUIRED' }, 400);
    return null;
  }
  const identifiers = input.interestPublicIds ?? [];
  if (
    !input.interestCategoryPublicId ||
    identifiers.length !== 1 ||
    new Set(identifiers).size !== identifiers.length
  ) {
    throw new HttpException({ code: 'GROUP_INTERESTS_REQUIRED' }, 400);
  }
  const [category] = await sql<{ id: string; slug: string; name: string }[]>`
    select id, slug, name from interest_categories
    where public_id = ${input.interestCategoryPublicId} and active = true for share
  `;
  if (!category) throw new HttpException({ code: 'GROUP_INTEREST_CATEGORY_INVALID' }, 400);
  const interests = await sql<{ id: string }[]>`
    select id from interests where public_id = any(${identifiers}::uuid[])
      and category_id = ${category.id} and active = true and not group_admin_only for share
  `;
  if (interests.length !== identifiers.length)
    throw new HttpException({ code: 'GROUP_INTEREST_SELECTION_INVALID' }, 400);
  const [legacy] = await sql<{ id: string }[]>`
    insert into group_categories(slug, name_key, active) values (${category.slug}, ${category.name}, true)
    on conflict (slug) do update set name_key = excluded.name_key
    returning id
  `;
  return {
    categoryId: category.id,
    legacyCategoryId: legacy!.id,
    interestIds: interests.map((interest) => interest.id),
  };
}

export async function saveGroupInterests(
  sql: TransactionSql,
  groupId: string,
  profile: NonNullable<Awaited<ReturnType<typeof resolveGroupInterests>>>,
) {
  await sql`delete from group_interest_links where group_id = ${groupId} and not admin_assigned`;
  await sql`update groups set interest_category_id = ${profile.categoryId}, interest_review_required = false where id = ${groupId}`;
  await sql`
    insert into group_interest_links(group_id, interest_id)
    select ${groupId}::uuid, unnest(${profile.interestIds}::uuid[])
  `;
  await refreshGroupInterestReview(sql, groupId);
}

export async function saveAdminNewsInterest(
  sql: TransactionSql,
  groupId: string,
  publicId: string | null,
) {
  if (publicId === null) {
    await sql`delete from group_interest_links where group_id = ${groupId} and admin_assigned`;
    await refreshGroupInterestReview(sql, groupId);
    return;
  }
  const [interest] = await sql<{ id: string }[]>`
    select i.id from interests i join interest_categories ic on ic.id = i.category_id
    where i.public_id = ${publicId} and i.group_admin_only and i.active and ic.active for share of i, ic
  `;
  if (!interest) throw new HttpException({ code: 'GROUP_ADMIN_NEWS_INTEREST_INVALID' }, 400);
  await sql`delete from group_interest_links where group_id = ${groupId} and admin_assigned`;
  await sql`insert into group_interest_links(group_id, interest_id, admin_assigned) values (${groupId}, ${interest.id}, true)`;
  await refreshGroupInterestReview(sql, groupId);
}

async function refreshGroupInterestReview(sql: TransactionSql, groupId: string) {
  await sql`
    update groups g set interest_review_required = (
      select count(*) filter (where not gil.admin_assigned) <> 1
        or count(*) filter (where gil.admin_assigned) > 1
        or coalesce(bool_or(not i.active or not ic.active or
          case when gil.admin_assigned then not i.group_admin_only
          else i.group_admin_only or i.category_id is distinct from g.interest_category_id end), false)
      from group_interest_links gil join interests i on i.id = gil.interest_id
      join interest_categories ic on ic.id = i.category_id where gil.group_id = g.id
    ) where g.id = ${groupId}
  `;
}
