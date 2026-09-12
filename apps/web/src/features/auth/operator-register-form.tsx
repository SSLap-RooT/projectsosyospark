'use client';

import { getPasswordValidationErrors } from '@sosyospark/contracts';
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
import { postLoginPath } from '../auth/account-kind';
import { mapAuthError, mapAuthFieldError } from '../auth/auth-errors';
import type { Locale, Messages } from '../locale';
import {
  submitOrganization,
  uploadOrganizationDocument,
  uploadOrganizationLogo,
} from '../organizations/organizations-api';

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
  const [legalName, setLegalName] = useState('');
  const [addressText, setAddressText] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [provinceId, setProvinceId] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [taxFile, setTaxFile] = useState<File | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
    const passwordError = getPasswordValidationErrors(password)[0];
    if (passwordError) nextFields.password = mapAuthFieldError(passwordError, m);
    if (!termsAccepted) nextFields.termsAccepted = m.errorConsentRequired;
    if (!privacyAccepted) nextFields.privacyAccepted = m.errorConsentRequired;
    if (!logoFile) nextFields.logo = t.logoRequired;
    if (kind === 'business' && !taxFile) nextFields.taxCertificate = t.taxRequired;
    if (Object.keys(nextFields).length > 0) {
      setFieldErrors(nextFields);
      setGeneralError(null);
      return;
    }

    setLoading(true);
    setFieldErrors({});
    setGeneralError(null);

    try {
      const result =
        kind === 'business'
          ? await registerBusiness({
              email: email.trim(),
              password,
              legalName: legalName.trim(),
              addressText: addressText.trim(),
              provinceId,
              districtId,
              termsAccepted: true,
              privacyAccepted: true,
            })
          : await registerInstitution({
              email: email.trim(),
              password,
              legalName: legalName.trim(),
              addressText: addressText.trim(),
              phone: phone.trim(),
              provinceId,
              districtId,
              termsAccepted: true,
              privacyAccepted: true,
            });

      const orgId = result.user.managedOrganization?.publicId;
      if (orgId) {
        try {
          if (logoFile) await uploadOrganizationLogo(orgId, logoFile);
          if (kind === 'business' && taxFile) {
            await uploadOrganizationDocument({
              publicId: orgId,
              documentType: 'tax_certificate',
              file: taxFile,
            });
          }
          await submitOrganization(orgId);
        } catch {
          // Account exists; the panel is where pending uploads and status continue.
        }
      }

      router.replace(postLoginPath(result.user, locale));
      router.refresh();
    } catch (error) {
      if (error instanceof AuthApiError) {
        const fromApi: Record<string, string> = {};
        if (error.fieldErrors) {
          for (const [key, messagesForField] of Object.entries(error.fieldErrors)) {
            const first = messagesForField[0];
            if (first) fromApi[key] = mapAuthFieldError(first, m);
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
        name="legalName"
        label={kind === 'business' ? t.legalName : t.institutionName}
        value={legalName}
        onChange={(event) => setLegalName(event.target.value)}
        error={fieldErrors.legalName}
        required
        disabled={loading}
      />

      <Input
        name="addressText"
        label={t.address}
        value={addressText}
        onChange={(event) => setAddressText(event.target.value)}
        error={fieldErrors.addressText}
        required
        disabled={loading}
      />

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

      {kind === 'institution' ? (
        <Input
          name="phone"
          label={t.phone}
          type="tel"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          error={fieldErrors.phone}
          required
          disabled={loading}
        />
      ) : null}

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

      <label className="ss-label">
        {t.logo}
        <input
          type="file"
          name="logo"
          accept="image/jpeg,image/png,image/webp"
          required
          disabled={loading}
          onChange={(event) => setLogoFile(event.target.files?.[0] ?? null)}
        />
        <span className="auth-form__hint">{t.logoHint}</span>
        {fieldErrors.logo ? (
          <span className="auth-form__error" role="alert">
            {fieldErrors.logo}
          </span>
        ) : null}
      </label>

      {kind === 'business' ? (
        <label className="ss-label">
          {t.taxCertificate}
          <input
            type="file"
            name="taxCertificate"
            accept="application/pdf,image/jpeg,image/png"
            required
            disabled={loading}
            onChange={(event) => setTaxFile(event.target.files?.[0] ?? null)}
          />
          <span className="auth-form__hint">{t.taxHint}</span>
          {fieldErrors.taxCertificate ? (
            <span className="auth-form__error" role="alert">
              {fieldErrors.taxCertificate}
            </span>
          ) : null}
        </label>
      ) : null}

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
    </form>
  );
}
