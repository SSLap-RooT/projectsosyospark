'use client';

import { useState, type FormEvent } from 'react';
import type { ManagedEventHostingRound } from '@sosyospark/contracts';
import { updateAuction } from '../auctions/auctions-api';
import type { Locale } from '../locale';
import { adminHostingCopy } from './admin-hosting-copy';
import { requestHostingRoundReopen } from './event-hosting-api';
import { hostingDateValue } from './hosting-review';

/**
 * Katılım Hakkı ile yürüyen ev sahipliği ihalelerinde miktar ve yeniden
 * katılım ayarları. Metinler üç dilde `adminHostingCopy`'den gelir; daha önce
 * sabit Türkçe yazıldığı için diğer dillerde anlaşılmıyordu.
 */
export function CreditRoundControls({
  locale,
  round,
  onChanged,
}: {
  locale: Locale;
  round: ManagedEventHostingRound;
  onChanged: () => Promise<void>;
}) {
  const t = adminHostingCopy[locale];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (round.financialModel !== 'participation_credits') return null;
  const reopen = round.status === 'closed' && (round.participationRound ?? 1) > 1;
  async function submit(event: FormEvent<HTMLFormElement>, action: 'credits' | 'reopen') {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      if (action === 'credits')
        await updateAuction(round.publicId, {
          requiredParticipationCredits: Number(data.get('credits')),
        });
      else
        await requestHostingRoundReopen(
          round.publicId,
          t.reopenReason,
          hostingDateValue(String(data.get('closesAt'))),
        );
      await onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t.actionFailed);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-label={t.creditsTitle}>
      <form className="ss-form" onSubmit={(event) => void submit(event, 'credits')}>
        <label className="ss-label">
          {t.creditsLabel}
          <input
            key={round.publicId}
            type="number"
            name="credits"
            min={1}
            step={1}
            required
            defaultValue={round.requiredParticipationCredits ?? 1}
            disabled={round.participationLocked || busy}
          />
        </label>
        <p>{t.creditsHelp}</p>
        {round.participationLocked ? (
          <p>{t.creditsLocked}</p>
        ) : (
          <button className="ss-button ss-button--primary" type="submit" disabled={busy}>
            {t.creditsSave}
          </button>
        )}
      </form>
      {reopen ? (
        <form className="ss-form" onSubmit={(event) => void submit(event, 'reopen')}>
          <label className="ss-label">
            {t.reopenLabel}
            <input name="closesAt" type="datetime-local" required />
          </label>
          <p>{t.reopenHelp}</p>
          <button className="ss-button ss-button--primary" type="submit" disabled={busy}>
            {t.reopenAction}
          </button>
        </form>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
    </section>
  );
}
