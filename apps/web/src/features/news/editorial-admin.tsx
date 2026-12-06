'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  apiErrorResponseSchema,
  editorialAdminListSchema,
  editorialAiSettingsSchema,
  editorialArticleSchema,
  editorialCategories,
  type EditorialArticle,
  type EditorialAiSettings,
  type EditorialCategory,
  type EditorialModelCatalog,
  type EditorialModelCatalogRequest,
  type Province,
} from '@sosyospark/contracts';
import { AuthApiError, listProvinces } from '../auth/api';
import type { Locale } from '../locale';
import { EditorialAgentsPanel, editorialAgentError } from './editorial-agents-panel';
import { editorialAdminCopy, editorialCategoryNames } from './editorial-copy';
import { EditorialSettingsPanel, editorialSettingsCopy } from './editorial-settings-panel';
import styles from './news.module.css';

async function request(path: string, method = 'GET', body?: unknown) {
  const response = await fetch(`/api/v1/admin/editorial-news${path}`, {
    credentials: 'include',
    cache: 'no-store',
    method,
    ...(body
      ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  });
  const data: unknown = await response.json();
  if (!response.ok) {
    const result = apiErrorResponseSchema.safeParse(data);
    if (!result.success) throw new Error('EDITORIAL_ERROR');
    const { code, message, requestId, fieldErrors } = result.data;
    throw new AuthApiError({
      code,
      message,
      requestId,
      status: response.status,
      ...(fieldErrors ? { fieldErrors } : {}),
    });
  }
  return data;
}

function loadModels(input: EditorialModelCatalogRequest) {
  return request('/settings/models', 'POST', input);
}

function message(error: unknown, locale: Locale) {
  const t = editorialAdminCopy[locale];
  const ai = editorialSettingsCopy[locale];
  if (!(error instanceof Error)) return t.error;
  if (error instanceof AuthApiError && error.code === 'VALIDATION_FAILED') {
    const fields = new Set(
      Object.keys(error.fieldErrors ?? {}).map((field) => field.split('.')[0]),
    );
    const hints = {
      apiBaseUrl: ai.endpointError,
      apiKey: ai.keyInvalid,
      textModel: ai.modelInvalid(ai.textModel),
      imageModel: ai.modelInvalid(ai.imageModel),
      rules: ai.rulesInvalid,
      publisherUsername: ai.publisherError,
      sourceHosts: ai.sourceInvalid,
      sourceUrl: ai.linkInvalid,
    };
    return (
      Object.entries(hints)
        .filter(([field]) => fields.has(field))
        .map(([, hint]) => hint)
        .join(' ') || ai.inputInvalid
    );
  }
  const code = error instanceof AuthApiError ? error.code : error.message;
  const agentError = editorialAgentError(code, locale);
  if (agentError) return agentError;
  switch (code) {
    case 'EDITORIAL_SOURCE_ALREADY_IMPORTED':
      return t.duplicate;
    case 'EDITORIAL_UPDATE_CONFLICT':
      return t.conflict;
    case 'EDITORIAL_SOURCE_HOST_NOT_ALLOWED':
      return t.notAllowed;
    case 'EDITORIAL_SOURCE_NO_ARTICLE':
      return t.noArticle;
    case 'EDITORIAL_IMPORT_BUSY':
    case 'EDITORIAL_PROVIDER_BUSY':
      return ai.providerBusy;
    case 'EDITORIAL_SOURCE_ADDRESS_NOT_ALLOWED':
    case 'EDITORIAL_SOURCE_UNAVAILABLE':
    case 'EDITORIAL_SOURCE_UNREADABLE':
    case 'EDITORIAL_SOURCE_TOO_LARGE':
    case 'EDITORIAL_SOURCE_REDIRECT_LIMIT':
      return ai.sourceUnavailable;
    case 'EDITORIAL_IMPORT_NOT_CONFIGURED':
    case 'EDITORIAL_AI_DISABLED':
      return t.setup;
    case 'EDITORIAL_RULES_REJECTED':
      return ai.rejected;
    case 'EDITORIAL_OPENROUTER_KEY':
    case 'EDITORIAL_PROVIDER_KEY':
    case 'EDITORIAL_KEY_UNREADABLE':
      return ai.keyError;
    case 'EDITORIAL_PROVIDER_ACCOUNT_AUTH':
      return ai.accountAuth;
    case 'EDITORIAL_PROVIDER_AUTH':
      return ai.modelAuth;
    case 'EDITORIAL_PROVIDER_ACCESS':
      return ai.modelAccess;
    case 'EDITORIAL_OPENROUTER_BALANCE':
    case 'EDITORIAL_PROVIDER_BALANCE':
      return ai.balance;
    case 'EDITORIAL_PROVIDER_MODEL_UNLISTED':
      return ai.modelUnlisted;
    case 'EDITORIAL_PROVIDER_MODEL_UNAVAILABLE':
      return ai.modelUnavailable;
    case 'EDITORIAL_PROVIDER_MODEL_INCOMPATIBLE':
      return ai.modelIncompatible;
    case 'EDITORIAL_MODEL_CATALOG_UNAVAILABLE':
      return ai.catalogUnavailable;
    case 'EDITORIAL_MODEL_CATALOG_KEY_REQUIRED':
      return ai.catalogKey;
    case 'EDITORIAL_ENDPOINT_INVALID':
    case 'EDITORIAL_ENDPOINT_NOT_ALLOWED':
    case 'EDITORIAL_ENDPOINT_UNREACHABLE':
    case 'EDITORIAL_ENDPOINT_REDIRECT':
      return ai.endpointError;
    case 'EDITORIAL_ENDPOINT_KEY_REQUIRED':
      return ai.endpointKey;
    case 'EDITORIAL_PUBLISHER_NOT_FOUND':
    case 'EDITORIAL_PUBLISHER_RESTRICTED':
      return ai.publisherError;
    case 'EDITORIAL_SETTINGS_CONFLICT':
      return ai.changed;
    case 'EDITORIAL_IMAGE_UNAVAILABLE':
      return ai.imageError;
    case 'EDITORIAL_AI_UNAVAILABLE':
      return ai.aiError;
    default:
      return t.error;
  }
}

function Categories({ locale }: { locale: Locale }) {
  return editorialCategories.map((key) => (
    <option key={key} value={key}>
      {editorialCategoryNames[locale][key]}
    </option>
  ));
}

export function EditorialAdmin({ locale }: { locale: Locale }) {
  const t = editorialAdminCopy[locale];
  const describeError = useCallback((cause: unknown) => message(cause, locale), [locale]);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [items, setItems] = useState<EditorialArticle[]>([]);
  const [settings, setSettings] = useState<EditorialAiSettings | null>(null);
  const [savedModelCatalog, setSavedModelCatalog] = useState<EditorialModelCatalog>();
  const configured =
    settings &&
    Boolean(
      settings.enabled &&
      settings.hasApiKey &&
      settings.publisherUsername &&
      settings.sourceHosts.length,
    );
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    void Promise.all([request(''), request('/settings'), listProvinces()])
      .then(([raw, config, regions]) => {
        if (!active) return;
        const page = editorialAdminListSchema.parse(raw);
        setSettings(editorialAiSettingsSchema.parse(config));
        setItems(page.items);
        setCursor(page.nextCursor);
        setProvinces(regions.provinces);
      })
      .catch((cause) => {
        if (active) setError(message(cause, locale));
      });
    return () => {
      active = false;
    };
  }, [locale]);

  async function importArticle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const article = editorialArticleSchema.parse(
        await request('/import', 'POST', {
          sourceUrl: fields.get('sourceUrl'),
          provinceId: fields.get('provinceId'),
          category: fields.get('category'),
          publish: fields.has('publish'),
        }),
      );
      setItems((previous) => [
        article,
        ...previous.filter((entry) => entry.publicId !== article.publicId),
      ]);
      setSuccess(t.success);
      form.reset();
    } catch (cause) {
      setError(message(cause, locale));
    } finally {
      setBusy(false);
    }
  }

  async function loadMore() {
    if (!cursor) return;
    setBusy(true);
    setError('');
    try {
      const page = editorialAdminListSchema.parse(
        await request(`?cursor=${encodeURIComponent(cursor)}`),
      );
      setItems((previous) => [
        ...previous,
        ...page.items.filter((item) => !previous.some((entry) => entry.publicId === item.publicId)),
      ]);
      setCursor(page.nextCursor);
    } catch (cause) {
      setError(message(cause, locale));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.panel}>
      <h2>{t.heading}</h2>
      {settings ? (
        <EditorialSettingsPanel
          settings={settings}
          locale={locale}
          onSaved={setSettings}
          onSavedCatalog={setSavedModelCatalog}
          loadModels={loadModels}
          save={(input) => request('/settings', 'PATCH', input)}
          testConnection={(input) => request('/settings/test', 'POST', input)}
          errorMessage={describeError}
        />
      ) : null}
      {settings ? (
        <EditorialAgentsPanel
          locale={locale}
          settings={settings}
          provinces={provinces}
          modelCatalog={savedModelCatalog}
          request={request}
          errorMessage={describeError}
        />
      ) : null}
      <p className={styles.hint}>{configured === false ? t.setup : t.info}</p>
      {configured === null && !error ? <p role="status">{t.loading}</p> : null}
      {configured ? (
        <form className={styles.form} onSubmit={importArticle}>
          <label className={styles.field}>
            {t.link}
            <input type="url" name="sourceUrl" required maxLength={2048} />
          </label>
          <label className={styles.field}>
            {t.province}
            <select name="provinceId" defaultValue="" required>
              <option value="">{t.select}</option>
              {provinces.map((province) => (
                <option key={province.id} value={province.id}>
                  {province.name}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            {t.category}
            <select name="category">
              <Categories locale={locale} />
            </select>
          </label>
          <label className={styles.check}>
            <input type="checkbox" name="publish" />
            {t.auto}
          </label>
          <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
            {busy ? t.busy : t.draft}
          </button>
        </form>
      ) : null}
      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}
      {success ? (
        <p role="status" className={styles.success}>
          {success}
        </p>
      ) : null}
      {configured !== null && !items.length ? <p>{t.missing}</p> : null}
      {items.map((article) => (
        <Editor
          key={`${article.publicId}:${article.version}`}
          article={article}
          locale={locale}
          onSaved={(updated) =>
            setItems((previous) =>
              previous.map((entry) => (entry.publicId === updated.publicId ? updated : entry)),
            )
          }
        />
      ))}
      {cursor ? (
        <button
          className="ss-button ss-button--secondary"
          type="button"
          onClick={loadMore}
          disabled={busy}
        >
          {t.more}
        </button>
      ) : null}
    </section>
  );
}

function Editor({
  article,
  locale,
  onSaved,
}: {
  article: EditorialArticle;
  locale: Locale;
  onSaved: (article: EditorialArticle) => void;
}) {
  const t = editorialAdminCopy[locale];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const updated = editorialArticleSchema.parse(
        await request(`/${article.publicId}`, 'PATCH', {
          title: fields.get('title'),
          summary: fields.get('summary'),
          body: fields.get('body'),
          category: fields.get('category') as EditorialCategory,
          status: fields.get('status'),
          expectedVersion: article.version,
        }),
      );
      onSaved(updated);
    } catch (cause) {
      setError(message(cause, locale));
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className={styles.item}>
      <summary>
        {article.title} · {article.provinceName} · {t.statuses[article.status]}
      </summary>
      {article.imageUrl ? (
        <figure className={styles.aiPreview}>
          <img src={article.imageUrl} alt="" loading="lazy" width={640} height={360} />
          <figcaption className={styles.hint}>{editorialSettingsCopy[locale].preview}</figcaption>
        </figure>
      ) : null}
      {article.publisherUsername ? (
        <p className={styles.hint}>@{article.publisherUsername}</p>
      ) : null}
      <p>
        <a href={article.sourceUrl} target="_blank" rel="noopener noreferrer">
          {t.source} · {article.sourceName}
        </a>
      </p>
      {article.status === 'published' ? (
        <p>
          <Link href={`/haberler/${article.slug}`}>{t.statuses.published}</Link>
        </p>
      ) : null}
      <form className={styles.form} onSubmit={submit}>
        <label className={styles.field}>
          {t.title}
          <input name="title" defaultValue={article.title} required minLength={5} maxLength={140} />
        </label>
        <label className={styles.field}>
          {t.summary}
          <textarea
            name="summary"
            defaultValue={article.summary}
            required
            minLength={20}
            maxLength={320}
            rows={2}
          />
        </label>
        <label className={styles.field}>
          {t.body}
          <textarea
            name="body"
            defaultValue={article.body}
            required
            minLength={50}
            maxLength={6000}
            rows={7}
          />
        </label>
        <label className={styles.field}>
          {t.category}
          <select name="category" defaultValue={article.category}>
            <Categories locale={locale} />
          </select>
        </label>
        <label className={styles.field}>
          {t.status}
          <select name="status" defaultValue={article.status}>
            {Object.entries(t.statuses).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {error ? (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        ) : null}
        <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
          {t.save}
        </button>
      </form>
    </details>
  );
}
