'use client';

import { UploadGuidance } from '../uploads/upload-guidance';

import type {
  OrganizationDocument,
  OrganizationDocumentType,
  OrganizationManage,
} from '@sosyospark/contracts';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { formatDate, formatFileSize } from '../../components/format';
import { IconDocument, IconExternalLink, IconImage } from '../../components/icons';
import { StatusBadge } from '../../components/status-badge';
import {
  ErrorBlock,
  InlineAlert,
  Note,
  Panel,
  PanelBody,
  PanelHead,
  RetryButton,
  RowSkeleton,
} from '../../components/ui';
import { clearClientSession } from '../auth/client-session';
import { getMessages, type Locale } from '../locale';
import {
  fetchManage,
  fetchOrganizationDocuments,
  OrganizationsApiError,
  submitOrganization,
  updateOrganization,
  updateOrganizationProfile,
  uploadOrganizationDocument,
  uploadOrganizationLogo,
} from '../organizations/organizations-api';
import { applicationCopy } from './operator-application-copy';

export function OperatorApplicationPage({
  locale,
  publicId,
}: {
  locale: Locale;
  publicId: string;
}) {
  const t = applicationCopy[locale];
  const messages = getMessages(locale);
  const router = useRouter();
  const [item, setItem] = useState<OrganizationManage | null>(null);
  const [documents, setDocuments] = useState<OrganizationDocument[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [logoVersion, setLogoVersion] = useState(0);
  const [identityDirty, setIdentityDirty] = useState(false);

  const load = useCallback(async () => {
    setLoadFailed(false);
    try {
      const [organization, docs] = await Promise.all([
        fetchManage(publicId),
        fetchOrganizationDocuments(publicId),
      ]);
      setItem(organization);
      setDocuments(docs);
    } catch {
      setLoadFailed(true);
    }
  }, [publicId]);
  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<unknown>, success: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(success);
    } catch (caught) {
      const code = caught instanceof OrganizationsApiError ? caught.code : '';
      setError(
        code === 'ORGANIZATION_REQUIRED_DOCUMENT_MISSING' || code === 'ORGANIZATION_LOGO_REQUIRED'
          ? t.requiredError
          : code.includes('TOO_LARGE')
            ? t.documentTooLarge
            : t.error,
      );
    } finally {
      setBusy(false);
    }
  }

  if (loadFailed)
    return (
      <div className="ss-page">
        <ErrorBlock
          title={t.loadError}
          actions={<RetryButton label={t.retry} onClick={() => void load()} />}
        />
      </div>
    );
  if (!item)
    return (
      <div className="ss-page">
        <Panel>
          <RowSkeleton count={4} />
        </Panel>
      </div>
    );
  const profile =
    item.profiles.find((entry) => entry.viewerRole === 'owner') ??
    item.profiles.find((entry) => entry.viewerRole);
  if (!profile) return <ErrorBlock title={t.loadError} />;
  const canEdit =
    (profile.viewerRole === 'owner' || profile.viewerRole === 'admin') &&
    ['draft', 'rejected', 'changes_requested'].includes(item.status);
  const canUpload =
    canEdit ||
    ((profile.viewerRole === 'owner' || profile.viewerRole === 'admin') &&
      item.status === 'pending_approval');
  const requiredType = item.type === 'business' ? 'tax_certificate' : 'official_authorization';
  const documentReady = documents.some(
    (doc) => doc.documentType === requiredType && ['pending', 'accepted'].includes(doc.status),
  );

  const ready = Boolean(profile.logoUrl) && documentReady;
  const progress =
    Number(!identityDirty) +
    Number(Boolean(profile.logoUrl)) +
    Number(documentReady) +
    Number(item.status === 'pending_approval');
  async function saveIdentity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) return;
    const data = new FormData(event.currentTarget);
    await run(async () => {
      await updateOrganization(publicId, {
        legalName: String(data.get('legalName') ?? ''),
        ...(data.get('registrationNumber')
          ? { registrationNumber: String(data.get('registrationNumber')) }
          : {}),
        ...(data.get('taxNumber') ? { taxNumber: String(data.get('taxNumber')) } : {}),
      });
      const result = await updateOrganizationProfile(publicId, profile.publicId, {
        displayName: String(data.get('displayName') ?? ''),
        addressText: String(data.get('addressText') ?? ''),
        publicPhone: String(data.get('publicPhone') ?? ''),
        publicEmail: String(data.get('publicEmail') ?? '') || null,
        websiteUrl: String(data.get('websiteUrl') ?? '') || null,
        description: String(data.get('description') ?? '') || null,
      });
      setItem(result);
      setIdentityDirty(false);
      clearClientSession();
      router.refresh();
    }, t.saved);
  }

  async function uploadLogo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const field = form.elements.namedItem('logo');
    const file = field instanceof HTMLInputElement ? field.files?.[0] : null;
    if (
      !(file instanceof File) ||
      !file.size ||
      file.size > 5 * 1024 * 1024 ||
      !['image/jpeg', 'image/png'].includes(file.type)
    ) {
      setError(t.invalidLogo);
      return;
    }
    await run(async () => {
      setItem(await uploadOrganizationLogo(publicId, file));
      setLogoVersion((value) => value + 1);
      form.reset();
    }, t.logoSaved);
  }

  async function uploadDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const field = form.elements.namedItem('document');
    const file = field instanceof HTMLInputElement ? field.files?.[0] : null;
    if (
      !(file instanceof File) ||
      !file.size ||
      !['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)
    ) {
      setError(t.invalidDocument);
      return;
    }
    await run(async () => {
      setDocuments(
        await uploadOrganizationDocument({
          publicId,
          documentType: String(data.get('documentType')) as OrganizationDocumentType,
          file,
        }),
      );
      form.reset();
    }, t.uploaded);
  }

  return (
    <div className="ss-page operator-application">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.title}</h1>
          <p className="ss-head__lead">{item.status === 'pending_approval' ? t.pending : t.lead}</p>
        </div>
        <StatusBadge status={item.status} messages={messages} />
      </header>
      {locale === 'tr' && (canEdit || item.status === 'pending_approval') ? (
        <p>
          <strong>{progress}/4 adım tamamlandı</strong> ·{' '}
          {item.status === 'pending_approval' ? (
            'İncelemede'
          ) : identityDirty ? (
            <a href="#application-details">Değişiklikleri kaydet</a>
          ) : !profile.logoUrl ? (
            <a href="#application-logo">Logonu yükle</a>
          ) : !documentReady ? (
            <a href="#application-document">{t[requiredType]} yükle</a>
          ) : profile.viewerRole === 'owner' ? (
            <a href="#application-review">Başvurunu incelemeye gönder</a>
          ) : (
            'Hesap sahibinin göndermesi bekleniyor'
          )}
        </p>
      ) : null}
      {item.status === 'changes_requested' || item.status === 'rejected' ? (
        <Note>
          {item.status === 'rejected' ? t.rejected : t.changes}
          {item.rejectionReason ? <p>{item.rejectionReason}</p> : null}
        </Note>
      ) : null}
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}
      <Panel>
        <span id="application-details" />
        <PanelHead title={`1. ${t.identity}`} />
        <PanelBody>
          <form
            className="ss-form ss-form--wide"
            onChange={() => setIdentityDirty(true)}
            onSubmit={(event) => void saveIdentity(event)}
          >
            <fieldset className="ss-fieldset" disabled={!canEdit || busy}>
              <div className="ss-form__grid ss-form__grid--2">
                <label className="ss-label">
                  {t.legalName}
                  <input
                    name="legalName"
                    defaultValue={item.legalName}
                    required
                    minLength={2}
                    maxLength={160}
                    autoComplete="organization"
                  />
                </label>
                <label className="ss-label">
                  {t.displayName}
                  <input
                    name="displayName"
                    defaultValue={profile.displayName}
                    required
                    minLength={2}
                    maxLength={160}
                  />
                </label>
                <label className="ss-label ss-form__span">
                  {t.address}
                  <textarea
                    name="addressText"
                    defaultValue={profile.addressText ?? ''}
                    required
                    maxLength={500}
                    rows={2}
                    autoComplete="street-address"
                  />
                </label>
                <label className="ss-label">
                  {t.registrationNumber}
                  <input
                    name="registrationNumber"
                    defaultValue={item.registrationNumber ?? ''}
                    minLength={2}
                    maxLength={80}
                  />
                </label>
                {item.type === 'business' ? (
                  <label className="ss-label">
                    {t.taxNumber}
                    <input name="taxNumber" minLength={4} maxLength={64} autoComplete="off" />
                  </label>
                ) : null}
                <label className="ss-label">
                  {t.email}
                  <input name="publicEmail" type="email" defaultValue={profile.publicEmail ?? ''} />
                </label>
                <label className="ss-label">
                  {t.website}
                  <input name="websiteUrl" type="url" defaultValue={profile.websiteUrl ?? ''} />
                </label>
                <label className="ss-label ss-form__span">
                  {t.description}
                  <textarea
                    name="description"
                    rows={3}
                    maxLength={2000}
                    defaultValue={profile.description ?? ''}
                  />
                </label>
                <label className="ss-label">
                  {t.contact}
                  <input
                    name="publicPhone"
                    type="tel"
                    defaultValue={profile.publicPhone ?? ''}
                    maxLength={40}
                    autoComplete="tel"
                  />
                </label>
                <label className="ss-label">
                  {t.location}
                  <input value={`${profile.province.name} / ${profile.district.name}`} readOnly />
                </label>
              </div>
            </fieldset>
            {canEdit ? (
              <div className="ss-form__actions">
                <button type="submit" className="ss-button ss-button--secondary" disabled={busy}>
                  {t.save}
                </button>
              </div>
            ) : null}
          </form>
        </PanelBody>
      </Panel>
      <Panel>
        <span id="application-logo" />
        <PanelHead title={`2. ${t.logo}`} description={t.logoHelp} />
        <PanelBody>
          <div className="operator-application__logo">
            {profile.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/api/v1/organizations/${publicId}/logo?v=${logoVersion}`}
                alt={t.logo}
                width={96}
                height={96}
              />
            ) : (
              <span className="operator-application__logo-empty" aria-hidden="true">
                <IconImage size={32} />
              </span>
            )}
            {canUpload ? (
              <form className="ss-form" onSubmit={(event) => void uploadLogo(event)}>
                <label className="ss-label">
                  {t.logo}
                  <input
                    type="file"
                    name="logo"
                    accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                    required
                    disabled={busy}
                  />
                </label>
                <UploadGuidance kind="avatar" locale={locale} />
                <div className="ss-form__actions">
                  <button type="submit" className="ss-button ss-button--secondary" disabled={busy}>
                    {t.logoSave}
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        </PanelBody>
      </Panel>
      <Panel>
        <span id="application-document" />
        <PanelHead
          title={`3. ${t.documents}`}
          description={item.type === 'business' ? t.requiredBusiness : t.requiredInstitution}
        />
        <PanelBody>
          <p className="ss-form__note">{t.documentHelp}</p>
        </PanelBody>
        {documents.length ? (
          <ul className="ss-rows">
            {documents.map((doc) => (
              <li key={doc.publicId}>
                <div className="ss-row">
                  <div className="ss-row__main">
                    <span className="ss-row__title">
                      <IconDocument size={16} /> {t[doc.documentType]}
                    </span>
                    <span className="ss-row__meta">
                      {formatFileSize(doc.sizeBytes)} · {formatDate(doc.createdAt, locale)}
                    </span>
                    {doc.rejectionReason ? (
                      <span className="ss-row__meta">{doc.rejectionReason}</span>
                    ) : null}
                  </div>
                  <div className="ss-row__aside">
                    <StatusBadge status={doc.status} messages={messages} />
                    <a
                      href={`/api/v1/organizations/${publicId}/documents/${doc.publicId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ss-button ss-button--secondary ss-button--sm"
                      aria-label={`${t.open}: ${t[doc.documentType]}`}
                    >
                      <IconExternalLink size={16} />
                      {t.open}
                    </a>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <PanelBody>
            <p className="ss-form__note">{t.noDocuments}</p>
          </PanelBody>
        )}
        {canUpload ? (
          <PanelBody>
            <form className="ss-form" onSubmit={(event) => void uploadDocument(event)}>
              <label className="ss-label">
                {t.documentType}
                <select name="documentType" defaultValue={requiredType} disabled={busy}>
                  {(
                    [
                      'tax_certificate',
                      'official_authorization',
                      'registration_document',
                      'other',
                    ] as const
                  ).map((type) => (
                    <option key={type} value={type}>
                      {t[type]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ss-label">
                {t.documentFile}
                <input
                  name="document"
                  type="file"
                  accept="application/pdf,image/jpeg,image/png"
                  required
                  disabled={busy}
                />
              </label>
              <UploadGuidance kind="document" locale={locale} />
              <div className="ss-form__actions">
                <button type="submit" className="ss-button ss-button--secondary" disabled={busy}>
                  {t.upload}
                </button>
              </div>
            </form>
          </PanelBody>
        ) : null}
      </Panel>
      {canEdit && profile.viewerRole === 'owner' ? (
        <Panel>
          <span id="application-review" />
          <PanelHead title={`4. ${t.review}`} description={t.ready} />
          <PanelBody>
            {!ready ? <p className="ss-form__note">{t.missing}</p> : null}
            {identityDirty ? <p className="ss-form__note">{t.unsaved}</p> : null}
            <div className="ss-form__actions">
              <button
                type="button"
                className="ss-button ss-button--primary"
                disabled={busy || !ready || identityDirty}
                onClick={() =>
                  void run(async () => {
                    setItem(await submitOrganization(publicId));
                    clearClientSession();
                    router.refresh();
                  }, t.submitted)
                }
              >
                {t.submit}
              </button>
            </div>
          </PanelBody>
        </Panel>
      ) : null}
    </div>
  );
}
