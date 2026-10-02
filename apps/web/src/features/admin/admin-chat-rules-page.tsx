'use client';

import type { ChatBlockedTerm } from '@sosyospark/contracts';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  EmptyBlock,
  ErrorBlock,
  ForbiddenBlock,
  InlineAlert,
  Note,
  Panel,
  PanelBody,
  PanelHead,
  RetryButton,
  RowSkeleton,
  StatusTag,
} from '../../components/ui';
import { getMessages, type Locale } from '../locale';
import { adminLabels } from './admin-nav';
import {
  AdminApiError,
  createChatBlockedTerm,
  fetchChatBlockedTerms,
  updateChatBlockedTerm,
} from './admin-api';

const copy = {
  tr: {
    lead: 'Yasaklı kelimeleri buradan yönet. Bağlantı, telefon ve 5 saniye bekleme kuralları sistem politikasıdır ve buradan değiştirilemez.',
    term: 'Yasaklı kelime',
    locale: 'Dil',
    add: 'Ekle',
    save: 'Kaydet',
    activate: 'Aktif et',
    deactivate: 'Pasif et',
    empty: 'Henüz yasaklı kelime yok.',
    error: 'İşlem tamamlanamadı.',
    loadError: 'Yasaklı kelimeler yüklenemedi.',
    duplicate: 'Bu kelime zaten listede.',
    active: 'Aktif',
    inactive: 'Pasif',
    languageTr: 'Türkçe',
    languageEn: 'İngilizce',
    languageDe: 'Almanca',
  },
  en: {
    lead: 'Manage blocked words here. Link, phone, and 5-second wait rules are system policy and cannot be changed here.',
    term: 'Blocked word',
    locale: 'Language',
    add: 'Add',
    save: 'Save',
    activate: 'Activate',
    deactivate: 'Deactivate',
    empty: 'No blocked words yet.',
    error: 'The action could not be completed.',
    loadError: 'Blocked words could not be loaded.',
    duplicate: 'This word is already on the list.',
    active: 'Active',
    inactive: 'Inactive',
    languageTr: 'Turkish',
    languageEn: 'English',
    languageDe: 'German',
  },
  de: {
    lead: 'Verwalte gesperrte Wörter hier. Link-, Telefon- und 5-Sekunden-Regeln sind Systempolitik und können hier nicht geändert werden.',
    term: 'Gesperrtes Wort',
    locale: 'Sprache',
    add: 'Hinzufügen',
    save: 'Speichern',
    activate: 'Aktivieren',
    deactivate: 'Deaktivieren',
    empty: 'Noch keine gesperrten Wörter.',
    error: 'Die Aktion konnte nicht abgeschlossen werden.',
    loadError: 'Gesperrte Wörter konnten nicht geladen werden.',
    duplicate: 'Dieses Wort steht bereits auf der Liste.',
    active: 'Aktiv',
    inactive: 'Inaktiv',
    languageTr: 'Türkisch',
    languageEn: 'Englisch',
    languageDe: 'Deutsch',
  },
} as const;

// Dil kodları sözleşmeden gelir; görünen etiketler arayüz diline çevrilir.
const TERM_LOCALES = ['tr', 'en', 'de'] as const;
type TermLocale = (typeof TERM_LOCALES)[number];

