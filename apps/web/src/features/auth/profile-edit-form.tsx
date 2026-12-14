'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Avatar, Button, Checkbox, Input, LinkButton, Select, Textarea } from '@sosyospark/ui';
import { isReservedUsername, type SessionUser } from '@sosyospark/contracts';
import type { Locale, Messages } from '../locale';
import { AuthApiError, updateProfile } from './api';
import { mapAuthError, mapAuthFieldError } from './auth-errors';
import { authPath } from './routes';

export interface ProfileEditFormProps {
  locale: Locale;
  messages: Messages;
  user: SessionUser;
  cancelHref?: string | null;
}

export function ProfileEditForm({ locale, messages, user, cancelHref }: ProfileEditFormProps) {
  const router = useRouter();
  const m = messages.profile;
  const a = messages.auth;
  const profile = user.profile;
  const [pending, setPending] = useState(user.pendingProfileChange);
  const [info, waiting, otherSaved] = {
    tr: [
      'Ad, soyad ve kullanıcı adı değişiklikleri yönetici onayından sonra uygulanır.',
      'Yönetici onayı bekleniyor',
      'Diğer profil ayarların kaydedildi.',
    ],
    en: [
      'Name and username changes require admin approval.',
      'Awaiting admin approval',
      'Your other profile settings were saved.',
    ],
    de: [
      'Änderungen am Namen oder Benutzernamen erfordern eine Freigabe.',
      'Freigabe ausstehend',
      'Die übrigen Profileinstellungen wurden gespeichert.',
    ],
  }[locale];

  const [firstName, setFirstName] = useState(profile.firstName);
  const [lastName, setLastName] = useState(profile.lastName ?? '');
  const [username, setUsername] = useState(profile.username);
  const [hideLastName, setHideLastName] = useState(profile.hideLastName);
  const [bio, setBio] = useState(profile.bio ?? '');
  const [friendListVisibility, setFriendListVisibility] = useState(
    profile.friendListVisibility ?? 'public',
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setLoading(true);
    setFieldErrors({});
    setGeneralError(null);
    setSuccess(null);

    if (isReservedUsername(username)) {
      setFieldErrors({ username: a.errorUsernameReserved });
      setLoading(false);
      return;
    }

    try {
      const saved = await updateProfile({
        ...(!pending && firstName.trim() !== profile.firstName
          ? { firstName: firstName.trim() }
          : {}),
        ...(!pending && lastName.trim() && lastName.trim() !== profile.lastName
          ? { lastName: lastName.trim() }
          : {}),
        ...(!pending && username.trim() !== profile.username ? { username: username.trim() } : {}),
        hideLastName,
        friendListVisibility,
        bio: bio.trim() === '' ? null : bio.trim(),
      });
      setPending(saved.pendingProfileChange);
      setFirstName(saved.profile.firstName);
      setLastName(saved.profile.lastName ?? '');
      setUsername(saved.profile.username);
      setSuccess(saved.pendingProfileChange ? (otherSaved ?? null) : m.saveSuccess);
      router.refresh();
      setLoading(false);
    } catch (error) {
      if (error instanceof AuthApiError) {
        const fromApi: Record<string, string> = {};
        if (error.fieldErrors) {
          for (const [key, messagesForField] of Object.entries(error.fieldErrors)) {
            const first = messagesForField[0];
            if (first) fromApi[key] = mapAuthFieldError(first, a);
          }
        }
        setFieldErrors(fromApi);
        setGeneralError(Object.keys(fromApi).length === 0 ? mapAuthError(error.code, a) : null);
      } else {
        setGeneralError(a.errorGeneric);
      }
      setLoading(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={onSubmit} noValidate>
      <div className="auth-profile__identity auth-profile__identity--edit">
        <Avatar name={profile.displayName} size="lg" className="auth-profile__avatar" />
        <div className="auth-profile__meta">
          <h2 className="auth-profile__name">{profile.displayName}</h2>
          <p className="auth-profile__username">@{profile.username}</p>
        </div>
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

      {pending ? (
        <div role="status">
          <strong>{waiting}</strong>
          <p>
            {[pending.firstName, pending.lastName, pending.username ? '@' + pending.username : null]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
      ) : (
        <p>{info}</p>
      )}
      <div className="auth-form__row auth-form__row--2">
        <Input
          name="firstName"
          label={a.firstNameLabel}
          autoComplete="given-name"
          value={firstName}
          onChange={(event) => setFirstName(event.target.value)}
          error={fieldErrors.firstName}
          required
          disabled={loading || !!pending}
        />
        <Input
          name="lastName"
          label={a.lastNameLabel}
          autoComplete="family-name"
          value={lastName}
          onChange={(event) => setLastName(event.target.value)}
          error={fieldErrors.lastName}
          required
          disabled={loading || !!pending}
        />
      </div>

      <Input
        name="username"
        label={a.usernameLabel}
        autoComplete="username"
        value={username}
        onChange={(event) => setUsername(event.target.value)}
        error={fieldErrors.username}
        hint={a.usernameHint}
        required
        disabled={loading || !!pending}
      />

      <Textarea
        name="bio"
        label={m.bioLabel}
        value={bio}
        onChange={(event) => setBio(event.target.value)}
        error={fieldErrors.bio}
        hint={m.bioHint}
        rows={4}
        maxLength={500}
        disabled={loading}
      />

      <Checkbox
        name="hideLastName"
        label={m.hideLastNameLabel}
        checked={hideLastName}
        onCheckedChange={setHideLastName}
        disabled={loading}
      />

      <Select
        name="friendListVisibility"
        label={
          locale === 'tr'
            ? 'Arkadaş listesi görünürlüğü'
            : locale === 'en'
              ? 'Friend list visibility'
              : 'Sichtbarkeit der Freundesliste'
        }
        value={friendListVisibility}
        onValueChange={(value) =>
          setFriendListVisibility(value as 'public' | 'friends' | 'private')
        }
        disabled={loading}
        options={
          locale === 'tr'
            ? [
                { value: 'public', label: 'Herkes' },
                { value: 'friends', label: 'Arkadaşlarım' },
                { value: 'private', label: 'Yalnız ben' },
              ]
            : locale === 'en'
              ? [
                  { value: 'public', label: 'Everyone' },
                  { value: 'friends', label: 'Friends' },
                  { value: 'private', label: 'Only me' },
                ]
              : [
                  { value: 'public', label: 'Alle' },
                  { value: 'friends', label: 'Freunde' },
                  { value: 'private', label: 'Nur ich' },
                ]
        }
      />

      <div className="auth-form__actions">
        <Button type="submit" loading={loading} disabled={loading}>
          {m.saveSubmit}
        </Button>
        {cancelHref === null ? null : (
          <LinkButton href={cancelHref ?? authPath(locale, 'profile')} variant="secondary">
            {m.backToProfile}
          </LinkButton>
        )}
      </div>
    </form>
  );
}
