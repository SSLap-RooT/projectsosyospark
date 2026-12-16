'use client';

import type { MemberInterest } from '@sosyospark/contracts';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { InlineAlert, PageContainer, Panel, PanelBody, PanelHead } from '../../components/ui';
import { postLoginPath } from '../auth/account-kind';
import { clearClientSession, fetchClientSession } from '../auth/client-session';
import { authPath } from '../auth/routes';
import type { Locale } from '../locale';
import { completeInterestSelection, fetchMemberInterests } from './survey-api';
import styles from './interest-onboarding.module.css';

const copy = {
  tr: {
    title: 'İlgi alanlarını seç',
    lead: 'Paylaşımlar, takip ettiğin ilgi alanlarına göre gösterilir. Her kategoriden istediğini seçebilir veya geçebilirsin.',
    mandatory: 'Zorunlu',
    note: 'Zorunlu ilgi alanları herkese otomatik eklenir, kaldırılamaz ve 12 seçim hakkından düşmez.',
    optional: 'isteğe bağlı seçim',
    next: 'Devam',
    back: 'Geri',
    skip: 'Bu kategoriyi geç',
    skipAll: 'Tümünü geç',
    finish: 'Platforma devam et',
    saving: 'Kaydediliyor…',
    loading: 'İlgi alanları yükleniyor…',
    error: 'İlgi alanları kaydedilemedi. Lütfen yeniden dene.',
    empty: 'Şu anda seçilebilir bir ilgi alanı bulunmuyor.',
    retry: 'Yeniden dene',
  },
  en: {
    title: 'Choose your interests',
    lead: 'Posts are shown based on the interests you follow. Choose from each category or skip it.',
    mandatory: 'Required',
    note: 'Required interests are added to everyone, cannot be removed and do not count towards your 12 choices.',
    optional: 'optional choices',
    next: 'Continue',
    back: 'Back',
    skip: 'Skip this category',
    skipAll: 'Skip all',
    finish: 'Continue to the platform',
    saving: 'Saving…',
    loading: 'Loading interests…',
    error: 'Could not save your interests. Please try again.',
    empty: 'There are no interests to choose right now.',
    retry: 'Try again',
  },
  de: {
    title: 'Wähle deine Interessen',
    lead: 'Beiträge werden anhand deiner Interessen angezeigt. Wähle in jeder Kategorie oder überspringe sie.',
    mandatory: 'Pflicht',
    note: 'Pflichtinteressen gelten für alle, können nicht entfernt werden und zählen nicht zu deinen 12 Auswahlen.',
    optional: 'freiwillige Auswahlen',
    next: 'Weiter',
    back: 'Zurück',
    skip: 'Kategorie überspringen',
    skipAll: 'Alle überspringen',
    finish: 'Zur Plattform',
    saving: 'Wird gespeichert…',
    loading: 'Interessen werden geladen…',
    error: 'Interessen konnten nicht gespeichert werden. Bitte erneut versuchen.',
    empty: 'Momentan sind keine Interessen verfügbar.',
    retry: 'Erneut versuchen',
  },
} as const;

