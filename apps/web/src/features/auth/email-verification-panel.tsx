'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, Input, LinkButton } from '@sosyospark/ui';
import { resendEmailVerification, verifyEmail } from './api';
import { authPath } from './routes';

type VerificationState = 'pending' | 'verifying' | 'verified' | 'invalid';

export function EmailVerificationPanel({
  token,
  initialEmail,
}: {
  token: string;
  initialEmail: string;
}) {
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
      const result = await resendEmailVerification({ email: email.trim() });
      setResendMessage(result.message);
    } catch {
      setResendError('İstek şu anda tamamlanamadı. Lütfen daha sonra tekrar dene.');
    } finally {
      setResending(false);
    }
  }

  if (state === 'verifying') {
    return (
      <p className="auth-form__social-note" role="status">
        E-posta adresin doğrulanıyor…
      </p>
    );
  }

  if (state === 'verified') {
    return (
      <div className="auth-form">
        <p className="auth-form__success" role="status">
          E-posta adresin başarıyla doğrulandı.
        </p>
        <div className="auth-form__actions">
          <LinkButton href={authPath('tr', 'login')}>Giriş Yap</LinkButton>
        </div>
      </div>
    );
  }

  return (
    <form className="auth-form" onSubmit={onResend} noValidate>
      {state === 'invalid' ? (
        <p className="auth-form__error" role="alert">
          Bu doğrulama bağlantısı geçersiz veya süresi dolmuş.
        </p>
      ) : (
        <p className="auth-form__social-note" role="status">
          Hesabını kullanmaya başlamak için e-postana gönderdiğimiz bağlantıyı aç.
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
        label="E-posta adresi"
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
          Yeni doğrulama e-postası iste
        </Button>
        <LinkButton href={authPath('tr', 'login')} variant="secondary">
          Girişe Dön
        </LinkButton>
      </div>
    </form>
  );
}
