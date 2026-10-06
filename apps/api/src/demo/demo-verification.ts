import type { DatabaseClient } from '@sosyospark/database';
import { assertDemoSeedAllowed } from './demo-env.js';
import { isDemoEmail } from './demo-namespace.js';

/** Local seed fixtures have no mailbox. This helper is never used by authentication. */
export async function verifyDemoEmail(database: DatabaseClient, email: string): Promise<void> {
  assertDemoSeedAllowed();
  if (!isDemoEmail(email)) throw new Error('DEMO_EMAIL_REQUIRED');
  await database.sql`
    update users set email_verified_at = coalesce(email_verified_at, now()), updated_at = now()
    where normalized_email = ${email.trim().toLowerCase()}
  `;
}
