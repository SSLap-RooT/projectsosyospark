'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  apiErrorResponseSchema,
  editorialAiDiagnosticSchema,
  editorialAdminListSchema,
  editorialAiSettingsSchema,
  editorialArticleSchema,
  editorialCategories,
  type EditorialArticle,
  type EditorialAiSettings,
  type EditorialCategory,
  type Province,
} from '@sosyospark/contracts';
import { AuthApiError, listProvinces } from '../auth/api';
import type { Locale } from '../locale';
import { EditorialAgentsPanel, editorialAgentError } from './editorial-agents-panel';
import { editorialAdminCopy, editorialCategoryNames } from './editorial-copy';
import {
  EditorialSettingsPanel,
  editorialSettingsCopy,
  editorialReviewMessage,
} from './editorial-settings-panel';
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
    const { code, message, requestId, fieldErrors, details } = result.data;
    throw new AuthApiError({
      code,
      message,
      requestId,
      status: response.status,
      ...(fieldErrors ? { fieldErrors } : {}),
      ...(details ? { details } : {}),
    });
  }
  return data;
}

function message(error: unknown, locale: Locale) {
  const t = editorialAdminCopy[locale];
  const ai = editorialSettingsCopy[locale];
  if (!(error instanceof Error)) return t.error;
  if (error instanceof AuthApiError && error.code === 'EDITORIAL_RULES_REJECTED') {
    const diagnostic = editorialAiDiagnosticSchema.safeParse({
      ...error.details,
      code: error.code,
    });
    if (diagnostic.success) {
      const reason = editorialReviewMessage(diagnostic.data, locale);
      if (reason) return reason;
    }
  }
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
    case 'EDITORIAL_STORY_ALREADY_PUBLISHED':
      return t.storyAlreadyPublished;
    case 'EDITORIAL_UPDATE_CONFLICT':
      return t.conflict;
    case 'EDITORIAL_SOURCE_HOST_NOT_ALLOWED':
      return t.notAllowed;
    case 'EDITORIAL_SOURCE_NO_ARTICLE':
      return t.noArticle;
    case 'EDITORIAL_SOURCE_IMAGE_MISSING':
      return ai.sourceImageMissing;
    case 'EDITORIAL_SOURCE_IMAGE_UNAVAILABLE':
      return ai.sourceImageUnavailable;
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
      return t.setup;
    case 'EDITORIAL_AI_DISABLED':
      return t.directDisabled;
    case 'EDITORIAL_RULES_REJECTED':
      return ai.rejected;
    case 'EDITORIAL_OPENROUTER_KEY':
    case 'EDITORIAL_PROVIDER_KEY':
    case 'EDITORIAL_KEY_UNREADABLE':
      return ai.keyError;
    case 'EDITORIAL_OPENROUTER_BALANCE':
    case 'EDITORIAL_PROVIDER_BALANCE':
      return ai.balance;
    case 'EDITORIAL_PROVIDER_MODEL_UNLISTED':
      return ai.modelUnlisted;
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
    case 'EDITORIAL_REVIEW_INVALID':
      return ai.reviewResponse;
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
  const configured =
    settings &&
    Boolean(settings.hasApiKey && settings.publisherUsername && settings.sourceHosts.length);
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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
          save={(input) => request('/settings', 'PATCH', input)}
          testConnection={(input) => request('/settings/test', 'POST', input)}
          errorMessage={describeError}
        />
      ) : null}
      {settings && configured ? (
        <ManualEditorialPanel
          locale={locale}
          provinces={provinces}
          directEnabled={settings.enabled}
          onSaved={(article) =>
            setItems((previous) => [
              article,
              ...previous.filter((entry) => entry.publicId !== article.publicId),
            ])
          }
        />
      ) : configured === false ? (
        <p className={styles.hint}>{t.setup}</p>
      ) : null}
      {settings ? (
        <EditorialAgentsPanel
          locale={locale}
          settings={settings}
          provinces={provinces}
          request={request}
          errorMessage={describeError}
        />
      ) : null}
      {configured === null && !error ? <p role="status">{t.loading}</p> : null}
      {error ? (
        <p role="alert" className={styles.error}>
          {error}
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

function ManualEditorialPanel({
  locale,
  provinces,
  directEnabled,
  onSaved,
}: {
  locale: Locale;
  provinces: Province[];
  directEnabled: boolean;
  onSaved: (article: EditorialArticle) => void;
}) {
  const t = editorialAdminCopy[locale];
  const [article, setArticle] = useState<EditorialArticle | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function saveArticle(path: string, method: 'POST' | 'PATCH', input: unknown) {
    setBusy(true);
    setError('');
    try {
      const saved = editorialArticleSchema.parse(await request(path, method, input));
      setArticle(saved);
      onSaved(saved);
    } catch (cause) {
      setError(message(cause, locale));
    } finally {
      setBusy(false);
    }
  }

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const publish = directEnabled && submitter?.getAttribute('value') === 'publish';
    setArticle(null);
    void saveArticle('/import', 'POST', {
      sourceUrl: fields.get('sourceUrl'),
      provinceId: fields.get('provinceId'),
      category: fields.get('category'),
      publish,
      ...(!publish ? { manual: true } : {}),
    });
  }

  return (
    <section className={styles.aiSettings} aria-labelledby="editorial-manual-title">
      <h3 id="editorial-manual-title">{t.manual}</h3>
      <form className={styles.form} onSubmit={prepare}>
        <label className={styles.field}>
          {t.link}
          <input type="url" name="sourceUrl" required maxLength={2048} />
        </label>
        <div className={styles.aiSettingsModels}>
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
        </div>
        <div className={styles.actions}>
          <button type="submit" className="ss-button ss-button--secondary" disabled={busy}>
            {busy && !article ? t.busy : t.draft}
          </button>
          {directEnabled ? (
            <button
              type="submit"
              value="publish"
              className="ss-button ss-button--primary"
              disabled={busy}
            >
              {t.auto}
            </button>
          ) : null}
        </div>
      </form>
      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}
      {article ? (
        <div className={styles.form}>
          <p role="status" className={styles.success}>
            {article.status === 'published' ? t.published : t.draftReady}
          </p>
          <EditorialArticleImage article={article} locale={locale} />
          <h4>{article.title}</h4>
          <p>{article.summary}</p>
          <p className={styles.previewBody}>{article.body}</p>
          {article.status === 'published' ? (
            <Link className="ss-link" href={`/haberler/${article.slug}`}>
              {t.viewArticle}
            </Link>
          ) : (
            <button
              type="button"
              className="ss-button ss-button--primary"
              disabled={busy}
              onClick={() =>
                void saveArticle(`/${article.publicId}`, 'PATCH', {
                  title: article.title,
                  summary: article.summary,
                  body: article.body,
                  category: article.category,
                  status: 'published',
                  expectedVersion: article.version,
                  manual: true,
                })
              }
            >
              {busy ? t.publishing : t.publish}
            </button>
          )}
        </div>
      ) : null}
    </section>
  );
}

function EditorialArticleImage({ article, locale }: { article: EditorialArticle; locale: Locale }) {
  if (!article.imageUrl) return null;
  const t = editorialSettingsCopy[locale];
  return (
    <figure className={styles.aiPreview}>
      <img src={article.imageUrl} alt="" loading="lazy" width={640} height={360} />
      {article.imageGenerated !== undefined ? (
        <figcaption className={styles.hint}>
          {article.imageGenerated ? t.preview : t.sourceImage}
        </figcaption>
      ) : null}
    </figure>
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
    const status = fields.get('status');
    setBusy(true);
    setError('');
    try {
      const updated = editorialArticleSchema.parse(
        await request(`/${article.publicId}`, 'PATCH', {
          title: fields.get('title'),
          summary: fields.get('summary'),
          body: fields.get('body'),
          category: fields.get('category') as EditorialCategory,
          status,
          expectedVersion: article.version,
          ...(status === 'published' ? { manual: true } : {}),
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
      <EditorialArticleImage article={article} locale={locale} />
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
