'use client';

import type { ChatBlockedTerm } from '@sosyospark/contracts';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  EmptyBlock,
  ForbiddenBlock,
  InlineAlert,
  Note,
  Panel,
  PanelBody,
  PanelHead,
  RowSkeleton,
  StatusTag,
} from '../../components/ui';
import type { Locale } from '../locale';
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
    duplicate: 'Bu kelime zaten listede.',
    active: 'Aktif',
    inactive: 'Pasif',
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
    duplicate: 'This word is already on the list.',
    active: 'Active',
    inactive: 'Inactive',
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
    duplicate: 'Dieses Wort steht bereits auf der Liste.',
    active: 'Aktiv',
    inactive: 'Inaktiv',
  },
} as const;

export function AdminChatRulesPage({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const labels = adminLabels(locale);
  const [items, setItems] = useState<ChatBlockedTerm[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setItems(await fetchChatBlockedTerms());
      setForbidden(false);
      setError(null);
    } catch (caught) {
      if (caught instanceof AdminApiError && caught.status === 403) setForbidden(true);
      else setError(t.error);
      setItems([]);
    }
  }, [t.error]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (forbidden) {
    return <ForbiddenBlock title={labels.nav.chatRules} description={t.error} />;
  }

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      const term = await createChatBlockedTerm({
        term: String(data.get('term') ?? ''),
        locale: String(data.get('locale') ?? 'tr'),
        active: true,
      });
      setItems((current) => [...(current ?? []), term].sort(byTerm));
      setError(null);
      form.reset();
    } catch (caught) {
      setError(
        caught instanceof AdminApiError && caught.code === 'CHAT_TERM_DUPLICATE'
          ? t.duplicate
          : t.error,
      );
    }
  }

  async function onSave(publicId: string, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      const term = await updateChatBlockedTerm(publicId, {
        term: String(data.get('term') ?? ''),
        locale: String(data.get('locale') ?? 'tr'),
      });
      setItems((current) =>
        (current ?? []).map((item) => (item.publicId === publicId ? term : item)),
      );
      setError(null);
    } catch (caught) {
      setError(
        caught instanceof AdminApiError && caught.code === 'CHAT_TERM_DUPLICATE'
          ? t.duplicate
          : t.error,
      );
    }
  }

  async function onToggle(item: ChatBlockedTerm) {
    try {
      const term = await updateChatBlockedTerm(item.publicId, { active: !item.active });
      setItems((current) =>
        (current ?? []).map((row) => (row.publicId === item.publicId ? term : row)),
      );
      setError(null);
    } catch {
      setError(t.error);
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
                suppressHydrationWarning
              />
            </label>
            <label className="ss-label">
              {t.locale}
              <select className="ss-control" name="locale" defaultValue="tr">
                <option value="tr">Türkçe (tr)</option>
                <option value="en">İngilizce (en)</option>
                <option value="de">Almanca (de)</option>
              </select>
            </label>
          </div>
          <button type="submit" className="ss-button ss-button--primary ss-button--sm">
            {t.add}
          </button>
        </form>
      </PanelBody>
      {items === null ? (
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
                    suppressHydrationWarning
                  />
                  <span className="ss-row__meta">
                    <select
                      className="ss-control ss-control--inline"
                      name="locale"
                      defaultValue={item.locale}
                      aria-label={t.locale}
                    >
                      <option value="tr">Türkçe (tr)</option>
                      <option value="en">İngilizce (en)</option>
                      <option value="de">Almanca (de)</option>
                    </select>
                    <StatusTag>{item.active ? t.active : t.inactive}</StatusTag>
                  </span>
                </div>
                <button type="submit" className="ss-button ss-button--ghost ss-button--sm">
                  {t.save}
                </button>
                <button
                  type="button"
                  className="ss-button ss-button--ghost ss-button--sm"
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
