import type { Messages } from '../locale';

export function mapAuthFieldError(code: string, m: Messages['auth'], field?: string): string {
  if (field === 'email' && ['INVALID_STRING', 'REQUIRED', 'TOO_SMALL'].includes(code)) {
    return m.errorEmailInvalid;
  }
  switch (code) {
    case 'EMAIL_INVALID':
      return m.errorEmailInvalid;
    case 'REQUIRED':
    case 'TOO_SMALL':
    case 'TOO_BIG':
    case 'INVALID_STRING':
      return m.errorValidation;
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
    // Kayıt uçları Turnstile'ı fail-closed doğrular. Bu kodlar eşlenmezse
    // kullanıcı "Bir hata oluştu" görür ve ne yapacağını bilemez; doğrulama
    // hatası olduğu hâlde sunucu hatası gibi görünür.
    case 'CAPTCHA_REQUIRED':
      return m.errorCaptchaRequired;
    case 'CAPTCHA_FAILED':
      return m.errorCaptchaFailed;
    case 'CAPTCHA_UNAVAILABLE':
      return m.errorCaptchaUnavailable;
    default:
      return m.errorGeneric;
  }
}
