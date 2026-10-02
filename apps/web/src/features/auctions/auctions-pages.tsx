'use client';

import type {
  AdminAuction,
  AdminAuctionBid,
  AuctionStatus,
  BusinessAuction,
  MyAuctionBid,
} from '@sosyospark/contracts/auctions';
import { auctionStatusSchema } from '@sosyospark/contracts/auctions';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AuctionCard } from '../../components/entity-cards';
import { formatDateTime, formatMoney } from '../../components/format';
import {
  IconAlert,
  IconCheck,
  IconClock,
  IconGavel,
  IconLock,
  IconMapPin,
  IconPlus,
  IconUsers,
} from '../../components/icons';
import { StatusBadge } from '../../components/status-badge';
import {
  CardSkeleton,
  EmptyBlock,
  ErrorBlock,
  ForbiddenBlock,
  InlineAlert,
  Note,
  Panel,
  PanelBody,
  PanelHead,
  RetryButton,
  RowSkeleton,
  TabNav,
} from '../../components/ui';
import { adminAuctionPath, authPath } from '../auth/routes';
import { AdminFilterBar, statusOptions } from '../admin/admin-filter-bar';
import { LoadMoreButton } from '../admin/admin-queue';
import { usePanelLinks } from '../operator/operator-links';
import { getMessages, type Locale } from '../locale';
import {
  adminAuctionAction,
  fetchAdminAuction,
  fetchAdminAuctionBids,
  fetchAdminAuctions,
  fetchAuctions,
  fetchMyAuctionBids,
  AuctionsApiError,
  selectWinner,
  updateAuction,
} from './auctions-api';
import { adminCreatePath, text } from './auction-shared';
import { AuctionAdminForm } from './auction-admin-form';
export { AuctionDetailPage } from './auction-detail-view';

