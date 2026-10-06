'use client';

import type {
  Interest,
  InterestCategory,
  SurveyQuestion,
  SurveyQuestionKind,
} from '@sosyospark/contracts';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { IconArrowDown, IconArrowUp, IconCheck, IconCheckCircle } from '../../components/icons';
import {
  EmptyBlock,
  ErrorBlock,
  ForbiddenBlock,
  InlineAlert,
  PageContainer,
  Panel,
  PanelBody,
  PanelHead,
  RetryButton,
  RowSkeleton,
  StatusTag,
  TabStrip,
} from '../../components/ui';
import { postLoginPath } from '../auth/account-kind';
import { fetchClientSession } from '../auth/client-session';
import { authPath } from '../auth/routes';
import type { Locale } from '../locale';
import {
  SurveyApiError,
  createAdminSurveyCategory,
  createAdminSurveyOption,
  createAdminSurveyQuestion,
  fetchAdminInterests,
  fetchAdminSurveyCategories,
  fetchAdminSurveyOptions,
  fetchAdminSurveyQuestions,
  fetchSurveyQuestions,
  patchAdminSurveyCategory,
  patchAdminSurveyOption,
  patchAdminSurveyQuestion,
  putAdminSurveyOptionWeights,
  submitSurveyAnswers,
} from './survey-api';
import { AdminInterestsPanel } from './admin-interests-panel';
import { interestCopy, interestError, surveyInternalSlug } from './admin-interests-copy';
import interestStyles from './admin-interests.module.css';

const copy = {
  tr: {
    title: 'Seni biraz tanıyalım',
    lead: 'Sana daha uygun insanları keşfetmene yardımcı olmak için birkaç seçim yap.',
    next: 'Devam',
    back: 'Önceki',
    finish: 'Sosyal Profilimi Oluştur',
    saving: 'Kaydediliyor',
    error: 'Seçimlerin kaydedilemedi.',
    empty: 'Şu anda yanıtlanacak bir seçim yok.',
    skip: 'Daha sonra',
    step: 'adım',
    singleHint: 'Bir seçenek belirle',
    multiHint: 'Sana uyan seçenekleri belirle',
    readyTitle: 'Sosyal profilin hazır',
    readyLead: 'Seçimlerini kullanarak sana daha uyumlu insanları keşfetmene yardımcı olacağız.',
    discover: 'Kişileri Keşfet',
  },
  en: {
    title: 'Let’s get to know you',
    lead: 'Make a few choices so we can help you discover people who suit you better.',
    next: 'Continue',
    back: 'Previous',
    finish: 'Create My Social Profile',
    saving: 'Saving',
    error: 'Your choices could not be saved.',
    empty: 'There are no choices to complete right now.',
    skip: 'Later',
    step: 'step',
    singleHint: 'Choose one option',
    multiHint: 'Choose everything that feels like you',
    readyTitle: 'Your social profile is ready',
    readyLead: 'We’ll use your choices to help you discover people you’re more likely to enjoy.',
    discover: 'Discover People',
  },
  de: {
    title: 'Lernen wir dich kennen',
    lead: 'Triff ein paar Entscheidungen, damit du passendere Menschen entdecken kannst.',
    next: 'Weiter',
    back: 'Zurück',
    finish: 'Mein Sozialprofil erstellen',
    saving: 'Wird gespeichert',
    error: 'Deine Auswahl konnte nicht gespeichert werden.',
    empty: 'Im Moment gibt es keine Auswahl.',
    skip: 'Später',
    step: 'Schritt',
    singleHint: 'Wähle eine Option',
    multiHint: 'Wähle alles, was zu dir passt',
    readyTitle: 'Dein Sozialprofil ist bereit',
    readyLead: 'Mit deiner Auswahl helfen wir dir, passendere Menschen zu entdecken.',
    discover: 'Menschen entdecken',
  },
} as const;