export function AdminChatRulesPage({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const labels = adminLabels(locale);
  const messages = getMessages(locale);
  const [items, setItems] = useState<ChatBlockedTerm[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [busy, setBusy] = useState(false);

  const languageLabel = useCallback(
    (value: string) =>
      value === 'tr' ? t.languageTr : value === 'en' ? t.languageEn : t.languageDe,
    [t.languageTr, t.languageEn, t.languageDe],
  );

  const refresh = useCallback(async () => {
    setLoadError(null);
    setError(null);
    try {
      setItems(await fetchChatBlockedTerms());
      setForbidden(false);
    } catch (caught) {
      // Liste boşaltılmaz; hata durumunda "kayıt yok" mesajı yanıltıcı olur.
      if (caught instanceof AdminApiError && caught.status === 403) setForbidden(true);
      else setLoadError(t.loadError);
    }
  }, [t.loadError]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (forbidden) {
    return <ForbiddenBlock title={labels.nav.chatRules} description={t.error} />;
  }

  function errorLabel(caught: unknown): string {
    return caught instanceof AdminApiError && caught.code === 'CHAT_TERM_DUPLICATE'
      ? t.duplicate
      : t.error;
  }

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError(null);
    try {
      const term = await createChatBlockedTerm({
        term: String(data.get('term') ?? ''),
        locale: String(data.get('locale') ?? 'tr'),
        active: true,
      });
      setItems((current) => [...(current ?? []), term].sort(byTerm));
      form.reset();
    } catch (caught) {
      setError(errorLabel(caught));
    } finally {
      setBusy(false);
    }
  }

  async function onSave(publicId: string, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const term = await updateChatBlockedTerm(publicId, {
        term: String(data.get('term') ?? ''),
        locale: String(data.get('locale') ?? 'tr'),
      });
      setItems((current) =>
        (current ?? []).map((item) => (item.publicId === publicId ? term : item)),
      );
    } catch (caught) {
      setError(errorLabel(caught));
    } finally {
      setBusy(false);
    }
  }

  async function onToggle(item: ChatBlockedTerm) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const term = await updateChatBlockedTerm(item.publicId, { active: !item.active });
      setItems((current) =>
        (current ?? []).map((row) => (row.publicId === item.publicId ? term : row)),
      );
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel>
      <PanelHead title={labels.nav.chatRules} />
      <PanelBody>
        <Note>{t.lead}</Note>
        {error ? <InlineAlert>{error}</InlineAlert> : null}
        <form className="ss-form" onSubmit={(event) => void onCreate(event)}>
          <div className="ss-form__grid">
            <label className="ss-label">
              {t.term}
              <input
                className="ss-control"
                name="term"
                required
                minLength={2}
                maxLength={64}
                disabled={busy}
                suppressHydrationWarning
              />
            </label>
            <label className="ss-label">
              {t.locale}
              <select className="ss-control" name="locale" defaultValue="tr" disabled={busy}>
                {TERM_LOCALES.map((code: TermLocale) => (
                  <option key={code} value={code}>
                    {languageLabel(code)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button
            type="submit"
            className="ss-button ss-button--primary ss-button--sm"
            disabled={busy}
          >
            {t.add}
          </button>
        </form>
      </PanelBody>
      {loadError ? (
        <PanelBody>
          <ErrorBlock
            title={loadError}
            actions={<RetryButton label={messages.shell.retry} onClick={() => void refresh()} />}
          />
        </PanelBody>
      ) : items === null ? (
        <PanelBody>
          <RowSkeleton />
        </PanelBody>
      ) : items.length === 0 ? (
        <PanelBody>
          <EmptyBlock title={t.empty} />
        </PanelBody>
      ) : (
        <ul className="ss-rows">
          {items.map((item) => (
            <li key={item.publicId}>
              <form className="ss-row" onSubmit={(event) => void onSave(item.publicId, event)}>
                <div className="ss-row__main">
                  <input
                    className="ss-control"
                    name="term"
                    defaultValue={item.term}
                    required
                    minLength={2}
                    maxLength={64}
                    aria-label={t.term}
                    disabled={busy}
                    suppressHydrationWarning
                  />
                  <span className="ss-row__meta">
                    <select
                      className="ss-control ss-control--inline"
                      name="locale"
                      defaultValue={item.locale}
                      aria-label={t.locale}
                      disabled={busy}
                    >
                      {TERM_LOCALES.map((code: TermLocale) => (
                        <option key={code} value={code}>
                          {languageLabel(code)}
                        </option>
                      ))}
                    </select>
                    <StatusTag tone={item.active ? 'success' : 'neutral'}>
                      {item.active ? t.active : t.inactive}
                    </StatusTag>
                  </span>
                </div>
                <button
                  type="submit"
                  className="ss-button ss-button--ghost ss-button--sm"
                  disabled={busy}
                >
                  {t.save}
                </button>
                <button
                  type="button"
                  className="ss-button ss-button--ghost ss-button--sm"
                  disabled={busy}
                  onClick={() => void onToggle(item)}
                >
                  {item.active ? t.deactivate : t.activate}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function byTerm(a: ChatBlockedTerm, b: ChatBlockedTerm) {
  return a.locale.localeCompare(b.locale) || a.term.localeCompare(b.term);
}
