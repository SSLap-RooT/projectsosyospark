/* global console */
import { createHmac, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

const env = readFileSync('/opt/sosyospark/shared/production.env', 'utf8');
const secret = env.match(/^SESSION_SECRET=(.+)$/m)[1].trim();
const token = randomBytes(32).toString('base64url');
const hash = createHmac('sha256', secret).update(token).digest('hex');
console.log(JSON.stringify({ token, hash }));
