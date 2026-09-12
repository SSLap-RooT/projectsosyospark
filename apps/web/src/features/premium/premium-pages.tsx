'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { formatDate, formatDateTime, formatMoney } from '../../components/format';
import { IconCheck, IconImage, IconGroups, IconSparkle, IconWallet } from '../../components/icons';
import {
  DescriptionItem,
  DescriptionList,
  EmptyBlock,
  InlineAlert,
  Note,
  Panel,
  PremiumMark,
  RowSkeleton,
  StatusTag,
  TabNav,
} from '../../components/ui';
import { authPath } from '../auth/routes';
import { getMessages, type Locale } from '../locale';
import {
  fetchPremiumHistory,
  fetchPremiumPlans,
  fetchPremiumStatus,
  purchasePremium,
} from './premium-api';

type Status = Awaited<ReturnType<typeof fetchPremiumStatus>>;
type HistoryEntry = Awaited<ReturnType<typeof fetchPremiumHistory>>[number];
type PremiumPlan = Awaited<ReturnType<typeof fetchPremiumPlans>>[number];

const copy = {
  tr: {
    title: 'Premium',
    lead: 'Premium üyelik cüzdan bakiyenle satın alınır ve hesabına anında tanımlanır.',
    active: 'Premium aktif',
    standard: 'Standart üyelik',
    expires: 'Bitiş tarihi',
    plans: 'Planlar',
    monthly: 'Aylık',
    yearly: 'Yıllık',
    days: 'gün',
    buy: 'Cüzdan ile satın al',
    renew: 'Süreyi uzat',
    benefits: 'Premium avantajları',
    groupLimit: 'Grup oluşturma limiti',
    mediaLimit: 'Gönderi medya limiti',
    standardLimit: 'Standart',
    premiumLimit: 'Premium',
    history: 'Premium geçmişi',
    emptyHistory: 'Henüz premium işlemin yok.',
    walletNote: 'Bakiyen yetersizse önce cüzdanına yükleme yap.',
    wallet: 'Cüzdan',
    error: 'Satın alma tamamlanamadı.',
    success: 'Premium üyeliğin aktif.',
    events: {
      purchased: 'Satın alındı',
      renewed: 'Yenilendi',
      expired: 'Süresi doldu',
      cancelled: 'İptal edildi',
      refunded: 'İade edildi',
    } as Record<string, string>,
  },
  en: {
    title: 'Premium',
    lead: 'Premium is purchased with your wallet balance and applied to your account instantly.',
    active: 'Premium active',
    standard: 'Standard membership',
    expires: 'Expires',
    plans: 'Plans',
    monthly: 'Monthly',
    yearly: 'Yearly',
    days: 'days',
    buy: 'Buy with wallet',
    renew: 'Extend',
    benefits: 'Premium benefits',
    groupLimit: 'Group creation limit',
    mediaLimit: 'Post media limit',
    standardLimit: 'Standard',
    premiumLimit: 'Premium',
    history: 'Premium history',
    emptyHistory: 'You have no premium activity yet.',
    walletNote: 'If your balance is not enough, top up your wallet first.',
    wallet: 'Wallet',
    error: 'Purchase could not be completed.',
    success: 'Your premium membership is active.',
    events: {
      purchased: 'Purchased',
      renewed: 'Renewed',
      expired: 'Expired',
      cancelled: 'Cancelled',
      refunded: 'Refunded',
    } as Record<string, string>,
  },
  de: {
    title: 'Premium',
    lead: 'Premium wird mit dem Wallet-Guthaben gekauft und sofort aktiviert.',
    active: 'Premium aktiv',
    standard: 'Standard-Mitgliedschaft',
    expires: 'Läuft ab',
    plans: 'Tarife',
    monthly: 'Monatlich',
    yearly: 'Jährlich',
    days: 'Tage',
    buy: 'Mit Wallet kaufen',
    renew: 'Verlängern',
    benefits: 'Premium-Vorteile',
    groupLimit: 'Limit für Gruppenerstellung',
    mediaLimit: 'Medienlimit pro Beitrag',
    standardLimit: 'Standard',
    premiumLimit: 'Premium',
    history: 'Premium-Verlauf',
    emptyHistory: 'Noch keine Premium-Aktivität.',
    walletNote: 'Wenn das Guthaben nicht reicht, lade zuerst die Wallet auf.',
    wallet: 'Wallet',
    error: 'Kauf konnte nicht abgeschlossen werden.',
    success: 'Deine Premium-Mitgliedschaft ist aktiv.',
    events: {
      purchased: 'Gekauft',
      renewed: 'Verlängert',
      expired: 'Abgelaufen',
      cancelled: 'Storniert',
      refunded: 'Erstattet',
    } as Record<string, string>,
  },
} as const;

type PremiumCopy = (typeof copy)[Locale];

function premiumTabs(locale: Locale, t: PremiumCopy, active: 'plans' | 'history') {
  return [
    { href: authPath(locale, 'premium'), label: t.title, active: active === 'plans' },
    {
      href: authPath(locale, 'premiumHistory'),
      label: t.history,
      active: active === 'history',
    },
  ];
}

