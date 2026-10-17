'use client';

import type { Interest, InterestCategory } from '@sosyospark/contracts';
import { useEffect, useState } from 'react';
import { IconArrowDown, IconArrowUp } from '../../components/icons';
import {
  EmptyBlock,
  ForbiddenBlock,
  InlineAlert,
  Panel,
  PanelBody,
  PanelHead,
  RowSkeleton,
  StatusTag,
  TabStrip,
} from '../../components/ui';
import { fetchClientSession } from '../auth/client-session';
import type { Locale } from '../locale';
import {
  SurveyApiError,
  createAdminSurveyCategory,
  fetchAdminInterests,
  fetchAdminSurveyCategories,
  patchAdminSurveyCategory,
} from './survey-api';
import { AdminInterestsPanel } from './admin-interests-panel';
import { interestCopy, interestError, surveyInternalSlug } from './admin-interests-copy';
import interestStyles from './admin-interests.module.css';
export { InterestSurveyPage } from './interest-onboarding';

const adminCopy = {
  tr: {
    lead: 'Kullanıcıların sosyal profil seçimlerini ve bu seçimlerin eşleştirmeye etkisini burada yapılandırın.',
    sections: 'Sosyal profil yönetimi bölümleri',
    categories: 'İlgi kategorileri',
    categoriesHelp: 'İlgi alanlarını gruplayan başlıklar ve görüntülenme sırası.',
    emptyCategories: 'Henüz kategori yok. Yukarıdaki formdan ekleyin.',
    interests: 'İlgi alanları',
    questions: 'Sosyal Profil Soruları',
    questionsHelp: 'Kullanıcıların yanıtladığı sorular, türü ve zorunluluk durumu.',
    emptyQuestions: 'Henüz soru yok. Yukarıdaki formdan ekleyin.',
    options: 'Cevap seçenekleri',
    optionsHelp: 'Soruların seçenekleri ve her seçeneğin eşleştirmeye etkisi.',
    emptyOptions: 'Henüz seçenek yok. Yukarıdaki formdan ekleyin.',
    weights: 'Eşleştirme Etkileri',
    name: 'Ad',
    slug: 'Sistem kısa adı',
    prompt: 'Soru',
    label: 'Seçenek',
    category: 'Kategori',
    question: 'Soru',
    interest: 'İlgi alanı',
    weight: 'Etki düzeyi',
    helpText: 'Kısa açıklama',
    position: 'Sıra',
    remove: 'Kaldır',
    lowImpact: 'düşük etki',
    mediumImpact: 'orta etki',
    strongImpact: 'güçlü etki',
    kind: 'Tür',
    required: 'Zorunlu',
    optional: 'İsteğe bağlı',
    active: 'Aktif',
    inactive: 'Pasif',
    create: 'Ekle',
    createCategory: 'Kategori ekle',
    createInterest: 'İlgi alanı ekle',
    createQuestion: 'Soru ekle',
    save: 'Kaydet',
    activate: 'Aktifleştir',
    deactivate: 'Pasifleştir',
    multi: 'Çoklu seçim',
    single: 'Tek seçim',
    error: 'Sosyal profil yönetimi yüklenemedi.',
    forbidden: 'Bu alanı yalnızca platform yöneticileri kullanabilir.',
  },
  en: {
    lead: 'Configure social profile choices and how those choices affect matching.',
    sections: 'Social profile admin sections',
    categories: 'Interest categories',
    categoriesHelp: 'Headings that group interests and the order they appear in.',
    emptyCategories: 'No categories yet. Add one with the form above.',
    interests: 'Interests',
    questions: 'Social Profile Questions',
    questionsHelp: 'The questions users answer, their kind and whether they are required.',
    emptyQuestions: 'No questions yet. Add one with the form above.',
    options: 'Answer options',
    optionsHelp: 'The options for each question and how each one affects matching.',
    emptyOptions: 'No options yet. Add one with the form above.',
    weights: 'Matching Effects',
    name: 'Name',
    slug: 'Slug',
    prompt: 'Prompt',
    label: 'Option',
    category: 'Category',
    question: 'Question',
    interest: 'Interest',
    weight: 'Impact level',
    helpText: 'Short description',
    position: 'Order',
    remove: 'Remove',
    lowImpact: 'low impact',
    mediumImpact: 'medium impact',
    strongImpact: 'strong impact',
    kind: 'Kind',
    required: 'Required',
    optional: 'Optional',
    active: 'Active',
    inactive: 'Inactive',
    create: 'Add',
    createCategory: 'Add category',
    createInterest: 'Add interest',
    createQuestion: 'Add question',
    save: 'Save',
    activate: 'Activate',
    deactivate: 'Deactivate',
    multi: 'Multi select',
    single: 'Single select',
    error: 'Social profile admin could not be loaded.',
    forbidden: 'Only platform admins can manage this area.',
  },
  de: {
    lead: 'Konfiguriere Sozialprofil-Auswahlen und ihre Auswirkungen auf das Matching.',
    sections: 'Bereiche der Sozialprofil-Verwaltung',
    categories: 'Interessenkategorien',
    categoriesHelp: 'Überschriften, die Interessen gruppieren, und ihre Reihenfolge.',
    emptyCategories: 'Noch keine Kategorien. Fügen Sie oben eine hinzu.',
    interests: 'Interessen',
    questions: 'Sozialprofil-Fragen',
    questionsHelp: 'Die Fragen der Nutzer, ihr Typ und ob sie Pflicht sind.',
    emptyQuestions: 'Noch keine Fragen. Fügen Sie oben eine hinzu.',
    options: 'Antwortoptionen',
    optionsHelp: 'Die Optionen je Frage und ihr Einfluss auf das Matching.',
    emptyOptions: 'Noch keine Optionen. Fügen Sie oben eine hinzu.',
    weights: 'Matching-Effekte',
    name: 'Name',
    slug: 'Slug',
    prompt: 'Frage',
    label: 'Option',
    category: 'Kategorie',
    question: 'Frage',
    interest: 'Interesse',
    weight: 'Einfluss',
    helpText: 'Kurzbeschreibung',
    position: 'Reihenfolge',
    remove: 'Entfernen',
    lowImpact: 'geringer Einfluss',
    mediumImpact: 'mittlerer Einfluss',
    strongImpact: 'starker Einfluss',
    kind: 'Typ',
    required: 'Pflicht',
    optional: 'Optional',
    active: 'Aktiv',
    inactive: 'Inaktiv',
    create: 'Hinzufügen',
    createCategory: 'Kategorie hinzufügen',
    createInterest: 'Interesse hinzufügen',
    createQuestion: 'Frage hinzufügen',
    save: 'Speichern',
    activate: 'Aktivieren',
    deactivate: 'Deaktivieren',
    multi: 'Mehrfachauswahl',
    single: 'Einzelauswahl',
    error: 'Sozialprofil-Verwaltung konnte nicht geladen werden.',
    forbidden: 'Nur Plattform-Admins können diesen Bereich verwalten.',
  },
} as const;

