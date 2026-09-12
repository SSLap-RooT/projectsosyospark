'use client';

import { useState, type FormEvent } from 'react';
import { Button, Input, LinkButton } from '@sosyospark/ui';
import type { Locale, Messages } from '../locale';
import { AuthApiError, requestPasswordReset } from './api';
import { getPasswordResetCopy } from './password-reset-copy';
import { authPath } from './routes';

export interface ForgotPasswordFormProps {
  locale: Locale;
  messages: Messages;
}

export function ForgotPasswordForm({ locale, messages }: ForgotPasswordFormProps) {
  const copy = getPasswordResetCopy(locale);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      await requestPasswordReset({ email: email.trim() });
      setSuccess(copy.genericSent);
    } catch (requestError) {
      setError(
        requestError instanceof AuthApiError && requestError.code === 'RATE_LIMITED'
          ? messages.auth.errorRateLimited
          : messages.auth.errorGeneric,
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={onSubmit} noValidate>
      {error ? (
        <p className="auth-form__error" role="alert">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="auth-form__success" role="status">
          {success}
        </p>
      ) : null}

      <Input
        name="email"
        label={messages.auth.emailLabel}
        type="email"
        inputMode="email"
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        required
        disabled={loading}
      />

      <div className="auth-form__actions">
        <Button type="submit" loading={loading} disabled={loading}>
          {copy.forgotSubmit}
        </Button>
        <LinkButton href={authPath(locale, 'login')} variant="secondary">
          {copy.backToLogin}
        </LinkButton>
      </div>
    </form>
  );
}