export function PremiumPage({ locale = 'tr' }: { locale?: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [plans, setPlans] = useState<PremiumPlan[] | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [nextPlans, nextStatus] = await Promise.all([
        fetchPremiumPlans(),
        fetchPremiumStatus(),
      ]);
      setPlans(nextPlans.filter((plan) => plan.active));
      setStatus(nextStatus);
    } catch {
      setPlans([]);
      setError(t.error);
    }
  }, [t.error]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function buy(planPublicId: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await purchasePremium({ planPublicId, idempotencyKey: crypto.randomUUID() });
      setStatus({ ...result.status, activeSubscriptionPublicId: result.subscription.publicId });
      setNotice(t.success);
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.title}</h1>
          <p className="ss-head__lead">{t.lead}</p>
        </div>
        <div className="ss-head__actions">
          <Link
            className="ss-button ss-button--secondary ss-button--sm"
            href={authPath(locale, 'wallet')}
          >
            <IconWallet size={16} />
            {t.wallet}
          </Link>
        </div>
      </header>

      <TabNav items={premiumTabs(locale, t, 'plans')} label={t.title} />

      <section className={`premium-hero${status?.isPremium ? ' premium-hero--active' : ''}`}>
        <div className="premium-hero__text">
          <span className="premium-hero__label">
            <IconSparkle size={16} />
            {status?.isPremium ? t.active : t.standard}
          </span>
          {status?.isPremium && status.premiumExpiresAt ? (
            <strong className="premium-hero__value" suppressHydrationWarning>
              {t.expires}: {formatDate(status.premiumExpiresAt, locale)}
            </strong>
          ) : (
            <strong className="premium-hero__value">{t.lead}</strong>
          )}
        </div>
        {status?.isPremium ? <PremiumMark label={messages.shell.premiumBadge} /> : null}
      </section>

      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}

      <h2 className="ss-section-title">{t.plans}</h2>
      {plans === null ? (
        <Panel>
          <RowSkeleton count={2} />
        </Panel>
      ) : (
        <div className="ss-cards">
          {plans.map((plan) => (
            <article
              className={`plan${plan.code === 'yearly' ? ' plan--featured' : ''}`}
              key={plan.publicId}
            >
              <header className="plan__head">
                <span className="plan__name">{plan.code === 'monthly' ? t.monthly : t.yearly}</span>
                <StatusTag tone="premium">{messages.shell.premiumBadge}</StatusTag>
              </header>
              <p className="plan__price">
                <strong>{formatMoney(plan.priceKurus, locale)}</strong>
                <span>
                  / {plan.durationDays} {t.days}
                </span>
              </p>
              <ul className="plan__benefits">
                <li>
                  <IconSparkle size={18} />
                  <span>{messages.shell.premiumBadge}</span>
                </li>
                <li>
                  <IconImage size={18} />
                  <span>
                    {t.mediaLimit}: {status?.premiumPostMediaLimit ?? '—'}
                  </span>
                </li>
                <li>
                  <IconGroups size={18} />
                  <span>
                    {t.groupLimit}: {status?.premiumGroupCreationLimit ?? '—'}
                  </span>
                </li>
              </ul>
              <div className="plan__foot">
                <button
                  type="button"
                  className="ss-button ss-button--primary"
                  disabled={busy}
                  onClick={() => void buy(plan.publicId)}
                >
                  <IconCheck size={16} />
                  {status?.isPremium ? t.renew : t.buy}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Note icon={<IconWallet size={18} />}>{t.walletNote}</Note>
    </div>
  );
}

export function PremiumHistoryPage({ locale = 'tr' }: { locale?: Locale }) {
  const t = copy[locale];
  const [history, setHistory] = useState<HistoryEntry[] | null>(null);

  useEffect(() => {
    void fetchPremiumHistory()
      .then(setHistory)
      .catch(() => setHistory([]));
  }, []);

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <Link className="ss-head__back" href={authPath(locale, 'premium')}>
            {t.title}
          </Link>
          <h1 className="ss-head__title">{t.history}</h1>
        </div>
      </header>

      <TabNav items={premiumTabs(locale, t, 'history')} label={t.title} />

      {history === null ? (
        <Panel>
          <RowSkeleton count={3} />
        </Panel>
      ) : history.length === 0 ? (
        <EmptyBlock
          icon={<IconSparkle size={24} />}
          title={t.emptyHistory}
          description={t.lead}
          actions={
            <Link
              className="ss-button ss-button--primary ss-button--sm"
              href={authPath(locale, 'premium')}
            >
              {t.title}
            </Link>
          }
        />
      ) : (
        <Panel>
          <ul className="ss-rows">
            {history.map((item) => (
              <li key={`${item.subscriptionPublicId}-${item.createdAt}`}>
                <div className="ss-row">
                  <div className="ss-row__main">
                    <span className="ss-row__title">
                      {t.events[item.eventType] ?? item.eventType.replace(/_/g, ' ')}
                    </span>
                    <span className="ss-row__meta" suppressHydrationWarning>
                      {formatDateTime(item.createdAt, locale)}
                    </span>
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

export function PremiumStatusSummary({
  locale = 'tr',
  status,
}: {
  locale?: Locale;
  status: Status | null;
}) {
  const t = copy[locale];
  return (
    <DescriptionList>
      <DescriptionItem label={t.title}>{status?.isPremium ? t.active : t.standard}</DescriptionItem>
      {status?.premiumExpiresAt ? (
        <DescriptionItem label={t.expires}>
          <span suppressHydrationWarning>{formatDate(status.premiumExpiresAt, locale)}</span>
        </DescriptionItem>
      ) : null}
    </DescriptionList>
  );
}
