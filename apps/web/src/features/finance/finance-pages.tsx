'use client';

import {
  iyzicoBuyerSupplementSchema,
  type BankTransferRequest,
  type ProviderConfig,
} from '@sosyospark/contracts/finance';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { formatDateTime, formatMoney } from '../../components/format';
import {
  IconArrowDown,
  IconArrowUp,
  IconBank,
  IconCard,
  IconCheck,
  IconClose,
  IconLock,
  IconPlus,
  IconWallet,
} from '../../components/icons';
import { StatusBadge } from '../../components/status-badge';
import {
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
  StatusTag,
  TabNav,
} from '../../components/ui';
import { authPath } from '../auth/routes';
import { getMessages, type Locale } from '../locale';
import { CheckoutLegal } from '../legal/checkout-legal';
import { LegalInformation } from '../legal/legal-information';
import { CardPaymentBrands, IyzicoPaymentBrand } from '../payments/payment-branding';
import { usePanelLinks } from '../operator/operator-links';
import {
  approveEft,
  createPaymentIntent,
  fetchAdminEftRequests,
  fetchOrganizationWallet,
  fetchOrganizationWalletTransactions,
  fetchProviders,
  fetchWallet,
  fetchWalletPaymentResult,
  fetchWalletTransactions,
  isPaymentUnavailableError,
  rejectEft,
  tlToKurus,
  updateProvider,
} from './finance-api';

type WalletTransaction = Awaited<
  ReturnType<typeof fetchWalletTransactions>
>['transactions'][number];

