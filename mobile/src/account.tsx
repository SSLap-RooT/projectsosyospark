import { useApp } from './app-context';
import { KeyboardScrollView as ScrollView } from './keyboard-focus';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import {
  changePasswordRequestSchema,
  passwordChangeCodeResponseSchema,
  sessionUserSchema,
  updateProfileRequestSchema,
  pendingLocationChangeRequestResponseSchema,
  provincesResponseSchema,
  districtsResponseSchema,
  type SessionUser,
  type Province,
  type District,
  type PendingLocationChangeRequestResponse,
} from '@sosyospark/contracts';
import { api } from './runtime';
import { ApiError, errorMessage } from './api-client';
import { CheckboxField, FormField, SelectField } from './forms';
import { Button, Card, Txt, styles, useAction, useThemeControl } from './ui';
import { useLocale } from './locale';
import { webCopy } from './web-copy';
import { chooseMedia, uploadMedia } from './media';
import { RemoteImage, Avatar } from './remote-media';

export function ProfileSettings({
  user,
  onSaved,
}: {
  user: SessionUser;
  onSaved: (user: SessionUser) => void;
}) {
  const pending = user.pendingProfileChange;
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
  }[useLocale().locale];
  const [firstName, setFirst] = useState(user.profile.firstName),
    [lastName, setLast] = useState(user.profile.lastName ?? ''),
    [username, setUsername] = useState(user.profile.username),
    [bio, setBio] = useState(user.profile.bio ?? ''),
    [hideLastName, setHideLast] = useState(user.profile.hideLastName),
    [saved, setSaved] = useState(false),
    [friendListVisibility, setFriendListVisibility] = useState(
      user.profile.friendListVisibility ?? 'public',
    );
  const { busy, run } = useAction();
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
      <Card>
        <Txt large translateText>
          Profili düzenle
        </Txt>
        {user.profile.coverUrl ? (
          <RemoteImage uri={user.profile.coverUrl} style={styles.image} />
        ) : null}
        <Avatar uri={user.profile.avatarUrl} name={user.profile.displayName} size={92} />
        <Button
          secondary
          disabled={busy}
          title="Profil fotoğrafını değiştir"
          onPress={() =>
            void run(async () => {
              const asset = await chooseMedia(false);
              if (!asset) return;
              const result = await uploadMedia('/api/v1/profile/avatar', asset, (value) => {
                const body = value as { user: unknown };
                return sessionUserSchema.parse(body.user);
              });
              onSaved(result);
            })
          }
        />
        <Button
          secondary
          disabled={busy}
          title="Kapak fotoğrafını değiştir"
          onPress={() =>
            void run(async () => {
              const asset = await chooseMedia(false);
              if (!asset) return;
              const result = await uploadMedia('/api/v1/profile/cover', asset, (value) => {
                const body = value as { user: unknown };
                return sessionUserSchema.parse(body.user);
              });
              onSaved(result);
            })
          }
        />
        {saved ? <Txt translateText>{pending ? otherSaved : 'Profilin güncellendi.'}</Txt> : null}
        {pending ? (
          <>
            <Txt>{waiting}</Txt>
            <Txt muted>
              {[
                pending.firstName,
                pending.lastName,
                pending.username ? '@' + pending.username : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Txt>
          </>
        ) : (
          <Txt muted>{info}</Txt>
        )}
        <FormField
          label={webCopy.tr.auth.firstNameLabel}
          value={firstName}
          onChangeText={setFirst}
          autoComplete="given-name"
          editable={!busy && !pending}
        />
        <FormField
          label={webCopy.tr.auth.lastNameLabel}
          value={lastName}
          onChangeText={setLast}
          autoComplete="family-name"
          editable={!busy && !pending}
        />
        <FormField
          label={webCopy.tr.auth.usernameLabel}
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          editable={!busy && !pending}
          hint={webCopy.tr.auth.usernameHint}
        />
        <FormField
          label="Hakkımda"
          value={bio}
          onChangeText={setBio}
          multiline
          maxLength={500}
          editable={!busy}
        />
        <CheckboxField value={hideLastName} onChange={setHideLast}>
          {webCopy.tr.auth.hideLastNameLabel}
        </CheckboxField>
        <SelectField
          label="Arkadaş listesi görünürlüğü"
          value={friendListVisibility}
          onChange={(value) => setFriendListVisibility(value as 'public' | 'friends' | 'private')}
          disabled={busy}
          options={[
            { id: 'public', name: 'Herkes' },
            { id: 'friends', name: 'Arkadaşlarım' },
            { id: 'private', name: 'Yalnız ben' },
          ]}
        />
        <Button
          disabled={busy}
          title={busy ? 'Kaydediliyor…' : 'Değişiklikleri kaydet'}
          onPress={() =>
            void run(async () => {
              setSaved(false);
              const parsed = updateProfileRequestSchema.safeParse({
                ...(!pending && firstName.trim() !== user.profile.firstName ? { firstName } : {}),
                ...(!pending && lastName.trim() && lastName.trim() !== user.profile.lastName
                  ? { lastName: lastName.trim() }
                  : {}),
                ...(!pending && username.trim() !== user.profile.username ? { username } : {}),
                bio: bio.trim() || null,
                hideLastName,
                friendListVisibility,
              });
              if (!parsed.success) throw new ApiError('VALIDATION_FAILED', 400);
              const result = await api<{ user: unknown }>('/api/v1/profile/me', {
                method: 'PATCH',
                body: parsed.data,
              });
              const savedUser = sessionUserSchema.parse(result.user);
              setFirst(savedUser.profile.firstName);
              setLast(savedUser.profile.lastName ?? '');
              setUsername(savedUser.profile.username);
              onSaved(savedUser);
              setSaved(true);
            })
          }
        />
      </Card>
    </ScrollView>
  );
}

