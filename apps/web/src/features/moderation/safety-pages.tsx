'use client';

import { useCallback, useEffect, useState } from 'react';
import { formatDateTime } from '../../components/format';
import { IconFlag, IconInbox, IconScale, IconShield } from '../../components/icons';
import { StatusBadge } from '../../components/status-badge';
import {
  ChipLinks,
  EmptyBlock,
  ErrorBlock,
  InlineAlert,
  Note,
  Panel,
  PanelBody,
  PanelHead,
  RetryButton,
  RowSkeleton,
  TabNav,
} from '../../components/ui';
import { authPath } from '../auth/routes';
import { getMessages, type Locale } from '../locale';
import { settingsTabs } from '../settings/settings-pages';
import { createAppeal, fetchMyAppeals, fetchMyReports } from './moderation-api';

type Report = Awaited<ReturnType<typeof fetchMyReports>>[number];
type Appeal = Awaited<ReturnType<typeof fetchMyAppeals>>[number];

const copy = {
  tr: {
    eyebrow: 'Hesap güvenliği',
    reportsTitle: 'Şikâyetlerim',
    reportsLead: 'Gönderdiğin bildirimlerin durumu.',
    appealsTitle: 'İtirazlarım',
    appealsLead: 'Hesabına uygulanan kararlara yaptığın itirazlar.',
    emptyReports: 'Henüz bir bildirim göndermedin.',
    emptyReportsBody: 'Kural dışı bir içerik gördüğünde gönderi menüsünden şikâyet edebilirsin.',
    unknownType: 'Kayıt',
    unknownReason: 'Belirtilmedi',
    emptyAppeals: 'Henüz itiraz göndermedin.',
    newAppeal: 'Yeni itiraz',
    referenceLabel: 'Karar referansı',
    referenceHint: 'Moderasyon kararı bildiriminde paylaşılan referans kodu.',
    messageLabel: 'İtiraz metni',
    messagePlaceholder:
      'Kararın neden yeniden değerlendirilmesi gerektiğini açıkla (en az 10 karakter).',
    submit: 'İtirazı gönder',
    submitted: 'İtirazın moderasyon ekibine iletildi.',
    error: 'İşlem tamamlanamadı. Lütfen tekrar dene.',
    loadError: 'Kayıtlar yüklenemedi.',
    reviewNote: 'Moderasyon notu',
    reportedAt: 'Bildirim tarihi',
    note: 'Moderasyon kararları hesabının tamamını etkileyebilir; itirazlar sırayla değerlendirilir.',
  },
  en: {
    eyebrow: 'Account safety',
    reportsTitle: 'My reports',
    reportsLead: 'Status of the reports you submitted.',
    appealsTitle: 'My appeals',
    appealsLead: 'Appeals you filed against decisions on your account.',
    emptyReports: 'You have not reported anything yet.',
    emptyReportsBody: 'When you see content that breaks the rules, report it from the post menu.',
    unknownType: 'Record',
    unknownReason: 'Not specified',
    emptyAppeals: 'You have not filed an appeal yet.',
    newAppeal: 'New appeal',
    referenceLabel: 'Decision reference',
    referenceHint: 'The reference code shared in the moderation decision notice.',
    messageLabel: 'Appeal message',
    messagePlaceholder:
      'Explain why the decision should be reviewed again (at least 10 characters).',
    submit: 'Send appeal',
    submitted: 'Your appeal was sent to the moderation team.',
    error: 'The action could not be completed. Please try again.',
    loadError: 'Records could not be loaded.',
    reviewNote: 'Moderation note',
    reportedAt: 'Reported',
    note: 'Moderation decisions can affect your whole account; appeals are reviewed in order.',
  },
  de: {
    eyebrow: 'Kontosicherheit',
    reportsTitle: 'Meine Meldungen',
    reportsLead: 'Status deiner gesendeten Meldungen.',
    appealsTitle: 'Meine Einsprüche',
    appealsLead: 'Einsprüche gegen Entscheidungen zu deinem Konto.',
    emptyReports: 'Du hast noch nichts gemeldet.',
    emptyReportsBody: 'Melde regelwidrige Inhalte über das Menü des Beitrags.',
    unknownType: 'Eintrag',
    unknownReason: 'Nicht angegeben',
    emptyAppeals: 'Du hast noch keinen Einspruch eingelegt.',
    newAppeal: 'Neuer Einspruch',
    referenceLabel: 'Entscheidungsreferenz',
    referenceHint: 'Der Referenzcode aus der Mitteilung zur Moderationsentscheidung.',
    messageLabel: 'Einspruchstext',
    messagePlaceholder:
      'Erkläre, warum die Entscheidung erneut geprüft werden soll (min. 10 Zeichen).',
    submit: 'Einspruch senden',
    submitted: 'Dein Einspruch wurde an das Moderationsteam gesendet.',
    error: 'Die Aktion konnte nicht abgeschlossen werden. Bitte versuche es erneut.',
    loadError: 'Daten konnten nicht geladen werden.',
    reviewNote: 'Moderationsnotiz',
    reportedAt: 'Gemeldet',
    note: 'Moderationsentscheidungen können dein gesamtes Konto betreffen; Einsprüche werden der Reihe nach geprüft.',
  },
} as const;

