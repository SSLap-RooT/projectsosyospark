import type { Locale } from '../locale';

export interface PasswordResetCopy {
  forgotLink: string;
  forgotTitle: string;
  forgotLead: string;
  forgotSubmit: string;
  backToLogin: string;
  genericSent: string;
  resetTitle: string;
  resetLead: string;
  newPasswordLabel: string;
  passwordConfirmationLabel: string;
  resetSubmit: string;
  invalidToken: string;
  requestNewLink: string;
  confirmationMismatch: string;
  success: string;
}

const COPY: Record<Locale, PasswordResetCopy> = {
  tr: {
    forgotLink: 'Şifremi unuttum?',
    forgotTitle: 'Şifreni mi unuttun?',
    forgotLead:
      'Hesabına kayıtlı e-posta adresini gir. Şifre sıfırlama bağlantısını sana gönderelim.',
    forgotSubmit: 'Sıfırlama bağlantısı gönder',
    backToLogin: 'Girişe dön',
    genericSent:
      'Bu e-posta adresiyle eşleşen bir hesap varsa şifre sıfırlama bağlantısı gönderildi.',
    resetTitle: 'Yeni şifre oluştur',
    resetLead: 'Hesabın için yeni ve güvenli bir şifre belirle.',
    newPasswordLabel: 'Yeni Şifre',
    passwordConfirmationLabel: 'Yeni Şifre Tekrar',
    resetSubmit: 'Şifremi Güncelle',
    invalidToken: 'Bu şifre sıfırlama bağlantısı geçersiz veya süresi dolmuş.',
    requestNewLink: 'Yeni bağlantı iste',
    confirmationMismatch: 'Şifreler eşleşmiyor.',
    success: 'Şifren başarıyla güncellendi. Yeni şifrenle giriş yapabilirsin.',
  },
  en: {
    forgotLink: 'Forgot your password?',
    forgotTitle: 'Forgot your password?',
    forgotLead: 'Enter the email address registered to your account and we will send a reset link.',
    forgotSubmit: 'Send reset link',
    backToLogin: 'Back to login',
    genericSent: 'If an account matches this email address, a password reset link has been sent.',
    resetTitle: 'Create a new password',
    resetLead: 'Choose a new, secure password for your account.',
    newPasswordLabel: 'New password',
    passwordConfirmationLabel: 'Confirm new password',
    resetSubmit: 'Update password',
    invalidToken: 'This password reset link is invalid or has expired.',
    requestNewLink: 'Request a new link',
    confirmationMismatch: 'Passwords do not match.',
    success: 'Your password was updated. You can now log in with your new password.',
  },
  de: {
    forgotLink: 'Passwort vergessen?',
    forgotTitle: 'Passwort vergessen?',
    forgotLead:
      'Gib die E-Mail-Adresse deines Kontos ein. Wir senden dir einen Link zum Zurücksetzen.',
    forgotSubmit: 'Link zum Zurücksetzen senden',
    backToLogin: 'Zurück zur Anmeldung',
    genericSent:
      'Wenn ein Konto zu dieser E-Mail-Adresse passt, wurde ein Link zum Zurücksetzen gesendet.',
    resetTitle: 'Neues Passwort erstellen',
    resetLead: 'Lege ein neues, sicheres Passwort für dein Konto fest.',
    newPasswordLabel: 'Neues Passwort',
    passwordConfirmationLabel: 'Neues Passwort wiederholen',
    resetSubmit: 'Passwort aktualisieren',
    invalidToken: 'Dieser Link zum Zurücksetzen ist ungültig oder abgelaufen.',
    requestNewLink: 'Neuen Link anfordern',
    confirmationMismatch: 'Die Passwörter stimmen nicht überein.',
    success: 'Dein Passwort wurde aktualisiert. Du kannst dich jetzt neu anmelden.',
  },
};

export function getPasswordResetCopy(locale: Locale): PasswordResetCopy {
  return COPY[locale];
}
