// A read-only adapter to the reviewed runtime rules. No HTTP resolver or touch.
export function eligible(row, now, isSessionExpired) {
  return Boolean(
    row &&
    !isSessionExpired({
      now,
      expiresAt: row.expiresAt,
      absoluteExpiresAt: row.absoluteExpiresAt,
      revokedAt: row.revokedAt,
    }) &&
    row.status === 'active' &&
    (row.accountKind !== 'member' || row.emailVerifiedAt) &&
    row.profilePresent &&
    row.superAdmin,
  );
}

export async function verify(tx, hash, isSessionExpired, now = new Date()) {
  const rows = await tx`select s.expires_at as "expiresAt",
    s.absolute_expires_at as "absoluteExpiresAt", s.revoked_at as "revokedAt",
    u.status, u.account_kind as "accountKind", u.email_verified_at as "emailVerifiedAt",
    exists(select 1 from user_profiles p where p.user_id = u.id) as "profilePresent",
    exists(select 1 from platform_role_assignments r where r.user_id = s.user_id
      and r.role = 'super_admin' and r.active = true) as "superAdmin"
    from sessions s join users u on u.id = s.user_id where s.token_hash = ${hash} limit 1`;
  return eligible(rows[0], now, isSessionExpired);
}