function SafetySurface({
  locale,
  active,
  title,
  lead,
  children,
}: {
  locale: Locale;
  active: 'reports' | 'appeals';
  title: string;
  lead: string;
  children: React.ReactNode;
}) {
  const t = copy[locale];
  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <span className="ss-head__eyebrow">{t.eyebrow}</span>
          <h1 className="ss-head__title">{title}</h1>
          <p className="ss-head__lead">{lead}</p>
        </div>
      </header>

      <TabNav label={t.eyebrow} items={settingsTabs(locale, 'safety')} />

      <ChipLinks
        label={t.eyebrow}
        items={[
          {
            href: authPath(locale, 'myReports'),
            label: t.reportsTitle,
            active: active === 'reports',
          },
          {
            href: authPath(locale, 'myAppeals'),
            label: t.appealsTitle,
            active: active === 'appeals',
          },
        ]}
      />

      {children}
    </div>
  );
}

export function MyReportsPage({ locale = 'tr' }: { locale?: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [reports, setReports] = useState<Report[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setReports(await fetchMyReports());
    } catch {
      setReports([]);
      setError(t.loadError);
    }
  }, [t.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <SafetySurface locale={locale} active="reports" title={t.reportsTitle} lead={t.reportsLead}>
      {error ? (
        <ErrorBlock
          title={messages.shell.errorTitle}
          description={error}
          actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
        />
      ) : (
        <Panel>
          {reports === null ? (
            <RowSkeleton count={3} />
          ) : reports.length === 0 ? (
            <PanelBody>
              <EmptyBlock
                inline
                icon={<IconFlag size={24} />}
                title={t.emptyReports}
                description={t.emptyReportsBody}
              />
            </PanelBody>
          ) : (
            <ul className="ss-rows">
              {reports.map((report) => (
                <li key={report.publicId}>
                  <div className="ss-row">
                    <div className="ss-row__main">
                      <span className="ss-row__title">
                        {messages.states[report.targetType] ?? t.unknownType}
                        {' · '}
                        {messages.states[report.reasonCode] ?? t.unknownReason}
                      </span>
                      <span className="ss-row__meta" suppressHydrationWarning>
                        {t.reportedAt}: {formatDateTime(report.createdAt, locale)}
                      </span>
                      {report.resolutionCode ? (
                        <span className="ss-row__meta">
                          {messages.states[report.resolutionCode] ?? t.unknownReason}
                        </span>
                      ) : null}
                    </div>
                    <div className="ss-row__aside">
                      <StatusBadge status={report.status} messages={messages} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </SafetySurface>
  );
}

export function MyAppealsPage({ locale = 'tr' }: { locale?: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [appeals, setAppeals] = useState<Appeal[] | null>(null);
  const [reference, setReference] = useState('');
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const load = useCallback(async () => {
    try {
      setAppeals(await fetchMyAppeals());
    } catch {
      setAppeals([]);
      setError(t.loadError);
    }
  }, [t.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit() {
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      await createAppeal(reference.trim(), message.trim());
      setReference('');
      setMessage('');
      setNotice(t.submitted);
      await load();
    } catch {
      setError(t.error);
    } finally {
      setPending(false);
    }
  }

  return (
    <SafetySurface locale={locale} active="appeals" title={t.appealsTitle} lead={t.appealsLead}>
      {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}
      {error ? <InlineAlert>{error}</InlineAlert> : null}

      <Panel>
        <PanelHead title={t.newAppeal} />
        <PanelBody>
          <form
            className="ss-form"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <label className="ss-label">
              {t.referenceLabel}
              <span className="ss-label__hint">{t.referenceHint}</span>
              <input
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                required
                suppressHydrationWarning
              />
            </label>
            <label className="ss-label">
              {t.messageLabel}
              <textarea
                rows={4}
                minLength={10}
                maxLength={2000}
                value={message}
                placeholder={t.messagePlaceholder}
                onChange={(event) => setMessage(event.target.value)}
                required
                suppressHydrationWarning
              />
            </label>
            <Note icon={<IconShield size={16} />}>{t.note}</Note>
            <div className="ss-form__actions">
              <button
                type="submit"
                className="ss-button ss-button--primary"
                disabled={pending || message.trim().length < 10 || reference.trim().length === 0}
              >
                {t.submit}
              </button>
            </div>
          </form>
        </PanelBody>
      </Panel>

      <Panel>
        <PanelHead title={t.appealsTitle} />
        {appeals === null ? (
          <RowSkeleton count={2} />
        ) : appeals.length === 0 ? (
          <PanelBody>
            <EmptyBlock inline icon={<IconInbox size={24} />} title={t.emptyAppeals} />
          </PanelBody>
        ) : (
          <ul className="ss-rows">
            {appeals.map((appeal) => (
              <li key={appeal.publicId}>
                <div className="ss-row">
                  <div className="ss-row__main">
                    <span className="ss-row__title">
                      <IconScale size={16} /> {formatDateTime(appeal.createdAt, locale)}
                    </span>
                    <span className="ss-row__meta ss-clamp-2">{appeal.message}</span>
                    {appeal.reviewNote ? (
                      <span className="ss-row__meta">
                        {t.reviewNote}: {appeal.reviewNote}
                      </span>
                    ) : null}
                  </div>
                  <div className="ss-row__aside">
                    <StatusBadge status={appeal.status} messages={messages} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </SafetySurface>
  );
}