export function SecuritySettings() {
  const [currentPassword, setCurrent] = useState(''),
    [newPassword, setNew] = useState(''),
    [confirmation, setConfirmation] = useState(''),
    [code, setCode] = useState(''),
    [maskedEmail, setEmail] = useState<string | null>(null),
    [saved, setSaved] = useState(false);
  const { busy, run } = useAction();
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
      <Card>
        <Txt large translateText>
          Güvenlik
        </Txt>
        <Txt large translateText>
          Şifreni değiştir
        </Txt>
        <Txt muted translateText>
          Şifreni değiştirmek için e-posta adresine gönderilen doğrulama kodunu kullan.
        </Txt>
        {saved ? <Txt translateText>Şifren güncellendi.</Txt> : null}
        {maskedEmail ? <Txt>{maskedEmail} adresine doğrulama kodu gönderildi.</Txt> : null}
        <Button
          secondary
          disabled={busy}
          title="Doğrulama kodu gönder"
          onPress={() =>
            void run(async () => {
              const result = await api(
                '/api/v1/auth/password/change-code',
                { method: 'POST', body: {} },
                passwordChangeCodeResponseSchema.parse,
              );
              setEmail(result.maskedEmail);
            })
          }
        />
        <FormField
          label="Doğrulama kodu"
          value={code}
          onChangeText={setCode}
          keyboardType="number-pad"
          maxLength={6}
          autoComplete="one-time-code"
          editable={!busy}
        />
        <FormField
          label="Mevcut şifre"
          value={currentPassword}
          onChangeText={setCurrent}
          password
          autoComplete="current-password"
          editable={!busy}
        />
        <FormField
          label="Yeni şifre"
          value={newPassword}
          onChangeText={setNew}
          password
          autoComplete="new-password"
          hint={webCopy.tr.auth.passwordHint}
          editable={!busy}
        />
        <FormField
          label="Yeni şifreyi tekrar yaz"
          value={confirmation}
          onChangeText={setConfirmation}
          password
          autoComplete="new-password"
          editable={!busy}
        />
        <Button
          disabled={busy}
          title="Şifremi değiştir"
          onPress={() =>
            void run(async () => {
              const parsed = changePasswordRequestSchema.safeParse({
                code,
                currentPassword,
                newPassword,
                newPasswordConfirmation: confirmation,
              });
              if (!parsed.success) throw new ApiError('VALIDATION_FAILED', 400);
              await api('/api/v1/auth/change-password', { method: 'POST', body: parsed.data });
              setCurrent('');
              setNew('');
              setConfirmation('');
              setCode('');
              setEmail(null);
              setSaved(true);
            })
          }
        />
      </Card>
    </ScrollView>
  );
}

export function AppearanceSettings({
  user,
  onSaved,
}: {
  user: SessionUser;
  onSaved: (user: SessionUser) => void;
}) {
  const theme = useThemeControl(),
    { busy, run } = useAction();
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Card>
        <Txt large translateText>
          Görünüm
        </Txt>
        <Txt muted translateText>
          Uygulamanın temasını seç.
        </Txt>
        {(['light', 'dark'] as const).map((mode) => (
          <Button
            key={mode}
            secondary={theme.dark !== (mode === 'dark')}
            disabled={busy}
            title={mode === 'light' ? 'Açık tema' : 'Koyu tema'}
            onPress={() =>
              void run(async () => {
                const result = await api<{ user: unknown }>('/api/v1/profile/me', {
                  method: 'PATCH',
                  body: { themePreference: mode },
                });
                onSaved(sessionUserSchema.parse(result.user));
                theme.setMode(mode);
              })
            }
          />
        ))}
        <Txt muted>@{user.profile.username}</Txt>
      </Card>
    </ScrollView>
  );
}

