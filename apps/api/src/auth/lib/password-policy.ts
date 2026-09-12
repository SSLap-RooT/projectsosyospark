import { getPasswordValidationErrors, type PasswordValidationCode } from '@sosyospark/contracts';

export interface PasswordPolicyResult {
  ok: boolean;
  reasons: PasswordValidationCode[];
}

const MIN_LENGTH = 10;
const MAX_LENGTH = 128;

/**
 * Server-side password policy. Does not log or store the password.
 */
export function validatePasswordPolicy(password: string): PasswordPolicyResult {
  const reasons = getPasswordValidationErrors(password);
  return { ok: reasons.length === 0, reasons };
}

export const PASSWORD_MAX_LENGTH = MAX_LENGTH;
export const PASSWORD_MIN_LENGTH = MIN_LENGTH;
