'use client';

import { CoordinateField, type BusinessPoint } from '../operator/business-location';
import { BusinessHandleField, businessHandleCopy } from '../operator/business-handle-field';
import {
  businessHandleIssue,
  getPasswordValidationErrors,
  phoneNumberSchema,
} from '@sosyospark/contracts';
import type { District, Province } from '@sosyospark/contracts';
import { Button, Checkbox, Input, LinkButton } from '@sosyospark/ui';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AuthApiError,
  listDistricts,
  listProvinces,
  registerBusiness,
  registerInstitution,
} from '../auth/api';
import { LocationCombobox } from '../auth/location-combobox';
import { PasswordField } from '../auth/password-field';
import { authPath } from '../auth/routes';
import { mapAuthError, mapAuthFieldError } from '../auth/auth-errors';
import type { Locale, Messages } from '../locale';
import { phoneCopy } from './phone-copy';
import { TurnstileWidget } from './turnstile-widget';

const copy = {
  tr: {
    businessTitle: 'İşletme kaydı',
    institutionTitle: 'Kurum kaydı',
    legalName: 'İşletme adı',
    institutionName: 'Kurum adı',
    address: 'Adres',
    province: 'İl',
    district: 'İlçe',
    phone: 'Yetkili telefon',
    email: 'E-posta',
    institutionEmail: 'Kurum e-posta',
    password: 'Şifre',
    logo: 'Logo',
    taxCertificate: 'Vergi levhası',
    logoHint: 'JPG, PNG veya WebP. Gerçek bir görsel yükleyin.',
    taxHint: 'PDF, JPG veya PNG. Zorunlu belgedir.',
    logoRequired: 'Logo yüklemek zorunludur.',
    taxRequired: 'Vergi levhası yüklemek zorunludur.',
  },
  en: {
    businessTitle: 'Business registration',
    institutionTitle: 'Institution registration',
    legalName: 'Business name',
    institutionName: 'Institution name',
    address: 'Address',
    province: 'Province',
    district: 'District',
    phone: 'Authorized phone',
    email: 'Email',
    institutionEmail: 'Institution email',
    password: 'Password',
    logo: 'Logo',
    taxCertificate: 'Tax certificate',
    logoHint: 'JPG, PNG or WebP. Upload a real image.',
    taxHint: 'PDF, JPG or PNG. This document is required.',
    logoRequired: 'A logo is required.',
    taxRequired: 'A tax certificate is required.',
  },
  de: {
    businessTitle: 'Unternehmensregistrierung',
    institutionTitle: 'Institutionsregistrierung',
    legalName: 'Unternehmensname',
    institutionName: 'Institutionsname',
    address: 'Adresse',
    province: 'Provinz',
    district: 'Bezirk',
    phone: 'Bevollmächtigtes Telefon',
    email: 'E-Mail',
    institutionEmail: 'Institutions-E-Mail',
    password: 'Passwort',
    logo: 'Logo',
    taxCertificate: 'Steuerbescheinigung',
    logoHint: 'JPG, PNG oder WebP. Laden Sie ein echtes Bild hoch.',
    taxHint: 'PDF, JPG oder PNG. Dieses Dokument ist Pflicht.',
    logoRequired: 'Ein Logo ist erforderlich.',
    taxRequired: 'Eine Steuerbescheinigung ist erforderlich.',
  },
} as const;

