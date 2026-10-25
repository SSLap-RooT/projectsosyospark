import type { CreatedApi } from '../create-app.js';

export async function groupInterestFixture(created: CreatedApi, slug = 'local-life') {
  const [category] = await created.db.sql<{ id: string; public_id: string }[]>`
    insert into interest_categories(slug, name, active) values (${slug}, ${slug}, true)
    on conflict (slug) do update set active = true returning id, public_id
  `;
  const [interest] = await created.db.sql<{ public_id: string }[]>`
    insert into interests(category_id, slug, name, active)
    values (${category!.id}, ${`group-fixture-${slug}`}, ${`Group fixture ${slug}`}, true)
    on conflict (slug) do update set active = true returning public_id
  `;
  return {
    interestCategoryPublicId: category!.public_id,
    interestPublicIds: [interest!.public_id],
  };
}
