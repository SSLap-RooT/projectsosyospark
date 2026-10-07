'use client';

import { useEffect, useState } from 'react';
import { InlineAlert, StatusTag } from '../../components/ui';
import type { Locale } from '../locale';
import { EventHostingApiError, reviewHostingRound } from './event-hosting-api';

export const hostingReasonCopy: Record<Locale, Record<string, string>> = {
  tr: {
    EVENT_HOSTING_EVENT_NOT_PUBLISHED:
      'Etkinlik henüz yayımlanmadı veya yayından kaldırıldı. Teklif vermek için etkinliğin onaylanıp yayımlanması gerekir.',
    EVENT_HOSTING_APPROVAL_REQUIRED:
      'Teklif süreci ayrıca yönetici onayı bekliyor. Etkinliğin onaylanması tek başına teklif vermeyi açmaz.',
    EVENT_HOSTING_CHANGES_REQUESTED:
      'Yönetim teklif sürecinde düzeltme istedi. Düzenleyicinin düzeltmeleri gönderip yeniden onay alması gerekiyor.',
    EVENT_HOSTING_REJECTED:
      'Teklif süreci yönetim tarafından reddedildi; şu anda teklif kabul edilmiyor.',
    EVENT_HOSTING_WINDOW_NOT_STARTED:
      'Teklif verme süresi henüz başlamadı. Aşağıdaki teklif başlangıç tarih ve saatinde teklif verebilirsiniz.',
    EVENT_HOSTING_WINDOW_ENDED:
      'Teklif verme süresi sona erdi. Yeni teklif gönderilemez veya mevcut teklif güncellenemez.',
    EVENT_HOSTING_ROUND_NOT_OPEN:
      'Teklif süreci henüz tekliflere açılmadı veya kapatıldı. Süreci düzenleyici ya da yönetici açmalıdır.',
    BUSINESS_PROFILE_NOT_FOUND: 'Teklif verebilmek için aktif bir işletme profili gerekir.',
    ORGANIZATION_NOT_BUSINESS: 'Bu kuruluş bir işletme olarak kayıtlı değil.',
    BUSINESS_NOT_VERIFIED: 'İşletme doğrulaması tamamlanmalı.',
    BUSINESS_NOT_ACTIVE: 'İşletmenin ve işletme profilinin aktif olması gerekir.',
    BUSINESS_MEMBERSHIP_NOT_ALLOWED:
      'İşletme adına teklif vermek için sahip veya yönetici yetkisi gerekir.',
    BUSINESS_MEMBERSHIP_NOT_ACTIVE: 'İşletme üyeliğiniz aktif değil.',
    BUSINESS_USER_NOT_ACTIVE: 'Hesabınız aktif olmadığı için teklif verilemiyor.',
    BUSINESS_RESTRICTED: 'İşletmeye uygulanan aktif kısıtlama teklif vermeyi engelliyor.',
    BUSINESS_LOCATION_MISMATCH:
      'İşletmenin konumu bu teklif sürecinin il veya ilçe kapsamına uymuyor.',
    BUSINESS_CAPACITY_TOO_LOW:
      'İşletme profilindeki kapasite gereken kontenjanı karşılamıyor. Kapasite bilgilerinizi kontrol edin.',
    BUSINESS_FACILITIES_MISSING:
      'İşletme profilinde zorunlu imkânlar eksik. İmkân bilgilerinizi kontrol edin.',
    BUSINESS_OFFICIAL_HOST_OVERLAP:
      'İşletmenin aynı saatlerde başka bir resmî ev sahipliği bulunuyor.',
  },
  en: {
    EVENT_HOSTING_EVENT_NOT_PUBLISHED:
      'The event has not been published or was taken offline. It must be approved and published before offers are accepted.',
    EVENT_HOSTING_APPROVAL_REQUIRED:
      'The offer process is awaiting separate administrator approval. Event approval alone does not open submissions.',
    EVENT_HOSTING_CHANGES_REQUESTED:
      'Changes to the offer process were requested. The organizer must make corrections and obtain approval again.',
    EVENT_HOSTING_REJECTED:
      'The offer process was rejected by an administrator and is not accepting offers.',
    EVENT_HOSTING_WINDOW_NOT_STARTED:
      'Submissions have not started. You can submit from the offer start date and time shown below.',
    EVENT_HOSTING_WINDOW_ENDED:
      'The submission period has ended. New offers and changes to existing offers are no longer accepted.',
    EVENT_HOSTING_ROUND_NOT_OPEN:
      'The offer process has not been opened or has been closed. An organizer or administrator must open it.',
    BUSINESS_PROFILE_NOT_FOUND: 'An active business profile is required to submit an offer.',
    ORGANIZATION_NOT_BUSINESS: 'This organization is not registered as a business.',
    BUSINESS_NOT_VERIFIED: 'Business verification must be completed.',
    BUSINESS_NOT_ACTIVE: 'The business and its profile must be active.',
    BUSINESS_MEMBERSHIP_NOT_ALLOWED:
      'Owner or administrator permission is required to submit for this business.',
    BUSINESS_MEMBERSHIP_NOT_ACTIVE: 'Your business membership is inactive.',
    BUSINESS_USER_NOT_ACTIVE: 'Your account is inactive.',
    BUSINESS_RESTRICTED: 'An active restriction on the business prevents submissions.',
    BUSINESS_LOCATION_MISMATCH:
      'The business is outside the province or district covered by this process.',
    BUSINESS_CAPACITY_TOO_LOW:
      'The capacity recorded in the business profile is below the requirement. Check your capacity details.',
    BUSINESS_FACILITIES_MISSING:
      'Required facilities are missing from the business profile. Check your facility details.',
    BUSINESS_OFFICIAL_HOST_OVERLAP: 'The business already hosts another event at these times.',
  },
  de: {
    EVENT_HOSTING_EVENT_NOT_PUBLISHED:
      'Die Veranstaltung ist noch nicht veröffentlicht oder wurde zurückgezogen. Vor der Angebotsabgabe muss sie freigegeben und veröffentlicht sein.',
    EVENT_HOSTING_APPROVAL_REQUIRED:
      'Das Angebotsverfahren wartet auf eine separate Administratorfreigabe. Die Veranstaltungsfreigabe allein öffnet die Angebotsabgabe nicht.',
    EVENT_HOSTING_CHANGES_REQUESTED:
      'Änderungen am Angebotsverfahren wurden angefordert. Der Veranstalter muss diese einreichen und eine erneute Freigabe erhalten.',
    EVENT_HOSTING_REJECTED: 'Das Angebotsverfahren wurde abgelehnt und nimmt keine Angebote an.',
    EVENT_HOSTING_WINDOW_NOT_STARTED:
      'Die Angebotsabgabe hat noch nicht begonnen. Angebote sind ab dem unten angegebenen Zeitpunkt möglich.',
    EVENT_HOSTING_WINDOW_ENDED:
      'Der Angebotszeitraum ist beendet. Neue Angebote und Änderungen werden nicht mehr angenommen.',
    EVENT_HOSTING_ROUND_NOT_OPEN:
      'Das Verfahren wurde noch nicht geöffnet oder bereits geschlossen. Veranstalter oder Administrator müssen es öffnen.',
    BUSINESS_PROFILE_NOT_FOUND: 'Ein aktives Unternehmensprofil ist erforderlich.',
    ORGANIZATION_NOT_BUSINESS: 'Diese Organisation ist nicht als Unternehmen registriert.',
    BUSINESS_NOT_VERIFIED: 'Die Unternehmensverifizierung muss abgeschlossen werden.',
    BUSINESS_NOT_ACTIVE: 'Das Unternehmen und sein Profil müssen aktiv sein.',
    BUSINESS_MEMBERSHIP_NOT_ALLOWED:
      'Für Angebote sind Inhaber- oder Administratorrechte erforderlich.',
    BUSINESS_MEMBERSHIP_NOT_ACTIVE: 'Ihre Unternehmensmitgliedschaft ist inaktiv.',
    BUSINESS_USER_NOT_ACTIVE: 'Ihr Konto ist inaktiv.',
    BUSINESS_RESTRICTED:
      'Eine aktive Einschränkung des Unternehmens verhindert die Angebotsabgabe.',
    BUSINESS_LOCATION_MISMATCH:
      'Der Unternehmensstandort liegt außerhalb der vorgesehenen Provinz oder des Bezirks.',
    BUSINESS_CAPACITY_TOO_LOW:
      'Die Kapazität im Unternehmensprofil ist zu gering. Prüfen Sie die Kapazitätsangaben.',
    BUSINESS_FACILITIES_MISSING:
      'Erforderliche Ausstattung fehlt im Unternehmensprofil. Prüfen Sie die Angaben.',
    BUSINESS_OFFICIAL_HOST_OVERLAP:
      'Das Unternehmen ist zu dieser Zeit bereits Gastgeber einer anderen Veranstaltung.',
  },
};

