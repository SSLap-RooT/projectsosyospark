import { BusinessCoordinates, type ConfirmedPoint } from './business-coordinates';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Keyboard,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import {
  loginRequestSchema,
  registerRequestSchema,
  registerBusinessRequestSchema,
  businessHandleIssue,
  registerInstitutionRequestSchema,
  registrationPendingResponseSchema,
  sessionUserSchema,
  resetPasswordRequestSchema,
  provincesResponseSchema,
  districtsResponseSchema,
  type SessionUser,
  type Province,
  type District,
} from '@sosyospark/contracts';
import { api, API_ORIGIN, saveSession } from './runtime';
import { ApiError, errorMessage } from './api-client';
import { captchaTokenFromCallback } from './auth-links';
import { BirthDateField, CheckboxField, FormField, SelectField, f } from './forms';
import { AuthDiscovery } from './discovery';
import {
  IconCalendar,
  IconCompass,
  IconGroups,
  IconUser,
  IconBuilding,
  IconShield,
  IconLock,
  IconMoon,
  IconSun,
  IconTicket,
} from './icons';
import { useTheme, useThemeControl } from './ui';
import { webCopy } from './web-copy';
import { useFeatureCopy, useLocale } from './locale';
import { BusinessHandleField } from './business-handle';

type Mode = 'login' | 'register' | 'accountType' | 'forgot' | 'verify' | 'reset';
type Kind = 'member' | 'business' | 'institution';

