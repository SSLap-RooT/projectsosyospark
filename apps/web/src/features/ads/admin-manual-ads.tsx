'use client';

import { UploadGuidance } from '../uploads/upload-guidance';
import { listDistricts, listProvinces } from '../auth/api';
import { useIsSuperAdmin } from '../admin/admin-role';

import {
  adBusinessesResponseSchema,
  manualAdInputSchema,
  manualAdsResponseSchema,
  type ManualAd,
  type ManualAdInput,
} from '@sosyospark/contracts';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { DetailDrawer } from '../../components/detail-drawer';
import {
  EmptyBlock,
  ErrorBlock,
  InlineAlert,
  Panel,
  PanelBody,
  RetryButton,
} from '../../components/ui';
import { getMessages, type Locale } from '../locale';
import { supportRequest } from '../support/support-api';
import { supportCopy } from '../support/support-copy';
import { AdminAdReport } from './ad-report';
import styles from '../support/support.module.css';

const empty: ManualAdInput = {
  organizationProfilePublicId: null,
  title: '',
  body: '',
  targetScope: 'district',
  targetProvinces: [],
  targetUrl: null,
  active: false,
};

export function AdminAdsPage({ locale = 'tr' }: { locale?: Locale }) {
  const canManage = useIsSuperAdmin();
  const t = supportCopy[locale];
  const messages = getMessages(locale);
  const [ads, setAds] = useState<ManualAd[] | null>(null);
  const [businesses, setBusinesses] = useState<
    Array<{ publicId: string; name: string; location: string }>
  >([]);
  const [input, setInput] = useState<ManualAdInput>(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [provinces, setProvinces] = useState<Array<{ id: string; name: string; slug: string }>>([]);
  const [provincesError, setProvincesError] = useState('');
  const [districts, setDistricts] = useState<Array<{ id: string; name: string }>>([]);
  const [districtsLoading, setDistrictsLoading] = useState(false);
  const [deleting, setDeleting] = useState<ManualAd | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Yükleme hatası kaydetme hatasından ayrı tutulur: biri listeyi, diğeri
  // formu ilgilendirir ve kullanıcıya farklı mesajla gösterilir.
  const [loadError, setLoadError] = useState('');
  const [saved, setSaved] = useState(false);
  const [preview, showPreview] = useState('');
  useEffect(() => {
    if (!file) {
      showPreview('');
      return;
    }
    const url = URL.createObjectURL(file);
    showPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const [fileKey, setFileKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    const [a, b] = await Promise.all([
      supportRequest('manual-ads/admin'),
      canManage
        ? supportRequest('manual-ads/admin/businesses')
        : Promise.resolve({ businesses: [] }),
    ]);
    // Validate the whole response before committing either half of the form state.
    const nextAds = manualAdsResponseSchema.parse(a).ads;
    const nextBusinesses = adBusinessesResponseSchema.parse(b).businesses;
    setAds(nextAds);
    setBusinesses(nextBusinesses);
  }, [canManage]);
  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      await refresh();
    } catch {
      setLoadError(t.adsLoadError);
    } finally {
      setLoading(false);
    }
  }, [refresh, t.adsLoadError]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!formOpen) return;
    let active = true;
    setProvincesError('');
    listProvinces()
      .then((value) => {
        if (active) setProvinces(value.provinces);
      })
      .catch(() => {
        if (active) setProvincesError(t.provincesLoadError);
      });
    return () => {
      active = false;
    };
  }, [formOpen, t.provincesLoadError]);

  useEffect(() => {
    setDistricts([]);
    if (!formOpen || !input.provinceId || input.targetScope !== 'district') return;
    let active = true;
    setDistrictsLoading(true);
    listDistricts(input.provinceId)
      .then((value) => {
        if (active) setDistricts(value.districts);
      })
      .catch(() => {
        if (active) setError(t.provincesLoadError);
      })
      .finally(() => {
        if (active) setDistrictsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [formOpen, input.provinceId, input.targetScope, t.provincesLoadError]);

  function reset() {
    setInput(empty);
    setEditing(null);
    setFile(null);
    setFileKey((key) => key + 1);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !canManage) return;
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
          headers: {
            'Content-Type': file.type,
            'X-Upload-Filename': encodeURIComponent(file.name),
          },
          body: file,
        });
        if (!response.ok) throw new Error('Image upload failed');
      }
      await refresh();
      reset();
      setFormOpen(false);
      setSaved(true);
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`ss-page ${styles.stack}`}>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setDeleting(null);
        }}
        title={t.deleteAd}
        description={t.deleteAdHint}
        confirmLabel={t.deleteAd}
        cancelLabel={t.cancel}
        pending={busy}
        error={deleteError}
        danger
        onConfirm={async () => {
          if (!deleting || busy) return;
          setBusy(true);
          setDeleteError('');
          try {
            await supportRequest(`manual-ads/admin/${deleting.publicId}`, {}, 'DELETE');
            setAds((current) => current?.filter((ad) => ad.publicId !== deleting.publicId) ?? null);
            if (editing === deleting.publicId) reset();
            setDeleting(null);
          } catch {
            setDeleteError(t.error);
          } finally {
            setBusy(false);
          }
        }}
      >
        <strong>{deleting?.title}</strong>
      </ConfirmDialog>
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.ads}</h1>
          <p className="ss-head__lead">{canManage ? t.adsLead : t.adsReadOnly}</p>
        </div>
        {canManage ? (
          <button
            type="button"
            className="ss-button ss-button--primary"
            disabled={busy || ads === null}
            onClick={() => {
              reset();
              setError('');
              setSaved(false);
              setFormOpen(true);
            }}
          >
            {t.newAd}
          </button>
        ) : null}
      </header>
      {saved ? <InlineAlert tone="success">{t.saved}</InlineAlert> : null}
      {canManage ? (
        <DetailDrawer
          open={formOpen}
          onOpenChange={(open) => {
            if (!busy) setFormOpen(open);
          }}
          title={editing ? t.edit : t.newAd}
          closeLabel={t.cancel}
        >
          {error ? <InlineAlert>{error}</InlineAlert> : null}
          <form className={styles.form} onSubmit={(e) => void submit(e)}>
            {/* İşletme listesi yüklenmeden form açılmaz: boş seçim kutusuyla
                yarım bir form sunulmamalı. */}
            <fieldset disabled={busy || ads === null}>
              <label className="ss-label">
                {t.business}
                <select
                  className="ss-control"
                  value={input.organizationProfilePublicId ?? ''}
                  onChange={(e) =>
                    setInput({
                      ...input,
                      organizationProfilePublicId: e.target.value || null,
                    })
                  }
                >
                  <option value="">{t.noBusiness}</option>
                  {businesses.map((business) => (
                    <option key={business.publicId} value={business.publicId}>
                      {business.name} — {business.location}
                    </option>
                  ))}
                </select>
                <span className="ss-label__hint">{t.businessHint}</span>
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
                      districtId: null,
                    })
                  }
                >
                  <option value="district">{t.district}</option>
                  <option value="province">{t.province}</option>
                  <option value="custom">{t.customScope}</option>
                </select>
              </label>
              {input.targetScope !== 'custom' ? (
                <>
                  <label className="ss-label">
                    {t.targetProvince}
                    <select
                      className="ss-control"
                      value={input.provinceId ?? ''}
                      required={!input.organizationProfilePublicId}
                      onChange={(event) =>
                        setInput({
                          ...input,
                          provinceId: event.target.value || null,
                          districtId: null,
                        })
                      }
                    >
                      <option value="">
                        {input.organizationProfilePublicId ? t.businessRegion : t.chooseProvince}
                      </option>
                      {provinces.map((province) => (
                        <option key={province.id} value={province.id}>
                          {province.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {input.targetScope === 'district' ? (
                    <label className="ss-label">
                      {t.targetDistrict}
                      <select
                        className="ss-control"
                        value={input.districtId ?? ''}
                        disabled={!input.provinceId || districtsLoading}
                        required={Boolean(input.provinceId) || !input.organizationProfilePublicId}
                        onChange={(event) =>
                          setInput({ ...input, districtId: event.target.value || null })
                        }
                      >
                        <option value="">
                          {input.provinceId ? t.chooseDistrict : t.businessRegion}
                        </option>
                        {districts.map((district) => (
                          <option key={district.id} value={district.id}>
                            {district.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                  {provincesError ? <InlineAlert>{provincesError}</InlineAlert> : null}
                </>
              ) : null}
              {input.targetScope === 'custom' ? (
                <fieldset className="ss-label">
                  <legend>{t.provinces}</legend>
                  {provincesError ? <InlineAlert>{provincesError}</InlineAlert> : null}
                  <div className={styles.checkList}>
                    {provinces.map((province) => (
                      <label key={province.id} className={styles.check}>
                        <input
                          type="checkbox"
                          checked={input.targetProvinces.includes(province.slug)}
                          onChange={(e) =>
                            setInput({
                              ...input,
                              targetProvinces: e.target.checked
                                ? [...input.targetProvinces, province.slug]
                                : input.targetProvinces.filter((slug) => slug !== province.slug),
                            })
                          }
                        />
                        {province.name}
                      </label>
                    ))}
                  </div>
                  <span className="ss-label__hint">{t.provincesHint}</span>
                </fieldset>
              ) : null}
              <label className="ss-label">
                {t.targetUrl}
                <input
                  className="ss-control"
                  type="url"
                  inputMode="url"
                  placeholder="https://…"
                  maxLength={1000}
                  value={input.targetUrl ?? ''}
                  onChange={(e) => setInput({ ...input, targetUrl: e.target.value || null })}
                />
                <span className="ss-label__hint">{t.targetUrlHint}</span>
              </label>
              <label className="ss-label">
                {t.image}
                <input
                  className="ss-control"
                  key={fileKey}
                  type="file"
                  accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </label>
              <UploadGuidance kind="ad" locale={locale} />
              <article className="ss-card" style={{ maxWidth: 540, overflowWrap: 'anywhere' }}>
                <small>Sponsorlu · Önizleme</small>
                {preview ? (
                  <img src={preview} alt="" style={{ width: '100%', height: 'auto' }} />
                ) : null}
                <h3>{input.title}</h3>
                <p>{input.body}</p>
                <p>
                  Hedef ·{' '}
                  {input.targetScope === 'custom'
                    ? provinces
                        .filter((p) => input.targetProvinces.includes(p.id))
                        .map((p) => p.name)
                        .join(', ')
                    : [
                        provinces.find((p) => p.id === input.provinceId)?.name,
                        districts.find((d) => d.id === input.districtId)?.name,
                      ]
                        .filter(Boolean)
                        .join(' / ') || t.businessRegion}
                </p>
                <small>
                  Elle yönetilen reklamı yayın sonunda kapatın. Tıklamalar gerçekleşmiş ziyaret
                  sayılmaz.
                </small>
              </article>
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
                <button
                  type="button"
                  className="ss-button ss-button--secondary"
                  onClick={() => setFormOpen(false)}
                >
                  {t.cancel}
                </button>
              </div>
            </fieldset>
          </form>
        </DetailDrawer>
      ) : null}
      {loadError ? (
        <Panel>
          <PanelBody>
            <ErrorBlock
              title={loadError}
              actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
            />
          </PanelBody>
        </Panel>
      ) : loading ? (
        <p role="status">{t.loading}</p>
      ) : ads === null ? null : !ads.length ? (
        <Panel>
          <PanelBody>
            <EmptyBlock title={t.empty} />
          </PanelBody>
        </Panel>
      ) : (
        ads.map((ad) => (
          <Panel key={ad.publicId}>
            <PanelBody>
              {ad.imageUrl ? (
                <img
                  className={styles.image}
                  src={ad.imageUrl}
                  alt={ad.title}
                  loading="lazy"
                  decoding="async"
                />
              ) : null}
              <h2 className="ss-row__title">{ad.title}</h2>
              <p className="ss-row__meta">
                {ad.organizationProfilePublicId
                  ? `${ad.organizationName} · ${ad.active ? t.active : t.inactive}`
                  : `${t.noBusiness} · ${ad.active ? t.active : t.inactive}`}
              </p>
              {ad.targetUrl ? (
                <p className="ss-row__meta">
                  <a href={ad.targetUrl} target="_blank" rel="noopener">
                    {ad.targetUrl}
                  </a>
                </p>
              ) : null}
              <p className={styles.body}>{ad.body}</p>
              <p className="ss-row__meta">
                {ad.targetScope === 'district' ? t.district : t.province}
                {ad.regionLabel ? ` · ${ad.regionLabel}` : ''}
              </p>
              {ad.performance ? (
                <AdminAdReport
                  locale={locale}
                  ad={{
                    ...ad.performance,
                    publicId: ad.publicId,
                    title: ad.title,
                    source: 'manual',
                    status: ad.active ? 'active' : 'inactive',
                    endsAt: null,
                  }}
                />
              ) : null}
              {canManage ? (
                <button
                  type="button"
                  className="ss-button ss-button--secondary"
                  disabled={busy}
                  onClick={() => {
                    setEditing(ad.publicId);
                    setInput({
                      organizationProfilePublicId: ad.organizationProfilePublicId ?? null,
                      title: ad.title,
                      body: ad.body,
                      targetScope: ad.targetScope,
                      provinceId: ad.provinceId,
                      districtId: ad.districtId,
                      targetProvinces: ad.targetProvinces ?? [],
                      targetUrl: ad.targetUrl ?? null,
                      active: ad.active,
                    });
                    setFile(null);
                    setFileKey((key) => key + 1);
                    setSaved(false);
                    setError('');
                    setFormOpen(true);
                  }}
                >
                  {t.edit}
                </button>
              ) : null}
              {canManage && !ad.active ? (
                <button
                  type="button"
                  className="ss-button ss-button--danger"
                  disabled={busy}
                  onClick={() => {
                    setDeleteError('');
                    setDeleting(ad);
                  }}
                >
                  {t.deleteAd}
                </button>
              ) : null}
            </PanelBody>
          </Panel>
        ))
      )}
    </div>
  );
}
