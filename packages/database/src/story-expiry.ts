import type { Sql } from 'postgres';

/**
 * Süresi dolmuş hikâyeleri arşivler. Hikâye fiziksel olarak silinmez; profil
 * arşivi sekmesinde görünebilmesi için `archived_at` işaretlenir. Böylece
 * ana akıştan düşer ama kullanıcı geçmişinde kalır.
 */
export async function archiveExpiredStories(sql: Sql): Promise<number> {
  const rows = await sql<{ id: string }[]>`
    update stories
    set archived_at = now(), updated_at = now()
    where deleted_at is null
      and archived_at is null
      and expires_at <= now()
    returning id
  `;
  return rows.length;
}
