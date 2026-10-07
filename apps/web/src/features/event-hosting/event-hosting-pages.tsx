'use client';
import { purchaseJson } from '../finance/direct-purchases';
import { CreditRoundControls } from './credit-round-controls';

import type {
  AdminSealedHostingBid,
  BusinessEventHostingOpportunity,
  Event,
  EventHostingOffer,
  ManagedEventHostingRound,
} from '@sosyospark/contracts';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { DetailDrawer, DetailTrigger } from '../../components/detail-drawer';
import { formatDateTime, formatMoney } from '../../components/format';
import { StatusBadge } from '../../components/status-badge';
import {
  EmptyBlock,
  ErrorBlock,
  InlineAlert,
  Panel,
  PanelBody,
  PanelHead,
  RetryButton,
  RowSkeleton,
  StatusTag,
  TabStrip,
} from '../../components/ui';
import { getMessages, type Locale } from '../locale';
import { eventManagePath } from '../auth/routes';
import { businessFacilitiesCopy } from '../organizations/business-facilities';
import { adminHostingCopy } from './admin-hosting-copy';
import adminStyles from './admin-hosting.module.css';
import {
  EventHostingApiError,
  fetchAdminHostingRounds,
  fetchBusinessHostingOpportunities,
  fetchManagedHostingRound,
  fetchManagedHostingRounds,
  createHostingRound,
  openHostingRound,
  requestHostingRoundReopen,
  fetchHostingRecommendation,
  selectHostingWinner,
  submitFreeHostingOffer,
  submitSealedHostingBid,
  updateHostingRound,
  resubmitHostingRound,
} from './event-hosting-api';
import {
  HostingReviewActions,
  HostingReviewStatus,
  HostingSubmissionInfo,
  hostingWindowProblem,
  hostingReviewCopy,
  hostingDateInput,
  hostingDateValue,
  hostingDateTime,
  useSubmissionClock,
} from './hosting-review';

