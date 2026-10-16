'use client';

import { UploadGuidance } from '../uploads/upload-guidance';

import { useState } from 'react';
import { InlineAlert, Panel, PanelBody, PanelHead } from '../../components/ui';
import type { Locale } from '../locale';
import { uploadOrganizationLogo } from '../organizations/organizations-api';

const copy = {
  tr: {
    title: 'Logo / profil görseli',
    lead: 'İşletme logosu gerçek bir görsel yüklemesi olmalıdır.',
    save: 'Logoyu yükle',
    ok: 'Logo güncellendi.',
    error: 'Logo yüklenemedi.',
  },
  en: {
    title: 'Logo / profile image',
    lead: 'The organization logo must be a real image upload.',
    save: 'Upload logo',
    ok: 'Logo updated.',
    error: 'The logo could not be uploaded.',
  },
  de: {
    title: 'Logo / Profilbild',
    lead: 'Das Organisationslogo muss ein echter Bild-Upload sein.',
    save: 'Logo hochladen',
    ok: 'Logo aktualisiert.',
    error: 'Das Logo konnte nicht hochgeladen werden.',
  },
} as const;

export function OperatorLogoPanel({ locale, publicId }: { locale: Locale; publicId: string }) {
  const t = copy[locale];
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <Panel>
      <PanelHead title={t.title} description={t.lead} />
      <PanelBody>
        {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}
        {error ? <InlineAlert>{error}</InlineAlert> : null}
        <form
          className="ss-form"
          onSubmit={(event) => {
            event.preventDefault();
            const file = new FormData(event.currentTarget).get('logo');
            if (!(file instanceof File) || file.size === 0) return;
            setBusy(true);
            setNotice(null);
            setError(null);
            void uploadOrganizationLogo(publicId, file)
              .then(() => setNotice(t.ok))
              .catch(() => setError(t.error))
              .finally(() => setBusy(false));
          }}
        >
          <label className="ss-label">
            Logo
            <input type="file" name="logo" accept="image/jpeg,image/png,.jpg,.jpeg,.png" required />
          </label>
          <UploadGuidance kind="avatar" locale={locale} />
          <button
            type="submit"
            className="ss-button ss-button--primary ss-button--sm"
            disabled={busy}
          >
            {t.save}
          </button>
        </form>
      </PanelBody>
    </Panel>
  );
}
