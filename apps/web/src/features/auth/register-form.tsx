'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Checkbox, Input, LinkButton } from '@sosyospark/ui';
import {
  getPasswordValidationErrors,
  isReservedUsername,
  phoneNumberSchema,
} from '@sosyospark/contracts';
import type { Locale, Messages } from '../locale';
import { AuthApiError, register } from './api';
import { mapAuthError, mapAuthFieldError } from './auth-errors';
import { PasswordField } from './password-field';
import { authPath } from './routes';
import { phoneCopy } from './phone-copy';

export interface RegisterFormProps {
  locale: Locale;
  messages: Messages;
  intent?: 'member' | 'business' | 'institution';
}

export function RegisterForm({ locale, messages }: RegisterFormProps) {
  const router = useRouter();
  const m = messages.auth;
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

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setLoading(true);
    setFieldErrors({});
    setGeneralError(null);

    const nextFields: Record<string, string> = {};
    const parsedPhone = phoneNumberSchema.safeParse(phone);
    if (!parsedPhone.success) nextFields.phone = phoneCopy[locale].invalid;
    const passwordError = getPasswordValidationErrors(password)[0];
    if (passwordError) nextFields.password = mapAuthFieldError(passwordError, m);
    if (isReservedUsername(username)) nextFields.username = m.errorUsernameReserved;
    if (!termsAccepted) nextFields.termsAccepted = m.errorConsentRequired;
    if (!privacyAccepted) nextFields.privacyAccepted = m.errorConsentRequired;
    if (Object.keys(nextFields).length > 0) {
      setFieldErrors(nextFields);
      setLoading(false);
      return;
    }

    try {
      const normalizedEmail = email.trim();
      await register({
        email: normalizedEmail,
        phone: parsedPhone.success ? parsedPhone.data : phone,
        password,
        username: username.trim(),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        birthDate,
        hideLastName,
        termsAccepted: true,
        privacyAccepted: true,
        locale,
      });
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
        setGeneralError(Object.keys(fromApi).length === 0 ? mapAuthError(error.code, m) : null);
      } else {
        setGeneralError(m.errorGeneric);
      }
      setLoading(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={onSubmit} noValidate>
      {generalError ? (
        <p className="auth-form__error" role="alert">
          {generalError}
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

      <Input
        name="phone"
        label={phoneCopy[locale].label}
        hint={phoneCopy[locale].hint}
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

      <div className="auth-form__actions">
        <Button type="submit" loading={loading} disabled={loading}>
          {m.registerSubmit}
        </Button>
        <LinkButton href={authPath(locale, 'login')} variant="secondary">
          {m.goToLogin}
        </LinkButton>
      </div>

      <p className="auth-form__social-note">{m.socialComingSoon}</p>
    </form>
  );
}