export function OperatorRegisterForm({
  locale,
  messages,
  kind,
}: {
  locale: Locale;
  messages: Messages;
  kind: 'business' | 'institution';
}) {
  const router = useRouter();
  const m = messages.auth;
  const t = copy[locale];
  const [handle, setHandle] = useState('');
  const [legalName, setLegalName] = useState('');
  const [mapLocation, setMapLocation] = useState<BusinessPoint | null>(null);
  const [addressText, setAddressText] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [provinceId, setProvinceId] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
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
    let active = true;
    listProvinces()
      .then((response) => {
        if (active) setProvinces(response.provinces);
      })
      .catch(() => {
        if (active) setGeneralError(m.errorGeneric);
      });
    return () => {
      active = false;
    };
  }, [m.errorGeneric]);

  useEffect(() => {
    if (!provinceId) {
      setDistricts([]);
      setDistrictId('');
      return;
    }
    let active = true;
    setDistrictId('');
    listDistricts(provinceId)
      .then((response) => {
        if (active) setDistricts(response.districts);
      })
      .catch(() => {
        if (active) setGeneralError(m.errorGeneric);
      });
    return () => {
      active = false;
    };
  }, [provinceId, m.errorGeneric]);

  const provinceOptions = useMemo(
    () => provinces.map((province) => ({ value: province.id, label: province.name })),
    [provinces],
  );
  const districtOptions = useMemo(
    () => districts.map((district) => ({ value: district.id, label: district.name })),
    [districts],
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    const nextFields: Record<string, string> = {};
    if (kind === 'business' && !mapLocation)
      nextFields.mapLocation = 'Google Haritalar koordinatlarını girip konumu doğrulayın.';
    const issue = kind === 'business' ? businessHandleIssue(handle) : null;
    if (issue) nextFields.businessHandle = businessHandleCopy[locale][issue];
    const passwordError = getPasswordValidationErrors(password)[0];
    if (passwordError) nextFields.password = mapAuthFieldError(passwordError, m);
    if (!termsAccepted) nextFields.termsAccepted = m.errorConsentRequired;
    if (!privacyAccepted) nextFields.privacyAccepted = m.errorConsentRequired;
    const parsedPhone = phoneNumberSchema.safeParse(phone);
    if (!parsedPhone.success) nextFields.phone = phoneCopy[locale].invalid;
    if (Object.keys(nextFields).length > 0) {
      setFieldErrors(nextFields);
      setGeneralError(null);
      return;
    }

    setLoading(true);
    setFieldErrors({});
    setGeneralError(null);

    try {
      const common = {
        email: email.trim(),
        password,
        legalName: legalName.trim(),

        addressText: addressText.trim(),
        phone: parsedPhone.success ? parsedPhone.data : phone,
        provinceId,
        districtId,
        termsAccepted: true,
        privacyAccepted: true,
        locale,
        ...(captchaToken ? { captchaToken } : {}),
      } as const;
      if (kind === 'business') {
        if (!mapLocation) return;
        await registerBusiness({ ...common, businessHandle: handle, mapLocation });
      } else await registerInstitution(common);
      const pendingUrl = new URL(authPath(locale, 'emailVerification'), window.location.origin);
      pendingUrl.searchParams.set('email', email.trim());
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
        if (kind === 'business' && error.code === 'USERNAME_TAKEN')
          fromApi.businessHandle = businessHandleCopy[locale].unavailable;
        setFieldErrors(fromApi);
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
    <form className="auth-form" onSubmit={onSubmit} noValidate>
      {generalError ? (
        <p className="auth-form__error" role="alert">
          {generalError}
        </p>
      ) : null}

      <Input
        name="legalName"
        label={kind === 'business' ? t.legalName : t.institutionName}
        value={legalName}
        onChange={(event) => setLegalName(event.target.value)}
        error={fieldErrors.legalName}
        required
        disabled={loading}
      />

      {kind === 'business' ? (
        <BusinessHandleField
          locale={locale}
          value={handle}
          disabled={loading}
          error={fieldErrors.businessHandle}
          onChange={(value) => {
            setHandle(value);
            setFieldErrors((old) => ({ ...old, businessHandle: '' }));
          }}
        />
      ) : null}
      <Input
        name="addressText"
        label={t.address}
        value={addressText}
        onChange={(event) => setAddressText(event.target.value)}
        error={fieldErrors.addressText}
        required
        disabled={loading}
      />

      {kind === 'business' ? (
        <>
          <CoordinateField
            disabled={loading}
            onChange={(p) => {
              setMapLocation(p);
              setFieldErrors((old) => ({ ...old, mapLocation: '' }));
            }}
          />
          {fieldErrors.mapLocation ? (
            <span role="alert">
              Koordinatları ve seçtiğiniz ilçe ile eşleştiğini kontrol edip konumu doğrulayın.
            </span>
          ) : null}
        </>
      ) : null}
      <LocationCombobox
        label={t.province}
        options={provinceOptions}
        value={provinceId}
        onValueChange={setProvinceId}
        disabled={loading}
        required
      />
      <LocationCombobox
        label={t.district}
        options={districtOptions}
        value={districtId}
        onValueChange={setDistrictId}
        disabled={!provinceId || loading}
        required
      />

      <Input
        name="phone"
        label={t.phone}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        maxLength={40}
        value={phone}
        onChange={(event) => setPhone(event.target.value)}
        error={fieldErrors.phone}
        required
        disabled={loading}
      />

      <Input
        name="email"
        label={kind === 'institution' ? t.institutionEmail : t.email}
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
        name="password"
        label={t.password}
        autoComplete="new-password"
        value={password}
        onChange={setPassword}
        error={fieldErrors.password}
        required
        disabled={loading}
        showLabel={m.showPassword}
        hideLabel={m.hidePassword}
      />

      <p className="auth-form__hint">
        {locale === 'tr'
          ? 'Önce e-posta adresinizi doğrulayın. Ardından panelde logo ve başvuru belgelerinizi yükleyerek başvurunuzu onaya gönderin.'
          : locale === 'en'
            ? 'Verify your email first. Then upload your logo and application documents in the panel and submit for review.'
            : 'Bestätigen Sie zuerst Ihre E-Mail. Laden Sie anschließend im Verwaltungsbereich Logo und Antragsunterlagen hoch und reichen Sie den Antrag ein.'}
      </p>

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
        <Button type="submit" loading={loading} disabled={loading}>
          {m.registerSubmit}
        </Button>
        <LinkButton href={authPath(locale, 'login')} variant="secondary">
          {m.goToLogin}
        </LinkButton>
      </div>
    </form>
  );
}
