'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Checkbox, Input, LinkButton } from '@sosyospark/ui';
import { registerRequestSchema } from '@sosyospark/contracts';
import type { Locale, Messages } from '../locale';
import { AuthApiError, register } from './api';
import { mapAuthError, mapAuthFieldError } from './auth-errors';
import { PasswordField } from './password-field';
import { authPath } from './routes';
import { phoneCopy } from './phone-copy';
import { authDiscoveryCopy } from './auth-discovery-copy';
import { TurnstileWidget } from './turnstile-widget';

export interface RegisterFormProps {
  locale: Locale;
  messages: Messages;
  intent?: 'member' | 'business' | 'institution';
}

export function RegisterForm({ locale, messages }: RegisterFormProps) {
  const router = useRouter();
  const m = messages.auth;
  const t = authDiscoveryCopy[locale];
  const [step, setStep] = useState(1);
  const stepRef = useRef<HTMLFieldSetElement>(null);
  const previousStep = useRef(1);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [hideLastName, setHideLastName] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  // Anahtar tanımlı değilse widget basılmaz ve jeton gönderilmez.
  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';

  useEffect(() => {
    if (previousStep.current !== step) {
      stepRef.current?.querySelector<HTMLInputElement>('input')?.focus();
      previousStep.current = step;
    }
  }, [step]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setFieldErrors({});
    setGeneralError(null);

    const nextFields: Record<string, string> = {};
    const returnPath = new URLSearchParams(window.location.search).get('returnUrl');
    const input = {
      ...(returnPath && /^\/(etkinlikler|gruplar)\/[a-z0-9][a-z0-9-]{0,159}$/.test(returnPath)
        ? { invitation: returnPath }
        : {}),
      email,
      phone,
      password,
      username,
      firstName,
      lastName,
      birthDate,
      hideLastName,
      termsAccepted,
      privacyAccepted,
      locale,
      ...(captchaToken ? { captchaToken } : {}),
    };
    const schema =
      step === 1
        ? registerRequestSchema.pick({ email: true, phone: true, password: true, username: true })
        : registerRequestSchema;
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0]);
        const code = /^[A-Z0-9_]+$/.test(issue.message) ? issue.message : issue.code.toUpperCase();
        if (!nextFields[key])
          nextFields[key] =
            key === 'termsAccepted' || key === 'privacyAccepted'
              ? m.errorConsentRequired
              : key === 'phone'
                ? phoneCopy[locale].invalid
                : mapAuthFieldError(key === 'email' ? 'EMAIL_INVALID' : code, m, key);
      }
      setFieldErrors(nextFields);
      if (['email', 'phone', 'password', 'username'].some((key) => nextFields[key])) setStep(1);
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLInputElement>('.auth-register input[aria-invalid="true"]')
          ?.focus(),
      );
      return;
    }
    if (step === 1) {
      setStep(2);
      return;
    }
    setLoading(true);

    try {
      const normalizedEmail = email.trim();
      await register(registerRequestSchema.parse(input));
      const pendingUrl = new URL(authPath(locale, 'emailVerification'), window.location.origin);
      pendingUrl.searchParams.set('email', normalizedEmail);
      router.replace(`${pendingUrl.pathname}${pendingUrl.search}`);
      router.refresh();
    } catch (error) {
      if (error instanceof AuthApiError) {
        const fromApi: Record<string, string> = {};
        if (error.fieldErrors) {
          for (const [key, messagesForField] of Object.entries(error.fieldErrors)) {
            const first = messagesForField[0];
            if (first)
              fromApi[key] =
                key === 'phone' ? phoneCopy[locale].invalid : mapAuthFieldError(first, m);
          }
        }
        setFieldErrors(fromApi);
        if (
          ['email', 'phone', 'password', 'username'].some((key) => fromApi[key]) ||
          ['EMAIL_TAKEN', 'USERNAME_TAKEN', 'USERNAME_RESERVED', 'PHONE_TAKEN'].includes(error.code)
        )
          setStep(1);
        setGeneralError(Object.keys(fromApi).length === 0 ? mapAuthError(error.code, m) : null);
      } else {
        setGeneralError(m.errorGeneric);
      }
      // Turnstile jetonları tek kullanımlıktır; her denemeden sonra yenile.
      setCaptchaToken(null);
      setCaptchaReset((value) => value + 1);
      setLoading(false);
    }
  }

  return (
    <form className="auth-form auth-register" onSubmit={onSubmit} noValidate>
      <ol className="auth-register__progress" aria-label={t.register}>
        <li aria-current={step === 1 ? 'step' : undefined} className={step >= 1 ? 'is-active' : ''}>
          <span>1</span>
          {t.account}
        </li>
        <li
          aria-current={step === 2 ? 'step' : undefined}
          className={step === 2 ? 'is-active' : ''}
        >
          <span>2</span>
          {t.about}
        </li>
      </ol>
      {generalError ? (
        <p className="auth-form__error" role="alert">
          {generalError}
        </p>
      ) : null}

      <fieldset
        className="auth-register__step"
        hidden={step !== 1}
        ref={step === 1 ? stepRef : undefined}
      >
        <legend className="ss-sr-only">{t.account}</legend>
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

        <Input
          name="phone"
          label={phoneCopy[locale].label}
          hint={
            phoneCopy[locale].hint +
            (locale === 'tr'
              ? ' Kayıttan sonra e-postanı doğrula ve ilçeni seç. İlgi seçimlerini daha sonra tamamlayabilirsin.'
              : '')
          }
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          error={fieldErrors.phone}
          maxLength={40}
          required
          disabled={loading}
        />

        <PasswordField
          compact
          name="password"
          label={m.passwordLabel}
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
          error={fieldErrors.password}
          hint={m.passwordHint}
          required
          disabled={loading}
          showLabel={m.showPassword}
          hideLabel={m.hidePassword}
        />

        <Input
          name="username"
          label={m.usernameLabel}
          autoComplete="username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          error={fieldErrors.username}
          hint={m.usernameHint}
          required
          disabled={loading}
        />
      </fieldset>
      <fieldset
        className="auth-register__step"
        hidden={step !== 2}
        ref={step === 2 ? stepRef : undefined}
      >
        <legend className="ss-sr-only">{t.about}</legend>
        <div className="auth-form__row auth-form__row--2">
          <Input
            name="firstName"
            label={m.firstNameLabel}
            autoComplete="given-name"
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            error={fieldErrors.firstName}
            required
            disabled={loading}
          />
          <Input
            name="lastName"
            label={m.lastNameLabel}
            autoComplete="family-name"
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
            error={fieldErrors.lastName}
            required
            disabled={loading}
          />
        </div>

        <Input
          name="birthDate"
          label={m.birthDateLabel}
          type="date"
          autoComplete="bday"
          value={birthDate}
          onChange={(event) => setBirthDate(event.target.value)}
          error={fieldErrors.birthDate}
          required
          disabled={loading}
        />

        <Checkbox
          name="hideLastName"
          label={m.hideLastNameLabel}
          checked={hideLastName}
          onCheckedChange={setHideLastName}
          disabled={loading}
        />

        <Checkbox
          name="termsAccepted"
          label={
            <span className="auth-checkbox-label">
              {m.termsPrefix} <strong>{m.termsLink}</strong>
            </span>
          }
          checked={termsAccepted}
          onCheckedChange={setTermsAccepted}
          error={fieldErrors.termsAccepted}
          required
          disabled={loading}
        />

        <Checkbox
          name="privacyAccepted"
          label={
            <span className="auth-checkbox-label">
              {m.privacyPrefix} <strong>{m.privacyLink}</strong>
            </span>
          }
          checked={privacyAccepted}
          onCheckedChange={setPrivacyAccepted}
          error={fieldErrors.privacyAccepted}
          required
          disabled={loading}
        />
      </fieldset>
      {turnstileSiteKey ? (
        <TurnstileWidget
          siteKey={turnstileSiteKey}
          locale={locale}
          resetSignal={captchaReset}
          onToken={setCaptchaToken}
          onExpire={() => setCaptchaToken(null)}
        />
      ) : null}
      <div className="auth-form__actions">
        {step === 2 ? (
          <Button
            type="button"
            variant="secondary"
            disabled={loading}
            onClick={() => {
              setStep(1);
              setGeneralError(null);
            }}
          >
            {t.back}
          </Button>
        ) : null}
        <Button type="submit" loading={loading} disabled={loading}>
          {step === 1 ? t.next : m.registerSubmit}
        </Button>
      </div>
      <p className="auth-form__footer">
        {t.hasAccount}{' '}
        <LinkButton href={authPath(locale, 'login')} variant="link">
          {m.goToLogin}
        </LinkButton>
      </p>
      <p className="auth-register__organization">
        {t.organization}{' '}
        <LinkButton href={`${authPath(locale, 'register')}?type=organization`} variant="link">
          {t.organizationLink}
        </LinkButton>
      </p>
    </form>
  );
}