export function LocationSettings({ user }: { user: SessionUser }) {
  const { navigate } = useApp();
  const [provinces, setProvinces] = useState<Province[]>([]),
    [districts, setDistricts] = useState<District[]>([]),
    [provinceId, setProvince] = useState(user.location?.provinceId ?? ''),
    [districtId, setDistrict] = useState(user.location?.districtId ?? ''),
    [pending, setPending] = useState<PendingLocationChangeRequestResponse['request']>(null),
    [error, setError] = useState<string | null>(null),
    [retry, setRetry] = useState(0);
  const { busy, run } = useAction();
  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    void Promise.all([
      api(
        '/api/v1/locations/provinces',
        { signal: controller.signal },
        provincesResponseSchema.parse,
      ),
      api(
        '/api/v1/profile/location/change-request',
        { signal: controller.signal },
        pendingLocationChangeRequestResponseSchema.parse,
      ),
    ])
      .then(([places, request]) => {
        if (!controller.signal.aborted) {
          setProvinces(places.provinces);
          setPending(request.request);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(errorMessage(e));
      });
    return () => controller.abort();
  }, [retry]);
  useEffect(() => {
    if (!provinceId) return;
    const controller = new AbortController();
    void api(
      `/api/v1/locations/provinces/${encodeURIComponent(provinceId)}/districts`,
      { signal: controller.signal },
      districtsResponseSchema.parse,
    )
      .then((result) => {
        if (!controller.signal.aborted) setDistricts(result.districts);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(errorMessage(e));
      });
    return () => controller.abort();
  }, [provinceId, retry]);
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Card>
        <Txt large translateText>
          Konum ayarları
        </Txt>
        <Button
          secondary
          title="Canlı Harita ve konum paylaşımı"
          onPress={() => navigate({ name: 'mapSettings' })}
        />
        <Txt muted>
          {user.location
            ? `${user.location.provinceName} / ${user.location.districtName}`
            : 'Konum seçilmedi'}
        </Txt>
        <Txt translateText>
          Konum değişiklikleri onay için gönderilir. Mevcut konumun, talep onaylanana kadar
          değişmez.
        </Txt>
        {user.location && !user.location.canChangeLocation ? (
          <Txt muted>
            Sonraki değişiklik tarihi:{' '}
            {new Date(user.location.nextLocationChangeAt).toLocaleDateString('tr-TR')}
          </Txt>
        ) : null}
        {pending?.status === 'pending' ? (
          <>
            <Txt translateText>Bekleyen konum değişikliği talebin var.</Txt>
            <Button
              secondary
              disabled={busy}
              title="Talebi iptal et"
              onPress={() =>
                void run(async () => {
                  await api('/api/v1/profile/location/change-request/cancel', {
                    method: 'POST',
                    body: {},
                  });
                  setRetry((v) => v + 1);
                })
              }
            />
          </>
        ) : null}
        {error ? (
          <>
            <Txt>{error}</Txt>
            <Button secondary title="Yeniden dene" onPress={() => setRetry((v) => v + 1)} />
          </>
        ) : null}
        <View style={styles.row}>
          <SelectField
            label="İl"
            value={provinceId}
            options={provinces}
            onChange={(id) => {
              setProvince(id);
              setDistrict('');
              setDistricts([]);
            }}
            disabled={busy}
          />
          <SelectField
            label="İlçe"
            value={districtId}
            options={districts}
            onChange={setDistrict}
            disabled={busy || !provinceId}
          />
        </View>
        <Button
          disabled={
            busy ||
            !districtId ||
            pending?.status === 'pending' ||
            user.location?.canChangeLocation === false ||
            (provinceId === user.location?.provinceId && districtId === user.location?.districtId)
          }
          title="Konum değişikliği talebi gönder"
          onPress={() =>
            void run(async () => {
              await api('/api/v1/profile/location', {
                method: 'PATCH',
                body: { provinceId, districtId },
              });
              setRetry((v) => v + 1);
            })
          }
        />
      </Card>
    </ScrollView>
  );
}
