import { HttpException } from '@nestjs/common';
import type { DatabaseClient } from '@sosyospark/database';

export async function requireSuperAdmin(database: DatabaseClient, userId: string) {
  const [role] = await database.sql`
    select r.user_id from platform_role_assignments r
    join users u on u.id = r.user_id and u.status = 'active'
    where r.user_id = ${userId} and r.role = 'super_admin'
      and r.active = true and r.revoked_at is null limit 1
  `;
  if (!role) throw new HttpException({ code: 'SUPER_ADMIN_ONLY' }, 403);
}
