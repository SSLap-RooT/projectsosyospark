'use client';
import { ParticipationRightsPage } from './direct-purchases';

import { type BankTransferRequest, type ProviderConfig } from '@sosyospark/contracts/finance';
import { useCallback, useEffect, useState } from 'react';
import { formatDateTime, formatMoney } from '../../components/format';
import { IconBank, IconCheck, IconClose } from '../../components/icons';
import { StatusBadge } from '../../components/status-badge';
import {
  EmptyBlock,
  ForbiddenBlock,
  Panel,
  PanelBody,
  PanelHead,
  RowSkeleton,
  StatusTag,
} from '../../components/ui';
import { getMessages, type Locale } from '../locale';
import {
  approveEft,
  fetchAdminEftRequests,
  fetchProviders,
  rejectEft,
  updateProvider,
} from './finance-api';

const copy = {
  tr: {
    transferLead: 'Tarihsel EFT bildirimleri. Yeni bakiye yüklemesi sunulmaz.',
    topUpLead: 'Kart ödemesi sağlayıcı sayfasında tamamlanır.',
    adminFinanceLead: 'EFT bildirimlerini onayla ve ödeme sağlayıcılarını yönet.',
    adminFinance: 'Finans yönetimi',
    eft: 'EFT bildirimleri',
    providers: 'Ödeme sağlayıcıları',
    approve: 'Onayla',
    reject: 'Reddet',
    enable: 'Aç',
    disable: 'Kapat',
    environment: 'Ortam',
    emptyEft: 'Bekleyen EFT bildirimi yok.',
  },
  en: {
    transferLead: 'Historical bank transfer notices. Balance top-ups are no longer available.',
    topUpLead: 'Card payments are completed on the provider page.',
    adminFinanceLead: 'Review bank transfer notices and manage payment providers.',
    adminFinance: 'Finance administration',
    eft: 'Bank transfer notices',
    providers: 'Payment providers',
    approve: 'Approve',
    reject: 'Reject',
    enable: 'Enable',
    disable: 'Disable',
    environment: 'Environment',
    emptyEft: 'No pending bank transfer notices.',
  },
  de: {
    transferLead: 'Historische Überweisungsmeldungen. Keine Guthabenaufladung.',
    topUpLead: 'Kartenzahlungen werden auf der Anbieterseite abgeschlossen.',
    adminFinanceLead: 'EFT-Meldungen prüfen und Zahlungsanbieter verwalten.',
    adminFinance: 'Finanzverwaltung',
    eft: 'Überweisungsmeldungen',
    providers: 'Zahlungsanbieter',
    approve: 'Freigeben',
    reject: 'Ablehnen',
    enable: 'Aktivieren',
    disable: 'Deaktivieren',
    environment: 'Umgebung',
    emptyEft: 'Keine offenen Überweisungsmeldungen.',
  },
} as const;

export function WalletPage({ locale }: { locale?: Locale }) {
  void locale;
  return <p>Bu hizmet artık sunulmuyor.</p>;
}
export const WalletTransactionsPage = WalletPage;
export const WalletTopupPage = WalletPage;
export function OrganizationWalletPage({
  publicId,
  locale,
}: {
  publicId: string;
  locale?: Locale;
}) {
  void locale;
  return <ParticipationRightsPage publicId={publicId} />;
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
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async (cursor?: string) => {
    if (cursor) setLoadingMore(true);
    try {
      const response = await fetchAdminEftRequests({ limit: 20, ...(cursor ? { cursor } : {}) });
      setRequests((current) =>
        cursor && current ? [...current, ...response.requests] : response.requests,
      );
      setNextCursor(response.nextCursor);
    } catch {
      if (!cursor) {
        setRequests([]);
        setForbidden(true);
      }
    } finally {
      setLoadingMore(false);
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

  const rejectReason =
    locale === 'tr'
      ? 'Yönetim tarafından reddedildi'
      : locale === 'en'
        ? 'Rejected by management'
        : 'Von der Verwaltung abgelehnt';

  return (
    <Panel>
      <PanelHead
        title={t.eft}
        description={
          requests
            ? `${requests.length} ${
                locale === 'tr' ? 'talep listelendi' : locale === 'en' ? 'requests' : 'Einträge'
              }`
            : undefined
        }
      />
      {requests === null ? (
        <RowSkeleton count={3} />
      ) : requests.length === 0 ? (
        <PanelBody>
          <EmptyBlock inline icon={<IconBank size={24} />} title={t.emptyEft} />
        </PanelBody>
      ) : (
        <>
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
                          onClick={() => void run(() => rejectEft(request.publicId, rejectReason))}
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
          {nextCursor ? (
            <PanelBody>
              <button
                type="button"
                className="ss-button ss-button--secondary ss-button--sm"
                disabled={loadingMore}
                onClick={() => void refresh(nextCursor)}
              >
                {loadingMore
                  ? messages.shell.loading
                  : locale === 'tr'
                    ? 'Daha fazla göster'
                    : locale === 'en'
                      ? 'Load more'
                      : 'Mehr laden'}
              </button>
            </PanelBody>
          ) : null}
        </>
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
                    {t.environment}:{' '}
                    {provider.environment === 'live'
                      ? locale === 'tr'
                        ? 'Canlı ortam'
                        : locale === 'en'
                          ? 'Live'
                          : 'Live-Umgebung'
                      : locale === 'tr'
                        ? 'Test ortamı'
                        : locale === 'en'
                          ? 'Test'
                          : 'Test-Umgebung'}
                  </span>
                </div>
                <div className="ss-row__aside">
                  <StatusTag tone={provider.enabled ? 'success' : 'neutral'}>
                    {provider.enabled
                      ? (messages.states.active ?? 'Aktif')
                      : (messages.states.disabled ?? 'Devre dışı')}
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
