import { randomBytes } from 'node:crypto';
import { sha256Hex } from './session-token.js';

const PASSWORD_RESET_TOKEN_BYTES = 32;

export function generatePasswordResetToken(): string {
  return randomBytes(PASSWORD_RESET_TOKEN_BYTES).toString('base64url');
}

export function hashPasswordResetToken(token: string): string {
  return sha256Hex(token);
}