export function hostingReason(locale: Locale, code: string): string {
  return (
    hostingReasonCopy[locale][code] ??
    {
      tr: 'Teklif koşulları değişmiş olabilir. Bilgileri yenileyip tekrar kontrol edin.',
      en: 'Submission conditions may have changed. Refresh the details and check again.',
      de: 'Die Angebotsbedingungen können sich geändert haben. Aktualisieren und prüfen Sie die Angaben.',
    }[locale]
  );
}

type SubmissionWindow = {
  status: string;
  approvalStatus: string;
  eventStatus?: string;
  opensAt: string;
  closesAt: string;
};

export function useSubmissionClock(
  rounds: readonly SubmissionWindow[] | null,
  refresh: () => Promise<unknown>,
) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let checkedAt = Date.now();
    const tick = () => {
      const current = Date.now();
      setNow(current);
      const crossedBoundary = rounds?.some((round) =>
        [round.opensAt, round.closesAt].some((value) => {
          const boundary = new Date(value).getTime();
          return boundary > checkedAt && boundary <= current;
        }),
      );
      checkedAt = current;
      if (crossedBoundary) void refresh();
    };
    const focus = () => {
      tick();
      void refresh();
    };
    const timer = window.setInterval(tick, 1000);
    window.addEventListener('focus', focus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', focus);
    };
  }, [rounds, refresh]);
  return now;
}

