'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { IconInbox } from '../../components/icons';
import {
  EmptyBlock,
  ErrorBlock,
  ForbiddenBlock,
  Panel,
  PanelBody,
  PanelFoot,
  PanelHead,
  RetryButton,
  RowSkeleton,
} from '../../components/ui';
import { getMessages, type Locale } from '../locale';
import { AdminApiError, fetchAdminUser } from './admin-api';
import { copy } from './admin-copy';
import { isStaleAdminError } from './admin-error';

/*
 * Onay kuyruğu iskeleti ve karar kontrolleri.
 *
 * Tüm yönetim kuyrukları aynı üç durumu (yetki yok / hata / boş) ve aynı
 * sayfalama davranışını paylaşır. Sayfa başlığı burada TEKRAR EDİLMEZ; `<h1>`
 * tek sahibi `AdminPageHeader`'dır, panel başlığı ise bölümü tanımlar.
 */

export type QueuePage<T> = { items: T[]; nextCursor: string | null };

export interface QueueOptions {
  /**
   * Değiştiğinde liste baştan yüklenir. Filtre gibi sunucu tarafı
   * parametrelerin kimliğidir.
   */
  key?: string;
  /** false iken yükleme yapılmaz (ör. üst sekme henüz açılmadıysa). */
  enabled?: boolean;
  /**
   * Yazma hatasını, arka ucun `code`/durum bilgisinden yerelleştirilmiş bir
   * metne çevirir. Verilmezse (veya `null` dönerse) `errorText` kullanılır.
   * Bkz. `admin-error.ts`.
   */
  describeError?: (cause: unknown) => string | null;
}

