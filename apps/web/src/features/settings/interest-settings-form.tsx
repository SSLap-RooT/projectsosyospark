'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { MemberInterest } from '@sosyospark/contracts';
import { Button } from '@sosyospark/ui';
import { IconChevronRight } from '../../components/icons';
import type { Locale, Messages } from '../locale';
import { InterestSelectionActions } from '../survey/interest-selection-actions';
import { fetchMemberInterests, updateMemberInterests } from '../survey/survey-api';
import { invalidateRequestCache } from '../auth/client-request-cache';
import styles from './interest-settings.module.css';

export function InterestSettingsForm({ locale, messages }: { locale: Locale; messages: Messages }) {
  const router = useRouter();
  const m = messages.profile;
  const [catalog, setCatalog] = useState<MemberInterest[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [category, setCategory] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  async function load() {
    setError(null);
    try {
      const items = await fetchMemberInterests();
      setCatalog(items);
      setSelected(
        new Set(
          items.filter((item) => item.selected && !item.mandatory).map((item) => item.publicId),
        ),
      );
    } catch {
      setError(m.interestsLoadError);
    }
  }
  useEffect(() => {
    void load(); /* Catalog is initialized once; retries are explicit. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const groups = new Map<string, { name: string; items: MemberInterest[] }>();
  for (const item of catalog ?? []) {
    const group = groups.get(item.categoryPublicId) ?? { name: item.categoryName, items: [] };
    group.items.push(item);
    groups.set(item.categoryPublicId, group);
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!catalog || busy) return;
    setBusy(true);
    setSaved(false);
    setError(null);
    try {
      const items = await updateMemberInterests([...selected]);
      setCatalog(items);
      setSelected(
        new Set(
          items.filter((item) => item.selected && !item.mandatory).map((item) => item.publicId),
        ),
      );
      // Both feed pages and eligibility are personalized by the saved interests.
      invalidateRequestCache('feed:');
      invalidateRequestCache('post:eligibility');
      invalidateRequestCache('rail:events');
      invalidateRequestCache('rail:groups');
      invalidateRequestCache('recommendations:');
      window.dispatchEvent(new Event('member-interests-updated'));
      setSaved(true);
      router.refresh();
    } catch {
      setError(messages.auth.errorGeneric);
    } finally {
      setBusy(false);
    }
  }
  const mandatory =
    locale === 'tr'
      ? 'Zorunlu · kaldırılamaz'
      : locale === 'de'
        ? 'Pflicht · nicht entfernbar'
        : 'Required · cannot be removed';
  return (
    <form className={styles.form} onSubmit={(event) => void save(event)}>
      {catalog ? (
        <>
          <p role="status">
            {selected.size} {m.optionalInterests}
          </p>
          <InterestSelectionActions
            ids={catalog.filter((i) => !i.mandatory).map((i) => i.publicId)}
            count={selected.size}
            labels={m}
            disabled={busy}
            onChange={(next) => {
              setSaved(false);
              setSelected(next);
            }}
          />
        </>
      ) : null}
      {!catalog && !error ? <p>{m.interestsLoading}</p> : null}
      {error ? (
        <div role="alert">
          <p>{error}</p>
          {!catalog ? (
            <Button type="button" onClick={() => void load()}>
              {messages.shell.retry}
            </Button>
          ) : null}
        </div>
      ) : null}
      {saved ? (
        <p className="auth-form__success" role="status">
          {m.saveSuccess}
        </p>
      ) : null}
      {category ? (
        <Button type="button" variant="secondary" onClick={() => setCategory(null)}>
          {locale === 'tr'
            ? 'Tüm kategoriler'
            : locale === 'de'
              ? 'Alle Kategorien'
              : 'All categories'}
        </Button>
      ) : null}
      {category ? (
        <fieldset disabled={busy} className={styles.options}>
          <legend>{groups.get(category)?.name}</legend>
          {groups.get(category)?.items.map((item) => (
            <label key={item.publicId} className={styles.option}>
              <input
                type="checkbox"
                checked={item.mandatory || selected.has(item.publicId)}
                disabled={item.mandatory}
                onChange={() => {
                  setSaved(false);
                  setSelected((current) => {
                    const next = new Set(current);
                    if (next.has(item.publicId)) next.delete(item.publicId);
                    else next.add(item.publicId);
                    return next;
                  });
                }}
              />
              <span>
                {item.name}
                {item.mandatory ? <small>{mandatory}</small> : null}
              </span>
            </label>
          ))}
        </fieldset>
      ) : (
        <div className={styles.categories}>
          {[...groups].map(([id, group]) => (
            <button
              key={id}
              type="button"
              className={styles.category}
              onClick={() => setCategory(id)}
            >
              <span>
                <strong>{group.name}</strong>
                <small>
                  {
                    group.items.filter((item) => item.mandatory || selected.has(item.publicId))
                      .length
                  }{' '}
                  / {group.items.length}
                </small>
              </span>
              <IconChevronRight size={20} />
            </button>
          ))}
        </div>
      )}
      {catalog?.length === 0 ? <p>{messages.feed.composeInterestSetup}</p> : null}
      <Button type="submit" loading={busy} disabled={!catalog || busy}>
        {m.saveSubmit}
      </Button>
    </form>
  );
}
