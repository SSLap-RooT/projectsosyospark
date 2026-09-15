import fs from 'node:fs';
import { createHash } from 'node:crypto';

export const requiredRuntime = [
  'apps/api/dist/auth/session.service.js',
  'apps/api/dist/auth/lib/session-token.js',
  'apps/api/dist/auth/lib/session-expiry.js',
];

export function assertReviewed(root, reviewed, read = fs.readFileSync) {
  if (
    !reviewed ||
    Object.keys(reviewed).sort().join('\n') !== [...requiredRuntime].sort().join('\n')
  )
    throw new Error('UNKNOWN runtime review');
  for (const relative of requiredRuntime) {
    if (
      !/^[a-f0-9]{64}$/.test(reviewed[relative]) ||
      createHash('sha256')
        .update(read(root + '/' + relative))
        .digest('hex') !== reviewed[relative]
    )
      throw new Error('Unreviewed runtime auth');
  }
}