export function InterestSurveyPage({ locale, required }: { locale: Locale; required: boolean }) {
  const t = copy[locale];
  const router = useRouter();
  const [questions, setQuestions] = useState<SurveyQuestion[] | null>(null);
  const [step, setStep] = useState(0);
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    void fetchSurveyQuestions()
      .then((result) => {
        setQuestions(result.questions);
      })
      .catch(() => setError(t.error));
  }, [locale, router, t.error]);

  if (error && !questions) {
    return (
      <ErrorBlock
        title={t.error}
        description={error}
        actions={<RetryButton label="Retry" onClick={() => window.location.reload()} />}
      />
    );
  }
  if (!questions)
    return (
      <PageContainer>
        <Panel>
          <PanelBody>{t.saving}</PanelBody>
        </Panel>
      </PageContainer>
    );
  if (questions.length === 0) {
    return (
      <PageContainer className="social-profile-onboarding">
        <EmptyBlock
          title={t.empty}
          description={t.lead}
          actions={
            <button
              type="button"
              className="ss-button ss-button--primary"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void submitSurveyAnswers({ answers: [] })
                  .then(() => router.push(authPath(locale, 'explore')))
                  .catch(() => setError(t.error))
                  .finally(() => setBusy(false));
              }}
            >
              {busy ? t.saving : t.next}
            </button>
          }
        />
      </PageContainer>
    );
  }

  const loadedQuestions = questions;
  const question = loadedQuestions[step]!;
  const current = selected[question.publicId] ?? [];
  const last = step === questions.length - 1;

  function toggle(optionId: string) {
    setSelected((currentMap) => {
      const existing = currentMap[question.publicId] ?? [];
      const next =
        question.kind === 'single_select'
          ? [optionId]
          : existing.includes(optionId)
            ? existing.filter((id) => id !== optionId)
            : [...existing, optionId];
      return { ...currentMap, [question.publicId]: next };
    });
  }

  async function complete() {
    if (busy) return;
    if (question.required && current.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const answers = loadedQuestions
        .map((item) => ({
          questionPublicId: item.publicId,
          optionPublicIds: selected[item.publicId] ?? [],
        }))
        .filter((item) => item.optionPublicIds.length > 0);
      await submitSurveyAnswers({ answers });
      setCompleted(true);
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  if (completed) {
    return (
      <PageContainer className="social-profile-onboarding">
        <Panel className="social-profile-success">
          <PanelBody>
            <span className="social-profile-success__icon" aria-hidden="true">
              <IconCheckCircle size={34} />
            </span>
            <h1>{t.readyTitle}</h1>
            <p>{t.readyLead}</p>
            <button
              type="button"
              className="ss-button ss-button--primary"
              onClick={() => router.push(authPath(locale, 'explore'))}
            >
              {t.discover}
            </button>
          </PanelBody>
        </Panel>
      </PageContainer>
    );
  }

  return (
    <PageContainer className="social-profile-onboarding">
      <header className="social-profile-onboarding__head">
        <h1>{t.title}</h1>
        <p>{t.lead}</p>
      </header>
      <Panel className="social-profile-panel">
        <PanelBody>
          <div className="social-profile-progress" aria-label={`${step + 1} / ${questions.length}`}>
            <div className="social-profile-progress__meta">
              <strong>
                {step + 1} / {questions.length}
              </strong>
              <span>{t.step}</span>
            </div>
            <div
              className="social-profile-progress__track"
              role="progressbar"
              aria-valuemin={1}
              aria-valuemax={questions.length}
              aria-valuenow={step + 1}
            >
              <span style={{ width: `${((step + 1) / questions.length) * 100}%` }} />
            </div>
          </div>
          <form
            className="social-profile-step"
            onSubmit={(event) => {
              event.preventDefault();
              if (last) void complete();
              else if (!question.required || current.length > 0) setStep((value) => value + 1);
            }}
          >
            <fieldset>
              <legend>{question.prompt}</legend>
              <p className="social-profile-step__hint">
                {question.helpText ??
                  (question.kind === 'single_select' ? t.singleHint : t.multiHint)}
              </p>
              <div className="social-profile-options">
                {question.options.map((option) => {
                  const on = current.includes(option.publicId);
                  return (
                    <button
                      key={option.publicId}
                      type="button"
                      className={`social-profile-option${on ? ' is-selected' : ''}`}
                      aria-pressed={on}
                      onClick={() => toggle(option.publicId)}
                    >
                      <span>{option.label}</span>
                      <span className="social-profile-option__check" aria-hidden="true">
                        <IconCheck size={18} />
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
            {error ? <InlineAlert>{error}</InlineAlert> : null}
            <div className="social-profile-step__actions">
              <div>
                {step > 0 ? (
                  <button
                    type="button"
                    className="ss-button ss-button--secondary"
                    onClick={() => setStep((value) => value - 1)}
                  >
                    {t.back}
                  </button>
                ) : null}
                {!required && step === 0 ? (
                  <button
                    type="button"
                    className="ss-button ss-button--secondary"
                    onClick={() => {
                      void fetchClientSession().then((session) => {
                        if (session.authenticated)
                          router.replace(postLoginPath(session.user, locale));
                      });
                    }}
                  >
                    {t.skip}
                  </button>
                ) : null}
              </div>
              <button
                className="ss-button ss-button--primary"
                type="submit"
                disabled={busy || (question.required && current.length === 0)}
              >
                {busy ? t.saving : last ? t.finish : t.next}
              </button>
            </div>
          </form>
        </PanelBody>
      </Panel>
    </PageContainer>
  );
}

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

type AdminQuestion = SurveyQuestion & { active: boolean };
type AdminOption = Awaited<ReturnType<typeof fetchAdminSurveyOptions>>['options'][number];

type SurveyTab = 'interests' | 'categories' | 'questions' | 'options';

export function AdminSurveyPage({ locale }: { locale: Locale }) {
  const t = adminCopy[locale];
  const [categories, setCategories] = useState<InterestCategory[] | null>(null);
  const [interests, setInterests] = useState<Interest[] | null>(null);
  const [questions, setQuestions] = useState<AdminQuestion[] | null>(null);
  const [options, setOptions] = useState<AdminOption[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<SurveyTab>('interests');

  async function load() {
    try {
      const [nextCategories, nextInterests, nextQuestions, nextOptions] = await Promise.all([
        fetchAdminSurveyCategories(),
        fetchAdminInterests(),
        fetchAdminSurveyQuestions(),
        fetchAdminSurveyOptions(),
      ]);
      setCategories(nextCategories.categories);
      setInterests(nextInterests.interests);
      setQuestions(nextQuestions.questions);
      setOptions(nextOptions.options);
      setForbidden(false);
      setError(null);
    } catch (caught) {
      if (caught instanceof SurveyApiError && caught.status === 403) setForbidden(true);
      else setError(t.error);
      setCategories((current) => current ?? []);
      setInterests((current) => current ?? []);
      setQuestions((current) => current ?? []);
      setOptions((current) => current ?? []);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (forbidden) {
    return <ForbiddenBlock title={t.questions} description={t.forbidden} />;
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
      {/* Dört yönetim listesi tek bir katlanır bölümde üst üste yığılıyordu.
          Sekmeler her listeyi ayrı bir yüzeye taşır. */}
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
          {
            id: 'questions',
            label: t.questions,
            ...(questions ? { count: questions.length } : {}),
            active: tab === 'questions',
            onSelect: () => setTab('questions'),
          },
          {
            id: 'options',
            label: t.options,
            ...(options ? { count: options.length } : {}),
            active: tab === 'options',
            onSelect: () => setTab('options'),
          },
        ]}
      />
      {tab === 'interests' ? (
        <AdminInterestsPanel
          locale={locale}
          items={interests}
          categories={categories}
          onChange={(next) => {
            setInterests(next);
            setOptions(
              (current) =>
                current?.map((option) => ({
                  ...option,
                  weights: option.weights.map((weight) => ({
                    ...weight,
                    interestName:
                      next.find((item) => item.publicId === weight.interestPublicId)?.name ??
                      weight.interestName,
                  })),
                })) ?? null,
            );
          }}
        />
      ) : (
        // İşlem sürerken tüm düzenleme kontrolleri kilitlenir; çift gönderim engellenir.
        <fieldset className={interestStyles.fieldset} disabled={busy}>
          {tab === 'categories' ? (
            <SurveyCategoriesPanel locale={locale} categories={categories} busy={busy} run={run} />
          ) : null}
          {tab === 'questions' ? (
            <SurveyQuestionsPanel locale={locale} questions={questions} busy={busy} run={run} />
          ) : null}
          {tab === 'options' ? (
            <SurveyOptionsPanel
              locale={locale}
              questions={questions}
              options={options}
              interests={interests}
              busy={busy}
              run={run}
            />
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

function SurveyQuestionsPanel({
  locale,
  questions,
  busy,
  run,
}: {
  locale: Locale;
  questions: AdminQuestion[] | null;
  busy: boolean;
  run: SurveyRun;
}) {
  const t = adminCopy[locale];
  return (
    <Panel>
      <PanelHead title={t.questions} description={t.questionsHelp} />
      <PanelBody>
        <form
          className="ss-form"
          onSubmit={(event) => {
            event.preventDefault();
            const element = event.currentTarget;
            const form = new FormData(element);
            void run(
              () =>
                createAdminSurveyQuestion({
                  slug: surveyInternalSlug(String(form.get('prompt') ?? '')),
                  prompt: String(form.get('prompt') ?? ''),
                  helpText: String(form.get('helpText') ?? '').trim() || null,
                  kind: String(form.get('kind') ?? 'multi_select') as SurveyQuestionKind,
                  required: form.get('required') === 'on',
                  position: Number(form.get('position') ?? 0),
                }),
              () => element.reset(),
            );
          }}
        >
          <div className="ss-form__grid">
            <label className="ss-label">
              {t.prompt}
              <input name="prompt" required minLength={8} suppressHydrationWarning />
            </label>
            <label className="ss-label">
              {t.helpText}
              <input name="helpText" maxLength={500} suppressHydrationWarning />
            </label>
            <label className="ss-label">
              {t.kind}
              <select name="kind" defaultValue="multi_select" suppressHydrationWarning>
                <option value="multi_select">{t.multi}</option>
                <option value="single_select">{t.single}</option>
              </select>
            </label>
            <label className="ss-label">
              <input name="required" type="checkbox" defaultChecked suppressHydrationWarning />{' '}
              {t.required}
            </label>
            <label className="ss-label">
              {t.position}
              <input
                name="position"
                type="number"
                min={0}
                max={10000}
                defaultValue={0}
                required
                suppressHydrationWarning
              />
            </label>
          </div>
          <button type="submit" className="ss-button ss-button--primary ss-button--sm">
            {t.createQuestion}
          </button>
        </form>
      </PanelBody>
      {questions === null ? (
        <PanelBody>
          <RowSkeleton />
        </PanelBody>
      ) : questions.length === 0 ? (
        <PanelBody>
          <EmptyBlock inline title={t.emptyQuestions} />
        </PanelBody>
      ) : (
        <ul className="ss-rows">
          {questions.map((question) => (
            <li key={question.publicId}>
              <form
                className="ss-form admin-social-profile-editor"
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  void run(() =>
                    patchAdminSurveyQuestion(question.publicId, {
                      prompt: String(form.get('prompt') ?? ''),
                      helpText: String(form.get('helpText') ?? '').trim() || null,
                      kind: String(form.get('kind') ?? 'multi_select') as SurveyQuestionKind,
                      required: form.get('required') === 'on',
                      position: Number(form.get('position') ?? 0),
                    }),
                  );
                }}
              >
                <div className="ss-form__grid">
                  <label className="ss-label">
                    {t.prompt}
                    <input name="prompt" defaultValue={question.prompt} minLength={8} required />
                  </label>
                  <label className="ss-label">
                    {t.helpText}
                    <input name="helpText" defaultValue={question.helpText ?? ''} />
                  </label>
                  <label className="ss-label">
                    {t.kind}
                    <select name="kind" defaultValue={question.kind}>
                      <option value="multi_select">{t.multi}</option>
                      <option value="single_select">{t.single}</option>
                    </select>
                  </label>
                  <label className="ss-label">
                    {t.position}
                    <input
                      name="position"
                      type="number"
                      min={0}
                      max={10000}
                      defaultValue={question.position}
                      required
                    />
                  </label>
                  <label className="ss-check">
                    <input name="required" type="checkbox" defaultChecked={question.required} />
                    {t.required}
                  </label>
                </div>
                <div className="ss-btn-row">
                  <StatusTag tone={question.active ? 'success' : 'neutral'}>
                    {question.active ? t.active : t.inactive}
                  </StatusTag>
                  <button type="submit" className="ss-button ss-button--secondary ss-button--sm">
                    {t.save}
                  </button>
                  <button
                    type="button"
                    className="ss-button ss-button--ghost ss-button--sm"
                    disabled={busy}
                    onClick={() =>
                      void run(() =>
                        patchAdminSurveyQuestion(question.publicId, { active: !question.active }),
                      )
                    }
                  >
                    {question.active ? t.deactivate : t.activate}
                  </button>
                </div>
              </form>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function SurveyOptionsPanel({
  locale,
  questions,
  options,
  interests,
  busy,
  run,
}: {
  locale: Locale;
  questions: AdminQuestion[] | null;
  options: AdminOption[] | null;
  interests: Interest[] | null;
  busy: boolean;
  run: SurveyRun;
}) {
  const t = adminCopy[locale];
  return (
    <Panel>
      <PanelHead title={t.options} description={t.optionsHelp} />
      <PanelBody>
        <form
          className="ss-form"
          onSubmit={(event) => {
            event.preventDefault();
            const element = event.currentTarget;
            const form = new FormData(element);
            void run(
              () =>
                createAdminSurveyOption({
                  questionPublicId: String(form.get('questionPublicId') ?? ''),
                  label: String(form.get('label') ?? ''),
                  position: Number(form.get('position') ?? 0),
                }),
              () => element.reset(),
            );
          }}
        >
          <div className="ss-form__grid">
            <label className="ss-label">
              {t.question}
              <select name="questionPublicId" required suppressHydrationWarning>
                {(questions ?? []).map((item) => (
                  <option key={item.publicId} value={item.publicId}>
                    {item.prompt}
                  </option>
                ))}
              </select>
            </label>
            <label className="ss-label">
              {t.label}
              <input name="label" required minLength={2} suppressHydrationWarning />
            </label>
            <label className="ss-label">
              {t.position}
              <input
                name="position"
                type="number"
                min={0}
                max={10000}
                defaultValue={0}
                required
                suppressHydrationWarning
              />
            </label>
          </div>
          <button type="submit" className="ss-button ss-button--primary ss-button--sm">
            {t.create}
          </button>
        </form>
      </PanelBody>
      {options === null ? (
        <PanelBody>
          <RowSkeleton />
        </PanelBody>
      ) : options.length === 0 ? (
        <PanelBody>
          <EmptyBlock inline title={t.emptyOptions} />
        </PanelBody>
      ) : (
        <ul className="ss-rows">
          {options.map((option) => (
            <li key={option.publicId}>
              <form
                className="ss-form admin-social-profile-editor"
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  void run(() =>
                    patchAdminSurveyOption(option.publicId, {
                      label: String(form.get('label') ?? ''),
                      position: Number(form.get('position') ?? 0),
                    }),
                  );
                }}
              >
                <div className="ss-form__grid">
                  <label className="ss-label">
                    {t.label}
                    <input name="label" defaultValue={option.label} minLength={2} required />
                  </label>
                  <label className="ss-label">
                    {t.position}
                    <input
                      name="position"
                      type="number"
                      min={0}
                      max={10000}
                      defaultValue={option.position}
                      required
                    />
                  </label>
                </div>
                <div className="ss-btn-row">
                  <StatusTag tone={option.active ? 'success' : 'neutral'}>
                    {option.active ? t.active : t.inactive}
                  </StatusTag>
                  <button type="submit" className="ss-button ss-button--secondary ss-button--sm">
                    {t.save}
                  </button>
                  <button
                    type="button"
                    className="ss-button ss-button--ghost ss-button--sm"
                    disabled={busy}
                    onClick={() =>
                      void run(() =>
                        patchAdminSurveyOption(option.publicId, { active: !option.active }),
                      )
                    }
                  >
                    {option.active ? t.deactivate : t.activate}
                  </button>
                </div>
              </form>
              <div className="admin-social-profile-weights">
                <strong>{t.weights}</strong>
                {option.weights.length > 0 ? (
                  <ul>
                    {option.weights.map((weight) => (
                      <li key={weight.interestPublicId}>
                        <span>
                          {weight.interestName} · {weight.weight}/5
                        </span>
                        <button
                          type="button"
                          className="ss-button ss-button--ghost ss-button--sm"
                          disabled={busy}
                          onClick={() =>
                            void run(() =>
                              putAdminSurveyOptionWeights(option.publicId, {
                                weights: option.weights.filter(
                                  (item) => item.interestPublicId !== weight.interestPublicId,
                                ),
                              }),
                            )
                          }
                        >
                          {t.remove}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
              <form
                className="ss-form admin-social-profile-weight-form"
                onSubmit={(event: FormEvent<HTMLFormElement>) => {
                  event.preventDefault();
                  const element = event.currentTarget;
                  const form = new FormData(element);
                  const interestPublicId = String(form.get('interestPublicId') ?? '');
                  const weight = Number(form.get('weight') ?? 3);
                  const nextWeights = [
                    ...option.weights.filter((item) => item.interestPublicId !== interestPublicId),
                    { interestPublicId, weight },
                  ];
                  void run(
                    () => putAdminSurveyOptionWeights(option.publicId, { weights: nextWeights }),
                    () => element.reset(),
                  );
                }}
              >
                <div className="ss-form__grid">
                  <label className="ss-label">
                    {t.interest}
                    <select name="interestPublicId" required suppressHydrationWarning>
                      {(interests ?? [])
                        .filter(
                          (item) =>
                            item.active &&
                            !option.weights.some(
                              (weight) => weight.interestPublicId === item.publicId,
                            ),
                        )
                        .map((item) => (
                          <option key={item.publicId} value={item.publicId}>
                            {item.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="ss-label">
                    {t.weight}
                    <select name="weight" defaultValue="3" required suppressHydrationWarning>
                      <option value="1">1 · {t.lowImpact}</option>
                      <option value="2">2</option>
                      <option value="3">3 · {t.mediumImpact}</option>
                      <option value="4">4</option>
                      <option value="5">5 · {t.strongImpact}</option>
                    </select>
                  </label>
                </div>
                <button type="submit" className="ss-button ss-button--secondary ss-button--sm">
                  {t.save}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
