'use client';

import { useState, type FormEvent } from 'react';
import { Button, Input, LinkButton } from '@sosyospark/ui';
import { getPasswordValidationErrors } from '@sosyospark/contracts';
import type { Locale, Messages } from '../locale';
import { AuthApiError, changePassword, requestPasswordChangeCode } from './api';
import { LogoutButton } from './logout-button';
import { PasswordField } from './password-field';
import { authPath } from './routes';

export interface ChangePasswordFormProps {
  locale: Locale;
  messages: Messages;
  compact?: boolean;
}

export function ChangePasswordForm({ locale, messages, compact = false }: ChangePasswordFormProps) {
  const m = messages.security;
  const a = messages.auth;
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPasswordConfirmation, setNewPasswordConfirmation] = useState('');
  const [code, setCode] = useState('');
  const [maskedEmail, setMaskedEmail] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const copy = passwordChangeCopy(locale);

  async function onRequestCode() {
    if (loading) return;
    setLoading(true);
    setGeneralError(null);
    setSuccess(null);
    try {
      const result = await requestPasswordChangeCode();
      setMaskedEmail(result.maskedEmail);
    } catch (error) {
      setGeneralError(
        error instanceof AuthApiError && error.code === 'RATE_LIMITED'
          ? a.errorRateLimited
          : a.errorGeneric,
      );
    } finally {
      setLoading(false);
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setLoading(true);
    setFieldErrors({});
    setGeneralError(null);
    setSuccess(null);

    const newPasswordError = getPasswordValidationErrors(newPassword)[0];
    if (newPasswordError) {
      setFieldErrors({ newPassword: mapPasswordFieldError(newPasswordError, a) });
      setLoading(false);
      return;
    }
    if (newPassword !== newPasswordConfirmation) {
      setFieldErrors({ newPasswordConfirmation: copy.confirmationMismatch });
      setLoading(false);
      return;
    }

    try {
      await changePassword({ code, currentPassword, newPassword, newPasswordConfirmation });
      setCode('');
      setCurrentPassword('');
      setNewPassword('');
      setNewPasswordConfirmation('');
      setMaskedEmail(null);
      setSuccess(m.success);
      setLoading(false);
    } catch (error) {
      if (error instanceof AuthApiError) {
        const fromApi: Record<string, string> = {};
        if (error.fieldErrors) {
          for (const [key, messagesForField] of Object.entries(error.fieldErrors)) {
            const first = messagesForField[0];
            if (first) fromApi[key] = mapPasswordFieldError(first, a);
          }
        }
        setFieldErrors(fromApi);
        setGeneralError(
          Object.keys(fromApi).length === 0 ? mapError(error.code, m, a, locale) : null,
        );
      } else {
        setGeneralError(a.errorGeneric);
      }
      setLoading(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={onSubmit} noValidate>
      <div className="auth-security__intro">
        <h2>{m.cardTitle}</h2>
        <p>{m.cardBody}</p>
      </div>

      {generalError ? (
        <p className="auth-form__error" role="alert">
          {generalError}
        </p>
      ) : null}
      {success ? (
        <p className="auth-form__success" role="status">
          {success}
        </p>
      ) : null}

      {maskedEmail ? (
        <p className="auth-form__success" role="status">
          {copy.sent.replace('{email}', maskedEmail)}
        </p>
      ) : null}

      {maskedEmail ? (
        <>
          <Input
            name="code"
            label={copy.codeLabel}
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            error={fieldErrors.code}
            required
            disabled={loading}
          />

          <PasswordField
            name="currentPassword"
            label={m.currentPasswordLabel}
            autoComplete="current-password"
            value={currentPassword}
            onChange={setCurrentPassword}
            error={fieldErrors.currentPassword}
            required
            disabled={loading}
            showLabel={a.showPassword}
            hideLabel={a.hidePassword}
          />

          <PasswordField
            name="newPassword"
            label={m.newPasswordLabel}
            autoComplete="new-password"
            value={newPassword}
            onChange={setNewPassword}
            error={fieldErrors.newPassword}
            hint={a.passwordHint}
            required
            disabled={loading}
            showLabel={a.showPassword}
            hideLabel={a.hidePassword}
          />

          <PasswordField
            name="newPasswordConfirmation"
            label={copy.newPasswordConfirmationLabel}
            autoComplete="new-password"
            value={newPasswordConfirmation}
            onChange={setNewPasswordConfirmation}
            error={fieldErrors.newPasswordConfirmation}
            required
            disabled={loading}
            showLabel={a.showPassword}
            hideLabel={a.hidePassword}
          />
        </>
      ) : null}

      <div className="auth-form__actions">
        {maskedEmail ? (
          <Button type="submit" loading={loading} disabled={loading || code.length !== 6}>
            {copy.submit}
          </Button>
        ) : (
          <Button
            type="button"
            loading={loading}
            disabled={loading}
            onClick={() => void onRequestCode()}
          >
            {copy.sendCode}
          </Button>
        )}
        {maskedEmail ? (
          <Button
            type="button"
            variant="secondary"
            disabled={loading}
            onClick={() => void onRequestCode()}
          >
            {copy.resendCode}
          </Button>
        ) : null}
        {compact ? null : (
          <>
            <LinkButton href={authPath(locale, 'profile')} variant="secondary">
              {messages.profile.backToProfile}
            </LinkButton>
            <LogoutButton locale={locale} messages={messages} variant="ghost" />
          </>
        )}
      </div>
    </form>
  );
}

function mapPasswordFieldError(code: string, a: Messages['auth']): string {
  switch (code) {
    case 'PASSWORD_TOO_SHORT':
      return a.errorPasswordTooShort;
    case 'PASSWORD_TOO_LONG':
      return a.errorPasswordTooLong;
    case 'PASSWORD_LETTER_REQUIRED':
      return a.errorPasswordLetterRequired;
    case 'PASSWORD_NUMBER_REQUIRED':
      return a.errorPasswordNumberRequired;
    case 'PASSWORD_NEEDS_LETTER':
    case 'PASSWORD_NEEDS_DIGIT':
      return a.passwordHint;
    default:
      return code;
  }
}

function mapError(
  code: string,
  m: Messages['security'],
  a: Messages['auth'],
  locale: Locale,
): string {
  switch (code) {
    case 'CURRENT_PASSWORD_INVALID':
      return m.errorCurrentInvalid;
    case 'PASSWORD_REUSE':
      return m.errorReuse;
    case 'PASSWORD_CHANGE_CODE_INVALID':
      return passwordChangeCopy(locale).codeInvalid;
    case 'RATE_LIMITED':
      return a.errorRateLimited;
    default:
      return a.errorGeneric;
  }
}

function passwordChangeCopy(locale: Locale) {
  if (locale === 'en') {
    return {
      sendCode: 'Send a code to my email',
      resendCode: 'Send a new code',
      sent: 'We sent a verification code to {email}.',
      codeLabel: 'Verification code',
      newPasswordConfirmationLabel: 'Confirm new password',
      confirmationMismatch: 'The new passwords do not match.',
      codeInvalid: 'The code is invalid, expired, or has reached its attempt limit.',
      submit: 'Change my password',
    };
  }
  if (locale === 'de') {
    return {
      sendCode: 'Code an meine E-Mail senden',
      resendCode: 'Neuen Code senden',
      sent: 'Wir haben einen Bestätigungscode an {email} gesendet.',
      codeLabel: 'Bestätigungscode',
      newPasswordConfirmationLabel: 'Neues Passwort wiederholen',
      confirmationMismatch: 'Die neuen Passwörter stimmen nicht überein.',
      codeInvalid: 'Der Code ist ungültig, abgelaufen oder das Versuchslimit ist erreicht.',
      submit: 'Passwort ändern',
    };
  }
  return {
    sendCode: 'E-postama Onay Kodu Gönder',
    resendCode: 'Yeni kod gönder',
    sent: 'Doğrulama kodunu {email} adresine gönderdik.',
    codeLabel: 'Onay Kodu',
    newPasswordConfirmationLabel: 'Yeni Şifre Tekrar',
    confirmationMismatch: 'Yeni şifreler eşleşmiyor.',
    codeInvalid: 'Kod geçersiz, süresi dolmuş veya deneme limiti aşılmış.',
    submit: 'Şifremi Değiştir',
  };
}
