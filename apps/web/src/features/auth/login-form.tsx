'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Input, LinkButton } from '@sosyospark/ui';
import type { Locale, Messages } from '../locale';
import { authDiscoveryCopy } from './auth-discovery-copy';
import { AuthApiError, login, resendEmailVerification } from './api';
import { mapAuthFieldError } from './auth-errors';
import { getPasswordResetCopy } from './password-reset-copy';
import { PasswordField } from './password-field';
import { resolvePostLoginPath } from './account-kind';
import { authPath, sanitizeReturnUrl } from './routes';

export interface LoginFormProps {
  locale: Locale;
  messages: Messages;
  returnUrl: string;
  passwordReset?: boolean;
}

export function LoginForm({ locale, messages, returnUrl, passwordReset = false }: LoginFormProps) {
  const router = useRouter();
  const m = messages.auth;
  const resetCopy = getPasswordResetCopy(locale);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [unverified, setUnverified] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setLoading(true);
    setFieldErrors({});
    setGeneralError(null);
    setUnverified(false);
    setResendMessage(null);

    try {
      const result = await login({ email: email.trim(), password });
      const next = resolvePostLoginPath(result.user, locale, sanitizeReturnUrl(returnUrl, ''));
      router.replace(next);
      router.refresh();
    } catch (error) {
      if (error instanceof AuthApiError) {
        setUnverified(error.code === 'EMAIL_NOT_VERIFIED');
        const minutes = Math.ceil(Number(error.fieldErrors?.retryAfter?.[0]) / 60);
        if (error.code === 'RATE_LIMITED' && minutes > 0 && minutes <= 60) {
          setGeneralError(
            locale === 'en'
              ? `Too many incorrect passwords. Try again in ${minutes} min.`
              : locale === 'de'
                ? `Zu viele Fehlversuche. Versuche es in ${minutes} Min. erneut.`
                : `Çok sayıda hatalı giriş yapıldı. ${minutes} dakika sonra tekrar dene.`,
          );
          setLoading(false);
          return;
        }
        const nextFields: Record<string, string> = {};
        if (error.fieldErrors) {
          for (const [key, messagesForField] of Object.entries(error.fieldErrors)) {
            const first = messagesForField[0];
            if (first) nextFields[key] = mapAuthFieldError(first, m, key);
          }
        }
        setFieldErrors(nextFields);
        setGeneralError(
          Object.keys(nextFields).length === 0 ? errorMessage(error.code, m, locale) : null,
        );
      } else {
        setGeneralError(m.errorGeneric);
      }
      setLoading(false);
    }
  }

  async function onResend() {
    if (resending || !email.trim()) return;
    setResending(true);
    setResendMessage(null);
    try {
      const result = await resendEmailVerification({ email: email.trim() });
      setResendMessage(result.message);
    } catch {
      setResendMessage(m.errorGeneric);
    } finally {
      setResending(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={onSubmit} noValidate>
      {generalError ? (
        <p className="auth-form__error" role="alert">
          {generalError}
        </p>
      ) : null}
      {unverified ? (
        <Button
          type="button"
          variant="secondary"
          loading={resending}
          disabled={resending}
          onClick={() => void onResend()}
        >
          {verificationCopy(locale).resend}
        </Button>
      ) : null}
      {resendMessage ? (
        <p className="auth-form__success" role="status">
          {resendMessage}
        </p>
      ) : null}
      {passwordReset ? (
        <p className="auth-form__success" role="status">
          {resetCopy.success}
        </p>
      ) : null}

      <Input
        name="email"
        label={m.emailLabel}
        type="email"
        inputMode="email"
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={fieldErrors.email}
        required
        disabled={loading}
      />

      <PasswordField
        compact
        name="password"
        label={m.passwordLabel}
        autoComplete="current-password"
        value={password}
        onChange={setPassword}
        error={fieldErrors.password}
        required
        disabled={loading}
        showLabel={m.showPassword}
        hideLabel={m.hidePassword}
      />

      <LinkButton
        href={authPath(locale, 'forgotPassword')}
        variant="link"
        className="auth-form__forgot-link"
      >
        {resetCopy.forgotLink}
      </LinkButton>

      <div className="auth-form__actions">
        <Button type="submit" loading={loading} disabled={loading}>
          {m.loginSubmit}
        </Button>
      </div>

      <p className="auth-form__footer">
        {authDiscoveryCopy[locale].noAccount}{' '}
        <LinkButton
          href={
            /^\/(etkinlikler|gruplar)\/[a-z0-9-]+$/.test(returnUrl)
              ? authPath(locale, 'registerMember') + '?returnUrl=' + encodeURIComponent(returnUrl)
              : authPath(locale, 'register')
          }
          variant="link"
        >
          {m.goToRegister}
        </LinkButton>
      </p>
    </form>
  );
}

function errorMessage(code: string, m: Messages['auth'], locale: Locale): string {
  switch (code) {
    case 'INVALID_CREDENTIALS':
      return m.errorInvalidCredentials;
    case 'ACCOUNT_UNAVAILABLE':
      return m.errorAccountUnavailable;
    case 'EMAIL_NOT_VERIFIED':
      return verificationCopy(locale).required;
    case 'RATE_LIMITED':
      return m.errorRateLimited;
    case 'FORBIDDEN_ORIGIN':
      return m.errorForbiddenOrigin;
    default:
      return m.errorGeneric;
  }
}

function verificationCopy(locale: Locale): { resend: string; required: string } {
  if (locale === 'en') {
    return {
      resend: 'Resend verification email',
      required: 'You need to verify your email address to continue.',
    };
  }
  if (locale === 'de') {
    return {
      resend: 'Bestätigungs-E-Mail erneut senden',
      required: 'Sie müssen Ihre E-Mail-Adresse bestätigen, um fortzufahren.',
    };
  }
  return {
    resend: 'Doğrulama e-postasını tekrar gönder',
    required: 'Devam etmek için e-posta adresini doğrulaman gerekiyor.',
  };
}
