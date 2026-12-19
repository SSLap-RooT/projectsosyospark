'use client';
import { ShopierPanel } from './shopier-panel';
import { ParticipationRightsPage } from './direct-purchases';

import { type BankTransferRequest, type ProviderConfig } from '@sosyospark/contracts/finance';
import { useCallback, useEffect, useState } from 'react';
import { formatDateTime, formatMoney } from '../../components/format';
import { IconBank, IconClose } from '../../components/icons';
import { StatusBadge } from '../../components/status-badge';
import {
  EmptyBlock,
  ErrorBlock,
  ForbiddenBlock,
  InlineAlert,
  Panel,
  PanelBody,
  PanelHead,
  RetryButton,
  RowSkeleton,
  StatusTag,
} from '../../components/ui';
import { getMessages, type Locale } from '../locale';
import {
  fetchAdminEftRequests,
  fetchProviders,
  FinanceApiError,
  rejectEft,
  updateProvider,
} from './finance-api';

const copy = {
  tr: {
    transferLead: 'Tarihsel EFT bildirimleri. Yeni bakiye yüklemesi sunulmaz.',
    adminFinanceLead: 'EFT bildirimlerini inceleyin ve ödeme sağlayıcılarını yönetin.',
    adminFinance: 'Finans yönetimi',
    eft: 'EFT bildirimleri',
    providers: 'Ödeme sağlayıcıları',
    approve: 'Onayla',
    reject: 'Reddet',
    enable: 'Aç',
    disable: 'Kapat',
    environment: 'Ortam',
    emptyEft: 'Bekleyen EFT bildirimi yok.',
    eftLoadError: 'EFT bildirimleri yüklenemedi.',
    eftActionError: 'İşlem tamamlanamadı. Lütfen tekrar deneyin.',
    eftRetired: 'Yeni bakiye yüklemesi kapalı; bekleyen bildirim yalnız reddedilebilir.',
    requestsListed: 'talep listelendi',
    providersListed: 'sağlayıcı listelendi',
    rejectReasonDefault: 'Yönetim tarafından reddedildi',
    providerUnknown: 'Bilinmeyen sağlayıcı',
    providersLead: 'Kart ödemesi sağlayıcılarını görüntüle ve aç/kapat.',
    providerSaved: 'Sağlayıcı güncellendi.',
    providerError: 'Sağlayıcı güncellenemedi.',
    providersLoadError: 'Ödeme sağlayıcıları yüklenemedi.',
    emptyProviders: 'Tanımlı ödeme sağlayıcısı yok.',
    envProduction: 'Canlı',
    envTest: 'Test',
    retiredService: 'Bu hizmet artık sunulmuyor.',
  },
  en: {
    transferLead: 'Historical bank transfer notices. Balance top-ups are no longer available.',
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
    eftLoadError: 'Bank transfer notices could not be loaded.',
    eftActionError: 'The action could not be completed. Please try again.',
    eftRetired: 'Balance top-ups are disabled; a pending notice can only be rejected.',
    requestsListed: 'requests listed',
    providersListed: 'providers listed',
    rejectReasonDefault: 'Rejected by management',
    providerUnknown: 'Unknown provider',
    providersLead: 'View card payment providers and switch them on or off.',
    providerSaved: 'Provider updated.',
    providerError: 'The provider could not be updated.',
    providersLoadError: 'Payment providers could not be loaded.',
    emptyProviders: 'No payment providers are configured.',
    envProduction: 'Live',
    envTest: 'Test',
    retiredService: 'This service is no longer offered.',
  },
  de: {
    transferLead: 'Historische Überweisungsmeldungen. Keine Guthabenaufladung.',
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
    eftLoadError: 'Überweisungsmeldungen konnten nicht geladen werden.',
    eftActionError: 'Die Aktion konnte nicht abgeschlossen werden. Bitte erneut versuchen.',
    eftRetired:
      'Guthabenaufladungen sind deaktiviert; eine offene Meldung kann nur abgelehnt werden.',
    requestsListed: 'Meldungen gelistet',
    providersListed: 'Anbieter gelistet',
    rejectReasonDefault: 'Von der Verwaltung abgelehnt',
    providerUnknown: 'Unbekannter Anbieter',
    providersLead: 'Zahlungsanbieter anzeigen und ein- oder ausschalten.',
    providerSaved: 'Anbieter aktualisiert.',
    providerError: 'Der Anbieter konnte nicht aktualisiert werden.',
    providersLoadError: 'Zahlungsanbieter konnten nicht geladen werden.',
    emptyProviders: 'Es sind keine Zahlungsanbieter eingerichtet.',
    envProduction: 'Live',
    envTest: 'Test',
    retiredService: 'Dieser Dienst wird nicht mehr angeboten.',
  },
} as const;

