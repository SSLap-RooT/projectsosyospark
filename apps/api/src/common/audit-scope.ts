/**
 * `admin_audit_events` coğrafi kapsam yardımcısı.
 *
 * Denetim kaydı, kaydı yapan aktörün **aktif** platform rolünün il/ilçesini taşır; böylece
 * il/ilçe adminleri yalnızca kendi kapsamlarındaki yönetim işlemlerini görebilir.
 * Kapsamsız aktörler (süper admin) için iki kolon da NULL kalır ve bu kayıtlar yalnızca
 * süper adminlere görünür (fail-closed).
 *
 * Değerler insert anında materyalize edilir; aktörün rolü sonradan değişse bile geçmiş
 * kayıtların kapsamı değişmez.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function auditScopeColumns(sql: any, actorUserId: string) {
  return sql`(
    select pra.province_id from platform_role_assignments pra
    where pra.user_id = ${actorUserId} and pra.active = true and pra.revoked_at is null
    order by pra.created_at desc
    limit 1
  ), (
    select pra.district_id from platform_role_assignments pra
    where pra.user_id = ${actorUserId} and pra.active = true and pra.revoked_at is null
    order by pra.created_at desc
    limit 1
  )`;
}