const copy = {
  tr: {
    wallet: 'Cüzdan',
    balance: 'Kullanılabilir bakiye',
    topUp: 'Bakiye yükle',
    bankTransfer: 'Banka transferi',
    transactions: 'İşlemler',
    allTransactions: 'Tüm işlemler',
    recent: 'Son işlemler',
    empty: 'Henüz cüzdan işlemin yok.',
    amount: 'Yüklenecek Tutar',
    identityNumber: 'Kimlik Numarası',
    gsmNumber: 'Cep Telefonu',
    registrationAddress: 'Fatura / Kayıt Adresi',
    invalidIdentityNumber: '11 haneli geçerli bir kimlik numarası gir.',
    invalidGsmNumber: 'Türkiye cep telefonu numaranı +90 formatında gir.',
    invalidRegistrationAddress: 'En az 10 karakterlik geçerli bir adres gir.',
    iyzicoPay: 'iyzico ile Öde',
    iyzicoSecure: 'Ödemen iyzico altyapısı ile güvenli şekilde gerçekleştirilir.',
    paymentSucceeded: 'Ödemen başarıyla tamamlandı.',
    paymentFailed: 'Ödeme tamamlanamadı.',
    paymentPending: 'Ödeme sonucu doğrulanıyor. Biraz sonra tekrar kontrol edebilirsin.',
    paymentUnavailable: 'Ödeme sistemi şu anda kullanılamıyor.',
    payWith: 'Ödeme yöntemi',
    card: 'Kart ile öde',
    createRequest: 'Transfer bildirimi oluştur',
    reference: 'Referans kodu',
    iban: 'IBAN',
    accountName: 'Alıcı',
    bankName: 'Banka',
    transferLead:
      'Tutarı aşağıdaki hesaba gönder ve açıklamaya referans kodunu yaz. Yönetim onayından sonra bakiyene eklenir.',
    transferPending: 'Transfer bildirimi oluşturuldu. Yönetim onayı bekleniyor.',
    topUpLead: 'Kart ödemesi sağlayıcı sayfasında tamamlanır.',
    walletRules:
      'Cüzdan yalnız platform içi ödemelerde kullanılır. Kullanıcılar arası transfer ve para çekme yoktur.',
    walletLead: 'Bakiyeni gör, yükleme yap ve son işlemlerini takip et.',
    adminFinanceLead: 'EFT bildirimlerini onayla ve ödeme sağlayıcılarını yönet.',
    organizationWallet: 'İşletme cüzdanı',
    organizationLead: 'İşletme bakiyesi reklam ve ihale ödemelerinde kullanılır.',
    financeRestricted: 'Kritik finans işlemleri kuruluş personeline gösterilmez.',
    adminFinance: 'Finans yönetimi',
    eft: 'EFT bildirimleri',
    providers: 'Ödeme sağlayıcıları',
    approve: 'Onayla',
    reject: 'Reddet',
    enable: 'Aç',
    disable: 'Kapat',
    environment: 'Ortam',
    emptyEft: 'Bekleyen EFT bildirimi yok.',
    error: 'İşlem tamamlanamadı.',
    invalidAmount: 'Geçerli bir tutar gir.',
    redirecting: 'Ödeme sayfasına yönlendiriliyorsun.',
    descriptions: {
      wallet_topup_eft: 'Banka transferi ile bakiye yükleme',
      wallet_topup: 'Bakiye yükleme',
      premium_purchase: 'Premium satın alma',
      ad_campaign_payment: 'Reklam kampanyası ödemesi',
      ad_cancel_before_start_refund: 'Reklam iptali iadesi',
      auction_payment_manual_eft: 'İhale ödemesi (banka transferi)',
      auction_payment_business_wallet: 'İhale ödemesi (kuruluş cüzdanı)',
    } as Record<string, string>,
  },
  en: {
    wallet: 'Wallet',
    balance: 'Available balance',
    topUp: 'Add funds',
    bankTransfer: 'Bank transfer',
    transactions: 'Transactions',
    allTransactions: 'All transactions',
    recent: 'Recent activity',
    empty: 'You have no wallet activity yet.',
    amount: 'Amount to add',
    identityNumber: 'Identity number',
    gsmNumber: 'Mobile phone',
    registrationAddress: 'Billing / registration address',
    invalidIdentityNumber: 'Enter a valid 11-digit identity number.',
    invalidGsmNumber: 'Enter a Turkish mobile number in +90 format.',
    invalidRegistrationAddress: 'Enter a valid address of at least 10 characters.',
    iyzicoPay: 'Pay with iyzico',
    iyzicoSecure: 'Your payment is securely processed by iyzico.',
    paymentSucceeded: 'Your payment was completed successfully.',
    paymentFailed: 'Your payment could not be completed.',
    paymentPending: 'Your payment result is being verified. You can check again shortly.',
    paymentUnavailable: 'The payment system is currently unavailable.',
    payWith: 'Payment method',
    card: 'Pay by card',
    createRequest: 'Create transfer notice',
    reference: 'Reference code',
    iban: 'IBAN',
    accountName: 'Recipient',
    bankName: 'Bank',
    transferLead:
      'Send the amount to the account below and write the reference code in the description. Funds are added after admin approval.',
    transferPending: 'Transfer notice created. Waiting for admin approval.',
    topUpLead: 'Card payments are completed on the provider page.',
    walletRules:
      'The wallet is only used for in-platform payments. User-to-user transfers and cash-out are not available.',
    walletLead: 'See your balance, add funds, and follow your recent activity.',
    adminFinanceLead: 'Review bank transfer notices and manage payment providers.',
    organizationWallet: 'Organization wallet',
    organizationLead: 'Organization balance is used for ad and auction payments.',
    financeRestricted: 'Critical finance operations are hidden from organization staff.',
    adminFinance: 'Finance administration',
    eft: 'Bank transfer notices',
    providers: 'Payment providers',
    approve: 'Approve',
    reject: 'Reject',
    enable: 'Enable',
    disable: 'Disable',
    environment: 'Environment',
    emptyEft: 'No pending bank transfer notices.',
    error: 'Action could not be completed.',
    invalidAmount: 'Enter a valid amount.',
    redirecting: 'Redirecting you to the payment page.',
    descriptions: {
      wallet_topup_eft: 'Bank transfer top-up',
      wallet_topup: 'Wallet top-up',
      premium_purchase: 'Premium purchase',
      ad_campaign_payment: 'Ad campaign payment',
      ad_cancel_before_start_refund: 'Ad cancellation refund',
      auction_payment_manual_eft: 'Auction payment (bank transfer)',
      auction_payment_business_wallet: 'Auction payment (organization wallet)',
    } as Record<string, string>,
  },
  de: {
    wallet: 'Wallet',
    balance: 'Verfügbares Guthaben',
    topUp: 'Guthaben aufladen',
    bankTransfer: 'Banküberweisung',
    transactions: 'Transaktionen',
    allTransactions: 'Alle Transaktionen',
    recent: 'Letzte Aktivität',
    empty: 'Noch keine Wallet-Aktivität.',
    amount: 'Aufladebetrag',
    identityNumber: 'Identitätsnummer',
    gsmNumber: 'Mobiltelefon',
    registrationAddress: 'Rechnungs- / Meldeadresse',
    invalidIdentityNumber: 'Gib eine gültige 11-stellige Identitätsnummer ein.',
    invalidGsmNumber: 'Gib eine türkische Mobilnummer im Format +90 ein.',
    invalidRegistrationAddress: 'Gib eine gültige Adresse mit mindestens 10 Zeichen ein.',
    iyzicoPay: 'Mit iyzico bezahlen',
    iyzicoSecure: 'Deine Zahlung wird sicher über iyzico abgewickelt.',
    paymentSucceeded: 'Deine Zahlung wurde erfolgreich abgeschlossen.',
    paymentFailed: 'Deine Zahlung konnte nicht abgeschlossen werden.',
    paymentPending: 'Das Zahlungsergebnis wird geprüft. Du kannst es gleich erneut versuchen.',
    paymentUnavailable: 'Das Zahlungssystem ist derzeit nicht verfügbar.',
    payWith: 'Zahlungsart',
    card: 'Mit Karte zahlen',
    createRequest: 'Überweisungsmeldung erstellen',
    reference: 'Referenzcode',
    iban: 'IBAN',
    accountName: 'Empfänger',
    bankName: 'Bank',
    transferLead:
      'Überweise den Betrag auf das folgende Konto und gib den Referenzcode an. Nach Freigabe wird das Guthaben gutgeschrieben.',
    transferPending: 'Meldung erstellt. Warten auf Freigabe.',
    topUpLead: 'Kartenzahlungen werden auf der Anbieterseite abgeschlossen.',
    walletRules:
      'Die Wallet dient nur plattforminternen Zahlungen. Transfers zwischen Nutzern und Auszahlungen sind nicht möglich.',
    walletLead: 'Guthaben ansehen, aufladen und letzte Vorgänge verfolgen.',
    adminFinanceLead: 'EFT-Meldungen prüfen und Zahlungsanbieter verwalten.',
    organizationWallet: 'Organisations-Wallet',
    organizationLead: 'Das Guthaben wird für Anzeigen- und Ausschreibungszahlungen verwendet.',
    financeRestricted: 'Kritische Finanzvorgänge sind für Personal nicht sichtbar.',
    adminFinance: 'Finanzverwaltung',
    eft: 'Überweisungsmeldungen',
    providers: 'Zahlungsanbieter',
    approve: 'Freigeben',
    reject: 'Ablehnen',
    enable: 'Aktivieren',
    disable: 'Deaktivieren',
    environment: 'Umgebung',
    emptyEft: 'Keine offenen Überweisungsmeldungen.',
    error: 'Aktion konnte nicht abgeschlossen werden.',
    invalidAmount: 'Gib einen gültigen Betrag ein.',
    redirecting: 'Weiterleitung zur Zahlungsseite.',
    descriptions: {
      wallet_topup_eft: 'Aufladung per Überweisung',
      wallet_topup: 'Wallet-Aufladung',
      premium_purchase: 'Premium-Kauf',
      ad_campaign_payment: 'Anzeigenzahlung',
      ad_cancel_before_start_refund: 'Rückerstattung Anzeigenstorno',
      auction_payment_manual_eft: 'Ausschreibungszahlung (Überweisung)',
      auction_payment_business_wallet: 'Ausschreibungszahlung (Organisationswallet)',
    } as Record<string, string>,
  },
} as const;

