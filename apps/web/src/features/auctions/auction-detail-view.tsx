'use client';
import { purchaseJson } from '../finance/direct-purchases';

import type { BusinessAuction } from '@sosyospark/contracts/auctions';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { formatDate, formatDateTime, formatMoney, formatTime } from '../../components/format';
import {
  IconCheck,
  IconCheckCircle,
  IconClock,
  IconClose,
  IconGavel,
  IconMapPin,
  IconUsers,
} from '../../components/icons';
import { StatusBadge } from '../../components/status-badge';
import {
  EmptyBlock,
  ForbiddenBlock,
  InlineAlert,
  Note,
  Panel,
  RowSkeleton,
  StatusTag,
} from '../../components/ui';
import { eventPath } from '../auth/routes';
import {
  HostingSubmissionInfo,
  hostingWindowProblem,
  useSubmissionClock,
} from '../event-hosting/hosting-review';
import { getMessages, type Locale } from '../locale';
import { usePanelLinks } from '../operator/operator-links';
import { businessFacilitiesCopy } from '../organizations/business-facilities';
import {
  AuctionsApiError,
  fetchAuction,
  submitAuctionBid,
  tlToKurus,
  updateAuctionBid,
  withdrawAuctionBid,
} from './auctions-api';
import {
  categoryLabel,
  facilityLabel,
  formatRemaining,
  reasonLabel,
  requiredFacilityLines,
  scrollToBid,
  text,
} from './auction-shared';

