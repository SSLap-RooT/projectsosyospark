import type { DatabaseClient } from '@sosyospark/database';

export async function setChatCooldownAgo(
  database: DatabaseClient,
  userId: string,
  seconds: number,
): Promise<void> {
  const ago = Math.max(0, seconds);
  await database.sql`
    insert into chat_send_cooldowns (user_id, last_sent_at, updated_at)
    values (${userId}, now() - (${ago} * interval '1 second'), now())
    on conflict (user_id) do update
      set last_sent_at = now() - (${ago} * interval '1 second'),
          updated_at = now()
  `;
}

export async function releaseChatCooldown(database: DatabaseClient, userId: string): Promise<void> {
  await setChatCooldownAgo(database, userId, 6);
}
