'use client';

import {
  adBusinessesResponseSchema,
  manualAdInputSchema,
  manualAdsResponseSchema,
  type ManualAd,
  type ManualAdInput,
} from '@sosyospark/contracts';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { InlineAlert, Panel, PanelBody, PanelHead } from '../../components/ui';
import type { Locale } from '../locale';
import { supportRequest } from '../support/support-api';
import { supportCopy } from '../support/support-copy';
import styles from '../support/support.module.css';

const empty: ManualAdInput = {
  organizationProfilePublicId: '',
  title: '',
  body: '',
  targetScope: 'district',
  active: false,
};

export function AdminAdsPage({ locale = 'tr' }: { locale?: Locale }) {
  const t = supportCopy[locale];
  const [ads, setAds] = useState<ManualAd[] | null>(null);
  const [businesses, setBusinesses] = useState<
    Array<{ publicId: string; name: string; location: string }>
  >([]);
  const [input, setInput] = useState<ManualAdInput>(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [fileKey, setFileKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    const [a, b] = await Promise.all([
      supportRequest('manual-ads/admin'),
      supportRequest('manual-ads/admin/businesses'),
    ]);
    // Validate the whole response before committing either half of the form state.
    const nextAds = manualAdsResponseSchema.parse(a).ads;
    const nextBusinesses = adBusinessesResponseSchema.parse(b).businesses;
    setAds(nextAds);
    setBusinesses(nextBusinesses);
  }, []);
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      await refresh();
    } catch {
      setError(t.error);
    } finally {
      setLoading(false);
    }
  }, [refresh, t.error]);
  useEffect(() => {
    void load();
  }, [load]);

  function reset() {
    setInput(empty);
    setEditing(null);
    setFile(null);
    setFileKey((key) => key + 1);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const parsed = manualAdInputSchema.safeParse(input);
    if (!parsed.success) {
      setError(t.error);
      return;
    }
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      const result = (await supportRequest(
        `manual-ads/admin${editing ? `/${editing}` : ''}`,
        parsed.data,
        editing ? 'PATCH' : 'POST',
      )) as { publicId: string };
      // Keep the saved ID if image upload fails so a retry updates rather than duplicates.
      setEditing(result.publicId);
      if (file) {
        const response = await fetch(`/api/v1/manual-ads/admin/${result.publicId}/image`, {
          method: 'POST',
          credentials: 'include',
          cache: 'no-store',
          headers: { 'Content-Type': file.type },
          body: file,
        });
        if (!response.ok) throw new Error('Image upload failed');
      }
      await refresh();
      reset();
      setSaved(true);
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`ss-page ${styles.stack}`}>
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.ads}</h1>
          <p className="ss-head__lead">{t.adsLead}</p>
        </div>
      </header>
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {error && ads === null && !loading ? (
        <button className="ss-button ss-button--secondary" onClick={() => void load()}>
          {locale === 'tr' ? 'Yeniden dene' : locale === 'en' ? 'Try again' : 'Erneut versuchen'}
        </button>
      ) : null}
      {saved ? <p role="status">{t.saved}</p> : null}
      <Panel>
        <PanelHead title={editing ? t.edit : t.newAd} />
        <PanelBody>
          <form className={styles.form} onSubmit={(e) => void submit(e)}>
            <fieldset disabled={busy || ads === null}>
              <label className="ss-label">
                {t.business}
                <select
                  className="ss-control"
                  required
                  value={input.organizationProfilePublicId}
                  onChange={(e) =>
                    setInput({ ...input, organizationProfilePublicId: e.target.value })
                  }
                >
                  <option value="">{t.choose}</option>
                  {businesses.map((business) => (
                    <option key={business.publicId} value={business.publicId}>
                      {business.name} — {business.location}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ss-label">
                {t.title}
                <input
                  className="ss-control"
                  required
                  minLength={3}
                  maxLength={120}
                  value={input.title}
                  onChange={(e) => setInput({ ...input, title: e.target.value })}
                />
              </label>
              <label className="ss-label">
                {t.text}
                <textarea
                  className="ss-control"
                  required
                  minLength={3}
                  maxLength={500}
                  rows={4}
                  value={input.body}
                  onChange={(e) => setInput({ ...input, body: e.target.value })}
                />
              </label>
              <label className="ss-label">
                {t.scope}
                <select
                  className="ss-control"
                  value={input.targetScope}
                  onChange={(e) =>
                    setInput({
                      ...input,
                      targetScope: e.target.value as ManualAdInput['targetScope'],
                    })
                  }
                >
                  <option value="district">{t.district}</option>
                  <option value="province">{t.province}</option>
                </select>
              </label>
              <label className="ss-label">
                {t.image}
                <input
                  className="ss-control"
                  key={fileKey}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </label>
              <p>{t.imageHint}</p>
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={input.active}
                  onChange={(e) => setInput({ ...input, active: e.target.checked })}
                />
                {t.active}
              </label>
              <div className="ss-btn-row">
                <button type="submit" className="ss-button ss-button--primary">
                  {t.save}
                </button>
                {editing ? (
                  <button type="button" className="ss-button ss-button--secondary" onClick={reset}>
                    {t.cancel}
                  </button>
                ) : null}
              </div>
            </fieldset>
          </form>
        </PanelBody>
      </Panel>
      {loading ? (
        <p role="status">{t.loading}</p>
      ) : ads === null ? null : !ads.length ? (
        <p>{t.empty}</p>
      ) : (
        ads.map((ad) => (
          <Panel key={ad.publicId}>
            <PanelBody>
              {ad.imageUrl ? (
                <img className={styles.image} src={ad.imageUrl} alt={ad.title} />
              ) : null}
              <h2>{ad.title}</h2>
              <p>
                {ad.organizationName} · {ad.active ? t.active : t.inactive}
              </p>
              <p className={styles.body}>{ad.body}</p>
              <button
                className="ss-button ss-button--secondary"
                disabled={busy}
                onClick={() => {
                  setEditing(ad.publicId);
                  setInput({
                    organizationProfilePublicId: ad.organizationProfilePublicId,
                    title: ad.title,
                    body: ad.body,
                    targetScope: ad.targetScope,
                    active: ad.active,
                  });
                  setFile(null);
                  setFileKey((key) => key + 1);
                  setSaved(false);
                }}
              >
                {t.edit}
              </button>
            </PanelBody>
          </Panel>
        ))
      )}
    </div>
  );
}
