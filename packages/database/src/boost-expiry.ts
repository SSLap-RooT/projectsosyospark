import type { Sql } from 'postgres';

/**
 * Süresi dolmuş "Öne Çıkar" kayıtlarını pasifleştirir. Gönderi silinmez; yalnız
 * sponsorlu işaret kaldırılır, böylece gönderi normal akışta kalmaya devam eder.
 */
export async function deactivateExpiredBoosts(sql: Sql): Promise<number> {
  const rows = await sql<{ id: string }[]>`
    update boosted_posts
    set active = false, updated_at = now()
    where active = true
      and ends_at <= now()
    returning id
  `;
  return rows.length;
}
