'use client';

import { useState, type FormEvent } from 'react';
import type { ManagedEventHostingRound } from '@sosyospark/contracts';
import { updateAuction } from '../auctions/auctions-api';
import { openHostingRound } from './event-hosting-api';

export function CreditRoundControls({
  round,
  onChanged,
}: {
  round: ManagedEventHostingRound;
  onChanged: () => Promise<void>;
}) {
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
        await openHostingRound(
          round.publicId,
          'Yeniden katılım',
          new Date(String(data.get('closesAt'))).toISOString(),
        );
      await onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-label="Katılım Hakkı koşulları">
      <form className="ss-form" onSubmit={(event) => void submit(event, 'credits')}>
        <label className="ss-label">
          Gerekli Katılım Hakkı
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
        <p>
          İhaleye katılan her işletmeden bu kadar Katılım Hakkı geçici olarak ayrılır. Kazananın
          hakkı kullanılır, diğer işletmelerin hakları geri açılır.
        </p>
        {round.participationLocked ? (
          <p>İlk işletme katıldığı için miktar değiştirilemez.</p>
        ) : (
          <button className="ss-button ss-button--primary" type="submit" disabled={busy}>
            Kaydet
          </button>
        )}
      </form>
      {reopen ? (
        <form className="ss-form" onSubmit={(event) => void submit(event, 'reopen')}>
          <label className="ss-label">
            Yeni son katılım zamanı
            <input name="closesAt" type="datetime-local" required />
          </label>
          <p>Tüketilmiş haklar geri verilmez. İşletmeler yeniden katılıp hak ayırmalıdır.</p>
          <button className="ss-button ss-button--primary" type="submit" disabled={busy}>
            Yeniden Katılıma Aç
          </button>
        </form>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
    </section>
  );
}
