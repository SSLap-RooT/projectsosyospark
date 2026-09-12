'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button, LinkButton } from '@sosyospark/ui';
import { getPasswordValidationErrors } from '@sosyospark/contracts';
import type { Locale, Messages } from '../locale';
import { AuthApiError, resetPassword } from './api';
import { PasswordField } from './password-field';
import { getPasswordResetCopy } from './password-reset-copy';
import { authPath } from './routes';

export interface ResetPasswordFormProps {
  locale: Locale;
  messages: Messages;
  token: string;
}

export function ResetPasswordForm({ locale, messages, token }: ResetPasswordFormProps) {
  const router = useRouter();
  const copy = getPasswordResetCopy(locale);
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(token ? null : copy.invalidToken);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || !token) return;

    setFieldErrors({});
    setGeneralError(null);

    const passwordError = getPasswordValidationErrors(password)[0];
    if (passwordError) {
      setFieldErrors({ password: mapPasswordError(passwordError, messages) });
      return;
    }
    if (password !== passwordConfirmation) {
      setFieldErrors({ passwordConfirmation: copy.confirmationMismatch });
      return;
    }

    setLoading(true);
    try {
      await resetPassword({ token, password, passwordConfirmation });
      router.replace(`${authPath(locale, 'login')}?passwordReset=success`);
      router.refresh();
    } catch (error) {
      if (error instanceof AuthApiError && error.code === 'PASSWORD_RESET_TOKEN_INVALID') {
        setGeneralError(copy.invalidToken);
      } else if (error instanceof AuthApiError && error.code === 'RATE_LIMITED') {
        setGeneralError(messages.auth.errorRateLimited);
      } else {
        setGeneralError(messages.auth.errorGeneric);
      }
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <div className="auth-form">
        <p className="auth-form__error" role="alert">
          {copy.invalidToken}
        </p>
        <div className="auth-form__actions">
          <LinkButton href={authPath(locale, 'forgotPassword')}>{copy.requestNewLink}</LinkButton>
        </div>
      </div>
    );
  }

  return (
    <form className="auth-form" onSubmit={onSubmit} noValidate>
      {generalError ? (
        <p className="auth-form__error" role="alert">
          {generalError}
        </p>
      ) : null}

      <PasswordField
        name="password"
        label={copy.newPasswordLabel}
        autoComplete="new-password"
        value={password}
        onChange={setPassword}
        error={fieldErrors.password}
        hint={messages.auth.passwordHint}
        required
        disabled={loading}
        showLabel={messages.auth.showPassword}
        hideLabel={messages.auth.hidePassword}
      />
      <PasswordField
        name="passwordConfirmation"
        label={copy.passwordConfirmationLabel}
        autoComplete="new-password"
        value={passwordConfirmation}
        onChange={setPasswordConfirmation}
        error={fieldErrors.passwordConfirmation}
        required
        disabled={loading}
        showLabel={messages.auth.showPassword}
        hideLabel={messages.auth.hidePassword}
      />

      <div className="auth-form__actions">
        <Button type="submit" loading={loading} disabled={loading}>
          {copy.resetSubmit}
        </Button>
        {generalError ? (
          <LinkButton href={authPath(locale, 'forgotPassword')} variant="secondary">
            {copy.requestNewLink}
          </LinkButton>
        ) : null}
      </div>
    </form>
  );
}

function mapPasswordError(code: string, messages: Messages): string {
  switch (code) {
    case 'PASSWORD_TOO_SHORT':
      return messages.auth.errorPasswordTooShort;
    case 'PASSWORD_TOO_LONG':
      return messages.auth.errorPasswordTooLong;
    case 'PASSWORD_LETTER_REQUIRED':
      return messages.auth.errorPasswordLetterRequired;
    case 'PASSWORD_NUMBER_REQUIRED':
      return messages.auth.errorPasswordNumberRequired;
    default:
      return messages.auth.errorValidation;
  }
}
