import Link from 'next/link';
import { eventPath } from '../auth/routes';
import type { AdminAuction } from '@sosyospark/contracts/auctions';
import { formatDateTime, formatMoney } from '../../components/format';
import { Panel, PanelBody, PanelHead } from '../../components/ui';
import { StatusBadge } from '../../components/status-badge';
import { getMessages, type Locale } from '../locale';
import { text, categoryLabel, requiredFacilityLines } from './auction-shared';
import { amenityLabel } from '../organizations/amenity-labels';
import { adminAuctionCopy } from './admin-auction-copy';

export function AdminAuctionSummary({
  auction: a,
  locale,
}: {
  auction: AdminAuction;
  locale: Locale;
}) {
  const t = text[locale];
  const c = adminAuctionCopy[locale];
  const o = a.organization;
  const facts = [
    [
      t.eventDate,
      `${formatDateTime(o.eventStartsAt, locale)} – ${formatDateTime(o.eventEndsAt, locale)}`,
    ],
    [
      t.location,
      [
        o.venueName,
        o.addressText,
        ...[o.districtName, o.provinceName].filter(
          (name) => name && !o.addressText?.includes(name),
        ),
      ]
        .filter(Boolean)
        .join(' · '),
    ],
    [t.eventType, categoryLabel(t, o.categorySlug, o.categoryNameKey)],
    [t.estimatedAttendees, String(o.estimatedAttendees)],
    [c.attendance, c.attendanceModes[o.eventAttendanceMode]],
    [t.winner, a.winnerOrganizationName ?? '—'],
    [t.scope, a.scope === 'province' ? t.province : t.district],
    [t.opensAt, formatDateTime(a.opensAt, locale)],
    [t.closesAt, formatDateTime(a.closesAt, locale)],
    [c.model, a.financialModel === 'participation_credits' ? c.credits : c.money],
  ];
  return (
    <Panel>
      <PanelHead title={c.summary} />
      <PanelBody>
        <Link className="ss-button ss-button--secondary" href={eventPath(locale, a.eventSlug)}>
          {c.event}
        </Link>
        <dl className="auction-facts">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <section className="auction-doc__section">
          <h2>{t.requiredFacilities}</h2>
          <ul>
            {requiredFacilityLines(locale, t, a.minimumCapacity, a.requiredFacilities).map(
              (item) => (
                <li key={item.key}>{item.label}</li>
              ),
            )}
            {a.requiredAmenities.map((item) => (
              <li key={item.slug}>{amenityLabel(item.slug, locale)}</li>
            ))}
          </ul>
        </section>
        <section className="auction-doc__section">
          <h2>{t.codeBenefits}</h2>
          {a.codeHolderBenefits.length ? (
            <ul>
              {a.codeHolderBenefits.map((benefit, index) => (
                <li key={index}>
                  <strong>{benefit.title}</strong>
                  <p className="auction-doc__prose">{benefit.description}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p>{t.noBenefits}</p>
          )}
        </section>
        {a.financialModel !== 'participation_credits' ? (
          <p>
            {c.paymentWindow}: {a.paymentWindowHours}
          </p>
        ) : null}
        {a.paymentObligation ? (
          <section className="auction-doc__section">
            <h2>{t.payment}</h2>
            <p>
              {formatMoney(a.paymentObligation.amountDueKurus, locale)} · {t.paymentDue}:{' '}
              {formatDateTime(a.paymentObligation.dueAt, locale)}
            </p>
            <StatusBadge status={a.paymentObligation.status} messages={getMessages(locale)} />
          </section>
        ) : null}
        <details className="adm-disclosure">
          <summary>{c.timeline}</summary>
          <dl className="auction-facts">
            {[
              [c.created, a.createdAt],
              [t.paymentDue, a.paymentDueAt],
              [c.confirmed, a.paymentObligation?.confirmedAt],
              [c.defaulted, a.paymentObligation?.defaultedAt],
              [c.selected, a.winnerSelectedAt],
              [c.awarded, a.awardedAt],
              [c.cancelled, a.cancelledAt],
            ].map(([label, value]) =>
              value ? (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{formatDateTime(value, locale)}</dd>
                </div>
              ) : null,
            )}
          </dl>
          <dl className="auction-facts">
            <div>
              <dt>{c.record}</dt>
              <dd>{a.publicId}</dd>
            </div>
            <div>
              <dt>{c.creator}</dt>
              <dd>{a.createdByUserId}</dd>
            </div>
            {a.selectedBidPublicId ? (
              <div>
                <dt>{c.selectedBid}</dt>
                <dd>{a.selectedBidPublicId}</dd>
              </div>
            ) : null}
          </dl>
          {a.cancellationReason ? (
            <p>
              {c.cancellation}: {a.cancellationReason}
            </p>
          ) : null}
        </details>
      </PanelBody>
    </Panel>
  );
}
