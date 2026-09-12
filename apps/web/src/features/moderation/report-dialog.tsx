'use client';

import { Button, Dialog } from '@sosyospark/ui';
import { useEffect, useState } from 'react';
import { InlineAlert, Note } from '../../components/ui';
import { IconShield } from '../../components/icons';
import { getMessages, type Locale } from '../locale';
import {
  createReport,
  fetchReportReasons,
  ModerationApiError,
  type ModerationReasonCode,
  type ModerationTargetType,
} from './moderation-api';

const copy = {
  tr: {
    title: 'Şikâyet et',
    lead: 'Bu içeriği neden bildirmek istiyorsun?',
    detail: 'Açıklama (isteğe bağlı)',
    detailPlaceholder: 'Moderasyon ekibine yardımcı olacak kısa bir not',
    submit: 'Gönder',
    cancel: 'Vazgeç',
    close: 'Kapat',
    sent: 'Bildirimin moderasyon ekibine iletildi.',
    error: 'Şikâyet gönderilemedi. Lütfen tekrar dene.',
    duplicate: 'Bu içeriği daha önce bildirmişsin.',
    note: 'Bildirimin gizli tutulur; içerik sahibine kimliğin gösterilmez.',
  },
  en: {
    title: 'Report',
    lead: 'Why are you reporting this content?',
    detail: 'Description (optional)',
    detailPlaceholder: 'A short note that helps the moderation team',
    submit: 'Send',
    cancel: 'Cancel',
    close: 'Close',
    sent: 'Your report was sent to the moderation team.',
    error: 'The report could not be sent. Please try again.',
    duplicate: 'You already reported this content.',
    note: 'Reports stay confidential; your identity is not shown to the author.',
  },
  de: {
    title: 'Melden',
    lead: 'Warum meldest du diesen Inhalt?',
    detail: 'Beschreibung (optional)',
    detailPlaceholder: 'Eine kurze Notiz für das Moderationsteam',
    submit: 'Senden',
    cancel: 'Abbrechen',
    close: 'Schließen',
    sent: 'Deine Meldung wurde an das Moderationsteam gesendet.',
    error: 'Die Meldung konnte nicht gesendet werden. Bitte versuche es erneut.',
    duplicate: 'Du hast diesen Inhalt bereits gemeldet.',
    note: 'Meldungen bleiben vertraulich; deine Identität wird nicht angezeigt.',
  },
} as const;

export function ReportDialog({
  open,
  onOpenChange,
  locale,
  targetType,
  targetPublicId,
  targetLabel,
  onSubmitReport,
  successMessage,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  locale: Locale;
  targetType: ModerationTargetType;
  targetPublicId: string;
  targetLabel?: string;
  onSubmitReport?: (input: {
    reasonCode: ModerationReasonCode;
    description?: string;
  }) => Promise<unknown>;
  successMessage?: string;
}) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [reasons, setReasons] = useState<ModerationReasonCode[]>([]);
  const [reason, setReason] = useState<ModerationReasonCode | null>(null);
  const [description, setDescription] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDone(false);
    setError(null);
    void fetchReportReasons()
      .then((codes) => {
        setReasons(codes);
        setReason((current) => current ?? codes[0] ?? null);
      })
      .catch(() => setError(t.error));
  }, [open, t.error]);

  async function submit() {
    if (!reason) return;
    setPending(true);
    setError(null);
    try {
      const reportInput = {
        reasonCode: reason,
        ...(description.trim() ? { description: description.trim() } : {}),
      };
      if (onSubmitReport) {
        await onSubmitReport(reportInput);
      } else {
        await createReport({ targetType, targetPublicId, ...reportInput });
      }
      setDone(true);
      setDescription('');
    } catch (err) {
      setError(
        err instanceof ModerationApiError && err.code === 'REPORT_DUPLICATE_OPEN'
          ? t.duplicate
          : t.error,
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t.title}
      description={targetLabel ?? t.lead}
      closeLabel={t.close}
    >
      {done ? (
        <div className="ss-stack">
          <Note icon={<IconShield size={16} />}>{successMessage ?? t.sent}</Note>
          <div className="ss-btn-row ss-btn-row--end">
            <Button onClick={() => onOpenChange(false)}>{t.close}</Button>
          </div>
        </div>
      ) : (
        <div className="ss-stack">
          <fieldset className="ss-fieldset">
            <legend>{t.lead}</legend>
            {reasons.map((code) => (
              <label className="ss-radio-row" key={code}>
                <input
                  className="ss-radio"
                  type="radio"
                  name="report-reason"
                  value={code}
                  checked={reason === code}
                  onChange={() => setReason(code)}
                />
                <span>{messages.states[code] ?? code}</span>
              </label>
            ))}
          </fieldset>

          <label className="ss-label">
            {t.detail}
            <textarea
              className="ss-control"
              rows={3}
              maxLength={2000}
              value={description}
              placeholder={t.detailPlaceholder}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>

          <Note>{t.note}</Note>
          {error ? <InlineAlert>{error}</InlineAlert> : null}

          <div className="ss-btn-row ss-btn-row--end">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t.cancel}
            </Button>
            <Button
              variant="danger"
              loading={pending}
              disabled={!reason}
              onClick={() => void submit()}
            >
              {t.submit}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
