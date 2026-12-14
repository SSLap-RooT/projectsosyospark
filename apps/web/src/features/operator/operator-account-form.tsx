'use client';

import type { SessionUser } from '@sosyospark/contracts';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { InlineAlert } from '../../components/ui';
import { clearClientSession } from '../auth/client-session';
import type { Locale } from '../locale';
import { businessHandleIssue, businessHandleSchema } from '@sosyospark/contracts';
import { BusinessHandleField, businessHandleCopy } from './business-handle-field';
import {
  OrganizationsApiError,
  updateOrganizationProfile,
} from '../organizations/organizations-api';

const copy = {
  tr: {
    business: 'İşletme adı',
    institution: 'Kurum adı',
    help: 'Bu ad, herkese açık sayfanızda ve panelinizde görünür.',
    email: 'Hesap e-postası',
    save: 'Değişiklikleri kaydet',
    saved: 'Hesap adı güncellendi.',
    error: 'Hesap adı kaydedilemedi. Lütfen tekrar deneyin.',
    unavailable: 'Yönetebileceğiniz bir kuruluş bulunamadı.',
  },
  en: {
    business: 'Business name',
    institution: 'Institution name',
    help: 'This name appears on your public page and in your panel.',
    email: 'Account email',
    save: 'Save changes',
    saved: 'Account name updated.',
    error: 'Could not save the account name. Please try again.',
    unavailable: 'No managed organization was found.',
  },
  de: {
    business: 'Unternehmensname',
    institution: 'Institutionsname',
    help: 'Dieser Name erscheint auf Ihrer öffentlichen Seite und im Verwaltungsbereich.',
    email: 'Konto-E-Mail',
    save: 'Änderungen speichern',
    saved: 'Kontoname aktualisiert.',
    error: 'Kontoname konnte nicht gespeichert werden. Bitte erneut versuchen.',
    unavailable: 'Keine verwaltete Organisation gefunden.',
  },
} as const;

export function OperatorAccountForm({ locale, user }: { locale: Locale; user: SessionUser }) {
  const t = copy[locale];
  const router = useRouter();
  const organization = user.managedOrganization;
  const business =
    organization?.type === 'business' &&
    user.accountKind === 'business' &&
    organization.viewerRole === 'owner';
  const [handle, setHandle] = useState('');
  const [current, setCurrent] = useState(user.profile.username);
  const [handleError, setHandleError] = useState('');
  const b = businessHandleCopy[locale];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!organization || busy) return;
    const displayName = String(new FormData(event.currentTarget).get('displayName') ?? '').trim();
    const issue = business && handle ? businessHandleIssue(handle) : null;
    if (issue) {
      setHandleError(b[issue]);
      return;
    }
    const nextHandle = business && handle ? businessHandleSchema.parse(handle) : null;
    setBusy(true);
    setSaved(false);
    setError(null);
    try {
      await updateOrganizationProfile(organization.publicId, organization.profilePublicId, {
        displayName,
        ...(nextHandle ? { businessHandle: nextHandle } : {}),
      });
      if (nextHandle) {
        setCurrent(nextHandle);
        setHandle('');
      }
      clearClientSession();
      setSaved(true);
      router.refresh();
    } catch (cause) {
      if (cause instanceof OrganizationsApiError && cause.code === 'USERNAME_TAKEN')
        setHandleError(b.unavailable);
      else setError(business ? b.failure : t.error);
    } finally {
      setBusy(false);
    }
  }

  if (!organization) return <InlineAlert>{t.unavailable}</InlineAlert>;
  return (
    <form className="ss-form operator-account-form" onSubmit={(event) => void save(event)}>
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {saved ? <InlineAlert tone="success">{business ? b.saved : t.saved}</InlineAlert> : null}
      <label className="ss-label">
        {organization.type === 'business' ? t.business : t.institution}
        <input
          name="displayName"
          defaultValue={organization.displayName}
          required
          minLength={2}
          maxLength={160}
          autoComplete="organization"
          disabled={busy}
        />
        <span className="ss-form__note">{t.help}</span>
      </label>
      {business ? (
        <BusinessHandleField
          locale={locale}
          value={handle}
          current={current}
          disabled={busy}
          error={handleError}
          onChange={(value) => {
            setHandle(value);
            setHandleError('');
            setSaved(false);
            setError(null);
          }}
        />
      ) : null}
      <label className="ss-label">
        {t.email}
        <input type="email" value={user.email} readOnly autoComplete="email" />
      </label>
      <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
        {t.save}
      </button>
    </form>
  );
}