export function EventHostingRoundSetup({ locale, event }: { locale: Locale; event: Event }) {
  const [round, setRound] = useState<ManagedEventHostingRound | null>(null);
  const [recommendation, setRecommendation] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const loadVersion = useRef(0);
  const review = hostingReviewCopy[locale];
  const mode = event.hostingMode;
  const canHaveRound = mode === 'hosting_offers' || mode === 'sealed_hosting_bid';
  const closedCorrection = Boolean(
    round &&
    ['closed', 'payment_defaulted'].includes(round.status) &&
    ['changes_requested', 'rejected'].includes(round.approvalStatus),
  );
  const requirementsLocked = Boolean(
    round && (round.requirementsLocked || round.status !== 'draft'),
  );
  const refresh = useCallback(async () => {
    if (!canHaveRound) return;
    const version = ++loadVersion.current;
    setLoading(true);
    try {
      const [rounds, suggestion] = await Promise.all([
        fetchManagedHostingRounds(event.organizer.groupSlug ?? undefined),
        fetchHostingRecommendation(event.publicId),
      ]);
      if (version !== loadVersion.current) return;
      setRound(rounds.find((item) => item.eventPublicId === event.publicId) ?? null);
      setRecommendation(modeLabel(locale, suggestion.recommendedMode));
      setLoadFailed(false);
      setError(null);
    } catch {
      if (version === loadVersion.current) {
        setLoadFailed(true);
        setError(hostingModeText(locale).loadFailed);
      }
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }, [canHaveRound, event.organizer.groupSlug, event.publicId, locale]);
  useEffect(() => {
    void refresh();
    return () => {
      loadVersion.current += 1;
    };
  }, [refresh, locale]);
  if (!canHaveRound)
    return (
      <Panel>
        <PanelHead title={hostingModeText(locale).label} description={modeLabel(locale, mode)} />
      </Panel>
    );

  async function create(eventForm: FormEvent<HTMLFormElement>) {
    eventForm.preventDefault();
    if (busy || loading || loadFailed) return;
    const form = new FormData(eventForm.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const opensAt =
        closedCorrection && round ? round.opensAt : hostingDateValue(String(form.get('opensAt')));
      const closesAt =
        closedCorrection && round ? round.closesAt : hostingDateValue(String(form.get('closesAt')));
      if (
        new Date(closesAt) <= new Date(opensAt) ||
        (!closedCorrection && new Date(closesAt) <= new Date())
      ) {
        setError(review.invalidDates);
        return;
      }
      const fields = {
        opensAt,
        closesAt,
        minimumCapacity:
          requirementsLocked && round
            ? round.minimumCapacity
            : Number(form.get('minimumCapacity') ?? event.capacity),
        requiredFacilities:
          requirementsLocked && round
            ? round.requiredFacilities
            : {
                ...(round?.requiredFacilities ?? {}),
                hasInternet: form.get('hasInternet') === 'on' ? (true as const) : undefined,
                hasAirConditioning:
                  form.get('hasAirConditioning') === 'on' ? (true as const) : undefined,
                hasKidsArea: form.get('hasKidsArea') === 'on' ? (true as const) : undefined,
                hasMusic: form.get('hasMusic') === 'on' ? (true as const) : undefined,
              },
      };
      const saved = round
        ? await updateHostingRound(round.publicId, fields)
        : await createHostingRound({
            ...fields,
            eventPublicId: event.publicId,
            mode: mode as 'hosting_offers' | 'sealed_hosting_bid',
            ...(mode === 'sealed_hosting_bid'
              ? { requiredParticipationCredits: Number(form.get('requiredParticipationCredits')) }
              : {}),
          });
      setRound({ ...round, ...saved, assignment: round?.assignment ?? null });
      setEditing(false);
    } catch (caught) {
      setError(
        caught instanceof EventHostingApiError && locale === 'tr' ? caught.message : review.error,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel>
      <PanelHead
        title={hostingModeText(locale).roundTitle}
        description={`${modeLabel(locale, mode)}${recommendation ? ` · ${hostingModeText(locale).suggestion}: ${recommendation}` : ''}`}
      />
      <PanelBody>
        {error ? <InlineAlert>{error}</InlineAlert> : null}
        <p className="ss-head__lead">{review.hint}</p>
        {round ? <HostingReviewStatus locale={locale} round={round} /> : null}
        {loading ? (
          <RowSkeleton count={3} />
        ) : loadFailed ? (
          <RetryButton label={getMessages(locale).shell.retry} onClick={() => void refresh()} />
        ) : round && !editing ? (
          <div className="hosting-round-summary">
            {round.financialModel === 'participation_credits' &&
            round.status === 'closed' &&
            (round.participationRound ?? 1) > 1 ? (
              <form
                className="ss-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  const data = new FormData(event.currentTarget);
                  setBusy(true);
                  void requestHostingRoundReopen(
                    round.publicId,
                    hostingModeText(locale).reopenReason,
                    hostingDateValue(String(data.get('closesAt'))),
                  )
                    .then(() => refresh())
                    .catch(() => setError(hostingModeText(locale).reopenFailed))
                    .finally(() => setBusy(false));
                }}
              >
                <label className="ss-label">
                  {review.closes}
                  <input name="closesAt" type="datetime-local" required />
                </label>
                <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
                  {adminHostingCopy[locale].reopenAction}
                </button>
                <p>{adminHostingCopy[locale].reopenHelp}</p>
              </form>
            ) : null}
            <dl className="hosting-facts">
              <Fact label={copy[locale].round} value={statusLabel(locale, round.status)} />
              <Fact label={copy[locale].capacity} value={String(round.minimumCapacity)} />
              <Fact label={review.opens} value={hostingDateTime(round.opensAt, locale)} />
              <Fact label={review.closes} value={hostingDateTime(round.closesAt, locale)} />
            </dl>
            {round.status === 'draft' || closedCorrection ? (
              <div className="ss-btn-row">
                <button
                  type="button"
                  className="ss-button ss-button--secondary"
                  disabled={busy}
                  onClick={() => setEditing(true)}
                >
                  {review.edit}
                </button>
                {['changes_requested', 'rejected'].includes(round.approvalStatus) ? (
                  <button
                    type="button"
                    className="ss-button ss-button--primary"
                    disabled={busy}
                    onClick={() => {
                      setBusy(true);
                      setError(null);
                      void resubmitHostingRound(round.publicId)
                        .then(() => refresh())
                        .catch((caught: unknown) =>
                          setError(
                            caught instanceof EventHostingApiError && locale === 'tr'
                              ? caught.message
                              : review.error,
                          ),
                        )
                        .finally(() => setBusy(false));
                    }}
                  >
                    {review.resubmit}
                  </button>
                ) : null}
                {round.status === 'draft' ? (
                  <button
                    type="button"
                    className="ss-button ss-button--primary"
                    disabled={
                      busy || round.approvalStatus !== 'approved' || event.status !== 'published'
                    }
                    onClick={() => {
                      setBusy(true);
                      void openHostingRound(round.publicId)
                        .then(() => refresh())
                        .catch((caught: unknown) =>
                          setError(
                            caught instanceof EventHostingApiError && locale === 'tr'
                              ? caught.message
                              : review.error,
                          ),
                        )
                        .finally(() => setBusy(false));
                    }}
                  >
                    {hostingModeText(locale).openRound}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : (
          <form className="ss-form" onSubmit={(formEvent) => void create(formEvent)}>
            {closedCorrection ? <p>{review.closedCorrection}</p> : null}
            {requirementsLocked ? <p>{review.requirementsLocked}</p> : null}
            {mode === 'sealed_hosting_bid' && !round ? (
              <label className="ss-label">
                Gerekli Katılım Hakkı
                <input
                  name="requiredParticipationCredits"
                  type="number"
                  min={1}
                  step={1}
                  required
                />
                <span>
                  İhaleye katılan her işletmeden bu kadar Katılım Hakkı geçici olarak ayrılır.
                  Kazananın hakkı kullanılır, diğer işletmelerin hakları geri açılır.
                </span>
              </label>
            ) : null}
            <div className="ss-form__grid">
              <label className="ss-label">
                {review.opens}
                <input
                  name="opensAt"
                  type="datetime-local"
                  defaultValue={round ? hostingDateInput(round.opensAt) : ''}
                  disabled={closedCorrection}
                  required
                />
              </label>
              <label className="ss-label">
                {review.closes}
                <input
                  name="closesAt"
                  type="datetime-local"
                  defaultValue={round ? hostingDateInput(round.closesAt) : ''}
                  disabled={closedCorrection}
                  required
                />
              </label>
              <label className="ss-label">
                {copy[locale].capacity}
                <input
                  name="minimumCapacity"
                  type="number"
                  min={1}
                  defaultValue={round?.minimumCapacity ?? event.capacity}
                  disabled={requirementsLocked}
                  required
                />
              </label>
            </div>
            <fieldset className="ss-fieldset" disabled={requirementsLocked}>
              <legend>{copy[locale].facilities}</legend>
              {(['hasInternet', 'hasAirConditioning', 'hasKidsArea', 'hasMusic'] as const).map(
                (key) => (
                  <label className="ss-check" key={key}>
                    <input
                      name={key}
                      type="checkbox"
                      defaultChecked={round?.requiredFacilities[key] === true}
                    />
                    {businessFacilitiesCopy[locale].fields[key].label}
                  </label>
                ),
              )}
            </fieldset>
            <div className="ss-btn-row">
              <button className="ss-button ss-button--primary" disabled={busy || loading}>
                {round ? review.save : hostingModeText(locale).createRound}
              </button>
              {round ? (
                <button
                  type="button"
                  className="ss-button ss-button--secondary"
                  disabled={busy}
                  onClick={() => setEditing(false)}
                >
                  {review.cancel}
                </button>
              ) : null}
            </div>
          </form>
        )}
      </PanelBody>
    </Panel>
  );
}

const copy = {
  tr: {
    title: 'Ev Sahipliği Fırsatları',
    lead: 'Yaklaşan topluluk buluşmalarına işletmeniz adına ev sahipliği teklif edin.',
    empty: 'Şu anda işletmenize uygun açık bir ev sahipliği fırsatı yok.',
    registered: 'Kayıtlı katılımcı',
    capacity: 'Gerekli kapasite',
    facilities: 'Gerekli imkânlar',
    closes: 'Teklif kapanışı',
    free: 'Ev Sahipliği Teklifi Ver',
    sealed: 'Kapalı Teklif Ver',
    benefit: 'Katılımcı avantajı',
    reserved: 'Ayıracağınız kapasite',
    message: 'Grup yöneticisine mesaj',
    amount: 'Platform ev sahipliği teklif tutarı',
    commitments: 'Taahhütler',
    commitmentHint: 'Her satıra bir taahhüt yazın.',
    privacy: 'Teklifler diğer işletmeler tarafından görülmez.',
    loserPayment:
      'Yalnız seçilen işletme için ödeme yükümlülüğü oluşur; seçilmeyen işletmeler ödeme yapmaz.',
    submit: 'Teklifi gönder',
    submitted: 'Teklifiniz kaydedildi.',
    own: 'Teklifiniz',
    legacyBid: 'Eski teklif kaydı eksik; bu teklif seçime kapalıdır.',
    ineligible: 'Bu fırsat için uygun değilsiniz.',
    groupTitle: 'Ev sahipliği teklifleri',
    groupLead: 'Ücretsiz teklifleri karşılaştırın ve etkinliğe en uygun ev sahibini seçin.',
    choose: 'Ev sahibi seç',
    reason: 'Seçim gerekçesi',
    reasonRequired: 'Seçim gerekçesi zorunludur.',
    selected: 'Resmî ev sahibi atandı.',
    adminTitle: 'Ev sahipliği yönetimi',
    adminLead:
      'Etkinlik turlarını ve gelen teklifleri inceleyin; gerekçenizi yazarak resmî ev sahibini seçin.',
    mode: 'Ev sahipliği modeli',
    round: 'Tur durumu',
    payment: 'Ödeme durumu',
    assignment: 'Resmî atama',
    eligible: 'Uygun',
    conflict: 'Takvim çakışması',
    missing: 'Eksik imkânlar',
    noOffers: 'Henüz teklif yok.',
    detailUnavailable: 'Bu turun ayrıntıları şu anda görüntülenemiyor.',
    rounds: 'Etkinlik turları',
    detail: 'Tur ayrıntıları',
    selectRound: 'Ayrıntıları ve teklifleri görmek için soldan bir etkinlik seçin.',
  },
  en: {
    title: 'Hosting opportunities',
    lead: 'Offer to host upcoming community gatherings at your business.',
    empty: 'There are no open hosting opportunities suitable for your business.',
    registered: 'Registered participants',
    capacity: 'Required capacity',
    facilities: 'Required facilities',
    closes: 'Offer closes',
    free: 'Submit hosting offer',
    sealed: 'Submit sealed bid',
    benefit: 'Participant benefit',
    reserved: 'Reserved capacity',
    message: 'Message to the group manager',
    amount: 'Platform hosting bid amount',
    commitments: 'Commitments',
    commitmentHint: 'Enter one commitment per line.',
    privacy: 'Bids are not visible to other businesses.',
    loserPayment:
      'Only the selected business incurs a payment obligation; unsuccessful businesses do not pay.',
    submit: 'Submit',
    submitted: 'Your offer was saved.',
    own: 'Your offer',
    legacyBid: 'This legacy bid is incomplete and cannot be selected.',
    ineligible: 'Your business is not eligible for this opportunity.',
    groupTitle: 'Hosting offers',
    groupLead: 'Compare free offers and choose the most suitable host for the event.',
    choose: 'Choose host',
    reason: 'Selection reason',
    reasonRequired: 'A selection reason is required.',
    selected: 'The official host was assigned.',
    adminTitle: 'Hosting management',
    adminLead: 'Review round, eligibility, bid, payment and official assignment state together.',
    mode: 'Hosting mode',
    round: 'Round state',
    payment: 'Payment state',
    assignment: 'Official assignment',
    eligible: 'Eligible',
    conflict: 'Schedule conflict',
    missing: 'Missing facilities',
    noOffers: 'No offers yet.',
    detailUnavailable: 'Round details are not currently available.',
    rounds: 'Event rounds',
    detail: 'Round details',
    selectRound: 'Select an event on the left to view its details and offers.',
  },
  de: {
    title: 'Gastgebermöglichkeiten',
    lead: 'Bieten Sie an, kommende Community-Treffen in Ihrem Unternehmen auszurichten.',
    empty: 'Derzeit gibt es keine passenden offenen Gastgebermöglichkeiten.',
    registered: 'Angemeldete Teilnehmer',
    capacity: 'Erforderliche Kapazität',
    facilities: 'Erforderliche Ausstattung',
    closes: 'Angebotsende',
    free: 'Gastgeberangebot abgeben',
    sealed: 'Verdecktes Gebot abgeben',
    benefit: 'Teilnehmervorteil',
    reserved: 'Reservierte Kapazität',
    message: 'Nachricht an die Gruppenleitung',
    amount: 'Gebot für die Plattform',
    commitments: 'Zusagen',
    commitmentHint: 'Eine Zusage pro Zeile.',
    privacy: 'Gebote sind für andere Unternehmen nicht sichtbar.',
    loserPayment:
      'Nur für das ausgewählte Unternehmen entsteht eine Zahlungspflicht; nicht ausgewählte Unternehmen zahlen nicht.',
    submit: 'Absenden',
    submitted: 'Ihr Angebot wurde gespeichert.',
    own: 'Ihr Angebot',
    legacyBid: 'Dieses ältere Gebot ist unvollständig und kann nicht ausgewählt werden.',
    ineligible: 'Ihr Unternehmen ist für diese Möglichkeit nicht geeignet.',
    groupTitle: 'Gastgeberangebote',
    groupLead: 'Vergleichen Sie kostenlose Angebote und wählen Sie den passenden Gastgeber.',
    choose: 'Gastgeber wählen',
    reason: 'Auswahlbegründung',
    reasonRequired: 'Eine Auswahlbegründung ist erforderlich.',
    selected: 'Der offizielle Gastgeber wurde zugewiesen.',
    adminTitle: 'Gastgeberverwaltung',
    adminLead: 'Runde, Eignung, Gebote, Zahlung und offizielle Zuweisung gemeinsam prüfen.',
    mode: 'Gastgebermodell',
    round: 'Rundenstatus',
    payment: 'Zahlungsstatus',
    assignment: 'Offizielle Zuweisung',
    eligible: 'Geeignet',
    conflict: 'Terminkonflikt',
    missing: 'Fehlende Ausstattung',
    noOffers: 'Noch keine Angebote.',
    detailUnavailable: 'Rundendetails sind derzeit nicht verfügbar.',
    rounds: 'Veranstaltungsrunden',
    detail: 'Rundendetails',
    selectRound: 'Wähle links eine Veranstaltung aus, um Details und Angebote anzuzeigen.',
  },
} as const;

export function BusinessHostingOpportunitiesPage({
  locale,
  businessProfilePublicId,
}: {
  locale: Locale;
  businessProfilePublicId: string;
}) {
  const t = copy[locale];
  const [items, setItems] = useState<BusinessEventHostingOpportunity[] | null>(null);
  const [availableCredits, setAvailableCredits] = useState<number | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadVersion = useRef(0);
  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    try {
      const [opportunities, rights] = await Promise.allSettled([
        fetchBusinessHostingOpportunities(businessProfilePublicId),
        purchaseJson(`/api/v1/organizations/${businessProfilePublicId}/participation-rights`),
      ]);
      if (version !== loadVersion.current) return;
      if (opportunities.status === 'rejected') throw opportunities.reason;
      setItems(opportunities.value);
      setAvailableCredits(
        rights.status === 'fulfilled' ? rights.value.account.availableCredits : null,
      );
      setError(null);
    } catch {
      if (version !== loadVersion.current) return;
      setError(locale === 'tr' ? 'Fırsatlar yüklenemedi.' : 'Opportunities could not be loaded.');
    }
  }, [businessProfilePublicId, locale]);

  useEffect(() => {
    setItems(null);
    setActive(null);
    setAvailableCredits(null);
    void load();
    return () => {
      loadVersion.current += 1;
    };
  }, [load]);
  const now = useSubmissionClock(items, load);

  async function submit(event: FormEvent<HTMLFormElement>, item: BusinessEventHostingOpportunity) {
    event.preventDefault();
    if (busy || !item.eligibility.eligible || hostingWindowProblem(item)) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (item.mode === 'hosting_offers') {
        await submitFreeHostingOffer(item.publicId, {
          businessProfilePublicId,
          participantBenefit: String(form.get('participantBenefit') ?? ''),
          reservedCapacity: Number(form.get('reservedCapacity') ?? 0),
          message: String(form.get('message') || '') || null,
          relevantOfferTerms: {},
        });
      } else {
        await submitSealedHostingBid(item.publicId, {
          businessProfilePublicId,
          ...(item.requiredParticipationCredits
            ? {}
            : { hostingFeeOfferKurus: moneyToKurus(String(form.get('amount') ?? '')) }),
          committedCapacity: Number(form.get('reservedCapacity') ?? 0),
          participantBenefit: String(form.get('participantBenefit') ?? ''),
          facilityCommitments: String(form.get('commitments') ?? '')
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean),
          message: String(form.get('message') || '') || null,
        });
      }
      setNotice(t.submitted);
      setActive(null);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Katılım tamamlanamadı.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ss-page hosting-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <span className="ss-head__eyebrow">SosyoSpark</span>
          <h1 className="ss-head__title">{t.title}</h1>
          <p className="ss-head__lead">{t.lead}</p>
        </div>
      </header>
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}
      {items === null ? (
        <Panel>
          <RowSkeleton count={4} />
        </Panel>
      ) : items.length === 0 ? (
        <EmptyBlock title={t.empty} />
      ) : (
        <div className="hosting-grid">
          {items.map((item) => {
            const own = item.mode === 'hosting_offers' ? item.myOffer : item.myBid;
            const canSubmit = item.eligibility.eligible && !hostingWindowProblem(item, now);
            return (
              <Panel key={item.publicId} className="hosting-card">
                <PanelHead
                  title={item.event.title}
                  description={`${formatDateTime(item.event.startsAt, locale)} · ${item.event.district?.name ?? item.event.province.name}`}
                  actions={
                    <StatusTag tone={item.status === 'open' ? 'success' : 'neutral'}>
                      {statusLabel(locale, item.status)}
                    </StatusTag>
                  }
                />
                <PanelBody>
                  <dl className="hosting-facts">
                    <Fact
                      label={t.registered}
                      value={String(item.event.registeredParticipantCount)}
                    />
                    <Fact label={t.capacity} value={String(item.minimumCapacity)} />
                    <Fact label={t.mode} value={modeLabel(locale, item.mode)} />
                  </dl>
                  <HostingSubmissionInfo
                    locale={locale}
                    round={item}
                    reasons={item.eligibility.reasons}
                    now={now}
                  />
                  <FacilityChips
                    locale={locale}
                    facilities={item.requiredFacilities}
                    emptyLabel={t.facilities}
                  />
                  {item.mode === 'sealed_hosting_bid' ? (
                    <div className="hosting-privacy">
                      {item.requiredParticipationCredits ? (
                        <p>
                          Bu ihaleye katılmak için {item.requiredParticipationCredits} Katılım Hakkı
                          gerekir.
                        </p>
                      ) : null}
                      {item.requiredParticipationCredits && availableCredits !== null ? (
                        <p>Kullanılabilir Katılım Hakkı: {availableCredits}</p>
                      ) : null}
                      {item.requiredParticipationCredits &&
                      availableCredits !== null &&
                      availableCredits < item.requiredParticipationCredits ? (
                        <p>Bu ihaleye katılmak için yeterli Katılım Hakkınız yok.</p>
                      ) : null}
                      <strong>{t.privacy}</strong>
                      <span>
                        {item.requiredParticipationCredits
                          ? 'Katılım Hakları geçici olarak ayrılır. Kazananın hakları kullanılır; diğer işletmelerin hakları serbest bırakılır.'
                          : t.loserPayment}
                      </span>
                    </div>
                  ) : null}
                  {own ? (
                    <div className="hosting-own">
                      <span>{t.own}</span>
                      <StatusTag tone={own.status === 'selected' ? 'success' : 'info'}>
                        {statusLabel(locale, own.status)}
                      </StatusTag>
                      {'hostingFeeOfferKurus' in own && own.hostingFeeOfferKurus !== null ? (
                        <strong>{formatMoney(own.hostingFeeOfferKurus, locale)}</strong>
                      ) : null}
                      <p>
                        {'hostingFeeOfferKurus' in own && isLegacyBid(own)
                          ? t.legacyBid
                          : own.participantBenefit}
                      </p>
                    </div>
                  ) : null}
                  {(!own || ((item.participationRound ?? 1) > 1 && own.status !== 'submitted')) &&
                  canSubmit ? (
                    <button
                      type="button"
                      className="ss-button ss-button--primary"
                      disabled={Boolean(
                        item.requiredParticipationCredits &&
                        (availableCredits === null ||
                          availableCredits < item.requiredParticipationCredits),
                      )}
                      onClick={() => setActive(active === item.publicId ? null : item.publicId)}
                    >
                      {item.mode === 'hosting_offers' ? t.free : t.sealed}
                    </button>
                  ) : null}
                  {active === item.publicId && canSubmit ? (
                    <form
                      className="ss-form hosting-form"
                      onSubmit={(event) => void submit(event, item)}
                    >
                      {item.mode === 'sealed_hosting_bid' && !item.requiredParticipationCredits ? (
                        <label className="ss-label">
                          {t.amount}
                          <input name="amount" inputMode="decimal" placeholder="0,00" required />
                        </label>
                      ) : null}
                      <label className="ss-label">
                        {t.reserved}
                        <input
                          name="reservedCapacity"
                          type="number"
                          min={item.minimumCapacity}
                          defaultValue={item.minimumCapacity}
                          required
                        />
                      </label>
                      <label className="ss-label">
                        {t.benefit}
                        <textarea name="participantBenefit" rows={3} maxLength={4000} required />
                      </label>
                      {item.mode === 'sealed_hosting_bid' ? (
                        <label className="ss-label">
                          {t.commitments}
                          <span className="ss-label__hint">{t.commitmentHint}</span>
                          <textarea name="commitments" rows={4} required />
                        </label>
                      ) : null}
                      <label className="ss-label">
                        {t.message}
                        <textarea name="message" rows={3} maxLength={2000} />
                      </label>
                      <button className="ss-button ss-button--primary" disabled={busy}>
                        {t.submit}
                      </button>
                    </form>
                  ) : null}
                </PanelBody>
              </Panel>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function GroupHostingManagementPanel({
  locale,
  groupSlug,
}: {
  locale: Locale;
  groupSlug: string;
}) {
  const t = copy[locale];
  const [rounds, setRounds] = useState<ManagedEventHostingRound[] | null>(null);
  const [detail, setDetail] = useState<ManagedEventHostingRound | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(
    async () =>
      setRounds(
        (await fetchManagedHostingRounds(groupSlug)).filter(
          (round) => round.mode === 'hosting_offers',
        ),
      ),
    [groupSlug],
  );
  useEffect(() => {
    void load().catch(() => setError(t.detailUnavailable));
  }, [load, t.detailUnavailable]);

  async function open(round: ManagedEventHostingRound) {
    try {
      setDetail(await fetchManagedHostingRound(round.publicId));
      setError(null);
    } catch {
      setError(t.detailUnavailable);
    }
  }
  async function choose(offer: EventHostingOffer) {
    if (!detail || !reason.trim()) {
      setError(t.reasonRequired);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await selectHostingWinner(detail.publicId, {
        sourceOfferPublicId: offer.publicId,
        reason: reason.trim(),
      });
      setNotice(t.selected);
      setReason('');
      setDetail(await fetchManagedHostingRound(detail.publicId));
      await load();
    } catch {
      setError(t.detailUnavailable);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="hosting-management">
      <PanelHead title={t.groupTitle} description={t.groupLead} />
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}
      {rounds === null ? (
        <RowSkeleton count={3} />
      ) : rounds.length === 0 ? (
        <EmptyBlock inline title={t.noOffers} />
      ) : (
        <div className="hosting-split">
          <ul className="hosting-round-list">
            {rounds.map((round) => (
              <li key={round.publicId}>
                <button
                  type="button"
                  className={detail?.publicId === round.publicId ? 'is-active' : ''}
                  onClick={() => void open(round)}
                >
                  <strong>{round.event.title}</strong>
                  <span>
                    {formatDateTime(round.event.startsAt, locale)} ·{' '}
                    {statusLabel(locale, round.status)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="hosting-offers">
            {detail ? (
              <>
                <dl className="hosting-facts">
                  <Fact
                    label={t.registered}
                    value={String(detail.event.registeredParticipantCount)}
                  />
                  <Fact label={t.capacity} value={String(detail.minimumCapacity)} />
                  <Fact label={t.round} value={statusLabel(locale, detail.status)} />
                </dl>
                <HostingReviewStatus locale={locale} round={detail} />
                <Link
                  className="ss-button ss-button--secondary"
                  href={eventManagePath(locale, detail.event.slug)}
                >
                  {hostingReviewCopy[locale].edit}
                </Link>
                {detail.assignment ? (
                  <InlineAlert tone="success">
                    {t.assignment}: {detail.assignment.officialVenue.displayName} ·{' '}
                    {paymentLabel(locale, detail.assignment.paymentState)}
                  </InlineAlert>
                ) : null}
                <label className="ss-label">
                  {t.reason}
                  <textarea
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    rows={2}
                    maxLength={1000}
                    required
                  />
                </label>
                {detail.offers?.length ? (
                  detail.offers.map((offer) => (
                    <OfferCard
                      key={offer.publicId}
                      locale={locale}
                      offer={offer}
                      action={
                        <button
                          type="button"
                          className="ss-button ss-button--primary ss-button--sm"
                          disabled={
                            busy ||
                            Boolean(detail.assignment) ||
                            detail.approvalStatus !== 'approved' ||
                            detail.eventStatus !== 'published' ||
                            !['closed', 'payment_defaulted'].includes(detail.status) ||
                            offer.status !== 'submitted'
                          }
                          onClick={() => void choose(offer)}
                        >
                          {t.choose}
                        </button>
                      }
                    />
                  ))
                ) : (
                  <EmptyBlock inline title={t.noOffers} />
                )}
              </>
            ) : (
              <p className="ss-head__lead">{t.groupLead}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Ayrıntı panelindeki sekmeler. Etkinliğin özeti her zaman üstte durur; bu
 * sekmeler birbirinin alternatifi olan bölümlerdir (teklifler, sonuç, ayar).
 */
type HostingTab = 'event' | 'offers' | 'result' | 'credits';

export function AdminHostingPage({ locale }: { locale: Locale }) {
  const t = adminHostingCopy[locale];
  const messages = getMessages(locale);
  const [rounds, setRounds] = useState<ManagedEventHostingRound[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ManagedEventHostingRound | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [tab, setTab] = useState<HostingTab>('offers');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const detailRequest = useRef(0);
  const [reason, setReason] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setListError(null);
    try {
      setRounds(await fetchAdminHostingRounds());
    } catch {
      // Liste boşaltılmaz; hata durumunda yeniden deneme ekranı gösterilir.
      setListError(t.listError);
    }
  }, [t.listError]);
  useEffect(() => {
    void load();
  }, [load]);
  async function open(round: ManagedEventHostingRound) {
    const request = ++detailRequest.current;
    setOpenId(round.publicId);
    setDetail(null);
    setDetailError(null);
    setActionError(null);
    setNotice(null);
    setReason('');
    setTab('offers');
    setLoadingDetail(true);
    try {
      const result = await fetchManagedHostingRound(round.publicId, true);
      if (request === detailRequest.current) setDetail(result);
    } catch (caught) {
      if (request === detailRequest.current)
        setDetailError(adminHostingError(locale, caught, t.detailUnavailable));
    } finally {
      if (request === detailRequest.current) setLoadingDetail(false);
    }
  }
  function close() {
    detailRequest.current++;
    setOpenId(null);
    setDetail(null);
    setDetailError(null);
    setActionError(null);
    setReason('');
  }
  async function choose(publicId: string) {
    if (!detail || !reason.trim()) {
      setActionError(t.reasonRequired);
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await selectHostingWinner(detail.publicId, {
        sourceOfferPublicId: publicId,
        reason: reason.trim(),
      });
      setNotice(t.selected);
      setReason('');
      setDetail(await fetchManagedHostingRound(detail.publicId, true));
      // Sonuç, seçimden sonra bakılan tek şeydir; panel oraya geçer.
      setTab('result');
      await load();
    } catch (caught) {
      setActionError(adminHostingError(locale, caught, t.selectError));
    } finally {
      setBusy(false);
    }
  }
  const candidates = detail?.mode === 'sealed_hosting_bid' ? detail.bids : detail?.offers;
  const assignmentBlocksSelection = Boolean(
    detail?.assignment && ['active', 'provisional'].includes(detail.assignment.status),
  );
  const filteredRounds = rounds?.filter(
    (round) =>
      (!status || round.status === status) &&
      [round.event.title, round.event.province.name, round.event.district?.name]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase(locale)
        .includes(search.toLocaleLowerCase(locale)),
  );
  const tabs: { id: HostingTab; label: string; count?: number }[] = [
    { id: 'event', label: t.tabEvent },
    { id: 'offers', label: t.tabOffers, ...(candidates ? { count: candidates.length } : {}) },
    { id: 'result', label: t.tabResult, ...(detail?.assignment ? { count: 1 } : {}) },
    ...(detail?.financialModel === 'participation_credits'
      ? [{ id: 'credits' as const, label: t.tabCredits }]
      : []),
  ];
  return (
    <div className={`ss-page hosting-page ${adminStyles.page}`}>
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.adminTitle}</h1>
          <p className="ss-head__lead">{t.adminLead}</p>
        </div>
      </header>
      {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}
      <Panel>
        <PanelBody>
          <div className="adm-filter-grid">
            <label className="ss-label">
              {t.search}
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <label className="ss-label">
              {t.round}
              <select value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="">{t.all}</option>
                {[...new Set(rounds?.map((round) => round.status) ?? [])].map((value) => (
                  <option key={value} value={value}>
                    {adminStatusLabel(locale, value)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </PanelBody>
      </Panel>
      <Panel aria-label={t.rounds}>
        <PanelHead title={t.rounds} description={t.listHelp} />
        {listError ? (
          <PanelBody>
            <ErrorBlock
              title={listError}
              actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
            />
          </PanelBody>
        ) : rounds === null ? (
          <RowSkeleton count={4} />
        ) : filteredRounds?.length === 0 ? (
          <PanelBody>
            <EmptyBlock title={t.empty} description={t.emptyHelp} />
          </PanelBody>
        ) : (
          <ul className="ss-rows">
            {filteredRounds?.map((round) => (
              <li key={round.publicId}>
                <DetailDrawer
                  open={openId === round.publicId}
                  onOpenChange={(next) => {
                    if (!next) close();
                  }}
                  wide
                  title={detail?.event.title ?? round.event.title}
                  description={modeLabel(locale, round.mode)}
                  closeLabel={t.closeDetails}
                  trigger={
                    <DetailTrigger
                      aria-label={`${t.openDetails}: ${round.event.title}`}
                      onClick={() => void open(round)}
                    >
                      <span className="adm-resource-row">
                        <span className="adm-resource-row__title" title={round.event.title}>
                          {round.event.title}
                        </span>
                        {/* Etiketli değerler: eskiden ham "24/30" yazıyordu ve
                            hangi sayının ne olduğu anlaşılmıyordu. */}
                        <span className="adm-resource-row__meta">
                          {t.registered}: {round.event.registeredParticipantCount}
                        </span>
                        <span className="adm-resource-row__meta">
                          {t.closes}: {formatDateTime(round.closesAt, locale)}
                        </span>
                      </span>
                      <StatusBadge status={round.status} messages={messages} />
                    </DetailTrigger>
                  }
                  loading={loadingDetail}
                  loadingLabel={t.loadDetails}
                  error={detailError}
                  {...(detailError
                    ? {
                        onRetry: () => void open(round),
                        retryLabel: messages.shell.retry,
                      }
                    : {})}
                >
                  {detail ? (
                    <div className={adminStyles.details}>
                      <HostingReviewActions
                        key={`review:${detail.publicId}`}
                        locale={locale}
                        round={detail}
                        onReviewed={async () => {
                          setDetail(await fetchManagedHostingRound(detail.publicId, true));
                          await load();
                        }}
                      />
                      {detail.status === 'draft' && detail.approvalStatus === 'approved' ? (
                        <button
                          type="button"
                          className="ss-button ss-button--primary"
                          disabled={busy || detail.eventStatus !== 'published'}
                          onClick={() => {
                            setBusy(true);
                            setActionError(null);
                            void openHostingRound(detail.publicId)
                              .then(async () => {
                                setDetail(await fetchManagedHostingRound(detail.publicId, true));
                                await load();
                              })
                              .catch((caught: unknown) =>
                                setActionError(
                                  caught instanceof EventHostingApiError && locale === 'tr'
                                    ? caught.message
                                    : hostingReviewCopy[locale].error,
                                ),
                              )
                              .finally(() => setBusy(false));
                          }}
                        >
                          {hostingModeText(locale).openRound}
                        </button>
                      ) : null}
                      <TabStrip
                        label={t.tabs}
                        items={tabs.map((item) => ({
                          id: item.id,
                          label: item.label,
                          ...(item.count === undefined ? {} : { count: item.count }),
                          active: tab === item.id,
                          onSelect: () => setTab(item.id),
                        }))}
                      />
                      {tab === 'event' ? (
                        <section className={adminStyles.section} aria-label={t.summary}>
                          <h3>{t.summary}</h3>
                          <p className="auction-doc__prose">{detail.event.description}</p>
                          <dl className="hosting-facts">
                            <Fact
                              label={t.dates}
                              value={`${formatDateTime(detail.event.startsAt, locale)} – ${formatDateTime(detail.event.endsAt, locale)}`}
                            />
                            <Fact
                              label={t.location}
                              value={[detail.event.district?.name, detail.event.province.name]
                                .filter(Boolean)
                                .join(' · ')}
                            />
                            <Fact label={t.mode} value={modeLabel(locale, detail.mode)} />
                            <Fact
                              label={t.registered}
                              value={String(detail.event.registeredParticipantCount)}
                            />
                            <Fact label={t.capacity} value={String(detail.minimumCapacity)} />
                            <Fact label={t.round} value={adminStatusLabel(locale, detail.status)} />
                            <Fact
                              label={t.closes}
                              value={formatDateTime(detail.closesAt, locale)}
                            />
                          </dl>
                          <strong>{t.facilities}</strong>
                          <FacilityChips
                            locale={locale}
                            facilities={detail.requiredFacilities}
                            emptyLabel={t.noFacilities}
                            admin
                          />
                        </section>
                      ) : null}
                      {actionError ? <InlineAlert>{actionError}</InlineAlert> : null}
                      {tab === 'offers' ? (
                        <section className={adminStyles.section} aria-label={t.offers}>
                          <h3>{t.offers}</h3>
                          <p className={adminStyles.help}>
                            {detail.financialModel === 'participation_credits'
                              ? t.creditsSealedHelp
                              : detail.mode === 'sealed_hosting_bid'
                                ? t.sealedHelp
                                : t.freeHelp}
                          </p>
                          {candidates?.length ? (
                            <>
                              {!assignmentBlocksSelection ? (
                                <div className={adminStyles.decision}>
                                  <label className="ss-label">
                                    {t.reason}
                                    <textarea
                                      className="ss-textarea"
                                      value={reason}
                                      onChange={(event) => setReason(event.target.value)}
                                      rows={2}
                                      maxLength={1000}
                                      required
                                      aria-describedby="admin-hosting-reason-help"
                                    />
                                  </label>
                                  <p id="admin-hosting-reason-help" className={adminStyles.help}>
                                    {t.reasonHelp}
                                  </p>
                                </div>
                              ) : null}
                              <div className="hosting-candidates">
                                {candidates.map((candidate) => (
                                  <OfferCard
                                    key={candidate.publicId}
                                    locale={locale}
                                    offer={candidate}
                                    admin
                                    credits={detail.financialModel === 'participation_credits'}
                                    action={
                                      <button
                                        type="button"
                                        className="ss-button ss-button--primary"
                                        aria-label={`${t.choose}: ${candidate.venueIdentity.displayName}`}
                                        disabled={
                                          busy ||
                                          assignmentBlocksSelection ||
                                          detail.approvalStatus !== 'approved' ||
                                          detail.eventStatus !== 'published' ||
                                          !['closed', 'payment_defaulted'].includes(
                                            detail.status,
                                          ) ||
                                          candidate.status !== 'submitted' ||
                                          ('eligibility' in candidate &&
                                            !candidate.eligibility.eligible)
                                        }
                                        onClick={() => void choose(candidate.publicId)}
                                      >
                                        {busy ? t.selecting : t.choose}
                                      </button>
                                    }
                                  />
                                ))}
                              </div>
                            </>
                          ) : detail.sealedBidsHidden ? (
                            // Teklifler tur kapanınca açılır; bu bir hata değil,
                            // kaydın bilinçli olarak gizlenmiş hâlidir.
                            <EmptyBlock inline title={t.sealedPending} />
                          ) : (
                            <EmptyBlock inline title={t.noOffers} description={t.noOffersHelp} />
                          )}
                        </section>
                      ) : null}
                      {tab === 'result' ? (
                        <section className={adminStyles.section} aria-label={t.result}>
                          <h3>{t.result}</h3>
                          {detail.assignment ? (
                            <div className="hosting-assignment">
                              <strong>
                                {t.assignment}: {detail.assignment.officialVenue.displayName}
                              </strong>
                              <span>{t[detail.assignment.status]}</span>
                              {detail.financialModel !== 'participation_credits' ? (
                                <span>
                                  {t.payment}:{' '}
                                  {adminPaymentLabel(locale, detail.assignment.paymentState)}
                                </span>
                              ) : null}
                              <span>
                                {t.benefit}: {detail.assignment.participantBenefit || t.unspecified}
                              </span>
                              {detail.assignment.financialBidAmountKurus ? (
                                <span>
                                  {t.amount}:{' '}
                                  {formatMoney(detail.assignment.financialBidAmountKurus, locale)}
                                </span>
                              ) : null}
                            </div>
                          ) : (
                            <EmptyBlock inline title={t.noResult} description={t.noResultHelp} />
                          )}
                        </section>
                      ) : null}
                      {tab === 'credits' ? (
                        <CreditRoundControls
                          key={`credits:${detail.publicId}`}
                          locale={locale}
                          round={detail}
                          onChanged={async () => {
                            setDetail(await fetchManagedHostingRound(detail.publicId, true));
                            await load();
                          }}
                        />
                      ) : null}
                    </div>
                  ) : null}
                </DetailDrawer>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function OfferCard({
  locale,
  offer,
  admin = false,
  credits = false,
  action,
}: {
  locale: Locale;
  offer: EventHostingOffer | AdminSealedHostingBid;
  admin?: boolean;
  credits?: boolean;
  action: ReactNode;
}) {
  const t = admin ? { ...copy[locale], ...adminHostingCopy[locale] } : copy[locale];
  const adminCopy = adminHostingCopy[locale];
  const sealed = 'hostingFeeOfferKurus' in offer;
  const eligibility = admin && 'eligibility' in offer ? offer.eligibility : null;
  return (
    <article
      className="hosting-offer"
      aria-label={admin ? offer.venueIdentity.displayName : undefined}
    >
      <div className="hosting-offer__head">
        <div>
          <strong>{offer.venueIdentity.displayName}</strong>
          <span>{offer.venueIdentity.addressText}</span>
        </div>
        <StatusTag>{statusLabel(locale, offer.status)}</StatusTag>
      </div>
      <dl className="hosting-facts">
        <Fact
          label={t.reserved}
          value={String(sealed ? offer.committedCapacity : offer.reservedCapacity)}
        />
        {sealed && !credits ? (
          offer.hostingFeeOfferKurus !== null ? (
            <Fact label={t.amount} value={formatMoney(offer.hostingFeeOfferKurus, locale)} />
          ) : (
            <Fact label={adminCopy.legacyCompensation} value={adminCopy.legacyCompensationValue} />
          )
        ) : null}
        {eligibility ? (
          <Fact
            label={t.eligible}
            value={eligibility.eligible ? adminCopy.eligibleYes : adminCopy.eligibleNo}
          />
        ) : null}
        {eligibility ? (
          <Fact
            label={t.conflict}
            value={eligibility.hasScheduleConflict ? adminCopy.yes : adminCopy.no}
          />
        ) : null}
      </dl>
      <p>
        <strong>{t.benefit}:</strong>{' '}
        {sealed && isLegacyBid(offer)
          ? t.legacyBid
          : offer.participantBenefit || (admin ? adminCopy.unspecified : null)}
      </p>
      {offer.message ? <p>{offer.message}</p> : null}
      {sealed && !isLegacyBid(offer) ? (
        <ul className="hosting-commitments">
          {offer.facilityCommitments.map((item) => (
            <li key={item}>{adminFacilityLabel(locale, item)}</li>
          ))}
        </ul>
      ) : null}
      {eligibility?.missingFacilityKeys.length ? (
        <p className="ss-head__lead">
          {t.missing}:{' '}
          {eligibility.missingFacilityKeys.map((key) => adminFacilityLabel(locale, key)).join(', ')}
        </p>
      ) : null}
      <div className="hosting-offer__action">{action}</div>
    </article>
  );
}

function isLegacyBid(offer: { participantBenefit: string | null }) {
  return offer.participantBenefit?.startsWith('Not recorded (legacy bid;') === true;
}

function FacilityChips({
  locale,
  facilities,
  emptyLabel,
  admin = false,
}: {
  locale: Locale;
  facilities: Record<string, unknown>;
  emptyLabel: string;
  admin?: boolean;
}) {
  const facilityCopy = businessFacilitiesCopy[locale];
  const labels = Object.entries(facilities)
    .filter(([, value]) => value === true || typeof value === 'string')
    .map(([key, value]) =>
      key === 'serviceType' && (value === 'SELF_SERVICE' || value === 'WAITER_SERVICE')
        ? facilityCopy.service[value]
        : key in facilityCopy.fields
          ? facilityCopy.fields[key as keyof typeof facilityCopy.fields].label
          : admin
            ? adminFacilityLabel(locale, key)
            : key,
    );
  return (
    <div className="hosting-chips" aria-label={emptyLabel}>
      {labels.length ? (
        labels.map((label) => (
          <StatusTag key={label} outline>
            {label}
          </StatusTag>
        ))
      ) : (
        <span className="ss-head__lead">
          {admin ? adminHostingCopy[locale].noFacilities : `${emptyLabel}: —`}
        </span>
      )}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function adminFacilityLabel(locale: Locale, key: string): string {
  const facilities = businessFacilitiesCopy[locale];
  if (key === 'serviceType')
    return locale === 'en' ? 'Service type' : locale === 'de' ? 'Serviceart' : 'Servis Türü';
  return key in facilities.fields
    ? facilities.fields[key as keyof typeof facilities.fields].label
    : adminHostingCopy[locale].otherFacility;
}

function adminHostingError(locale: Locale, error: unknown, fallback: string): string {
  if (!(error instanceof EventHostingApiError)) return fallback;
  const t = adminHostingCopy[locale];
  const messages: Record<string, string> = {
    EVENT_HOSTING_SEALED_BIDS_NOT_REVEALED: t.sealedNotRevealed,
    EVENT_HOSTING_SEALED_BIDS_ADMIN_ONLY: t.sealedForbidden,
    EVENT_HOSTING_WINNER_SELECTION_FORBIDDEN: t.selectionForbidden,
    EVENT_HOSTING_ROUND_NOT_CLOSED: t.notClosed,
    EVENT_HOSTING_SELECTION_REASON_REQUIRED: t.reasonRequired,
  };
  return messages[error.code] ?? fallback;
}

function adminStatusLabel(locale: Locale, status: string): string {
  // Bu etiketler yöneticiye sürecin ne anlama geldiğini söyler; diğer diller
  // için de tanımlıdır (önce yalnız Türkçe yazıldığı için en/de ham koda
  // düşüyordu).
  const labels: Record<Locale, Record<string, string>> = {
    tr: {
      open: 'Teklifler alınıyor',
      closed: 'Teklif süresi bitti',
      awarded: 'Ev sahibi kesinleşti',
      winner_selected: 'İşletme seçildi',
    },
    en: {
      open: 'Offers being accepted',
      closed: 'Offer period ended',
      awarded: 'Host confirmed',
      winner_selected: 'Business selected',
    },
    de: {
      open: 'Angebote werden angenommen',
      closed: 'Angebotsfrist beendet',
      awarded: 'Gastgeber bestätigt',
      winner_selected: 'Unternehmen ausgewählt',
    },
  };
  return labels[locale][status] ?? statusLabel(locale, status);
}

function adminPaymentLabel(locale: Locale, status: string): string {
  const labels: Record<Locale, Record<string, string>> = {
    tr: {
      not_required: 'Ödeme gerekmiyor',
      authorized: 'Ödeme onaylandı',
      refund_pending: 'İade bekleniyor',
    },
    en: {
      not_required: 'Payment not required',
      authorized: 'Payment authorized',
      refund_pending: 'Refund pending',
    },
    de: {
      not_required: 'Zahlung nicht erforderlich',
      authorized: 'Zahlung autorisiert',
      refund_pending: 'Erstattung ausstehend',
    },
  };
  return labels[locale][status] ?? paymentLabel(locale, status);
}
function moneyToKurus(value: string): string {
  const normalized = value.trim().replace(/\s/g, '').replace(',', '.');
  const [whole = '0', fraction = ''] = normalized.split('.');
  const digits = whole.replace(/\D/g, '') || '0';
  return `${digits}${fraction.replace(/\D/g, '').slice(0, 2).padEnd(2, '0')}`.replace(
    /^0+(?=\d)/,
    '',
  );
}
function modeLabel(locale: Locale, mode: string) {
  const labels = {
    tr: {
      no_venue: 'Mekân gerekmiyor',
      direct_venue: 'Doğrudan mekân',
      hosting_offers: 'İşletmelerden ev sahipliği teklifleri',
      sealed_hosting_bid: 'Kapalı ev sahipliği ihalesi',
    },
    en: {
      no_venue: 'No venue needed',
      direct_venue: 'Direct venue',
      hosting_offers: 'Business hosting offers',
      sealed_hosting_bid: 'Sealed hosting bid',
    },
    de: {
      no_venue: 'Kein Veranstaltungsort nötig',
      direct_venue: 'Direkter Veranstaltungsort',
      hosting_offers: 'Gastgeberangebote von Unternehmen',
      sealed_hosting_bid: 'Verdeckte Gastgeberausschreibung',
    },
  } as const;
  return labels[locale][mode as keyof typeof labels.tr] ?? mode;
}
function statusLabel(locale: Locale, status: string) {
  const labels: Record<Locale, Record<string, string>> = {
    tr: {
      draft: 'Taslak',
      scheduled: 'Planlandı',
      open: 'Açık',
      closed: 'Kapandı',
      winner_selected: 'Kazanan seçildi',
      payment_pending: 'Ödeme bekleniyor',
      payment_defaulted: 'Ödeme yapılmadı',
      awarded: 'Atandı',
      cancelled: 'İptal edildi',
      submitted: 'Gönderildi',
      withdrawn: 'Geri çekildi',
      disqualified: 'Uygun değil',
      selected: 'Seçildi',
      not_selected: 'Seçilmedi',
      active: 'Aktif',
      provisional: 'Geçici kabul',
      replaced: 'Değiştirildi',
    },
    en: {
      draft: 'Draft',
      scheduled: 'Scheduled',
      open: 'Open',
      closed: 'Closed',
      winner_selected: 'Winner selected',
      payment_pending: 'Payment pending',
      payment_defaulted: 'Payment defaulted',
      awarded: 'Awarded',
      cancelled: 'Cancelled',
      submitted: 'Submitted',
      withdrawn: 'Withdrawn',
      disqualified: 'Disqualified',
      selected: 'Selected',
      not_selected: 'Not selected',
      active: 'Active',
      provisional: 'Provisional',
      replaced: 'Replaced',
    },
    de: {
      draft: 'Entwurf',
      scheduled: 'Geplant',
      open: 'Offen',
      closed: 'Geschlossen',
      winner_selected: 'Gewinner ausgewählt',
      payment_pending: 'Zahlung ausstehend',
      payment_defaulted: 'Zahlung ausgefallen',
      awarded: 'Vergeben',
      cancelled: 'Storniert',
      submitted: 'Eingereicht',
      withdrawn: 'Zurückgezogen',
      disqualified: 'Disqualifiziert',
      selected: 'Ausgewählt',
      not_selected: 'Nicht ausgewählt',
      active: 'Aktiv',
      provisional: 'Vorläufig',
      replaced: 'Ersetzt',
    },
  };
  return labels[locale][status] ?? status.replace(/_/g, ' ');
}
function paymentLabel(locale: Locale, status: string) {
  const labels: Record<Locale, Record<string, string>> = {
    tr: {
      not_required: 'Gerekmiyor',
      payment_pending: 'Ödeme bekleniyor',
      paid: 'Ödendi',
      failed: 'Başarısız',
      refunded: 'İade edildi',
    },
    en: {
      not_required: 'Not required',
      payment_pending: 'Payment pending',
      paid: 'Paid',
      failed: 'Failed',
      refunded: 'Refunded',
    },
    de: {
      not_required: 'Nicht erforderlich',
      payment_pending: 'Zahlung ausstehend',
      paid: 'Bezahlt',
      failed: 'Fehlgeschlagen',
      refunded: 'Erstattet',
    },
  };
  return labels[locale][status] ?? status.replace(/_/g, ' ');
}

export function hostingModeText(locale: Locale) {
  return {
    tr: {
      label: 'Ev sahipliği modeli',
      noVenue: 'Mekân gerekmiyor',
      direct: 'Doğrudan mekân',
      offers: 'İşletmelerden ev sahipliği teklifleri',
      sealed: 'Kapalı ev sahipliği ihalesi',
      choiceHint: 'Öneri yol göstericidir; seçim otomatik olarak zorlanmaz.',
      offersSuggestion: 'Bu katılımcı ölçeği için Ev Sahipliği Teklifleri öneriliyor.',
      sealedSuggestion: 'Bu katılımcı ölçeği için Kapalı Ev Sahipliği İhalesi değerlendirilebilir.',
      roundTitle: 'Ev sahipliği round’u',
      suggestion: 'Öneri',
      opens: 'Başlangıç',
      closes: 'Kapanış',
      createRound: 'Round oluştur',
      openRound: 'Tekliflere aç',
      loadFailed: 'Ev sahipliği round bilgisi yüklenemedi.',
      createFailed: 'Round oluşturulamadı.',
      reopenFailed: 'İhale yeniden açılamadı.',
      reopenReason: 'Yeniden katılım',
    },
    en: {
      label: 'Hosting mode',
      noVenue: 'No venue needed',
      direct: 'Direct venue',
      offers: 'Business hosting offers',
      sealed: 'Sealed hosting bid',
      choiceHint: 'The suggestion is guidance; it never forces a selection.',
      offersSuggestion: 'Hosting Offers is suggested for this participant scale.',
      sealedSuggestion: 'A sealed hosting bid may suit this participant scale.',
      roundTitle: 'Hosting round',
      suggestion: 'Suggestion',
      opens: 'Opens',
      closes: 'Closes',
      createRound: 'Create round',
      openRound: 'Open for offers',
      loadFailed: 'The hosting round could not be loaded.',
      createFailed: 'The round could not be created.',
      reopenFailed: 'The bid could not be reopened.',
      reopenReason: 'Re-participation',
    },
    de: {
      label: 'Gastgebermodell',
      noVenue: 'Kein Veranstaltungsort nötig',
      direct: 'Direkter Veranstaltungsort',
      offers: 'Gastgeberangebote von Unternehmen',
      sealed: 'Verdeckte Gastgeberausschreibung',
      choiceHint: 'Die Empfehlung ist nur eine Orientierung und erzwingt keine Auswahl.',
      offersSuggestion: 'Für diese Teilnehmerzahl werden Gastgeberangebote empfohlen.',
      sealedSuggestion: 'Für diese Teilnehmerzahl kann eine verdeckte Ausschreibung sinnvoll sein.',
      roundTitle: 'Gastgeberrunde',
      suggestion: 'Empfehlung',
      opens: 'Beginn',
      closes: 'Ende',
      createRound: 'Runde erstellen',
      openRound: 'Für Angebote öffnen',
      loadFailed: 'Die Gastgeberrunde konnte nicht geladen werden.',
      createFailed: 'Die Runde konnte nicht erstellt werden.',
      reopenFailed: 'Die Ausschreibung konnte nicht erneut geöffnet werden.',
      reopenReason: 'Erneute Teilnahme',
    },
  }[locale];
}
