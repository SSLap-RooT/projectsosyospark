import { HttpException } from '@nestjs/common';
import type { TransactionSql } from '@sosyospark/database';

export type GroupInterestSelection = {
  interestCategoryPublicId?: string | undefined;
  interestPublicIds?: string[] | undefined;
};

export async function resolveGroupInterests(sql: TransactionSql, input: GroupInterestSelection) {
  if (input.interestCategoryPublicId === undefined && input.interestPublicIds === undefined)
    return null;
  const identifiers = input.interestPublicIds ?? [];
  if (
    !input.interestCategoryPublicId ||
    !identifiers.length ||
    identifiers.length > 30 ||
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
      and category_id = ${category.id} and active = true for share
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
  await sql`delete from group_interest_links where group_id = ${groupId}`;
  await sql`update groups set interest_category_id = ${profile.categoryId}, interest_review_required = false where id = ${groupId}`;
  await sql`
    insert into group_interest_links(group_id, interest_id)
    select ${groupId}::uuid, unnest(${profile.interestIds}::uuid[])
  `;
}
