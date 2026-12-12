import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
} from 'node:crypto';

const key = (master: string) =>
  Buffer.from(hkdfSync('sha256', master, 'sosyospark', 'google-play-purchase-token-v1', 32));
export const storeTokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
export const storeAccountBinding = (master: string, userId: string) =>
  createHmac('sha256', key(master)).update(`account:${userId}`).digest('hex');
export function sealStoreToken(master: string, token: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', key(master), iv);
  cipher.setAAD(Buffer.from('sosyospark:google-play:v1'));
  const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return [
    'v1',
    iv.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    encrypted.toString('base64url'),
  ].join('.');
}
export function openStoreToken(master: string, value: string) {
  try {
    if (value.length > 8192) throw new Error();
    const [version, iv, tag, ciphertext, extra] = value.split('.');
    if (
      version !== 'v1' ||
      !iv ||
      !tag ||
      !ciphertext ||
      extra ||
      Buffer.from(iv, 'base64url').length !== 12 ||
      Buffer.from(tag, 'base64url').length !== 16
    )
      throw new Error();
    const decipher = createDecipheriv('aes-256-gcm', key(master), Buffer.from(iv, 'base64url'));
    decipher.setAAD(Buffer.from('sosyospark:google-play:v1'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertext, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw new Error('STORE_TOKEN_UNAVAILABLE');
  }
}

/** Remove only the still-unused part of a refunded time grant, not later purchases. */
export function unusedGrantMilliseconds(start: Date | string, end: Date | string, now: Date) {
  const from = new Date(start).getTime(),
    until = new Date(end).getTime();
  if (!Number.isFinite(from) || !Number.isFinite(until) || until < from)
    throw new Error('STORE_ENTITLEMENT_INVALID');
  return Math.max(0, until - Math.max(from, now.getTime()));
}
