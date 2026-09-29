'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, Input, LinkButton } from '@sosyospark/ui';
import type { Locale, Messages } from '../locale';
import { resendEmailVerification, verifyEmail } from './api';
import { authPath } from './routes';

type VerificationState = 'pending' | 'verifying' | 'verified' | 'invalid';

export interface EmailVerificationPanelProps {
  locale: Locale;
  messages: Messages;
  token: string;
  initialEmail: string;
}

export function EmailVerificationPanel({
  locale,
  messages,
  token,
  initialEmail,
}: EmailVerificationPanelProps) {
  const t = messages.emailVerification;
  const started = useRef(false);
  const [state, setState] = useState<VerificationState>(token ? 'verifying' : 'pending');
  const [email, setEmail] = useState(initialEmail);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    void verifyEmail(token)
      .then(() => setState('verified'))
      .catch(() => setState('invalid'));
  }, [token]);

  async function onResend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (resending || !email.trim()) return;
    setResending(true);
    setResendMessage(null);
    setResendError(null);
    try {
      const result = await resendEmailVerification({ email: email.trim(), locale });
      setResendMessage(result.message);
    } catch {
      setResendError(t.resendError);
    } finally {
      setResending(false);
    }
  }

  if (state === 'verifying') {
    return (
      <p className="auth-form__social-note" role="status">
        {t.verifying}
      </p>
    );
  }

  if (state === 'verified') {
    return (
      <div className="auth-form">
        <p className="auth-form__success" role="status">
          {t.verified}
        </p>
        <div className="auth-form__actions">
          <LinkButton href={authPath(locale, 'login')}>{t.loginButton}</LinkButton>
        </div>
      </div>
    );
  }

  return (
    <form className="auth-form" onSubmit={onResend} noValidate>
      {state === 'invalid' ? (
        <p className="auth-form__error" role="alert">
          {t.invalidLink}
        </p>
      ) : (
        <p className="auth-form__social-note" role="status">
          {t.pendingNote}
        </p>
      )}
      {resendMessage ? (
        <p className="auth-form__success" role="status">
          {resendMessage}
        </p>
      ) : null}
      {resendError ? (
        <p className="auth-form__error" role="alert">
          {resendError}
        </p>
      ) : null}
      <Input
        name="email"
        label={t.emailLabel}
        type="email"
        inputMode="email"
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        required
        disabled={resending}
      />
      <div className="auth-form__actions">
        <Button type="submit" loading={resending} disabled={resending || !email.trim()}>
          {t.resendButton}
        </Button>
        <LinkButton href={authPath(locale, 'login')} variant="secondary">
          {t.backToLogin}
        </LinkButton>
      </div>
    </form>
  );
}
