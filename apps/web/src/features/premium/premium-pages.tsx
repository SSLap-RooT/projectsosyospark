'use client';
import { premiumHistoryDetails } from '@sosyospark/contracts';
import { ShopierCheckoutForm, useShopierOffers } from '../finance/shopier-checkout';
import { Dialog } from '@sosyospark/ui';

import Link from 'next/link';
import { BenefitsContext } from './benefits-context';
import { useContext, useCallback, useEffect, useRef, useState } from 'react';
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
import { fetchPremiumHistory, fetchPremiumPlans, fetchPremiumStatus } from './premium-api';

type Status = Awaited<ReturnType<typeof fetchPremiumStatus>>;
type HistoryEntry = Awaited<ReturnType<typeof fetchPremiumHistory>>[number];
type PremiumPlan = Awaited<ReturnType<typeof fetchPremiumPlans>>[number];

const copy = {
  tr: {
    title: 'Premium',
    lead: 'Premium üyelik ödeme doğrulandıktan sonra etkinleştirilir.',
    active: 'Premium aktif',
    standard: 'Standart üyelik',
    expires: 'Bitiş tarihi',
    plans: 'Planlar',
    monthly: 'Aylık',
    yearly: 'Yıllık',
    days: 'gün',
    buy: 'Satın al',
    renew: 'Süreyi uzat',
    benefits: 'Premium avantajları',
    groupLimit: 'Grup oluşturma limiti',
    mediaLimit: 'Gönderi medya limiti',
    storyLimit: 'Günlük hikâye limiti',
    adFree: 'Reklamsız deneyim',
    interestLimit: 'Günlük serbest paylaşım hakkı',
    badge: 'Premium üye rozeti',
    showcase: 'Vitrin (ürün/hizmet satışı)',
    standardLimit: 'Standart',
    premiumLimit: 'Premium',
    history: 'Premium geçmişi',
    emptyHistory: 'Henüz premium işlemin yok.',
    walletNote: 'Premium üyelik seçtiğiniz süre boyunca geçerlidir.',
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
    lead: 'Premium is activated after payment verification.',
    active: 'Premium active',
    standard: 'Standard membership',
    expires: 'Expires',
    plans: 'Plans',
    monthly: 'Monthly',
    yearly: 'Yearly',
    days: 'days',
    buy: 'Buy',
    renew: 'Extend',
    benefits: 'Premium benefits',
    groupLimit: 'Group creation limit',
    mediaLimit: 'Post media limit',
    storyLimit: 'Daily story limit',
    adFree: 'Ad-free experience',
    interestLimit: 'Daily interest posts',
    badge: 'Premium member badge',
    showcase: 'Showcase (sell products/services)',
    standardLimit: 'Standard',
    premiumLimit: 'Premium',
    history: 'Premium history',
    emptyHistory: 'You have no premium activity yet.',
    walletNote: 'Premium is valid for the selected period.',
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
    lead: 'Premium wird nach bestätigter Zahlung aktiviert.',
    active: 'Premium aktiv',
    standard: 'Standard-Mitgliedschaft',
    expires: 'Läuft ab',
    plans: 'Tarife',
    monthly: 'Monatlich',
    yearly: 'Jährlich',
    days: 'Tage',
    buy: 'Kaufen',
    renew: 'Verlängern',
    benefits: 'Premium-Vorteile',
    groupLimit: 'Limit für Gruppenerstellung',
    mediaLimit: 'Medienlimit pro Beitrag',
    storyLimit: 'Tägliches Story-Limit',
    adFree: 'Werbefreies Erlebnis',
    interestLimit: 'Tägliche freie Interessenbeiträge',
    badge: 'Premium-Abzeichen',
    showcase: 'Vitrine (Produkte/Dienste verkaufen)',
    standardLimit: 'Standard',
    premiumLimit: 'Premium',
    history: 'Premium-Verlauf',
    emptyHistory: 'Noch keine Premium-Aktivität.',
    walletNote: 'Premium gilt für die gewählte Dauer.',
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
  const offers = useShopierOffers();
  const [plans, setPlans] = useState<PremiumPlan[] | null>(null);
  const [loadedStatus, setStatus] = useState<Status | null>(null);
  const status = useContext(BenefitsContext) ?? loadedStatus;
  const [error, setError] = useState<string | null>(null);
  const [notice] = useState<string | null>(null);
  const [busy] = useState(false);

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

  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);
  const [purchaseBusy, setPurchaseBusy] = useState(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  const selected = plans?.find((plan) => plan.publicId === selectedPlan);
  async function buy(planPublicId: string) {
    returnFocus.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSelectedPlan(planPublicId);
  }

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.title}</h1>
          <p className="ss-head__lead">{t.lead}</p>
          {locale === 'tr' ? (
            <p>
              Premium kişisel kullanım sınırlarını artırır. İşletme reklamı veya vitrin ilanı satın
              almazsın. <a href="/">Ücretsiz devam et</a>
            </p>
          ) : null}
        </div>
      </header>

      <TabNav items={premiumTabs(locale, t, 'plans')} label={t.title} />
      {selected ? (
        <Dialog
          open
          title={`${t.title} · ${selected.code === 'monthly' ? t.monthly : t.yearly}`}
          description={t.walletNote}
          closeLabel={messages.shell.close}
          className="premium-checkout"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (returnFocus.current?.isConnected) returnFocus.current.focus();
          }}
          onOpenChange={(open) => {
            if (!open && !purchaseBusy) setSelectedPlan(null);
          }}
        >
          <div className="purchase-checkout__summary">
            <span>
              {selected.durationDays} {t.days}
            </span>
            <strong>{formatMoney(selected.priceKurus, locale)}</strong>
          </div>
          {offers ? (
            <ShopierCheckoutForm
              key={selected.publicId}
              sku={selected.code}
              locale={locale}
              onBusyChange={setPurchaseBusy}
              showTotal={false}
              offer={offers.find(
                (o) => o.sku === selected.code && o.priceKurus === selected.priceKurus,
              )}
            />
          ) : (
            <p role="status">…</p>
          )}
        </Dialog>
      ) : null}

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
        {status?.isPremium && status.premiumBadgeEnabled !== false ? (
          <PremiumMark label={messages.shell.premiumBadge} />
        ) : null}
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
                {status?.premiumBadgeEnabled ? (
                  <li>
                    <IconSparkle size={18} />
                    <span>{messages.shell.premiumBadge}</span>
                  </li>
                ) : null}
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
                <li>
                  <IconSparkle size={18} />
                  <span>
                    {t.storyLimit}: {status?.premiumDailyStoryLimit ?? '—'} / {t.standardLimit}:{' '}
                    {status?.standardDailyStoryLimit ?? '—'}
                  </span>
                </li>
                <li>
                  <IconCheck size={18} />
                  <span>
                    {t.interestLimit}: {status?.premiumInterestPostDailyLimit ?? '—'} /{' '}
                    {t.standardLimit}: {status?.standardInterestPostDailyLimit ?? '—'}
                  </span>
                </li>
                {status?.premiumAdFree ? (
                  <li>
                    <IconCheck size={18} />
                    <span>{t.adFree}</span>
                  </li>
                ) : null}
                {status?.premiumShowcaseEnabled ? (
                  <li>
                    <IconCheck size={18} />
                    <span>{t.showcase}</span>
                  </li>
                ) : null}
              </ul>
              <div className="plan__foot">
                <button
                  type="button"
                  className="ss-button ss-button--primary"
                  disabled={
                    busy ||
                    !offers?.some(
                      (o) => o.sku === plan.code && o.priceKurus === plan.priceKurus && o.available,
                    )
                  }
                  onClick={() => void buy(plan.publicId)}
                >
                  <IconCheck size={16} />
                  {!offers
                    ? '…'
                    : !offers.some(
                          (o) =>
                            o.sku === plan.code && o.priceKurus === plan.priceKurus && o.available,
                        )
                      ? { tr: 'Satışa kapalı', en: 'Unavailable', de: 'Nicht verfügbar' }[locale]
                      : status?.isPremium
                        ? t.renew
                        : {
                            tr: 'Shopier ile satın al',
                            en: 'Buy with Shopier',
                            de: 'Mit Shopier kaufen',
                          }[locale]}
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

  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    void fetchPremiumHistory()
      .then((items) => {
        if (active) setHistory(items);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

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

      {failed ? (
        <InlineAlert>
          {locale === 'tr'
            ? 'Premium geçmişi yüklenemedi.'
            : locale === 'de'
              ? 'Premium-Verlauf konnte nicht geladen werden.'
              : 'Could not load Premium history.'}
          <button
            className="ss-button ss-button--secondary ss-button--sm"
            type="button"
            onClick={() => {
              setFailed(false);
              retry((n) => n + 1);
            }}
          >
            {locale === 'tr' ? 'Tekrar dene' : locale === 'de' ? 'Erneut versuchen' : 'Try again'}
          </button>
        </InlineAlert>
      ) : history === null ? (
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
        <ol className="premium-history">
          {history.map((item, index) => {
            const info = premiumHistoryDetails(item, locale);
            return (
              <li
                className="premium-history__entry"
                key={`${item.subscriptionPublicId}-${item.createdAt}-${index}`}
              >
                <div className="premium-history__heading">
                  <h2>{info.title}</h2>
                  <time dateTime={item.createdAt} suppressHydrationWarning>
                    {formatDateTime(item.createdAt, locale)}
                  </time>
                </div>
                {info.plan || info.source ? (
                  <div className="premium-history__tags">
                    {info.plan ? <StatusTag tone="brand">{info.plan}</StatusTag> : null}
                    {info.source ? <StatusTag tone="neutral">{info.source}</StatusTag> : null}
                  </div>
                ) : null}
                {item.startsAt && item.expiresAt ? (
                  <div className="premium-history__period">
                    <span>{info.period}</span>
                    <strong suppressHydrationWarning>
                      {formatDateTime(item.startsAt, locale)} –{' '}
                      {formatDateTime(item.expiresAt, locale)}
                    </strong>
                  </div>
                ) : null}
                {info.note ? <p>{info.note}</p> : null}
              </li>
            );
          })}
        </ol>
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