export function AuthEntry({
  onLogin,
  returnPath = '',
}: {
  returnPath?: string;
  onLogin: (user: SessionUser, invitation?: string) => void;
}) {
  const [selectedPath, setInvite] = useState('');
  const invite = selectedPath || returnPath;
  const { locale } = useLocale();
  const [mapLocation, setMapLocation] = useState<ConfirmedPoint | null>(null);
  const handleCopy = useFeatureCopy('businessHandle');
  const t = webCopy[locale].entry,
    m = webCopy[locale].auth;
  const mappedErrors: Record<string, string> = {
    EMAIL_TAKEN: m.errorEmailTaken,
    EMAIL_INVALID: m.errorEmailInvalid,
    USERNAME_TAKEN: m.errorUsernameTaken,
    USERNAME_RESERVED: m.errorUsernameReserved,
    UNDERAGE: m.errorUnderage,
    CONSENT_REQUIRED: m.errorConsentRequired,
    BIRTH_DATE_INVALID: m.errorBirthDateInvalid,
    PASSWORD_TOO_SHORT: m.errorPasswordTooShort,
    PASSWORD_TOO_LONG: m.errorPasswordTooLong,
    PASSWORD_LETTER_REQUIRED: m.errorPasswordLetterRequired,
    PASSWORD_NUMBER_REQUIRED: m.errorPasswordNumberRequired,
    PASSWORD_NEEDS_LETTER: m.passwordHint,
    PASSWORD_NEEDS_DIGIT: m.passwordHint,
    INVALID_CREDENTIALS: m.errorInvalidCredentials,
    ACCOUNT_UNAVAILABLE: m.errorAccountUnavailable,
    CAPTCHA_REQUIRED: m.errorCaptchaRequired,
    CAPTCHA_FAILED: m.errorCaptchaFailed,
    CAPTCHA_UNAVAILABLE: m.errorCaptchaUnavailable,
    VALIDATION_FAILED: m.errorValidation,
    CAPTCHA_CANCELLED: 'Doğrulama iptal edildi. Yeniden deneyebilirsin.',
    PASSWORD_CONFIRMATION_MISMATCH: 'Şifreler eşleşmiyor.',
  };

  const submitting = useRef(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const focusedInput = useRef<
    | Parameters<
        React.ComponentRef<typeof ScrollView>['scrollResponderScrollNativeHandleToKeyboard']
      >[0]
    | null
  >(null);
  const revealFocusedInput = useCallback(() => {
    requestAnimationFrame(() => {
      if (focusedInput.current !== null) {
        scroll.current?.scrollResponderScrollNativeHandleToKeyboard(focusedInput.current, 24, true);
      }
    });
  }, []);
  useEffect(() => {
    const listener = Keyboard.addListener('keyboardDidShow', revealFocusedInput);
    return () => listener.remove();
  }, [revealFocusedInput]);
  const c = useTheme(),
    theme = useThemeControl(),
    { width } = useWindowDimensions();
  const blue = theme.dark ? '#75B6FF' : '#0860C8';
  const [mode, setMode] = useState<Mode>('login'),
    [kind, setKind] = useState<Kind>('member'),
    [step, setStep] = useState(1);
  const [values, setValues] = useState({
    email: '',
    phone: '',
    password: '',
    passwordConfirmation: '',
    username: '',
    firstName: '',
    lastName: '',
    birthDate: '',
    legalName: '',
    businessHandle: '',
    addressText: '',
    token: '',
  });
  const [hideLastName, setHideLastName] = useState(false),
    [terms, setTerms] = useState(false),
    [privacy, setPrivacy] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null),
    [fields, setFields] = useState<Record<string, string>>({}),
    [notice, setNotice] = useState<string | null>(null),
    [unverified, setUnverified] = useState(false);
  const [provinces, setProvinces] = useState<Province[]>([]),
    [districts, setDistricts] = useState<District[]>([]),
    [provinceId, setProvince] = useState(''),
    [districtId, setDistrict] = useState('');
  const [locationError, setLocationError] = useState(false);
  const changeMode = (next: Mode) => {
    if (busy) return;
    setMode(next === 'register' ? 'accountType' : next);
    setStep(1);
    setError(null);
    setFields({});
    setNotice(null);
    setUnverified(false);
    setValues((v) => ({ ...v, password: '', passwordConfirmation: '' }));
  };
  useEffect(() => {
    if (kind === 'member') return;
    const controller = new AbortController();
    setLocationError(false);
    void api(
      '/api/v1/locations/provinces',
      { signal: controller.signal },
      provincesResponseSchema.parse,
    )
      .then((result) => {
        if (!controller.signal.aborted) setProvinces(result.provinces);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLocationError(true);
      });
    return () => controller.abort();
  }, [kind]);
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
      .catch(() => {
        if (!controller.signal.aborted) setLocationError(true);
      });
    return () => controller.abort();
  }, [provinceId]);
  useEffect(() => {
    const handle = (url: string) => {
      try {
        const value = new URL(url);
        if (value.protocol !== 'sosyospark:') return;
        const token = value.searchParams.get('token');
        if (!token || token.length > 512 || token.length < 32) return;
        if (value.hostname === 'reset-password') {
          setValues((v) => ({ ...v, token }));
          setMode('reset');
        } else if (value.hostname === 'verify-email') {
          setBusy(true);
          void api('/api/v1/auth/email/verify', { method: 'POST', body: { token } })
            .then(() => {
              setMode('login');
              setNotice('E-posta adresin doğrulandı. Giriş yapabilirsin.');
            })
            .catch((e) => setError(errorMessage(e)))
            .finally(() => setBusy(false));
        }
      } catch {}
    };
    const listener = Linking.addEventListener('url', ({ url }) => handle(url));
    void Linking.getInitialURL().then((url) => {
      if (url) handle(url);
    });
    return () => listener.remove();
  }, []);
  const setValue = (key: keyof typeof values, value: string) =>
    setValues((old) => ({ ...old, [key]: value }));
  const input = (
    key: keyof typeof values,
    label: string,
    extra: Partial<React.ComponentProps<typeof FormField>> = {},
  ) => (
    <FormField
      key={key}
      label={label}
      value={values[key]}
      onChangeText={(v) => setValue(key, v)}
      editable={!busy}
      error={fields[key]}
      autoCapitalize="none"
      {...extra}
      onFocus={(event) => {
        focusedInput.current = event.nativeEvent.target;
        revealFocusedInput();
        extra.onFocus?.(event);
      }}
      onBlur={(event) => {
        if (focusedInput.current === event.nativeEvent.target) focusedInput.current = null;
        extra.onBlur?.(event);
      }}
    />
  );
  const localValidation = (parsed: {
    success: boolean;
    error?: { issues: { path: PropertyKey[]; message: string }[] };
  }) => {
    if (parsed.success) return true;
    const next: Record<string, string> = {};
    for (const issue of parsed.error?.issues ?? []) {
      const key = String(issue.path[0]);
      next[key] ??=
        mappedErrors[issue.message] ??
        (key === 'phone'
          ? 'Geçerli bir telefon numarası gir.'
          : key === 'email'
            ? m.errorEmailInvalid
            : key === 'username'
              ? m.usernameHint
              : key === 'termsAccepted' || key === 'privacyAccepted'
                ? m.errorConsentRequired
                : m.errorValidation);
    }
    setFields(next);
    setError(m.errorValidation);
    return false;
  };
  const captcha = async () => {
    const capability = await api<{ captchaRequired: boolean; registrationAvailable: boolean }>(
      '/api/v1/mobile/capabilities',
    );
    if (!capability.captchaRequired) return undefined;
    if (!capability.registrationAvailable) throw new ApiError('CAPTCHA_UNAVAILABLE', 503);
    const state = Crypto.randomUUID();
    const result = await WebBrowser.openAuthSessionAsync(
      `${API_ORIGIN}/api/v1/mobile/captcha?state=${encodeURIComponent(state)}`,
      'sosyospark://captcha',
    );
    if (result.type !== 'success') throw new ApiError('CAPTCHA_CANCELLED', 400);
    const token = captchaTokenFromCallback(result.url, state);
    if (!token) throw new ApiError('CAPTCHA_FAILED', 400);
    return token;
  };
  const submit = async () => {
    if (submitting.current || busy) return;
    submitting.current = true;
    setError(null);
    setNotice(null);
    setFields({});
    setUnverified(false);
    if (mode === 'register' && kind === 'member' && step === 1) {
      const schema =
        kind === 'member'
          ? registerRequestSchema.pick({ email: true, phone: true, password: true, username: true })
          : registerBusinessRequestSchema.pick({ email: true, phone: true, password: true });
      if (localValidation(schema.safeParse(values))) setStep(2);
      submitting.current = false;
      return;
    }
    setBusy(true);
    try {
      if (mode === 'login') {
        const parsed = loginRequestSchema.safeParse({
          email: values.email.trim(),
          password: values.password,
        });
        if (!localValidation(parsed) || !parsed.success) return;
        const result = await api<{ token: string; cookieName: string; user: unknown }>(
          '/api/v1/mobile/login',
          { method: 'POST', body: parsed.data },
        );
        const user = sessionUserSchema.parse(result.user);
        if (
          typeof result.token !== 'string' ||
          !result.token ||
          !/^(?:__Host-)?sosyospark_session$/.test(result.cookieName)
        )
          throw new Error('Invalid mobile session response');
        await saveSession({ token: result.token, cookieName: result.cookieName });
        setValues((v) => ({ ...v, password: '' }));
        onLogin(user, invite);
      } else if (mode === 'register') {
        const issue = kind === 'business' ? businessHandleIssue(values.businessHandle) : null;
        if (issue) {
          setFields({ businessHandle: handleCopy[issue] });
          return;
        }
        if (kind === 'business' && !mapLocation) {
          setError('Google Haritalar koordinatlarını girip müşteri girişini doğrula.');
          return;
        }
        const common = {
          ...(kind === 'member' && invite ? { invitation: invite } : {}),
          email: values.email.trim(),
          phone: values.phone,
          password: values.password,
          termsAccepted: terms,
          privacyAccepted: privacy,
          locale,
        };
        const schema =
          kind === 'member'
            ? registerRequestSchema
            : kind === 'business'
              ? registerBusinessRequestSchema
              : registerInstitutionRequestSchema;
        const body =
          kind === 'member'
            ? {
                ...common,
                username: values.username,
                firstName: values.firstName,
                lastName: values.lastName,
                birthDate: values.birthDate,
                hideLastName,
              }
            : {
                ...common,
                legalName: values.legalName,
                ...(kind === 'business'
                  ? { businessHandle: values.businessHandle, mapLocation }
                  : {}),
                addressText: values.addressText,
                provinceId,
                districtId,
              };
        const parsed = schema.safeParse(body);
        if (!localValidation(parsed) || !parsed.success) return;
        const token = await captcha();
        await api(
          `/api/v1/auth/register${kind === 'member' ? '' : `/${kind}`}`,
          { method: 'POST', body: { ...parsed.data, ...(token ? { captchaToken: token } : {}) } },
          registrationPendingResponseSchema.parse,
        );
        setValues((v) => ({ ...v, password: '' }));
        setMode('verify');
        setNotice('Doğrulama bağlantısını e-posta adresine gönderdik.');
      } else if (mode === 'forgot') {
        await api('/api/v1/auth/password/forgot', {
          method: 'POST',
          body: { email: values.email.trim(), locale },
        });
        setNotice('Eşleşen bir hesap varsa şifre yenileme bağlantısı gönderildi.');
      } else if (mode === 'verify') {
        await api('/api/v1/auth/email/verification/resend', {
          method: 'POST',
          body: { email: values.email.trim(), locale },
        });
        setNotice('Eşleşen bir hesap varsa doğrulama bağlantısı gönderildi.');
      } else if (mode === 'reset') {
        const parsed = resetPasswordRequestSchema.safeParse({
          token: values.token,
          password: values.password,
          passwordConfirmation: values.passwordConfirmation,
        });
        if (!localValidation(parsed) || !parsed.success) return;
        await api('/api/v1/auth/password/reset', { method: 'POST', body: parsed.data });
        setMode('login');
        setValues((v) => ({ ...v, password: '', passwordConfirmation: '', token: '' }));
        setNotice('Şifren yenilendi. Yeni şifrenle giriş yapabilirsin.');
      }
    } catch (e) {
      if (e instanceof ApiError) {
        if (kind === 'business' && mode === 'register' && e.code === 'USERNAME_TAKEN') {
          setFields({ businessHandle: handleCopy.unavailable });
          return;
        }
        setUnverified(e.code === 'EMAIL_NOT_VERIFIED');
        setError(mappedErrors[e.code] ?? errorMessage(e));
      } else setError(m.errorGeneric);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  const title =
    mode === 'login'
      ? t.loginTitle
      : mode === 'register'
        ? kind === 'member'
          ? t.registerTitle
          : kind === 'business'
            ? 'İşletme hesabı'
            : 'Kurum hesabı'
        : mode === 'accountType'
          ? "SosyoSpark'a nasıl katılmak istiyorsun?"
          : mode === 'forgot'
            ? 'Şifremi unuttum'
            : mode === 'verify'
              ? 'E-postanı doğrula'
              : 'Yeni şifre belirle';
  const lead =
    mode === 'login'
      ? t.loginLead
      : mode === 'register'
        ? kind === 'member'
          ? t.registerLead
          : `${kind === 'business' ? 'İşletme' : 'Kurum'} bilgilerinizi girip e-posta adresinizi doğrulayın. Ardından panelde logo ve belgelerinizi yükleyerek başvurunuzu tamamlayın.`
        : mode === 'accountType'
          ? 'Hesap türünü seçerek başla.'
          : mode === 'forgot'
            ? 'Şifreni yenilemek için e-posta adresini gir.'
            : mode === 'verify'
              ? 'E-postana gelen bağlantıyla hesabını doğrula.'
              : 'Hesabın için yeni bir şifre belirle.';
  return (
    <ScrollView
      ref={scroll}
      style={{ flex: 1 }}
      onLayout={revealFocusedInput}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ flexGrow: 1, backgroundColor: c.card }}
    >
      <View
        style={[
          a.story,
          {
            backgroundColor: theme.dark ? '#101F32' : '#EEF6FF',
            paddingHorizontal: width >= 600 ? Math.max(28, (width - 540) / 2) : 20,
          },
        ]}
      >
        <View style={[f.row, { justifyContent: 'space-between' }]}>
          <View style={[f.row, { gap: 9 }]}>
            <Image
              source={require('../assets/sosyospark-logo.webp')}
              style={{ width: 38, height: 38 }}
              accessibilityLabel={webCopy[locale].a11y.brandMark}
            />
            <Text style={[a.brand, { color: blue }]}>SosyoSpark</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={theme.dark ? 'Açık temaya geç' : 'Koyu temaya geç'}
            onPress={() => theme.setMode(theme.dark ? 'light' : 'dark')}
            style={f.iconButton}
          >
            {theme.dark ? (
              <IconSun color={c.text} size={20} />
            ) : (
              <IconMoon color={c.text} size={20} />
            )}
          </Pressable>
        </View>
        <Text
          style={[
            a.headline,
            {
              color: c.text,
              fontSize: Math.max(28, Math.min(38, width * 0.075)),
              lineHeight: Math.max(28, Math.min(38, width * 0.075)) * 1.12,
            },
          ]}
        >
          {t.headline} <Text style={{ color: blue }}>{t.headlineAccent}</Text>
        </Text>
        <Text style={[a.intro, { color: c.muted }]}>{t.intro}</Text>
        <AuthDiscovery onInvite={(slug) => setInvite('/etkinlikler/' + slug)} />
        <View style={a.features}>
          {[
            { Icon: IconCalendar, label: t.events },
            { Icon: IconCompass, label: t.instant },
            { Icon: IconGroups, label: t.groups },
            { Icon: IconTicket, label: t.offers },
          ].map(({ Icon, label }) => (
            <View key={label} style={a.feature}>
              <Icon size={20} color={blue} />
              <Text style={[a.featureLabel, { color: c.text }]}>{label}</Text>
            </View>
          ))}
        </View>
      </View>
      <View
        style={[a.main, { paddingHorizontal: width >= 600 ? Math.max(28, (width - 540) / 2) : 22 }]}
      >
        <View style={{ minHeight: 58, flexDirection: 'row', alignItems: 'center' }}>
          {mode === 'login' || (mode === 'register' && kind === 'member') ? (
            <View
              style={[a.tabs, { minHeight: 0, borderBottomWidth: 1, borderBottomColor: c.border }]}
            >
              {(['login', 'register'] as const).map((tab) => (
                <Pressable
                  key={tab}
                  disabled={busy}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: mode === tab, disabled: busy }}
                  onPress={() => changeMode(tab)}
                  style={[a.tab, { borderBottomColor: mode === tab ? blue : 'transparent' }]}
                >
                  <Text style={[a.tabLabel, { color: mode === tab ? blue : c.muted }]}>
                    {t[tab]}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
        <View style={a.heading}>
          <Text style={[a.title, { color: c.text }]}>{title}</Text>
          <Text style={[a.intro, { color: c.muted }]}>{lead}</Text>
        </View>
        <View style={{ gap: 16 }}>
          {error ? (
            <Text
              accessibilityRole="alert"
              style={[a.notice, { color: theme.dark ? '#FF99A4' : '#BD374C' }]}
            >
              {error}
            </Text>
          ) : null}
          {notice ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[a.notice, { color: theme.dark ? '#6DD5AC' : '#168867' }]}
            >
              {notice}
            </Text>
          ) : null}
          {unverified ? (
            <Pressable onPress={() => changeMode('verify')} style={f.iconButton}>
              <Text style={[a.link, { color: blue }]}>Doğrulama e-postasını tekrar gönder</Text>
            </Pressable>
          ) : null}
          {mode === 'accountType' ? (
            <>
              <Text style={[a.intro, { color: c.muted }]}>
                Hesap türün girişten sonra gideceğin uygulamayı belirler. Üyeler sosyal ağı,
                işletmeler ve kurumlar kendi panellerini kullanır.
              </Text>
              {[
                {
                  value: 'member',
                  title: 'Üye',
                  lead: 'Şehrindeki insanlarla tanış ve etkinliklere katıl.',
                  Icon: IconUser,
                },
                {
                  value: 'business',
                  title: 'İşletme',
                  lead: 'İşletmeni ve kampanyalarını yönet.',
                  Icon: IconBuilding,
                },
                {
                  value: 'institution',
                  title: 'Kurum',
                  lead: 'Kurum profilini ve etkinliklerini yönet.',
                  Icon: IconShield,
                },
              ].map((option) => (
                <Pressable
                  key={option.value}
                  accessibilityRole="button"
                  onPress={() => {
                    setMapLocation(null);
                    setKind(option.value as Kind);
                    setMode('register');
                    setStep(1);
                    setError(null);
                    setFields({});
                  }}
                  style={{
                    paddingVertical: 14.4,
                    paddingHorizontal: 15.2,
                    gap: 5,
                    borderWidth: 1,
                    borderColor: c.border,
                    borderRadius: 8,
                    backgroundColor: c.card,
                  }}
                >
                  <option.Icon size={22} color={c.text} />
                  <Text style={[f.text, { color: c.text, fontWeight: '700' }]}>{option.title}</Text>
                  <Text style={[f.text, { color: c.muted, fontSize: 12, lineHeight: 17 }]}>
                    {option.lead}
                  </Text>
                </Pressable>
              ))}
              <Pressable onPress={() => changeMode('login')} style={f.iconButton}>
                <Text style={[a.link, { color: c.link }]}>{m.goToLogin}</Text>
              </Pressable>
            </>
          ) : (
            <>
              {mode === 'register' && kind === 'member' ? (
                <View style={[f.row, { gap: 24 }]}>
                  {[t.account, t.about].map((label, index) => (
                    <View key={label} style={[f.row, { gap: 7 }]}>
                      <View
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: step >= index + 1 ? blue : c.border,
                          backgroundColor: step >= index + 1 ? blue : c.card,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Text
                          style={[a.progress, { color: step >= index + 1 ? '#FFFFFF' : c.muted }]}
                        >
                          {index + 1}
                        </Text>
                      </View>
                      <Text style={[a.progress, { color: step >= index + 1 ? blue : c.muted }]}>
                        {label}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
              {mode === 'register' && kind !== 'member' ? (
                <>
                  {input('legalName', kind === 'business' ? 'İşletme adı' : 'Kurum adı', {
                    autoCapitalize: 'words',
                  })}
                  {kind === 'business' ? (
                    <BusinessHandleField
                      value={values.businessHandle}
                      disabled={busy}
                      error={fields.businessHandle}
                      onChange={(value) => {
                        setValue('businessHandle', value);
                        setFields((prev) => ({ ...prev, businessHandle: '' }));
                      }}
                    />
                  ) : null}
                  {input('addressText', 'Adres', { autoCapitalize: 'sentences' })}
                  {kind === 'business' ? (
                    <BusinessCoordinates disabled={busy} onChange={setMapLocation} />
                  ) : null}
                  <SelectField
                    label="İl"
                    value={provinceId}
                    options={provinces}
                    disabled={busy}
                    onChange={(id) => {
                      setProvince(id);
                      setDistrict('');
                      setDistricts([]);
                    }}
                  />
                  <SelectField
                    label="İlçe"
                    value={districtId}
                    options={districts}
                    onChange={setDistrict}
                    disabled={!provinceId || busy}
                  />
                  {input('phone', 'Yetkili telefon', {
                    keyboardType: 'phone-pad',
                    autoComplete: 'tel',
                  })}
                  {input('email', kind === 'institution' ? 'Kurum e-posta' : m.emailLabel, {
                    keyboardType: 'email-address',
                    autoComplete: 'email',
                  })}
                  {input('password', m.passwordLabel, {
                    password: true,
                    autoComplete: 'new-password',
                    hint: m.passwordHint,
                  })}
                  {locationError ? (
                    <Text accessibilityRole="alert" style={[a.notice, { color: c.muted }]}>
                      Konumlar yüklenemedi. Lütfen yeniden dene.
                    </Text>
                  ) : null}
                </>
              ) : null}
              {mode === 'login' ||
              mode === 'forgot' ||
              mode === 'verify' ||
              (mode === 'register' && kind === 'member' && step === 1)
                ? input('email', m.emailLabel, {
                    keyboardType: 'email-address',
                    autoComplete: 'email',
                  })
                : null}
              {mode === 'register' && kind === 'member' && step === 1
                ? input('phone', webCopy[locale].phone.label, {
                    keyboardType: 'phone-pad',
                    autoComplete: 'tel',
                    hint:
                      webCopy[locale].phone.hint +
                      (locale === 'tr'
                        ? ' Kayıt sonrası e-postanı doğrula ve ilçeni seç. İlgi alanlarını sonra tamamlayabilirsin.'
                        : ''),
                  })
                : null}
              {mode === 'login' ||
              mode === 'reset' ||
              (mode === 'register' && kind === 'member' && step === 1)
                ? input('password', m.passwordLabel, {
                    password: true,
                    autoComplete: mode === 'login' ? 'current-password' : 'new-password',
                    ...(mode !== 'login' ? { hint: m.passwordHint } : {}),
                  })
                : null}
              {mode === 'reset'
                ? input('passwordConfirmation', 'Şifreyi tekrar yaz', {
                    password: true,
                    autoComplete: 'new-password',
                  })
                : null}
              {mode === 'register' && kind === 'member' && step === 1
                ? input('username', m.usernameLabel, {
                    autoComplete: 'username',
                    hint: m.usernameHint,
                  })
                : null}
              {mode === 'register' && kind === 'member' && step === 2 ? (
                <>
                  {input('firstName', m.firstNameLabel, {
                    autoCapitalize: 'words',
                    autoComplete: 'given-name',
                  })}
                  {input('lastName', m.lastNameLabel, {
                    autoCapitalize: 'words',
                    autoComplete: 'family-name',
                  })}
                  <BirthDateField
                    value={values.birthDate}
                    onChange={(value) => setValue('birthDate', value)}
                    disabled={busy}
                    error={fields.birthDate}
                  />
                  <CheckboxField disabled={busy} value={hideLastName} onChange={setHideLastName}>
                    {m.hideLastNameLabel}
                  </CheckboxField>
                </>
              ) : null}
              {mode === 'register' && (kind !== 'member' || step === 2) ? (
                <>
                  <CheckboxField disabled={busy} value={terms} onChange={setTerms}>
                    {m.termsPrefix} <Text style={{ fontWeight: '700' }}>{m.termsLink}</Text>
                  </CheckboxField>
                  <CheckboxField disabled={busy} value={privacy} onChange={setPrivacy}>
                    {m.privacyPrefix} <Text style={{ fontWeight: '700' }}>{m.privacyLink}</Text>
                  </CheckboxField>
                </>
              ) : null}
              {mode === 'login' ? (
                <Pressable
                  disabled={busy}
                  onPress={() => changeMode('forgot')}
                  style={{ minHeight: 44, justifyContent: 'center', marginTop: -14 }}
                >
                  <Text style={[a.link, { color: c.link }]}>Şifremi unuttum</Text>
                </Pressable>
              ) : null}
              <View style={f.row}>
                {mode === 'register' && kind === 'member' && step === 2 ? (
                  <Pressable
                    disabled={busy}
                    onPress={() => {
                      setMapLocation(null);
                      setStep(1);
                    }}
                    style={[
                      a.submit,
                      { backgroundColor: c.bg, borderColor: c.border, borderWidth: 1 },
                    ]}
                  >
                    <Text style={[a.submitText, { color: c.text }]}>{t.back}</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: busy, busy }}
                  disabled={busy}
                  onPress={() => void submit()}
                  style={[a.submit, { backgroundColor: c.accent, opacity: busy ? 0.6 : 1 }]}
                >
                  {busy ? (
                    <ActivityIndicator color={c.onAccent} />
                  ) : (
                    <Text style={[a.submitText, { color: c.onAccent }]}>
                      {mode === 'login'
                        ? m.loginSubmit
                        : mode === 'register'
                          ? kind === 'member' && step === 1
                            ? t.next
                            : m.registerSubmit
                          : mode === 'verify'
                            ? 'Doğrulama bağlantısını tekrar gönder'
                            : mode === 'forgot'
                              ? 'Şifre yenileme bağlantısı gönder'
                              : 'Şifremi yenile'}
                    </Text>
                  )}
                </Pressable>
              </View>
              <View style={[f.row, { justifyContent: 'center', flexWrap: 'wrap' }]}>
                <Text style={[a.link, { color: c.muted }]}>
                  {mode === 'login' ? t.noAccount : t.hasAccount}
                </Text>
                <Pressable
                  disabled={busy}
                  onPress={() => changeMode(mode === 'login' ? 'register' : 'login')}
                  style={f.iconButton}
                >
                  <Text style={[a.link, { color: c.link }]}>
                    {mode === 'login' ? m.goToRegister : t.login}
                  </Text>
                </Pressable>
              </View>
              {mode === 'register' && kind === 'member' ? (
                <View style={[f.row, { justifyContent: 'center', flexWrap: 'wrap' }]}>
                  <Text style={[a.secure, { color: c.muted }]}>{t.organization}</Text>
                  <Pressable
                    disabled={busy}
                    onPress={() => changeMode('register')}
                    style={f.iconButton}
                  >
                    <Text style={[a.secure, { color: c.link }]}>{t.organizationLink}</Text>
                  </Pressable>
                </View>
              ) : null}
            </>
          )}
        </View>
        <View style={[f.row, { justifyContent: 'center', marginTop: 12, gap: 6 }]}>
          <IconLock size={14} color={c.muted} />
          <Text style={[a.secure, { color: c.muted }]}>{t.secure}</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const a = StyleSheet.create({
  story: { paddingTop: 16, paddingBottom: 18 },
  brand: { fontFamily: 'PlusJakartaSans', fontSize: 21, fontWeight: '800', letterSpacing: -1 },
  headline: {
    fontFamily: 'PlusJakartaSans',
    fontWeight: '800',
    letterSpacing: -1.4,
    lineHeight: 37,
    marginTop: 14,
    marginBottom: 8,
  },
  intro: { fontFamily: 'PlusJakartaSans', fontSize: 12, lineHeight: 19 },
  features: { flexDirection: 'row', marginTop: 14, gap: 8 },
  feature: { flex: 1, alignItems: 'center', gap: 5 },
  featureLabel: {
    fontFamily: 'PlusJakartaSans',
    fontSize: 9,
    lineHeight: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  main: { paddingBottom: 14 },
  tabs: { flexDirection: 'row', gap: 28, minHeight: 58, alignItems: 'center' },
  tab: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 4, borderBottomWidth: 2 },
  tabLabel: { fontFamily: 'PlusJakartaSans', fontSize: 13, fontWeight: '700' },
  heading: { marginTop: 12, marginBottom: 22, gap: 8 },
  title: {
    fontFamily: 'PlusJakartaSans',
    fontSize: 23,
    lineHeight: 30,
    letterSpacing: -0.9,
    fontWeight: '800',
  },
  link: { fontFamily: 'PlusJakartaSans', fontSize: 11 },
  notice: { fontFamily: 'PlusJakartaSans', fontSize: 12, lineHeight: 19 },
  progress: { fontFamily: 'PlusJakartaSans', fontSize: 11, fontWeight: '600' },
  submit: {
    flex: 1,
    minHeight: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  submitText: {
    fontFamily: 'PlusJakartaSans',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  secure: { fontFamily: 'PlusJakartaSans', fontSize: 10 },
});
