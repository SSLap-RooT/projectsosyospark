'use client';

import {
  BOOST_PACKAGES,
  type BoostPackageType,
  type BoostedPostStatus,
} from '@sosyospark/contracts';
import { useEffect, useState } from 'react';
import { IconClose } from '../../components/icons';
import { InlineAlert } from '../../components/ui';
import type { Locale } from '../locale';
import {
  OrganizationsApiError,
  boostOrganizationPost,
  fetchBoostStatus,
} from '../organizations/organizations-api';

const copy = {
  tr: {
    trigger: 'Öne Çıkar',
    title: 'Gönderiyi öne çıkar',
    lead: 'Öne çıkarılan gönderi akışta sponsorlu olarak gösterilir. Ücret katılım hakkı bakiyenizden düşülür ve süre bitince gönderi normal akışta kalır.',
    packages: {
      '1_day': '1 gün',
      '7_days': '1 hafta',
    } as Record<BoostPackageType, string>,
    credits: 'katılım hakkı',
    active: 'Bu gönderi şu anda öne çıkarılmış durumda.',
    activeUntil: 'Bitiş:',
    choose: 'Paket seç',
    confirm: 'Öne çıkar',
    cancel: 'Vazgeç',
    error: 'Öne çıkarma başlatılamadı. Tekrar deneyin.',
    insufficient: 'Katılım hakkı bakiyeniz yetersiz.',
    already: 'Bu gönderi zaten öne çıkarılmış.',
    close: 'Kapat',
  },
  en: {
    trigger: 'Boost',
    title: 'Boost this post',
    lead: 'Boosted posts are shown as sponsored in the feed. The fee is deducted from your participation credit balance, and the post stays in the normal feed when it expires.',
    packages: {
      '1_day': '1 day',
      '7_days': '1 week',
    } as Record<BoostPackageType, string>,
    credits: 'participation credits',
    active: 'This post is currently boosted.',
    activeUntil: 'Ends:',
    choose: 'Choose a package',
    confirm: 'Boost',
    cancel: 'Cancel',
    error: 'Could not start the boost. Please try again.',
    insufficient: 'Not enough participation credits.',
    already: 'This post is already boosted.',
    close: 'Close',
  },
  de: {
    trigger: 'Hervorheben',
    title: 'Beitrag hervorheben',
    lead: 'Hervorgehobene Beiträge werden im Feed als gesponsert angezeigt. Die Gebühr wird von Ihrem Teilnahmeguthaben abgezogen; nach Ablauf bleibt der Beitrag im normalen Feed.',
    packages: {
      '1_day': '1 Tag',
      '7_days': '1 Woche',
    } as Record<BoostPackageType, string>,
    credits: 'Teilnahmeguthaben',
    active: 'Dieser Beitrag ist derzeit hervorgehoben.',
    activeUntil: 'Ende:',
    choose: 'Paket wählen',
    confirm: 'Hervorheben',
    cancel: 'Abbrechen',
    error: 'Hervorhebung konnte nicht gestartet werden. Bitte erneut versuchen.',
    insufficient: 'Nicht genügend Teilnahmeguthaben.',
    already: 'Dieser Beitrag ist bereits hervorgehoben.',
    close: 'Schließen',
  },
} as const;

export function BoostPostDialog({
  locale,
  publicId,
  postPublicId,
  onClose,
}: {
  locale: Locale;
  publicId: string;
  postPublicId: string;
  onClose: (boosted: boolean) => void;
}) {
  const t = copy[locale];
  const [status, setStatus] = useState<BoostedPostStatus | null | undefined>(undefined);
  const [packageType, setPackageType] = useState<BoostPackageType>('1_day');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Durumu ilk açılışta yükle.
  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    void fetchBoostStatus(publicId, postPublicId)
      .then((next) => {
        if (!cancelled) setStatus(next);
      })
      .catch(() => {
        if (!cancelled) setStatus(null);
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [publicId, postPublicId]);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      const next = await boostOrganizationPost(publicId, postPublicId, packageType);
      setStatus(next);
      onClose(true);
    } catch (cause) {
      if (cause instanceof OrganizationsApiError) {
        if (cause.code === 'PARTICIPATION_CREDITS_INSUFFICIENT') setError(t.insufficient);
        else if (cause.code === 'POST_ALREADY_BOOSTED') setError(t.already);
        else setError(t.error);
      } else {
        setError(t.error);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ss-modal-overlay">
      <div className="ss-modal" style={{ maxWidth: '480px' }} role="dialog" aria-label={t.title}>
        <div className="ss-modal__head">
          <h2 className="ss-modal__title">{t.title}</h2>
          <button
            type="button"
            className="ss-button ss-button--ghost ss-button--icon"
            onClick={() => onClose(false)}
            aria-label={t.close}
          >
            <IconClose size={20} />
          </button>
        </div>
        <div
          className="ss-modal__body"
          style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}
        >
          <p className="ss-form__note">{t.lead}</p>
          {error ? <InlineAlert>{error}</InlineAlert> : null}
          {status ? (
            <InlineAlert tone="success">
              {`${t.active} ${t.activeUntil} ${new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(status.endsAt))}`}
            </InlineAlert>
          ) : (
            <fieldset className="ss-form">
              <legend className="ss-label">{t.choose}</legend>
              {(Object.keys(BOOST_PACKAGES) as BoostPackageType[]).map((option) => (
                <label key={option} className="ss-check">
                  <input
                    type="radio"
                    name="boost-package"
                    value={option}
                    checked={packageType === option}
                    onChange={() => setPackageType(option)}
                    disabled={busy}
                  />
                  <span>
                    {t.packages[option]} — {BOOST_PACKAGES[option].credits} {t.credits}
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          <div className="ss-btn-row">
            {!status ? (
              <button
                type="button"
                className="ss-button ss-button--primary"
                onClick={() => void confirm()}
                disabled={busy}
              >
                {t.confirm}
              </button>
            ) : null}
            <button
              type="button"
              className="ss-button ss-button--ghost"
              onClick={() => onClose(false)}
              disabled={busy}
            >
              {t.cancel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
