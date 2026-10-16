'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Avatar, Button, Checkbox, Input, LinkButton, Textarea } from '@sosyospark/ui';
import { isReservedUsername, type MemberInterest, type SessionUser } from '@sosyospark/contracts';
import type { Locale, Messages } from '../locale';
import { AuthApiError, updateProfile } from './api';
import { mapAuthError, mapAuthFieldError } from './auth-errors';
import { authPath } from './routes';
import { fetchMemberInterests, updateMemberInterests } from '../survey/survey-api';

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

  const [firstName, setFirstName] = useState(profile.firstName);
  const [lastName, setLastName] = useState(profile.lastName ?? '');
  const [username, setUsername] = useState(profile.username);
  const [hideLastName, setHideLastName] = useState(profile.hideLastName);
  const [bio, setBio] = useState(profile.bio ?? '');
  const [interests, setInterests] = useState<MemberInterest[] | null>(
    user.accountKind === 'member' ? null : [],
  );
  const [selectedInterests, setSelectedInterests] = useState<Set<string>>(new Set());
  const [interestsLoading, setInterestsLoading] = useState(user.accountKind === 'member');
  const [interestsError, setInterestsError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loadInterests = useCallback(async () => {
    if (user.accountKind !== 'member') return;
    setInterestsLoading(true);
    setInterestsError(null);
    try {
      const catalog = await fetchMemberInterests();
      setInterests(catalog);
      setSelectedInterests(
        new Set(
          catalog
            .filter((interest) => interest.selected && !interest.mandatory)
            .map((interest) => interest.publicId),
        ),
      );
    } catch {
      setInterestsError(m.interestsLoadError);
    } finally {
      setInterestsLoading(false);
    }
  }, [m.interestsLoadError, user.accountKind]);

  useEffect(() => {
    void loadInterests();
  }, [loadInterests]);

  const interestGroups = useMemo(() => {
    const groups = new Map<string, { name: string; interests: MemberInterest[] }>();
    for (const interest of interests ?? []) {
      const group = groups.get(interest.categoryPublicId) ?? {
        name: interest.categoryName,
        interests: [],
      };
      group.interests.push(interest);
      groups.set(interest.categoryPublicId, group);
    }
    return [...groups.entries()];
  }, [interests]);

  function toggleInterest(publicId: string) {
    setSelectedInterests((current) => {
      const next = new Set(current);
      if (next.has(publicId)) next.delete(publicId);
      else if (next.size < 12) next.add(publicId);
      return next;
    });
    setFieldErrors((current) => ({ ...current, interests: '' }));
  }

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
      if (user.accountKind === 'member') {
        if (!interests) throw new Error('Interests are unavailable');
        await updateMemberInterests([...selectedInterests]);
      }
      await updateProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        username: username.trim(),
        hideLastName,
        bio: bio.trim() === '' ? null : bio.trim(),
      });
      setSuccess(m.saveSuccess);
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

      <div className="auth-form__row auth-form__row--2">
        <Input
          name="firstName"
          label={a.firstNameLabel}
          autoComplete="given-name"
          value={firstName}
          onChange={(event) => setFirstName(event.target.value)}
          error={fieldErrors.firstName}
          required
          disabled={loading}
        />
        <Input
          name="lastName"
          label={a.lastNameLabel}
          autoComplete="family-name"
          value={lastName}
          onChange={(event) => setLastName(event.target.value)}
          error={fieldErrors.lastName}
          required
          disabled={loading}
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
        disabled={loading}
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

      {user.accountKind === 'member' ? (
        <fieldset className="profile-interest-picker" disabled={loading || interestsLoading}>
          <legend>{m.interestsLabel}</legend>
          <p className="profile-interest-picker__hint">{m.interestsHint}</p>
          {interestsLoading ? (
            <p className="profile-interest-picker__status">{m.interestsLoading}</p>
          ) : null}
          {interestsError ? (
            <div className="profile-interest-picker__error" role="alert">
              <span>{interestsError}</span>
              <Button type="button" variant="secondary" onClick={() => void loadInterests()}>
                {messages.shell.retry}
              </Button>
            </div>
          ) : null}
          {!interestsLoading && !interestsError
            ? interestGroups.map(([categoryId, group]) => (
                <div className="profile-interest-picker__group" key={categoryId}>
                  <strong>{group.name}</strong>
                  <div className="profile-interest-picker__options">
                    {group.interests.map((interest) => (
                      <label className="profile-interest-picker__option" key={interest.publicId}>
                        <input
                          type="checkbox"
                          checked={interest.mandatory || selectedInterests.has(interest.publicId)}
                          disabled={
                            interest.mandatory ||
                            (!selectedInterests.has(interest.publicId) &&
                              selectedInterests.size >= 12)
                          }
                          onChange={() => toggleInterest(interest.publicId)}
                        />
                        <span>
                          {interest.name}
                          {interest.mandatory
                            ? ` · ${locale === 'tr' ? 'Zorunlu' : locale === 'de' ? 'Pflicht' : 'Required'}`
                            : ''}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              ))
            : null}
          {fieldErrors.interests ? (
            <p className="auth-form__field-error" role="alert">
              {fieldErrors.interests}
            </p>
          ) : null}
        </fieldset>
      ) : null}

      <Checkbox
        name="hideLastName"
        label={m.hideLastNameLabel}
        checked={hideLastName}
        onCheckedChange={setHideLastName}
        disabled={loading}
      />

      <div className="auth-form__actions">
        <Button
          type="submit"
          loading={loading}
          disabled={loading || (user.accountKind === 'member' && (interestsLoading || !interests))}
        >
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