export function AuctionDetailPage({ locale, publicId }: { locale: Locale; publicId: string }) {
  const t = text[locale];
  const messages = getMessages(locale);
  const links = usePanelLinks(locale);
  const [auction, setAuction] = useState<BusinessAuction | null>(null);
  const [availableCredits, setAvailableCredits] = useState<number | null>(null);
  const [amount, setAmount] = useState('');
  const [participantBenefit, setParticipantBenefit] = useState('');
  const [facilityCommitments, setFacilityCommitments] = useState('');
  const [missing, setMissing] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const loadVersion = useRef(0);

  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    try {
      const result = await fetchAuction(publicId);
      if (version !== loadVersion.current) return;
      setAuction(result);
      setMissing(false);
      setForbidden(false);
    } catch (caught) {
      if (version !== loadVersion.current) return;
      if (caught instanceof AuctionsApiError && caught.status === 403) {
        setForbidden(true);
      } else {
        setMissing(true);
      }
    }
  }, [publicId]);

  useEffect(() => {
    setAuction(null);
    setMissing(false);
    setForbidden(false);
    void load();
    return () => {
      loadVersion.current += 1;
    };
  }, [load]);
  useEffect(() => {
    const profile = auction?.myEligibility?.organizationProfilePublicId;
    setAvailableCredits(null);
    if (!profile || !auction?.requiredParticipationCredits) return;
    let current = true;
    void purchaseJson(`/api/v1/organizations/${profile}/participation-rights`)
      .then((result) => {
        if (current) setAvailableCredits(result.account.availableCredits);
      })
      .catch(() => {
        if (current) setAvailableCredits(null);
      });
    return () => {
      current = false;
    };
  }, [auction]);
  const rounds = useMemo(() => (auction ? [auction] : null), [auction]);
  const now = useSubmissionClock(rounds, load);

  async function sendBid(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !auction || !auction.myEligibility?.eligible || hostingWindowProblem(auction))
      return;
    const profile = auction.myEligibility?.organizationProfilePublicId;
    const amountKurus = tlToKurus(amount);
    if (!profile || (!auction.requiredParticipationCredits && !amountKurus)) return;
    setBusy(true);
    setError(null);
    try {
      const input = {
        organizationProfilePublicId: profile,
        ...(auction.requiredParticipationCredits ? {} : { amountKurus }),
        participantBenefit: participantBenefit.trim(),
        facilityCommitments: facilityCommitments
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
        idempotencyKey: crypto.randomUUID(),
      };
      if (auction.myBid) await updateAuctionBid(publicId, input);
      else await submitAuctionBid(publicId, input);
      setAmount('');
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t.error);
    } finally {
      setBusy(false);
    }
  }

  async function withdraw() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await withdrawAuctionBid(publicId);
      await load();
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  if (forbidden) {
    return (
      <div className="ss-page">
        <ForbiddenBlock title={t.title} description={t.businessOnly} />
      </div>
    );
  }

  if (missing) {
    return (
      <div className="ss-page">
        <EmptyBlock
          title={messages.shell.notFoundTitle}
          description={messages.shell.notFoundBody}
          actions={
            <Link className="ss-button ss-button--secondary ss-button--sm" href={links.auctions}>
              {t.title}
            </Link>
          }
        />
      </div>
    );
  }

  if (!auction) {
    return (
      <div className="ss-page">
        <Panel>
          <RowSkeleton count={3} />
        </Panel>
      </div>
    );
  }

  const eligibility = auction.myEligibility;
  const creditsSufficient =
    !auction.requiredParticipationCredits ||
    (availableCredits !== null && availableCredits >= auction.requiredParticipationCredits) ||
    auction.myBid?.status === 'submitted';
  const windowProblem = hostingWindowProblem(auction, now);
  const canBid = !windowProblem && eligibility?.eligible === true && creditsSufficient;
  const org = auction.organization;
  const location = [org.districtName, org.provinceName].filter(Boolean).join(' / ');
  const remaining = formatRemaining(auction.closesAt, locale, t, now);
  const requiredLines = requiredFacilityLines(
    locale,
    t,
    auction.minimumCapacity,
    auction.requiredFacilities,
  );
  const facilityCopy = businessFacilitiesCopy[locale];

  return (
    <div className="ss-page auction-page">
      <header className="auction-hero">
        <Link className="ss-head__back" href={links.auctions}>
          {t.title}
        </Link>
        <div className="auction-hero__tags">
          <StatusBadge status={auction.status} messages={messages} />
          <StatusTag outline>{t.sealed}</StatusTag>
        </div>
        <h1 className="auction-hero__title">{auction.eventTitle}</h1>
        <p className="auction-hero__meta">
          <span>
            <IconMapPin size={14} /> {location}
          </span>
          <span>
            <IconClock size={14} /> {remaining}
          </span>
          <span>
            <IconUsers size={14} /> {org.estimatedAttendees} {t.peopleUnit}
          </span>
        </p>
        <p className="auction-hero__meta">
          <span>
            {t.relatedEvent}:{' '}
            <Link href={eventPath(locale, auction.eventSlug)}>{auction.eventTitle}</Link>
          </span>
          <span suppressHydrationWarning>
            {t.eventDate}: {formatDate(org.eventStartsAt, locale)}
          </span>
        </p>
        {canBid ? (
          <div className="auction-hero__cta">
            <button type="button" className="ss-button ss-button--primary" onClick={scrollToBid}>
              <IconGavel size={16} />
              {auction.myBid ? t.update : t.scrollToBid}
            </button>
          </div>
        ) : null}
      </header>

      <article className="auction-doc">
        <section className="auction-doc__section">
          <h2>{t.aboutOrg}</h2>
          {org.description ? (
            <p className="auction-doc__prose">{org.description}</p>
          ) : (
            <p className="auction-doc__muted">{t.orgDescriptionHelp}</p>
          )}
        </section>

        <section className="auction-doc__section">
          <h2>{t.orgDetails}</h2>
          <dl className="auction-facts">
            <div>
              <dt>{t.eventDate}</dt>
              <dd suppressHydrationWarning>{formatDate(org.eventStartsAt, locale)}</dd>
            </div>
            <div>
              <dt>{t.startTime}</dt>
              <dd suppressHydrationWarning>{formatTime(org.eventStartsAt, locale)}</dd>
            </div>
            <div>
              <dt>{t.endTime}</dt>
              <dd suppressHydrationWarning>{formatTime(org.eventEndsAt, locale)}</dd>
            </div>
            <div>
              <dt>{t.location}</dt>
              <dd>
                {org.venueName}
                {org.addressText && org.addressText !== org.venueName
                  ? ` · ${org.addressText}`
                  : ''}
              </dd>
            </div>
            <div>
              <dt>{t.estimatedAttendees}</dt>
              <dd>
                {org.estimatedAttendees} {t.peopleUnit}
              </dd>
            </div>
            <div>
              <dt>{t.requiredCapacity}</dt>
              <dd>
                {auction.minimumCapacity} {t.peopleUnit}
              </dd>
            </div>
            <div>
              <dt>{t.eventType}</dt>
              <dd>{categoryLabel(t, org.categorySlug, org.categoryNameKey)}</dd>
            </div>
          </dl>
        </section>

        <section className="auction-doc__section">
          <h2>{t.requiredFacilities}</h2>
          {requiredLines.length > 0 ? (
            <ul className="auction-check">
              {requiredLines.map((item) => (
                <li key={item.key}>
                  <IconCheck size={16} />
                  <span>{item.label}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="auction-doc__muted">{t.noRequiredFacilities}</p>
          )}
        </section>

        {eligibility ? (
          <section className="auction-doc__section">
            <h2>{t.eligibility}</h2>
            <p
              className={
                eligibility.eligible && !windowProblem ? 'auction-doc__ok' : 'auction-doc__warn'
              }
            >
              {eligibility.eligible && !windowProblem ? t.eligible : t.notEligible}
            </p>
            <HostingSubmissionInfo
              locale={locale}
              round={auction}
              now={now}
              reasons={eligibility.reasons.filter((code) => code.startsWith('EVENT_HOSTING_'))}
            />
            {eligibility.checks.length > 0 ? (
              <ul className="auction-check auction-check--compare">
                {eligibility.checks.map((item) => (
                  <li key={item.key} className={item.met ? 'is-ok' : 'is-no'}>
                    {item.met ? <IconCheckCircle size={16} /> : <IconClose size={16} />}
                    <span>
                      {facilityLabel(locale, item.key, item.requiredValue)}
                      {' — '}
                      {item.met
                        ? t.suitable
                        : item.key === 'capacity'
                          ? `${item.actualValue ?? '—'} / ${item.requiredValue}`
                          : item.key === 'serviceType'
                            ? `${item.actualValue ? facilityCopy.service[item.actualValue as 'SELF_SERVICE' | 'WAITER_SERVICE'] : '—'} / ${item.requiredValue ? facilityCopy.service[item.requiredValue as 'SELF_SERVICE' | 'WAITER_SERVICE'] : '—'}`
                            : `${item.actualValue ?? '—'} / ${item.requiredValue ?? '—'}`}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {!eligibility.eligible ? (
              <ul className="ss-bullets">
                {eligibility.reasons
                  .filter(
                    (code) =>
                      !code.startsWith('EVENT_HOSTING_') &&
                      code !== 'CAPACITY_TOO_LOW' &&
                      code !== 'FACILITIES_MISSING',
                  )
                  .map((code) => (
                    <li key={code}>{reasonLabel(t, code)}</li>
                  ))}
              </ul>
            ) : null}
          </section>
        ) : null}

        <section className="auction-doc__section">
          <h2>{t.codeBenefits}</h2>
          <Note>{t.codeBenefitsNote}</Note>
          {auction.codeHolderBenefits.length > 0 ? (
            <ul className="auction-benefits">
              {auction.codeHolderBenefits.map((item) => (
                <li key={`${item.title}-${item.description}`}>
                  <strong>{item.title}</strong>
                  <span>{item.description}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="auction-doc__muted">{t.noBenefits}</p>
          )}
        </section>

        <section className="auction-doc__section">
          <h2>{t.detail}</h2>
          <dl className="auction-facts">
            <div>
              <dt>{t.opensAt}</dt>
              <dd suppressHydrationWarning>{formatDateTime(auction.opensAt, locale)}</dd>
            </div>
            <div>
              <dt>{t.closesAt}</dt>
              <dd suppressHydrationWarning>{formatDateTime(auction.closesAt, locale)}</dd>
            </div>
            <div>
              <dt>{t.scope}</dt>
              <dd>{auction.scope === 'province' ? t.province : t.district}</dd>
            </div>
            <div>
              <dt>
                {auction.requiredParticipationCredits ? 'Gerekli Katılım Hakkı' : t.paymentHours}
              </dt>
              <dd>{auction.requiredParticipationCredits ?? auction.paymentWindowHours}</dd>
            </div>
            {auction.winnerOrganizationName ? (
              <div>
                <dt>{t.winner}</dt>
                <dd>{auction.winnerOrganizationName}</dd>
              </div>
            ) : null}
          </dl>
          {auction.myBid ? (
            <div className="auction-bid-note">
              <p>
                {t.myBid}:{' '}
                <strong className="ss-money">
                  {auction.requiredParticipationCredits
                    ? `${auction.requiredParticipationCredits} Katılım Hakkı`
                    : formatMoney(auction.myBid.amountKurus, locale)}
                </strong>
              </p>
              <div className="ss-tags">
                <StatusBadge status={auction.myBid.status} messages={messages} />
                <StatusTag outline>
                  {t.revisions} {auction.myBid.revisionNumber}
                </StatusTag>
              </div>
              <p className="auction-doc__muted">{t.sealedNote}</p>
              {canBid ? (
                <button
                  type="button"
                  className="ss-button ss-button--ghost ss-button--sm"
                  disabled={busy}
                  onClick={() => void withdraw()}
                >
                  {t.withdraw}
                </button>
              ) : null}
            </div>
          ) : null}
          {auction.paymentObligation ? (
            <dl className="auction-facts">
              <div>
                <dt>{t.payment}</dt>
                <dd className="ss-money">
                  {formatMoney(auction.paymentObligation.amountDueKurus, locale)}
                </dd>
              </div>
              <div>
                <dt>{t.paymentDue}</dt>
                <dd suppressHydrationWarning>
                  {formatDateTime(auction.paymentObligation.dueAt, locale)}
                </dd>
              </div>
              <div>
                <dt>{t.status}</dt>
                <dd>
                  <StatusBadge status={auction.paymentObligation.status} messages={messages} />
                </dd>
              </div>
            </dl>
          ) : null}
        </section>

        <section className="auction-doc__section" id="auction-bid">
          {auction.requiredParticipationCredits ? (
            <p>
              Bu ihaleye katılmak için {auction.requiredParticipationCredits} Katılım Hakkı gerekir.
            </p>
          ) : null}
          {auction.requiredParticipationCredits && availableCredits !== null ? (
            <div>
              <p>Kullanılabilir Katılım Hakkı: {availableCredits}</p>
              <p>
                Bu başvuruda ek ayrılacak ·{' '}
                {auction.myBid?.status === 'submitted' ? 0 : auction.requiredParticipationCredits} ·
                Serbest kalacak ·{' '}
                {Math.max(
                  0,
                  availableCredits -
                    (auction.myBid?.status === 'submitted'
                      ? 0
                      : auction.requiredParticipationCredits),
                )}
              </p>
              <p>
                Son tarih · {new Date(auction.closesAt).toLocaleString(locale)}. Seçilirsen ilan
                edilen kapasite ve imkânlarla ev sahipliği yapmalısın. Hak hareketlerini Katılım
                Haklarım ekranında kontrol et.
              </p>
            </div>
          ) : null}
          {!creditsSufficient && availableCredits !== null ? (
            <p role="alert">Bu ihaleye katılmak için yeterli Katılım Hakkınız yok.</p>
          ) : null}
          <h2>{t.bidSection}</h2>
          {canBid ? (
            <>
              {error ? <InlineAlert>{error}</InlineAlert> : null}
              <form className="ss-form" onSubmit={(event) => void sendBid(event)}>
                {!auction.requiredParticipationCredits ? (
                  <label className="ss-label">
                    {t.amount}
                    <input
                      inputMode="decimal"
                      value={amount}
                      required
                      suppressHydrationWarning
                      onChange={(event) => setAmount(event.target.value)}
                    />
                  </label>
                ) : null}
                <label className="ss-label">
                  {t.participantBenefit}
                  <textarea
                    value={participantBenefit}
                    required
                    maxLength={4000}
                    onChange={(event) => setParticipantBenefit(event.target.value)}
                  />
                </label>
                <label className="ss-label">
                  {t.facilityCommitments}
                  <textarea
                    value={facilityCommitments}
                    required
                    onChange={(event) => setFacilityCommitments(event.target.value)}
                  />
                </label>
                <div className="ss-form__actions auction-bid-actions">
                  <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
                    <IconGavel size={16} />
                    {auction.myBid ? t.update : t.bid}
                  </button>
                </div>
              </form>
            </>
          ) : (
            <p className="auction-doc__muted">
              {eligibility?.eligible ? remaining : t.notEligible}
            </p>
          )}
        </section>
      </article>

      {canBid ? (
        <div className="ss-sticky-cta auction-sticky">
          <button type="button" className="ss-button ss-button--primary" onClick={scrollToBid}>
            <IconGavel size={16} />
            {auction.myBid ? t.update : t.scrollToBid}
          </button>
        </div>
      ) : null}
    </div>
  );
}