export function AuctionsListPage({ locale }: { locale: Locale }) {
  const t = text[locale];
  const messages = getMessages(locale);
  const links = usePanelLinks(locale);
  const [auctions, setAuctions] = useState<BusinessAuction[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    setForbidden(false);
    setAuctions(null);
    try {
      const result = await fetchAuctions({ limit: 20 });
      setAuctions(result.auctions);
    } catch (caught) {
      setAuctions([]);
      if (caught instanceof AuctionsApiError && caught.status === 403) {
        setForbidden(true);
      } else {
        setError(t.error);
      }
    }
  }, [t.error]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.title}</h1>
          <p className="ss-head__lead">{t.lead}</p>
        </div>
        <div className="ss-head__actions">
          <Link className="ss-button ss-button--secondary ss-button--sm" href={links.auctionBids}>
            {t.mine}
          </Link>
        </div>
      </header>

      <TabNav
        items={[
          { href: links.auctions, label: t.title, active: true },
          { href: links.auctionBids, label: t.mine },
        ]}
        label={t.title}
      />

      <Note icon={<IconLock size={18} />}>{t.hidden}</Note>

      {forbidden ? (
        <ForbiddenBlock title={t.title} description={t.businessOnly} />
      ) : error ? (
        <ErrorBlock
          title={messages.shell.errorTitle}
          description={error}
          actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
        />
      ) : auctions === null ? (
        <CardSkeleton count={2} />
      ) : auctions.length === 0 ? (
        <EmptyBlock icon={<IconGavel size={24} />} title={t.empty} description={t.lead} />
      ) : (
        <div className="ss-cards">
          {auctions.map((auction) => (
            <AuctionCard
              key={auction.publicId}
              auction={auction}
              locale={locale}
              messages={messages}
              href={links.auctionDetail(auction.publicId)}
              labels={{
                eyebrow: t.sealed,
                closesAt: t.closesAt,
                capacity: t.capacity,
                myBid: t.myBid,
                detail: t.detail,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function MyAuctionBidsPage({ locale }: { locale: Locale }) {
  const t = text[locale];
  const messages = getMessages(locale);
  const links = usePanelLinks(locale);
  const [bids, setBids] = useState<
    | (MyAuctionBid & {
        auctionPublicId: string;
        eventTitle: string;
        auctionStatus: AdminAuction['status'];
        auctionClosesAt: string;
      })[]
    | null
  >(null);
  const [forbidden, setForbidden] = useState(false);

  useEffect(() => {
    void fetchMyAuctionBids({ limit: 20 })
      .then((result) => setBids(result.bids))
      .catch((caught) => {
        if (caught instanceof AuctionsApiError && caught.status === 403) {
          setForbidden(true);
        }
        setBids([]);
      });
  }, []);

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <Link className="ss-head__back" href={links.auctions}>
            {t.title}
          </Link>
          <h1 className="ss-head__title">{t.mine}</h1>
          <p className="ss-head__lead">{t.sealedNote}</p>
        </div>
      </header>

      <TabNav
        items={[
          { href: links.auctions, label: t.title },
          { href: links.auctionBids, label: t.mine, active: true },
        ]}
        label={t.title}
      />

      {forbidden ? (
        <ForbiddenBlock title={t.title} description={t.businessOnly} />
      ) : bids === null ? (
        <Panel>
          <RowSkeleton count={3} />
        </Panel>
      ) : bids.length === 0 ? (
        <EmptyBlock
          icon={<IconGavel size={24} />}
          title={t.emptyMine}
          description={t.lead}
          actions={
            <Link className="ss-button ss-button--secondary ss-button--sm" href={links.auctions}>
              {t.title}
            </Link>
          }
        />
      ) : (
        <Panel>
          <ul className="ss-rows">
            {bids.map((bid) => (
              <li key={bid.publicId}>
                <div className="ss-row">
                  <div className="ss-row__main">
                    <span className="ss-row__title">
                      <Link href={links.auctionDetail(bid.auctionPublicId)}>{bid.eventTitle}</Link>
                    </span>
                    <span className="ss-row__meta" suppressHydrationWarning>
                      {bid.amountKurus === null
                        ? t.participationCredits
                        : formatMoney(bid.amountKurus, locale)}{' '}
                      · {formatDateTime(bid.submittedAt, locale)} · {t.closesAt}{' '}
                      {formatDateTime(bid.auctionClosesAt, locale)}
                    </span>
                  </div>
                  <div className="ss-row__aside">
                    <span className="ss-money">
                      {bid.amountKurus === null
                        ? t.participationCredits
                        : formatMoney(bid.amountKurus, locale)}
                    </span>
                    <StatusBadge status={bid.status} messages={messages} />
                    <StatusBadge status={bid.auctionStatus} messages={messages} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

export function AdminAuctionsPage({ locale }: { locale: Locale }) {
  const t = text[locale];
  const messages = getMessages(locale);
  const [auctions, setAuctions] = useState<AdminAuction[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [status, setStatus] = useState('');
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (cursor?: string) => {
      if (cursor) setLoadingMore(true);
      setError(null);
      try {
        const result = await fetchAdminAuctions({
          limit: 20,
          ...(cursor ? { cursor } : {}),
          ...(status ? { status: status as AuctionStatus } : {}),
        });
        setAuctions((current) =>
          cursor && current ? [...current, ...result.auctions] : result.auctions,
        );
        setNextCursor(result.nextCursor);
      } catch (err) {
        // Yalnızca gerçek yetki hatası "yetkin yok" ekranını açar; ağ ve
        // sunucu hataları yeniden denenebilir bir uyarı olarak gösterilir.
        if (!cursor && err instanceof AuctionsApiError && err.status === 403) {
          setForbidden(true);
        } else {
          if (!cursor) setAuctions([]);
          setError(t.error);
        }
      } finally {
        setLoadingMore(false);
      }
    },
    [t.error, status],
  );

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.admin}</h1>
          <p className="ss-head__lead">{t.lead}</p>
        </div>
        <div className="ss-head__actions">
          <Link
            className="ss-button ss-button--primary ss-button--sm"
            href={adminCreatePath(locale)}
          >
            <IconPlus size={16} />
            {t.create}
          </Link>
        </div>
      </header>

      {forbidden ? (
        <ForbiddenBlock
          title={messages.shell.forbiddenTitle}
          description={messages.shell.forbiddenBody}
        />
      ) : (
        <>
          {/* Durum filtresi listeden önce gelir: kullanıcı hangi kayıtları
              gördüğünü her zaman bilir. */}
          <AdminFilterBar
            filters={[
              {
                id: 'status',
                label: t.filterStatus,
                value: status,
                options: statusOptions(
                  auctionStatusSchema.options,
                  messages,
                  t.allStatuses,
                  t.unknownStatus,
                ),
                onChange: setStatus,
              },
            ]}
          />
          {error ? (
            <Panel>
              <PanelBody>
                <ErrorBlock
                  title={error}
                  actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
                />
              </PanelBody>
            </Panel>
          ) : auctions === null ? (
            <Panel>
              <RowSkeleton count={4} />
            </Panel>
          ) : auctions.length === 0 ? (
            <EmptyBlock
              icon={<IconGavel size={24} />}
              title={status ? t.emptyFiltered : t.empty}
              {...(status
                ? {
                    actions: (
                      <button
                        type="button"
                        className="ss-button ss-button--secondary ss-button--sm"
                        onClick={() => setStatus('')}
                      >
                        {t.clearFilter}
                      </button>
                    ),
                  }
                : {})}
            />
          ) : (
            <Panel>
              <PanelHead title={t.admin} description={`${auctions.length} ${t.auctionsListed}`} />
              <ul className="ss-rows">
                {auctions.map((auction) => (
                  <li key={auction.publicId}>
                    <div className="ss-row">
                      <div className="ss-row__main">
                        <span className="ss-row__title">
                          <Link href={adminAuctionPath(locale, auction.publicId)}>
                            {auction.eventTitle}
                          </Link>
                        </span>
                        <span className="ss-row__meta" suppressHydrationWarning>
                          <IconClock size={14} /> {formatDateTime(auction.closesAt, locale)} ·{' '}
                          {auction.bidSummaryVisible
                            ? `${t.bidCount}: ${auction.bidCount ?? 0}`
                            : t.hidden}
                        </span>
                      </div>
                      <div className="ss-row__aside">
                        <StatusBadge status={auction.status} messages={messages} />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              {nextCursor ? (
                <LoadMoreButton t={t} loading={loadingMore} onClick={() => void load(nextCursor)} />
              ) : null}
            </Panel>
          )}
        </>
      )}
    </div>
  );
}

export function CreateAuctionPage({ locale }: { locale: Locale }) {
  const t = text[locale];
  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <Link className="ss-head__back" href={authPath(locale, 'adminAuctions')}>
            {t.admin}
          </Link>
          <h1 className="ss-head__title">{t.create}</h1>
          <p className="ss-head__lead">{t.lead}</p>
        </div>
      </header>
      <AuctionAdminForm locale={locale} />
    </div>
  );
}

export function AdminAuctionDetailPage({ locale, publicId }: { locale: Locale; publicId: string }) {
  const t = text[locale];
  const messages = getMessages(locale);
  const [auction, setAuction] = useState<AdminAuction | null>(null);
  const [bids, setBids] = useState<AdminAuctionBid[]>([]);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [detail, bidList] = await Promise.all([
        fetchAdminAuction(publicId),
        fetchAdminAuctionBids(publicId, { limit: 30 }).catch(() => ({
          bids: [] as AdminAuctionBid[],
          nextCursor: null,
        })),
      ]);
      setAuction(detail);
      setBids(bidList.bids);
    } catch {
      setError(t.error);
    }
  }, [publicId, t.error]);

  useEffect(() => void load(), [load]);

  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      await load();
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  // Hata durumunda iskelet göstermek sayfayı sonsuza dek yükleniyor gibi
  // bırakırdı; önce hata ve yeniden deneme yolu gösterilir.
  if (error && !auction) {
    return (
      <div className="ss-page">
        <Panel>
          <PanelBody>
            <ErrorBlock
              title={error}
              actions={
                <RetryButton label={getMessages(locale).shell.retry} onClick={() => void load()} />
              }
            />
          </PanelBody>
        </Panel>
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

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <Link className="ss-head__back" href={authPath(locale, 'adminAuctions')}>
            {t.admin}
          </Link>
          <h1 className="ss-head__title">{auction.eventTitle}</h1>
          <p className="ss-head__lead" suppressHydrationWarning>
            <IconMapPin size={14} /> {auction.scope === 'province' ? t.province : t.district} ·{' '}
            {formatDateTime(auction.closesAt, locale)}
          </p>
        </div>
        <div className="ss-head__actions">
          <StatusBadge status={auction.status} messages={messages} />
        </div>
      </header>

      {error ? <InlineAlert>{error}</InlineAlert> : null}

      {auction.status === 'draft' ? (
        <AuctionAdminForm locale={locale} existing={auction} onSaved={() => void load()} />
      ) : (
        <article className="auction-doc">
          {auction.requiredParticipationCredits ? (
            <form
              className="ss-form"
              onSubmit={(event) => {
                event.preventDefault();
                const quantity = Number(new FormData(event.currentTarget).get('credits'));
                void run(() => updateAuction(publicId, { requiredParticipationCredits: quantity }));
              }}
            >
              <label className="ss-label">
                Gerekli Katılım Hakkı
                <input
                  name="credits"
                  type="number"
                  min={1}
                  step={1}
                  defaultValue={auction.requiredParticipationCredits}
                  disabled={auction.participationLocked}
                  required
                />
              </label>
              <p>
                İhaleye katılan her işletmeden bu kadar Katılım Hakkı geçici olarak ayrılır.
                Kazananın hakkı kullanılır, diğer işletmelerin hakları geri açılır.
              </p>
              {auction.participationLocked ? (
                <p>İlk işletme katıldığı için miktar değiştirilemez.</p>
              ) : (
                <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
                  Kaydet
                </button>
              )}
            </form>
          ) : null}
          {auction.organization.description ? (
            <section className="auction-doc__section">
              <h2>{t.aboutOrg}</h2>
              <p className="auction-doc__prose">{auction.organization.description}</p>
            </section>
          ) : null}
        </article>
      )}

      <div className="ss-btn-row auction-admin-actions">
        {auction.status === 'draft' ? (
          <button
            type="button"
            className="ss-button ss-button--primary ss-button--sm"
            disabled={busy}
            onClick={() => void run(() => adminAuctionAction(publicId, 'open'))}
          >
            {t.open}
          </button>
        ) : null}
        {auction.status === 'open' ? (
          <button
            type="button"
            className="ss-button ss-button--secondary ss-button--sm"
            disabled={busy}
            onClick={() => void run(() => adminAuctionAction(publicId, 'close'))}
          >
            {t.close}
          </button>
        ) : null}
        {auction.status === 'payment_pending' ? (
          <>
            <button
              type="button"
              className="ss-button ss-button--primary ss-button--sm"
              disabled={busy}
              onClick={() => void run(() => adminAuctionAction(publicId, 'confirm-manual'))}
            >
              <IconCheck size={16} />
              {t.confirm}
            </button>
            <button
              type="button"
              className="ss-button ss-button--ghost ss-button--sm"
              disabled={busy}
              onClick={() => void run(() => adminAuctionAction(publicId, 'mark-default'))}
            >
              <IconAlert size={16} />
              {t.markDefault}
            </button>
          </>
        ) : null}
      </div>

      <Panel>
        <PanelHead
          title={t.bids}
          description={auction.bidSummaryVisible ? `${auction.bidCount ?? bids.length}` : undefined}
        />
        {!auction.bidSummaryVisible ? (
          <PanelBody>
            <Note icon={<IconLock size={18} />}>{t.hidden}</Note>
          </PanelBody>
        ) : bids.length === 0 ? (
          <PanelBody>
            <p className="ss-head__lead" style={{ margin: 0 }}>
              {t.bids}: 0
            </p>
          </PanelBody>
        ) : (
          <>
            {auction.status === 'closed' ? (
              <PanelBody>
                <label className="ss-label">
                  {t.reason}
                  <textarea
                    rows={2}
                    value={reason}
                    suppressHydrationWarning
                    onChange={(event) => setReason(event.target.value)}
                  />
                </label>
              </PanelBody>
            ) : null}
            <ul className="ss-rows">
              {bids.map((bid) => (
                <li key={bid.publicId}>
                  <div className="ss-row">
                    <div className="ss-row__main">
                      <span className="ss-row__title">
                        {bid.organizationDisplayName ?? t.hiddenBid}
                      </span>
                      <span className="ss-row__meta">
                        <IconUsers size={14} /> {bid.capacitySnapshot ?? '—'} · {t.revisions}{' '}
                        {bid.revisionNumber}
                      </span>
                    </div>
                    <div className="ss-row__aside">
                      <span className="ss-money">
                        {auction.requiredParticipationCredits
                          ? `${auction.requiredParticipationCredits} ${t.participationCredits}`
                          : bid.amountKurus
                            ? formatMoney(bid.amountKurus, locale)
                            : t.hiddenBid}
                      </span>
                      <StatusBadge status={bid.status} messages={messages} />
                      {auction.status === 'closed' &&
                      bid.status === 'submitted' &&
                      (auction.requiredParticipationCredits || bid.amountKurus) ? (
                        <button
                          type="button"
                          className="ss-button ss-button--primary ss-button--sm"
                          disabled={busy}
                          onClick={() => {
                            if (!reason.trim()) {
                              setError(t.reasonRequired);
                              return;
                            }
                            void run(() =>
                              selectWinner(publicId, {
                                bidPublicId: bid.publicId,
                                reason: reason.trim(),
                              }),
                            );
                          }}
                        >
                          {t.select}
                        </button>
                      ) : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>
    </div>
  );
}