export function InterestSurveyPage({ locale }: { locale: Locale; required: boolean }) {
  const t = copy[locale];
  const router = useRouter();
  const [interests, setInterests] = useState<MemberInterest[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const [error, setError] = useState(false);

  async function load() {
    setError(false);
    try {
      const catalog = await fetchMemberInterests();
      setInterests(catalog);
      setSelected(
        new Set(catalog.filter((i) => i.selected && !i.mandatory).map((i) => i.publicId)),
      );
    } catch {
      setError(true);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    heading.current?.focus();
  }, [step]);

  const groups = new Map<string, { name: string; items: MemberInterest[] }>();
  for (const interest of interests ?? []) {
    const group = groups.get(interest.categoryPublicId) ?? {
      name: interest.categoryName,
      items: [],
    };
    group.items.push(interest);
    groups.set(interest.categoryPublicId, group);
  }
  const categories = [...groups.values()];
  const category = categories[step];
  const last = step >= categories.length - 1;

  async function finish(ids: Set<string>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(false);
    try {
      await completeInterestSelection([...ids]);
      clearClientSession();
      const session = await fetchClientSession();
      router.replace(
        session.authenticated ? postLoginPath(session.user, locale) : authPath(locale, 'login'),
      );
      router.refresh();
    } catch {
      setError(true);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function advance(skip = false) {
    const next = new Set(selected);
    if (skip) for (const i of category?.items ?? []) next.delete(i.publicId);
    setSelected(next);
    if (last) void finish(next);
    else {
      setStep((value) => value + 1);
      setError(false);
    }
  }

  return (
    <PageContainer className={styles.container}>
      <Panel>
        <PanelHead title={t.title} description={t.lead} />
        <PanelBody>
          <p className={styles.note}>{t.note}</p>
          {error ? <InlineAlert>{t.error}</InlineAlert> : null}
          {!interests ? (
            <p role="status">
              {error ? (
                <button type="button" className="ss-button" onClick={() => void load()}>
                  {t.retry}
                </button>
              ) : (
                t.loading
              )}
            </p>
          ) : (
            <fieldset className={styles.fieldset} disabled={busy}>
              <div className={styles.progress} aria-live="polite">
                <span>{categories.length ? `${step + 1} / ${categories.length}` : ''}</span>
                <span>
                  {selected.size} / 12 {t.optional}
                </span>
              </div>
              {category ? (
                <>
                  <h2 ref={heading} tabIndex={-1} className={styles.heading}>
                    {category.name}
                  </h2>
                  <div className={styles.list}>
                    {category.items.map((interest) => (
                      <label className={styles.option} key={interest.publicId}>
                        <input
                          type="checkbox"
                          checked={interest.mandatory || selected.has(interest.publicId)}
                          disabled={
                            interest.mandatory ||
                            (!selected.has(interest.publicId) && selected.size >= 12)
                          }
                          onChange={() =>
                            setSelected((current) => {
                              const next = new Set(current);
                              if (next.has(interest.publicId)) next.delete(interest.publicId);
                              else if (next.size < 12) next.add(interest.publicId);
                              return next;
                            })
                          }
                        />
                        <span>{interest.name}</span>
                        {interest.mandatory ? <small>{t.mandatory}</small> : null}
                      </label>
                    ))}
                  </div>
                </>
              ) : (
                <p>{t.empty}</p>
              )}
              <div className={styles.actions}>
                {step > 0 ? (
                  <button
                    type="button"
                    className="ss-button ss-button--ghost"
                    onClick={() => setStep((value) => value - 1)}
                  >
                    {t.back}
                  </button>
                ) : null}
                {category ? (
                  <button
                    type="button"
                    className="ss-button ss-button--ghost"
                    onClick={() => advance(true)}
                  >
                    {t.skip}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="ss-button ss-button--primary"
                  onClick={() => advance()}
                >
                  {busy ? t.saving : last ? t.finish : t.next}
                </button>
              </div>
              <button
                type="button"
                className={styles.skipAll}
                onClick={() => void finish(selected)}
              >
                {selected.size
                  ? locale === 'tr'
                    ? 'Seçtiklerimle bitir'
                    : locale === 'en'
                      ? 'Finish with my choices'
                      : 'Auswahl übernehmen'
                  : t.skipAll}
              </button>
              {selected.size > 0 ? (
                <button
                  disabled={busy}
                  type="button"
                  className="ss-button"
                  onClick={() => setSelected(new Set())}
                >
                  {locale === 'tr'
                    ? 'Seçimleri temizle'
                    : locale === 'en'
                      ? 'Clear choices'
                      : 'Auswahl löschen'}
                </button>
              ) : null}
            </fieldset>
          )}
        </PanelBody>
      </Panel>
    </PageContainer>
  );
}