type SurveyTab = 'interests' | 'categories';

export function AdminSurveyPage({ locale }: { locale: Locale }) {
  const t = adminCopy[locale];
  const [categories, setCategories] = useState<InterestCategory[] | null>(null);
  const [interests, setInterests] = useState<Interest[] | null>(null);
  const [canManageMandatory, setCanManageMandatory] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<SurveyTab>('interests');

  async function load() {
    try {
      const [nextCategories, nextInterests] = await Promise.all([
        fetchAdminSurveyCategories(),
        fetchAdminInterests(),
      ]);
      setCategories(nextCategories.categories);
      setInterests(nextInterests.interests);
      setForbidden(false);
      setError(null);
    } catch (caught) {
      if (caught instanceof SurveyApiError && caught.status === 403) setForbidden(true);
      else setError(t.error);
      setCategories((current) => current ?? []);
      setInterests((current) => current ?? []);
    }
  }

  useEffect(() => {
    void load();
    void fetchClientSession()
      .then((session) =>
        setCanManageMandatory(session.authenticated && session.user.platformRole === 'super_admin'),
      )
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (forbidden) {
    return <ForbiddenBlock title={t.interests} description={t.forbidden} />;
  }

  async function run(task: () => Promise<unknown>, onSaved?: () => void) {
    // Çift tıklama aynı kaydı iki kez göndermemeli.
    if (busy) return;
    setBusy(true);
    try {
      await task();
      onSaved?.();
      await load();
    } catch (caught) {
      setError(interestError(locale, caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ss-stack">
      {error ? (
        <InlineAlert>
          {error}
          <button type="button" className="ss-button ss-button--ghost" onClick={() => void load()}>
            {interestCopy[locale].retry}
          </button>
        </InlineAlert>
      ) : null}
      <TabStrip
        label={t.sections}
        items={[
          {
            id: 'interests',
            label: t.interests,
            ...(interests ? { count: interests.length } : {}),
            active: tab === 'interests',
            onSelect: () => setTab('interests'),
          },
          {
            id: 'categories',
            label: t.categories,
            ...(categories ? { count: categories.length } : {}),
            active: tab === 'categories',
            onSelect: () => setTab('categories'),
          },
        ]}
      />
      {tab === 'interests' ? (
        <AdminInterestsPanel
          locale={locale}
          items={interests}
          categories={categories}
          canManageMandatory={canManageMandatory}
          onChange={setInterests}
        />
      ) : (
        // İşlem sürerken tüm düzenleme kontrolleri kilitlenir; çift gönderim engellenir.
        <fieldset className={interestStyles.fieldset} disabled={busy}>
          {tab === 'categories' ? (
            <SurveyCategoriesPanel locale={locale} categories={categories} busy={busy} run={run} />
          ) : null}
        </fieldset>
      )}
    </div>
  );
}

type SurveyRun = (task: () => Promise<unknown>, onSaved?: () => void) => Promise<void>;

function SurveyCategoriesPanel({
  locale,
  categories,
  busy,
  run,
}: {
  locale: Locale;
  categories: InterestCategory[] | null;
  busy: boolean;
  run: SurveyRun;
}) {
  const t = adminCopy[locale];
  const interest = interestCopy[locale];
  return (
    <Panel>
      <PanelHead title={t.categories} description={t.categoriesHelp} />
      <PanelBody>
        <form
          className="ss-form"
          onSubmit={(event) => {
            event.preventDefault();
            const element = event.currentTarget;
            const form = new FormData(element);
            void run(
              () =>
                createAdminSurveyCategory({
                  slug: surveyInternalSlug(String(form.get('name') ?? '')),
                  name: String(form.get('name') ?? ''),
                }),
              () => element.reset(),
            );
          }}
        >
          <div className="ss-form__grid">
            <label className="ss-label">
              {t.name}
              <input name="name" required minLength={2} suppressHydrationWarning />
            </label>
          </div>
          <button type="submit" className="ss-button ss-button--primary ss-button--sm">
            {t.createCategory}
          </button>
        </form>
      </PanelBody>
      {categories === null ? (
        <PanelBody>
          <RowSkeleton />
        </PanelBody>
      ) : categories.length === 0 ? (
        <PanelBody>
          <EmptyBlock inline title={t.emptyCategories} />
        </PanelBody>
      ) : (
        <ul className="ss-rows">
          {categories.map((item) => (
            <li key={item.publicId} className="ss-row">
              <div>
                <strong>{item.name}</strong>
                <p className={interestStyles.meta}>
                  {t.position}: {item.position}
                </p>
              </div>
              <StatusTag tone={item.active ? 'success' : 'neutral'}>
                {item.active ? t.active : t.inactive}
              </StatusTag>
              <button
                type="button"
                className="ss-button ss-button--ghost ss-button--sm"
                disabled={busy}
                onClick={() =>
                  void run(() => patchAdminSurveyCategory(item.publicId, { active: !item.active }))
                }
              >
                {item.active ? t.deactivate : t.activate}
              </button>
              {/* Sıra düğmeleri ok glifi yerine simge ve erişilebilir ad taşır. */}
              <button
                type="button"
                className="ss-button ss-button--ghost ss-button--sm"
                aria-label={`${interest.moveUp}: ${item.name}`}
                disabled={busy || item.position === 0}
                onClick={() =>
                  void run(() =>
                    patchAdminSurveyCategory(item.publicId, {
                      position: Math.max(0, item.position - 1),
                    }),
                  )
                }
              >
                <IconArrowUp size={16} />
              </button>
              <button
                type="button"
                className="ss-button ss-button--ghost ss-button--sm"
                aria-label={`${interest.moveDown}: ${item.name}`}
                disabled={busy}
                onClick={() =>
                  void run(() =>
                    patchAdminSurveyCategory(item.publicId, { position: item.position + 1 }),
                  )
                }
              >
                <IconArrowDown size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