export function useQueue<T>(
  loader: (cursor?: string) => Promise<QueuePage<T>>,
  errorText: string,
  options: QueueOptions = {},
) {
  const { key = '', enabled = true, describeError } = options;
  const [items, setItems] = useState<T[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Yükleyici her render'da yeni bir fonksiyon olabilir; kimliğine bağlanmak
  // sonsuz döngü yaratırdı, bu yüzden güncel referans saklanır.
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const refresh = useCallback(async () => {
    setError(null);
    setForbidden(false);
    try {
      const page = await loaderRef.current();
      setItems(page.items);
      setNextCursor(page.nextCursor);
    } catch (err) {
      setItems([]);
      setNextCursor(null);
      if (err instanceof AdminApiError && err.status === 403) setForbidden(true);
      else setError(errorText);
    }
  }, [errorText]);

  useEffect(() => {
    if (!enabled) return;
    // Filtre değişiminde eski kayıtlar bir an görünmesin diye liste sıfırlanır.
    setItems(null);
    setNextCursor(null);
    void refresh();
  }, [enabled, key, refresh]);

  const loadMore = useCallback(async () => {
    const cursor = nextCursor;
    if (!cursor) return;
    setLoadingMore(true);
    setError(null);
    try {
      const page = await loaderRef.current(cursor);
      setItems((current) => [...(current ?? []), ...page.items]);
      setNextCursor(page.nextCursor);
    } catch {
      setError(errorText);
    } finally {
      setLoadingMore(false);
    }
  }, [errorText, nextCursor]);

  // İşlenen kaydı listeden düşürür. Tam yenileme, yüklenmiş sayfaları
  // sıfırlayacağı için sayfalama korunur.
  const remove = useCallback((predicate: (item: T) => boolean) => {
    setItems((current) => (current ? current.filter((item) => !predicate(item)) : current));
  }, []);

  const replace = useCallback((predicate: (item: T) => boolean, replacement: T) => {
    setItems((current) =>
      current ? current.map((item) => (predicate(item) ? replacement : item)) : current,
    );
  }, []);

  const run = useCallback(
    async (
      action: () => Promise<unknown>,
      /**
       * Başarı sonrası yerel güncelleme. Asenkron olabilir (ör. drawer'ın
       * bağlı listesini sunucudan tazelemek); `run` çözülmesini bekler.
       */
      after?: () => void | Promise<void>,
      /**
       * Çağıran, hatayı listenin üstünde değil kendi yüzeyinde (ör. drawer
       * altbilgisinde) göstermek isterse buradan yakalar. Verilmezse hata
       * listenin hata durumuna yazılır.
       */
      onError?: (cause: unknown) => void,
    ) => {
      setBusy(true);
      setError(null);
      try {
        await action();
        if (after) await after();
        else await refresh();
      } catch (cause) {
        if (onError) {
          onError(cause);
        } else {
          // Kayıt başka bir yönetici tarafından değiştirildiyse liste tazelenir;
          // yoksa yönetici artık geçersiz bir satırda ısrar eder.
          if (isStaleAdminError(cause)) await refresh();
          setError(describeError?.(cause) ?? errorText);
        }
      } finally {
        setBusy(false);
      }
    },
    [describeError, errorText, refresh],
  );

  return {
    items,
    nextCursor,
    loadingMore,
    forbidden,
    error,
    busy,
    refresh,
    loadMore,
    remove,
    replace,
    run,
    setError,
  };
}

/**
 * Karar gerekçelerini satır bazında tutar.
 *
 * Tek bir paylaşılan `reason` durumu, bir satıra yazılan metnin bütün
 * satırların kutusuna yansımasına ve yanlış kayda işlenmesine yol açıyordu.
 */
export function useRowReasons() {
  const [reasons, setReasons] = useState<Record<string, string>>({});

  const set = useCallback((id: string, value: string) => {
    setReasons((current) => ({ ...current, [id]: value }));
  }, []);

  const clear = useCallback((id: string) => {
    setReasons((current) => {
      if (!(id in current)) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
  }, []);

  const get = useCallback((id: string) => reasons[id] ?? '', [reasons]);

  return { reasons, get, set, clear };
}

export type AdminUserSummary = Awaited<ReturnType<typeof fetchAdminUser>>;

/**
 * Kayıtlar çoğu zaman yalnız kullanıcı kimliği taşır (şikâyet eden, yaptırım
 * uygulanan, üstlenen yönetici). Panelde ham UUID göstermek yerine ad ve
 * kullanıcı adı çözülür.
 */
export function useAdminUser(userId: string | null | undefined) {
  const [user, setUser] = useState<AdminUserSummary | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!userId) {
      setUser(null);
      setFailed(false);
      return;
    }
    let cancelled = false;
    setUser(null);
    setFailed(false);
    void (async () => {
      try {
        const found = await fetchAdminUser(userId);
        if (!cancelled) setUser(found);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  return { user, failed };
}

export function QueueShell({
  locale,
  heading,
  description,
  actions,
  forbidden,
  error,
  items,
  emptyTitle,
  onRetry,
  children,
}: {
  locale: Locale;
  /**
   * Panel başlığı bölümü tanımlar ("Onay bekleyenler"); sayfa adı değildir.
   * Sekmeli sayfalarda bölümü sekme adı zaten söylediği için boş bırakılır ve
   * panel yalnız kayıt sayısını gösterir.
   */
  heading?: string;
  description?: ReactNode;
  actions?: ReactNode;
  forbidden: boolean;
  error: string | null;
  items: unknown[] | null;
  emptyTitle: string;
  onRetry: () => void;
  children: ReactNode;
}) {
  const messages = getMessages(locale);
  const t = copy[locale];
  if (forbidden) {
    return (
      <ForbiddenBlock
        title={messages.shell.forbiddenTitle}
        description={messages.shell.forbiddenBody}
      />
    );
  }
  // Hata varken liste boşaltıldığı için "kayıt yok" mesajı yanıltıcı olur;
  // hata ve boş durum asla aynı anda gösterilmez.
  const count = items && !error ? `${items.length} ${t.itemsListed}` : undefined;
  return (
    <Panel>
      {heading ? (
        <PanelHead
          title={heading}
          description={description ?? count}
          {...(actions ? { actions } : {})}
        />
      ) : (
        // Boş bir `<h3>` erişilebilirlikte gürültüdür; başlık yoksa yalnız
        // sayım ve eylemler gösterilir.
        <div className="ss-panel__head">
          <div className="ss-panel__head-text">
            {description ?? (count ? <p className="ss-panel__desc">{count}</p> : null)}
          </div>
          {actions ? <div className="ss-btn-row">{actions}</div> : null}
        </div>
      )}
      {error ? (
        <PanelBody>
          <ErrorBlock
            title={error}
            actions={<RetryButton label={messages.shell.retry} onClick={onRetry} />}
          />
        </PanelBody>
      ) : items === null ? (
        <RowSkeleton count={4} />
      ) : items.length === 0 ? (
        <PanelBody>
          <EmptyBlock inline icon={<IconInbox size={24} />} title={emptyTitle} />
        </PanelBody>
      ) : (
        children
      )}
    </Panel>
  );
}

export function DecisionBar({
  t,
  busy,
  reason,
  onReason,
  actions,
}: {
  /** Yalnız gerekçe etiketi kullanılır; tüm sözlüğü istemek çağıranı zorlardı. */
  t: { reason: string };
  busy: boolean;
  reason: string;
  onReason: (value: string) => void;
  actions: ReactNode;
}) {
  return (
    <div className="adm-decision">
      <label className="ss-label ss-label--inline">
        <span className="ss-sr-only">{t.reason}</span>
        <input
          className="ss-control"
          value={reason}
          placeholder={t.reason}
          disabled={busy}
          suppressHydrationWarning
          onChange={(event) => onReason(event.target.value)}
        />
      </label>
      <div className="ss-btn-row">{actions}</div>
    </div>
  );
}

/** Kuyruk listelerinin altındaki ortak "daha fazla göster" düğmesi. */
export function LoadMoreButton({
  t,
  loading,
  onClick,
}: {
  t: { loadMore: string; loading: string };
  loading: boolean;
  onClick: () => void;
}) {
  return (
    <PanelFoot>
      <button
        type="button"
        className="ss-button ss-button--secondary ss-button--sm"
        disabled={loading}
        onClick={onClick}
      >
        {loading ? t.loading : t.loadMore}
      </button>
    </PanelFoot>
  );
}
