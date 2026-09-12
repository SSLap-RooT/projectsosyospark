import type { Messages } from '../locale';

export function mapAuthFieldError(code: string, m: Messages['auth']): string {
  switch (code) {
    case 'CONSENT_REQUIRED':
      return m.errorConsentRequired;
    case 'PASSWORD_TOO_SHORT':
      return m.errorPasswordTooShort;
    case 'PASSWORD_TOO_LONG':
      return m.errorPasswordTooLong;
    case 'PASSWORD_LETTER_REQUIRED':
      return m.errorPasswordLetterRequired;
    case 'PASSWORD_NUMBER_REQUIRED':
      return m.errorPasswordNumberRequired;
    case 'PASSWORD_NEEDS_LETTER':
    case 'PASSWORD_NEEDS_DIGIT':
      return m.passwordHint;
    case 'USERNAME_INVALID':
      return m.usernameHint;
    case 'BIRTH_DATE_INVALID':
      return m.errorBirthDateInvalid;
    case 'UNDERAGE':
      return m.errorUnderage;
    case 'EMAIL_TAKEN':
      return m.errorEmailTaken;
    case 'USERNAME_TAKEN':
      return m.errorUsernameTaken;
    case 'USERNAME_RESERVED':
      return m.errorUsernameReserved;
    default:
      return m.errorGeneric;
  }
}

export function mapAuthError(code: string, m: Messages['auth']): string {
  switch (code) {
    case 'EMAIL_TAKEN':
      return m.errorEmailTaken;
    case 'USERNAME_TAKEN':
      return m.errorUsernameTaken;
    case 'USERNAME_RESERVED':
      return m.errorUsernameReserved;
    case 'UNDERAGE':
      return m.errorUnderage;
    case 'CONSENT_REQUIRED':
      return m.errorConsentRequired;
    case 'RATE_LIMITED':
      return m.errorRateLimited;
    case 'VALIDATION_FAILED':
      return m.errorValidation;
    case 'INVALID_CREDENTIALS':
      return m.errorInvalidCredentials;
    case 'ACCOUNT_UNAVAILABLE':
      return m.errorAccountUnavailable;
    case 'FORBIDDEN_ORIGIN':
      return m.errorForbiddenOrigin;
    default:
      return m.errorGeneric;
  }
}