type FinanceCopy = (typeof copy)[Locale];

function describe(t: FinanceCopy, code: string): string {
  return t.descriptions[code] ?? code.replace(/_/g, ' ');
}

function walletTabs(locale: Locale, t: FinanceCopy, active: 'wallet' | 'transactions') {
  return [
    { href: authPath(locale, 'wallet'), label: t.wallet, active: active === 'wallet' },
    {
      href: authPath(locale, 'walletTransactions'),
      label: t.transactions,
      active: active === 'transactions',
    },
  ];
}

function TransactionRows({
  transactions,
  locale,
  t,
}: {
  transactions: WalletTransaction[];
  locale: Locale;
  t: FinanceCopy;
}) {
  return (
    <ul className="ss-rows">
      {transactions.map((transaction) => (
        <li key={transaction.publicId}>
          <div className="txn">
            <span
              className={`txn__icon${transaction.direction === 'in' ? ' txn__icon--in' : ' txn__icon--out'}`}
            >
              {transaction.direction === 'in' ? (
                <IconArrowDown size={18} />
              ) : (
                <IconArrowUp size={18} />
              )}
            </span>
            <div className="txn__body">
              <span className="txn__title">{describe(t, transaction.descriptionCode)}</span>
              <span className="txn__time" suppressHydrationWarning>
                {formatDateTime(transaction.createdAt, locale)}
              </span>
            </div>
            <span
              className={`txn__amount ${transaction.direction === 'in' ? 'ss-money--in' : 'ss-money--out'}`}
            >
              {transaction.direction === 'in' ? '+' : '−'}
              {formatMoney(transaction.amountKurus, locale)}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function WalletPage({ locale = 'tr' }: { locale?: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [balance, setBalance] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [wallet, list] = await Promise.all([
        fetchWallet(),
        fetchWalletTransactions({ limit: 8 }),
      ]);
      setBalance(wallet.availableBalanceKurus);
      setTransactions(list.transactions);
    } catch {
      setTransactions([]);
      setError(t.error);
    }
  }, [t.error]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.wallet}</h1>
          <p className="ss-head__lead">{t.walletLead}</p>
        </div>
      </header>

      <TabNav items={walletTabs(locale, t, 'wallet')} label={t.wallet} />

      <section className="wallet-hero">
        <span className="wallet-hero__label">
          <IconWallet size={16} />
          {t.balance}
        </span>
        <strong className="wallet-hero__value" suppressHydrationWarning>
          {balance === null ? '—' : formatMoney(balance, locale)}
        </strong>
        <div className="wallet-hero__actions">
          <Link
            className="ss-button ss-button--primary ss-button--sm"
            href={authPath(locale, 'walletTopUp')}
          >
            <IconPlus size={16} />
            {t.topUp}
          </Link>
        </div>
      </section>

      <Panel>
        <PanelHead
          title={t.recent}
          actions={
            <Link
              className="ss-button ss-button--ghost ss-button--sm"
              href={authPath(locale, 'walletTransactions')}
            >
              {t.allTransactions}
            </Link>
          }
        />
        {error ? (
          <PanelBody>
            <ErrorBlock
              inline
              title={messages.shell.errorTitle}
              description={error}
              actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
            />
          </PanelBody>
        ) : transactions === null ? (
          <RowSkeleton count={4} />
        ) : transactions.length === 0 ? (
          <PanelBody>
            <EmptyBlock inline icon={<IconWallet size={24} />} title={t.empty} />
          </PanelBody>
        ) : (
          <TransactionRows transactions={transactions} locale={locale} t={t} />
        )}
      </Panel>

      <Note icon={<IconLock size={18} />}>{t.walletRules}</Note>
    </div>
  );
}

export function WalletTransactionsPage({ locale = 'tr' }: { locale?: Locale }) {
  const t = copy[locale];
  const [transactions, setTransactions] = useState<WalletTransaction[] | null>(null);

  useEffect(() => {
    void fetchWalletTransactions({ limit: 50 })
      .then((response) => setTransactions(response.transactions))
      .catch(() => setTransactions([]));
  }, []);

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <Link className="ss-head__back" href={authPath(locale, 'wallet')}>
            {t.wallet}
          </Link>
          <h1 className="ss-head__title">{t.transactions}</h1>
        </div>
      </header>

      <TabNav items={walletTabs(locale, t, 'transactions')} label={t.wallet} />

      <Panel>
        {transactions === null ? (
          <RowSkeleton count={6} />
        ) : transactions.length === 0 ? (
          <PanelBody>
            <EmptyBlock inline icon={<IconWallet size={24} />} title={t.empty} />
          </PanelBody>
        ) : (
          <TransactionRows transactions={transactions} locale={locale} t={t} />
        )}
      </Panel>
    </div>
  );
}

export function WalletTopupPage({ locale = 'tr' }: { locale?: Locale }) {
  const t = copy[locale];
  const [amountTl, setAmountTl] = useState('');
  const [identityNumber, setIdentityNumber] = useState('');
  const [gsmNumber, setGsmNumber] = useState('');
  const [registrationAddress, setRegistrationAddress] = useState('');
  const [buyerErrors, setBuyerErrors] = useState<Partial<Record<string, string>>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [callbackStatus, setCallbackStatus] = useState<'succeeded' | 'failed' | 'pending' | null>(
    null,
  );
  const [balance, setBalance] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const amountKurus = useMemo(() => tlToKurus(amountTl), [amountTl]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const publicId = params.get('paymentIntent');
    if (!publicId) return;
    params.delete('paymentIntent');
    const remainingQuery = params.toString();
    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}${remainingQuery ? `?${remainingQuery}` : ''}${window.location.hash}`,
    );
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(publicId)) {
      return;
    }
    let cancelled = false;
    setCallbackStatus('pending');
    void (async () => {
      const result = await fetchWalletPaymentResult(publicId);
      const wallet = await fetchWallet();
      if (cancelled) return;
      setBalance(wallet.availableBalanceKurus);
      setCallbackStatus(
        result.status === 'succeeded'
          ? 'succeeded'
          : ['failed', 'cancelled', 'expired'].includes(result.status)
            ? 'failed'
            : 'pending',
      );
    })().catch(() => {
      if (!cancelled) {
        setCallbackStatus(null);
        setError(t.error);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [t.error]);

  function clearBuyerFields() {
    setIdentityNumber('');
    setGsmNumber('');
    setRegistrationAddress('');
    setBuyerErrors({});
  }

  async function pay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!amountKurus || amountKurus === '0') {
      setError(t.invalidAmount);
      return;
    }
    const buyer = iyzicoBuyerSupplementSchema.safeParse({
      identityNumber,
      gsmNumber,
      registrationAddress,
    });
    if (!buyer.success) {
      const nextErrors: Partial<Record<string, string>> = {};
      for (const issue of buyer.error.issues) {
        const field = issue.path[0];
        if (field === 'identityNumber') nextErrors.identityNumber = t.invalidIdentityNumber;
        if (field === 'gsmNumber') nextErrors.gsmNumber = t.invalidGsmNumber;
        if (field === 'registrationAddress') {
          nextErrors.registrationAddress = t.invalidRegistrationAddress;
        }
      }
      setBuyerErrors(nextErrors);
      setError(null);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    setBuyerErrors({});
    try {
      const intent = await createPaymentIntent({
        provider: 'iyzico',
        purpose: 'wallet_topup',
        amountKurus,
        idempotencyKey: crypto.randomUUID(),
        iyzicoBuyer: buyer.data,
      });
      if (intent.redirectUrl) {
        setNotice(t.redirecting);
        clearBuyerFields();
        window.location.assign(intent.redirectUrl);
        return;
      }
      setNotice(t.topUpLead);
    } catch (caught) {
      setError(isPaymentUnavailableError(caught) ? t.paymentUnavailable : t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <Link className="ss-head__back" href={authPath(locale, 'wallet')}>
            {t.wallet}
          </Link>
          <h1 className="ss-head__title">{t.topUp}</h1>
          <p className="ss-head__lead">{t.topUpLead}</p>
          <CardPaymentBrands />
        </div>
      </header>

      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}
      {callbackStatus === 'succeeded' ? (
        <InlineAlert tone="success">
          {t.paymentSucceeded}{' '}
          <strong>
            {t.balance}: {balance === null ? '—' : formatMoney(balance, locale)}
          </strong>
        </InlineAlert>
      ) : null}
      {callbackStatus === 'failed' ? <InlineAlert>{t.paymentFailed}</InlineAlert> : null}
      {callbackStatus === 'pending' ? <InlineAlert>{t.paymentPending}</InlineAlert> : null}

      <Panel>
        <PanelBody>
          <form className="ss-form" onSubmit={(event) => void pay(event)}>
            <label className="ss-label">
              {t.amount}
              <input
                inputMode="decimal"
                placeholder="750,00 ₺"
                value={amountTl}
                required
                suppressHydrationWarning
                onChange={(event) => setAmountTl(event.target.value)}
              />
            </label>
            <label className="ss-label">
              {t.identityNumber}
              <input
                autoComplete="off"
                inputMode="numeric"
                maxLength={11}
                value={identityNumber}
                required
                aria-invalid={Boolean(buyerErrors.identityNumber)}
                onChange={(event) => setIdentityNumber(event.target.value)}
              />
              {buyerErrors.identityNumber ? (
                <span className="ss-label__hint" role="alert">
                  {buyerErrors.identityNumber}
                </span>
              ) : null}
            </label>
            <label className="ss-label">
              {t.gsmNumber}
              <input
                autoComplete="off"
                inputMode="tel"
                placeholder="+90 5__ ___ __ __"
                maxLength={20}
                value={gsmNumber}
                required
                aria-invalid={Boolean(buyerErrors.gsmNumber)}
                onChange={(event) => setGsmNumber(event.target.value)}
              />
              {buyerErrors.gsmNumber ? (
                <span className="ss-label__hint" role="alert">
                  {buyerErrors.gsmNumber}
                </span>
              ) : null}
            </label>
            <label className="ss-label">
              {t.registrationAddress}
              <textarea
                autoComplete="off"
                minLength={10}
                maxLength={500}
                value={registrationAddress}
                required
                aria-invalid={Boolean(buyerErrors.registrationAddress)}
                onChange={(event) => setRegistrationAddress(event.target.value)}
              />
              {buyerErrors.registrationAddress ? (
                <span className="ss-label__hint" role="alert">
                  {buyerErrors.registrationAddress}
                </span>
              ) : null}
            </label>
            <CheckoutLegal
              purchase={{
                kind: 'wallet_topup',
                serviceName: 'Cüzdan bakiyesi yükleme',
                amountKurus: amountKurus || null,
                buyer: { phone: gsmNumber, address: registrationAddress },
              }}
            />
            <div className="ss-form__actions">
              <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
                <IconCard size={16} />
                {t.iyzicoPay}
              </button>
            </div>
            <p className="ss-form__note">{t.iyzicoSecure}</p>
            <IyzicoPaymentBrand />
          </form>
        </PanelBody>
      </Panel>
      <LegalInformation />
    </div>
  );
}

export function OrganizationWalletPage({
  publicId,
  locale = 'tr',
}: {
  publicId: string;
  locale?: Locale;
}) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const links = usePanelLinks(locale);
  const [balance, setBalance] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [transactions, setTransactions] = useState<WalletTransaction[] | null>(null);

  useEffect(() => {
    void fetchOrganizationWallet(publicId)
      .then((wallet) => setBalance(wallet.availableBalanceKurus))
      .catch(() => setForbidden(true));
    void fetchOrganizationWalletTransactions(publicId, { limit: 20 })
      .then((result) => setTransactions(result.transactions))
      .catch(() => setTransactions([]));
  }, [publicId]);

  if (forbidden) {
    return (
      <div className="ss-page">
        <ForbiddenBlock
          title={messages.shell.forbiddenTitle}
          description={t.financeRestricted}
          actions={
            <Link className="ss-button ss-button--secondary ss-button--sm" href={links.home}>
              {messages.shell.myOrganizations}
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <Link className="ss-head__back" href={links.home}>
            {messages.shell.myOrganizations}
          </Link>
          <h1 className="ss-head__title">{t.organizationWallet}</h1>
          <p className="ss-head__lead">{t.organizationLead}</p>
        </div>
      </header>

      <section className="wallet-hero">
        <span className="wallet-hero__label">
          <IconWallet size={16} />
          {t.balance}
        </span>
        <strong className="wallet-hero__value" suppressHydrationWarning>
          {balance === null ? '—' : formatMoney(balance, locale)}
        </strong>
      </section>

      <Note icon={<IconLock size={18} />}>{t.financeRestricted}</Note>

      {transactions === null ? (
        <RowSkeleton count={3} />
      ) : transactions.length === 0 ? (
        <EmptyBlock title={t.empty} />
      ) : (
        <Panel>
          <PanelHead title={t.recent} />
          <ul className="ss-rows">
            {transactions.map((item) => (
              <li key={item.publicId}>
                <div className="ss-row">
                  <div className="ss-row__main">
                    <span className="ss-row__title">
                      {t.descriptions[item.descriptionCode] ?? item.descriptionCode}
                    </span>
                    <span className="ss-row__meta" suppressHydrationWarning>
                      {formatDateTime(item.createdAt, locale)}
                    </span>
                  </div>
                  <span className="ss-money">{formatMoney(item.amountKurus, locale)}</span>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

export function AdminFinancePage({ locale = 'tr' }: { locale?: Locale }) {
  const t = copy[locale];
  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.adminFinance}</h1>
          <p className="ss-head__lead">{t.adminFinanceLead}</p>
        </div>
      </header>
      <EftQueue locale={locale} />
      <ProviderList locale={locale} />
    </div>
  );
}

export function AdminEftPage({ locale = 'tr' }: { locale?: Locale }) {
  const t = copy[locale];
  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.eft}</h1>
          <p className="ss-head__lead">{t.transferLead}</p>
        </div>
      </header>
      <EftQueue locale={locale} />
    </div>
  );
}

export function AdminProvidersPage({ locale = 'tr' }: { locale?: Locale }) {
  const t = copy[locale];
  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.providers}</h1>
          <p className="ss-head__lead">{t.topUpLead}</p>
        </div>
      </header>
      <ProviderList locale={locale} />
    </div>
  );
}

function EftQueue({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [requests, setRequests] = useState<BankTransferRequest[] | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const response = await fetchAdminEftRequests({ limit: 30 });
      setRequests(response.requests);
    } catch {
      setRequests([]);
      setForbidden(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  if (forbidden) {
    return (
      <ForbiddenBlock
        title={messages.shell.forbiddenTitle}
        description={messages.shell.forbiddenBody}
      />
    );
  }

  return (
    <Panel>
      <PanelHead title={t.eft} />
      {requests === null ? (
        <RowSkeleton count={3} />
      ) : requests.length === 0 ? (
        <PanelBody>
          <EmptyBlock inline icon={<IconBank size={24} />} title={t.emptyEft} />
        </PanelBody>
      ) : (
        <ul className="ss-rows">
          {requests.map((request) => (
            <li key={request.publicId}>
              <div className="ss-row">
                <div className="ss-row__main">
                  <span className="ss-row__title ss-money">
                    {formatMoney(request.amountKurus, locale)}
                  </span>
                  <span className="ss-row__meta" suppressHydrationWarning>
                    <code className="ss-code">{request.referenceCode}</code> ·{' '}
                    {formatDateTime(request.createdAt, locale)}
                  </span>
                </div>
                <div className="ss-row__aside">
                  <StatusBadge status={request.status} messages={messages} />
                  {request.status === 'pending' ? (
                    <>
                      <button
                        type="button"
                        className="ss-button ss-button--primary ss-button--sm"
                        disabled={busy}
                        onClick={() => void run(() => approveEft(request.publicId))}
                      >
                        <IconCheck size={16} />
                        {t.approve}
                      </button>
                      <button
                        type="button"
                        className="ss-button ss-button--ghost ss-button--sm"
                        disabled={busy}
                        onClick={() =>
                          void run(() => rejectEft(request.publicId, 'admin_rejected'))
                        }
                      >
                        <IconClose size={16} />
                        {t.reject}
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ProviderList({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [providers, setProviders] = useState<ProviderConfig[] | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setProviders(await fetchProviders());
    } catch {
      setProviders([]);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <Panel>
      <PanelHead title={t.providers} />
      {providers === null ? (
        <RowSkeleton count={2} />
      ) : (
        <ul className="ss-rows">
          {providers.map((provider) => (
            <li key={provider.provider}>
              <div className="ss-row">
                <div className="ss-row__main">
                  <span className="ss-row__title">
                    {provider.provider === 'paytr'
                      ? 'PayTR'
                      : provider.provider === 'iyzico'
                        ? 'iyzico'
                        : 'Shopier'}
                  </span>
                  <span className="ss-row__meta">
                    {t.environment}: {provider.environment}
                  </span>
                </div>
                <div className="ss-row__aside">
                  <StatusTag tone={provider.enabled ? 'success' : 'neutral'}>
                    {provider.enabled
                      ? (messages.states.active ?? 'active')
                      : (messages.states.disabled ?? 'disabled')}
                  </StatusTag>
                  <button
                    type="button"
                    className="ss-button ss-button--secondary ss-button--sm"
                    disabled={busy}
                    onClick={() => {
                      setBusy(true);
                      void updateProvider(provider.provider, { enabled: !provider.enabled })
                        .then(refresh)
                        .finally(() => setBusy(false));
                    }}
                  >
                    {provider.enabled ? t.disable : t.enable}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