export function hostingWindowProblem(round: SubmissionWindow, now = Date.now()): string | null {
  if (round.eventStatus && round.eventStatus !== 'published')
    return 'EVENT_HOSTING_EVENT_NOT_PUBLISHED';
  if (round.approvalStatus !== 'approved')
    return round.approvalStatus === 'changes_requested'
      ? 'EVENT_HOSTING_CHANGES_REQUESTED'
      : round.approvalStatus === 'rejected'
        ? 'EVENT_HOSTING_REJECTED'
        : 'EVENT_HOSTING_APPROVAL_REQUIRED';
  if (now >= new Date(round.closesAt).getTime()) return 'EVENT_HOSTING_WINDOW_ENDED';
  if (round.status !== 'open') return 'EVENT_HOSTING_ROUND_NOT_OPEN';
  if (now < new Date(round.opensAt).getTime()) return 'EVENT_HOSTING_WINDOW_NOT_STARTED';
  return null;
}

export function HostingSubmissionInfo({
  locale,
  round,
  reasons = [],
  now,
}: {
  locale: Locale;
  round: SubmissionWindow;
  reasons?: string[];
  now?: number;
}) {
  const t = hostingReviewCopy[locale];
  const windowProblem = hostingWindowProblem(round, now);
  const problems = [
    ...new Set([
      ...reasons.filter(
        (code) => code !== 'EVENT_HOSTING_WINDOW_NOT_STARTED' || windowProblem === code,
      ),
      ...(windowProblem ? [windowProblem] : []),
    ]),
  ];
  return (
    <div className="hosting-submission-info" aria-live="polite">
      {problems.map((code) => (
        <InlineAlert key={code}>{hostingReason(locale, code)}</InlineAlert>
      ))}
      <dl className="hosting-facts">
        <div>
          <dt>{t.opens}</dt>
          <dd>{hostingDateTime(round.opensAt, locale)} (UTC+3)</dd>
        </div>
        <div>
          <dt>{t.closes}</dt>
          <dd>{hostingDateTime(round.closesAt, locale)} (UTC+3)</dd>
        </div>
      </dl>
    </div>
  );
}