// Sağlayıcı kodları sözleşmeden gelir; tanımadığımız bir kod gelirse ham kod
// gösterilmez, yerelleştirilmiş "bilinmeyen sağlayıcı" metni kullanılır.
const PROVIDER_LABELS: Record<string, string> = {
  paytr: 'PayTR',
  iyzico: 'iyzico',
  shopier: 'Shopier',
};

export function WalletPage({ locale = 'tr' }: { locale?: Locale }) {
  const t = copy[locale];
  return (
    <div className="ss-page">
      <Panel>
        <PanelBody>
          <EmptyBlock title={t.retiredService} />
        </PanelBody>
      </Panel>
    </div>
  );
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
          <p className="ss-head__lead">{t.providersLead}</p>
        </div>
      </header>
      <ShopierPanel locale={locale} />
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
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(
    async (cursor?: string) => {
      if (cursor) setLoadingMore(true);
      setError(null);
      try {
        const response = await fetchAdminEftRequests({ limit: 20, ...(cursor ? { cursor } : {}) });
        setRequests((current) =>
          cursor && current ? [...current, ...response.requests] : response.requests,
        );
        setNextCursor(response.nextCursor);
      } catch (err) {
        // Ağ/sunucu hatası "yetkiniz yok" olarak gösterilmemeli.
        if (!cursor && err instanceof FinanceApiError && err.status === 403) {
          setForbidden(true);
        } else {
          if (!cursor) setRequests([]);
          setError(t.eftLoadError);
        }
      } finally {
        setLoadingMore(false);
      }
    },
    [t.eftLoadError],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      await refresh();
    } catch {
      setError(t.eftActionError);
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

  const rejectReason = t.rejectReasonDefault;

  return (
    <Panel>
      <PanelHead
        title={t.eft}
        description={requests && !error ? `${requests.length} ${t.requestsListed}` : undefined}
      />
      {error ? (
        <PanelBody>
          <ErrorBlock
            title={error}
            actions={<RetryButton label={messages.shell.retry} onClick={() => void refresh()} />}
          />
        </PanelBody>
      ) : requests === null ? (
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
                    {/* TL cüzdanı kapatıldı: onay ucu her istek için 410
                        `TL_WALLET_RETIRED` döner ve kaydı değiştirmez. Bu
                        yüzden onay düğmesi sunulmaz; yalnız reddedilebilir. */}
                    {request.status === 'pending' ? (
                      <>
                        <p className="ss-row__meta">{t.eftRetired}</p>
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
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      setProviders((await fetchProviders()).filter((p) => p.provider !== 'shopier'));
    } catch {
      // Hata boş listeyle karıştırılmamalı; kullanıcı yeniden deneyebilmeli.
      setProviders([]);
      setError(t.providersLoadError);
    }
  }, [t.providersLoadError]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function toggle(provider: ProviderConfig) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await updateProvider(provider.provider, { enabled: !provider.enabled });
      await refresh();
      setSaved(true);
    } catch {
      setError(t.providerError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel>
      <PanelHead
        title={t.providers}
        description={providers && !error ? `${providers.length} ${t.providersListed}` : undefined}
      />
      {error ? (
        <PanelBody>
          <ErrorBlock
            title={error}
            actions={<RetryButton label={messages.shell.retry} onClick={() => void refresh()} />}
          />
        </PanelBody>
      ) : providers === null ? (
        <RowSkeleton count={2} />
      ) : providers.length === 0 ? (
        <PanelBody>
          <EmptyBlock inline title={t.emptyProviders} />
        </PanelBody>
      ) : (
        <>
          {saved ? (
            <PanelBody>
              <InlineAlert tone="success">{t.providerSaved}</InlineAlert>
            </PanelBody>
          ) : null}
          <ul className="ss-rows">
            {providers.map((provider) => (
              <li key={provider.provider}>
                <div className="ss-row">
                  <div className="ss-row__main">
                    <span className="ss-row__title">
                      {PROVIDER_LABELS[provider.provider] ?? t.providerUnknown}
                    </span>
                    <span className="ss-row__meta">
                      {t.environment}:{' '}
                      {provider.environment === 'live' ? t.envProduction : t.envTest}
                    </span>
                  </div>
                  <div className="ss-row__aside">
                    <StatusTag tone={provider.enabled ? 'success' : 'neutral'}>
                      {provider.enabled ? messages.states.active : messages.states.disabled}
                    </StatusTag>
                    <button
                      type="button"
                      className="ss-button ss-button--secondary ss-button--sm"
                      disabled={busy}
                      onClick={() => void toggle(provider)}
                    >
                      {provider.enabled ? t.disable : t.enable}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}