export const hostingReviewCopy = {
  tr: {
    cancel: 'Vazgeç',
    invalidDates: 'Teklif bitişi, başlangıçtan ve şu andan sonra olmalıdır.',
    closedCorrection:
      'Teklif alımı kapalı kalır. İstenen düzeltmeleri kaydedip yeniden onaya gönderin. Teklif tarihleri ve işletmelerin mevcut teklifleri korunur.',
    requirementsLocked:
      'Bu teklif süreci daha önce açıldı. Kapasite, gerekli imkânlar ve diğer teklif koşulları korunur. Bu koşulların değişmesi gerekiyorsa mevcut süreci iptal edip yeni bir süreç oluşturun.',
    title: 'Teklif süreci onayı',
    pending_approval: 'Yönetici onayı bekleniyor',
    approved: 'Teklif süreci onaylandı',
    changes_requested: 'Düzeltme istendi',
    rejected: 'Teklif süreci reddedildi',
    hint: 'Bu tarihler işletmelerin teklif gönderebileceği zaman aralığıdır. Saatler Türkiye saatidir. Etkinliğin ve bu teklif sürecinin ayrı ayrı yönetici onayı alması gerekir; onaydan sonra süreç tekliflere açılabilir.',
    opens: 'Teklif başlangıç tarihi ve saati',
    closes: 'Teklif bitiş tarihi ve saati',
    reason: 'Karar gerekçesi',
    required: 'Düzeltme veya ret kararının gerekçesini yazın.',
    approve: 'Teklif sürecini onayla',
    correct: 'Düzeltme iste',
    reject: 'Reddet',
    save: 'Değişiklikleri kaydet',
    resubmit: 'Yeniden onaya gönder',
    edit: 'Teklif sürecini düzenle',
    error: 'İşlem tamamlanamadı. Lütfen tekrar deneyin.',
  },
  en: {
    cancel: 'Cancel',
    invalidDates: 'The submission end must be after the start and in the future.',
    closedCorrection:
      'Submissions remain closed. Save the requested changes and resubmit for approval. Submission dates and existing business offers are preserved.',
    requirementsLocked:
      'This process has already been opened. Capacity, required facilities and other offer conditions are preserved. To change these conditions, cancel the current process and create a new one.',
    title: 'Offer process approval',
    pending_approval: 'Awaiting administrator approval',
    approved: 'Offer process approved',
    changes_requested: 'Changes requested',
    rejected: 'Offer process rejected',
    hint: 'These dates define when businesses can submit offers. Times are in Turkey time. The event and this offer process each require administrator approval. The process can be opened for offers after approval.',
    opens: 'Offer submission start date and time',
    closes: 'Offer submission end date and time',
    reason: 'Decision reason',
    required: 'Explain the requested changes or rejection.',
    approve: 'Approve offer process',
    correct: 'Request changes',
    reject: 'Reject',
    save: 'Save changes',
    resubmit: 'Resubmit for approval',
    edit: 'Edit offer process',
    error: 'The action could not be completed. Please try again.',
  },
  de: {
    cancel: 'Abbrechen',
    invalidDates: 'Das Angebotsende muss nach dem Beginn und in der Zukunft liegen.',
    closedCorrection:
      'Die Angebotsabgabe bleibt geschlossen. Speichern Sie die Änderungen und senden Sie sie erneut zur Freigabe. Die Abgabezeiten und vorhandenen Angebote bleiben erhalten.',
    requirementsLocked:
      'Dieses Verfahren war bereits geöffnet. Kapazität, erforderliche Ausstattung und weitere Angebotsbedingungen bleiben erhalten. Für neue Bedingungen muss das bestehende Verfahren abgebrochen und ein neues angelegt werden.',
    title: 'Freigabe des Angebotsverfahrens',
    pending_approval: 'Wartet auf Administratorfreigabe',
    approved: 'Angebotsverfahren freigegeben',
    changes_requested: 'Änderungen angefordert',
    rejected: 'Angebotsverfahren abgelehnt',
    hint: 'Diese Daten bestimmen, wann Unternehmen Angebote einreichen können. Es gilt die türkische Zeit. Veranstaltung und Angebotsverfahren benötigen jeweils eine Administratorfreigabe. Danach kann das Verfahren für Angebote geöffnet werden.',
    opens: 'Beginn der Angebotsabgabe: Datum und Uhrzeit',
    closes: 'Ende der Angebotsabgabe: Datum und Uhrzeit',
    reason: 'Begründung der Entscheidung',
    required: 'Begründen Sie die angeforderten Änderungen oder die Ablehnung.',
    approve: 'Angebotsverfahren freigeben',
    correct: 'Änderungen anfordern',
    reject: 'Ablehnen',
    save: 'Änderungen speichern',
    resubmit: 'Erneut zur Freigabe senden',
    edit: 'Angebotsverfahren bearbeiten',
    error: 'Die Aktion konnte nicht abgeschlossen werden. Bitte erneut versuchen.',
  },
} as const;

export function hostingDateInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() + 3 * 60 * 60 * 1000).toISOString().slice(0, 16);
}

export function hostingDateValue(value: string): string {
  return new Date(`${value}:00+03:00`).toISOString();
}

export function hostingDateTime(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Istanbul',
  }).format(new Date(iso));
}

type Review = {
  publicId: string;
  status: string;
  approvalStatus: 'pending_approval' | 'approved' | 'changes_requested' | 'rejected';
  approvalReason: string | null;
};

export function HostingReviewStatus({ locale, round }: { locale: Locale; round: Review }) {
  const t = hostingReviewCopy[locale];
  // Historical completed selections do not require a new approval to finish payment.
  if (
    round.approvalStatus === 'pending_approval' &&
    ['winner_selected', 'payment_pending', 'awarded', 'cancelled', 'failed'].includes(round.status)
  )
    return null;
  return (
    <div className="hosting-review-status">
      <StatusTag tone={round.approvalStatus === 'approved' ? 'success' : 'info'}>
        {t[round.approvalStatus]}
      </StatusTag>
      {round.approvalReason ? (
        <p className="auction-doc__prose">
          <strong>{t.reason}: </strong>
          {round.approvalReason}
        </p>
      ) : null}
    </div>
  );
}

export function HostingReviewActions({
  locale,
  round,
  onReviewed,
}: {
  locale: Locale;
  round: Review;
  onReviewed: () => Promise<unknown> | void;
}) {
  const t = hostingReviewCopy[locale];
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function decide(decision: 'approve' | 'request-changes' | 'reject') {
    if (busy) return;
    if (decision !== 'approve' && !reason.trim()) {
      setError(t.required);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await reviewHostingRound(round.publicId, decision, reason);
      setReason('');
      await onReviewed();
    } catch (caught) {
      setError(
        caught instanceof EventHostingApiError && locale === 'tr' ? caught.message : t.error,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-label={t.title} className="ss-form">
      <HostingReviewStatus locale={locale} round={round} />
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {round.approvalStatus === 'pending_approval' &&
      ['draft', 'open', 'closed', 'payment_defaulted'].includes(round.status) ? (
        <>
          <label className="ss-label">
            {t.reason}
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={1000}
            />
          </label>
          <div className="ss-btn-row">
            <button
              type="button"
              className="ss-button ss-button--primary"
              disabled={busy}
              onClick={() => void decide('approve')}
            >
              {t.approve}
            </button>
            <button
              type="button"
              className="ss-button ss-button--secondary"
              disabled={busy}
              onClick={() => void decide('request-changes')}
            >
              {t.correct}
            </button>
            <button
              type="button"
              className="ss-button ss-button--ghost"
              disabled={busy}
              onClick={() => void decide('reject')}
            >
              {t.reject}
            </button>
          </div>
        </>
      ) : null}
    </section>
  );
}
